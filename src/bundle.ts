import { readFile } from "node:fs/promises";
import path from "node:path";

export const INCLUDE_LINE = /^[ \t]*@include\(\s*([A-Za-z0-9._/-]+)\s*\)[ \t]*$/;
export const VARIABLE_PATTERN = /\$\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

export interface BundleOptions {
  partialsDir: string;
  maxDepth?: number;
  variables?: Record<string, string>;
  strict?: boolean;
}

export interface BundleResult {
  output: string;
  included: string[];
  unresolved: string[];
}

export class BundleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BundleError";
  }
}

function isSafeName(name: string): boolean {
  if (name.length === 0 || name.startsWith("/") || name.includes("\\")) {
    return false;
  }
  return name.split("/").every((part) => part !== "" && part !== "." && part !== "..");
}

function normalize(text: string): string {
  return text.endsWith("\n") ? text : text + "\n";
}

async function expand(
  text: string,
  partialsDir: string,
  maxDepth: number,
  stack: string[],
  included: string[],
): Promise<string> {
  const lines = text.split("\n");
  const output: string[] = [];
  for (const line of lines) {
    const match = INCLUDE_LINE.exec(line);
    if (match === null) {
      output.push(line);
      continue;
    }
    const name = match[1];
    if (!isSafeName(name)) {
      throw new BundleError("unsafe partial name: " + name);
    }
    if (stack.includes(name)) {
      throw new BundleError("include cycle: " + [...stack, name].join(" -> "));
    }
    if (stack.length >= maxDepth) {
      throw new BundleError("include depth limit " + maxDepth + " hit at " + name);
    }
    const file = path.join(partialsDir, name + ".md");
    let source: string;
    try {
      source = await readFile(file, "utf8");
    } catch {
      throw new BundleError("missing partial: " + name + " (" + file + ")");
    }
    if (!included.includes(name)) {
      included.push(name);
    }
    const body = await expand(source, partialsDir, maxDepth, [...stack, name], included);
    output.push(body.endsWith("\n") ? body.slice(0, -1) : body);
  }
  return output.join("\n");
}

export function substituteVariables(
  text: string,
  variables: Record<string, string>,
  strict: boolean,
): { output: string; unresolved: string[] } {
  const unresolved: string[] = [];
  const output = text.replace(VARIABLE_PATTERN, (whole: string, key: string) => {
    if (Object.prototype.hasOwnProperty.call(variables, key)) {
      return variables[key];
    }
    if (!unresolved.includes(key)) {
      unresolved.push(key);
    }
    return whole;
  });
  if (strict && unresolved.length > 0) {
    throw new BundleError("unresolved variables: " + unresolved.join(", "));
  }
  return { output, unresolved };
}

export async function bundleFile(input: string, options: BundleOptions): Promise<BundleResult> {
  let source: string;
  try {
    source = await readFile(input, "utf8");
  } catch {
    throw new BundleError("cannot read template: " + input);
  }
  const included: string[] = [];
  const maxDepth = options.maxDepth ?? 16;
  const withIncludes = await expand(source, options.partialsDir, maxDepth, [], included);
  const { output, unresolved } = substituteVariables(
    withIncludes,
    options.variables ?? {},
    options.strict ?? false,
  );
  return { output: normalize(output), included, unresolved };
}
