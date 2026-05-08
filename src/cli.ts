#!/usr/bin/env node
import { writeFile } from "node:fs/promises";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { BundleError, bundleFile } from "./bundle.ts";
import { UsageError, parseArgs } from "./args.ts";
import type { CliOptions } from "./args.ts";

const HELP = [
  "pbundle - bundle prompt templates with their partials",
  "",
  "usage: pbundle <template> [options]",
  "",
  "options:",
  "  --partials <dir>   directory holding partials (default: partials)",
  "  --out <file>       write the bundle to a file instead of stdout",
  "  --set key=value    fill a ${key} placeholder, repeatable",
  "  --strict           fail when a placeholder has no value",
  "  --check            resolve everything and print a summary only",
  "  --max-depth <n>    include nesting limit (default: 16)",
  "  --version          print the version",
  "  -h, --help         show this help",
  "",
  "exit codes: 0 ok, 1 bundle error, 2 usage error",
].join("\n") + "\n";

export async function main(argv: string[]): Promise<number> {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    if (error instanceof UsageError) {
      process.stderr.write("pbundle: " + error.message + "\n");
      return 2;
    }
    throw error;
  }
  if (options.help) {
    process.stdout.write(HELP);
    return 0;
  }
  if (options.version) {
    process.stdout.write("pbundle 0.1.0\n");
    return 0;
  }
  try {
    const result = await bundleFile(options.input, {
      partialsDir: options.partialsDir,
      maxDepth: options.maxDepth,
      variables: options.sets,
      strict: options.strict,
    });
    if (options.check) {
      process.stdout.write(
        "ok " + options.input + ": " + result.included.length + " partials, " + result.unresolved.length + " unresolved\n",
      );
      return 0;
    }
    if (options.out !== null) {
      await writeFile(options.out, result.output, "utf8");
    } else {
      process.stdout.write(result.output);
    }
    return 0;
  } catch (error) {
    if (error instanceof BundleError) {
      process.stderr.write("pbundle: " + error.message + "\n");
      return 1;
    }
    throw error;
  }
}

const entry = process.argv[1];
const direct = entry !== undefined && import.meta.url === pathToFileURL(entry).href;
if (direct) {
  main(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      process.stderr.write("pbundle: " + String(error) + "\n");
      process.exitCode = 1;
    });
}
