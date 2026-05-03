export interface CliOptions {
  input: string;
  partialsDir: string;
  out: string | null;
  sets: Record<string, string>;
  strict: boolean;
  check: boolean;
  maxDepth: number;
  help: boolean;
  version: boolean;
}

export class UsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UsageError";
  }
}

const VALUE_FLAGS = new Set(["--partials", "--out", "--set", "--max-depth"]);

const VARIABLE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

function applyValue(options: CliOptions, flag: string, value: string): void {
  if (flag === "--partials") {
    if (value.length === 0) {
      throw new UsageError("--partials needs a directory");
    }
    options.partialsDir = value;
    return;
  }
  if (flag === "--out") {
    if (value.length === 0) {
      throw new UsageError("--out needs a file path");
    }
    options.out = value;
    return;
  }
  if (flag === "--set") {
    const split = value.indexOf("=");
    if (split <= 0) {
      throw new UsageError("--set expects key=value, got " + value);
    }
    const key = value.slice(0, split);
    if (!VARIABLE_NAME.test(key)) {
      throw new UsageError("invalid variable name: " + key);
    }
    options.sets[key] = value.slice(split + 1);
    return;
  }
  const depth = Number(value);
  if (!Number.isInteger(depth) || depth < 1 || depth > 64) {
    throw new UsageError("--max-depth expects an integer from 1 to 64");
  }
  options.maxDepth = depth;
}

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    input: "",
    partialsDir: "partials",
    out: null,
    sets: {},
    strict: false,
    check: false,
    maxDepth: 16,
    help: false,
    version: false,
  };
  const positional: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "-h" || arg === "--help") {
      options.help = true;
      continue;
    }
    if (arg === "--version") {
      options.version = true;
      continue;
    }
    if (arg === "--strict") {
      options.strict = true;
      continue;
    }
    if (arg === "--check") {
      options.check = true;
      continue;
    }
    if (arg.startsWith("--")) {
      const equals = arg.indexOf("=");
      const flag = equals === -1 ? arg : arg.slice(0, equals);
      if (!VALUE_FLAGS.has(flag)) {
        throw new UsageError("unknown flag: " + flag);
      }
      if (equals !== -1) {
        applyValue(options, flag, arg.slice(equals + 1));
        continue;
      }
      index += 1;
      if (index >= argv.length) {
        throw new UsageError(flag + " needs a value");
      }
      applyValue(options, flag, argv[index]);
      continue;
    }
    if (arg.startsWith("-") && arg !== "-") {
      throw new UsageError("unknown flag: " + arg);
    }
    positional.push(arg);
  }
  if (options.help || options.version) {
    return options;
  }
  if (positional.length === 0) {
    throw new UsageError("missing input template");
  }
  if (positional.length > 1) {
    throw new UsageError("unexpected argument: " + positional[1]);
  }
  options.input = positional[0];
  return options;
}
