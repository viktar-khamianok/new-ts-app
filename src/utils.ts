import { SpawnSyncReturns, spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import * as readline from "node:readline";
import { fileURLToPath } from "node:url";

// ---- __dirname in ESM ----
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type PackageJson = {
  name?: string;
  version?: string;
  type?: string;
  main?: string;
  scripts?: Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  // allow structure extension
  [key: string]: unknown;
};

// -------------------------
// General utilities
// -------------------------

export function abort(msg: string): never {
  console.error(msg);
  process.exit(1);
}

/** Check if an executable exists in PATH */
export function which(cmd: string): boolean {
  const tool = process.platform === "win32" ? "where" : "which";
  return spawnSync(tool, [cmd], { stdio: "ignore" }).status === 0;
}

/** Synchronous command run with live output; on error — print stderr and exit */
export function run(cmd: string, args: string[], cwd?: string) {
  const res = spawnSync(cmd, args, {
    cwd,
    stdio: ["inherit", "inherit", "pipe"],
    shell: process.platform === "win32",
  });
  if (res.status !== 0) {
    const err = typeof res.stderr === "string" ? res.stderr : "";
    abort(`Command failed: ${cmd} ${args.join(" ")}\n${err}`);
  }
}

/** Synchronous command run capturing stdout/stderr; returns stdout (utf8) */
export function runCapture(cmd: string, args: string[], cwd?: string): string {
  const res: SpawnSyncReturns<string> = spawnSync(cmd, args, {
    cwd,
    stdio: ["ignore", "pipe", "pipe"],
    shell: process.platform === "win32",
    encoding: "utf8",
  });
  if (res.status !== 0) {
    abort(`Command failed: ${cmd} ${args.join(" ")}\n${res.stderr ?? ""}`);
  }
  return res.stdout ?? "";
}

/** Asynchronous command run with live output */
export function exec(cmd: string, args: string[], cwd?: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, {
      cwd,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    p.on("error", reject);
    p.on("close", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(`${cmd} ${args.join(" ")} exited with code ${code}`)),
    );
  });
}

/** Synchronous command run, returns stdout/stderr */
export function execSyncOut(
  cmd: string,
  args: string[],
  cwd?: string,
): { status: number | null; stdout: string; stderr: string } {
  const res = spawnSync(cmd, args, {
    cwd,
    shell: process.platform === "win32",
    encoding: "utf-8",
  });
  return {
    status: res.status,
    stdout: res.stdout ?? "",
    stderr: res.stderr ?? "",
  };
}

/** Write a file in UTF-8, optionally with BOM (default: with BOM) */
export function writeFileUtf8(filePath: string, content: string, withBOM: boolean = true) {
  const dir = path.dirname(filePath);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  const BOM = "\uFEFF";
  writeFileSync(filePath, (withBOM ? BOM : "") + content, { encoding: "utf8" });
}

/** Write JSON with BOM */
export function writeJson(filePath: string, obj: unknown, withBOM: boolean = false) {
  writeFileUtf8(filePath, JSON.stringify(obj, null, 2), withBOM);
}

/** Read JSON with typing */
export function readJson<T = unknown>(filePath: string): T {
  const raw = readFileSync(filePath, "utf8");
  return JSON.parse(raw) as T;
}

/** Generic JSON-file updater */
export async function updateJsonFile<T extends object>(
  filePath: string,
  updater: (obj: T) => void | Promise<void>,
): Promise<void> {
  const obj = readJson<T>(filePath);
  await Promise.resolve(updater(obj));
  writeJson(filePath, obj);
}

/** package.json updater by cwd */
export async function updatePkg(
  cwd: string,
  updater: (pkg: PackageJson) => void | Promise<void>,
): Promise<void> {
  const pkgPath = path.join(cwd, "package.json");
  await updateJsonFile<PackageJson>(pkgPath, updater);
}

/**
 * Ensures the directory fits the condition and is created.
 * By default (as before): the directory must not exist.
 * options:
 *  - allowExistingEmpty: allow an existing empty folder.
 */
export function ensureEmptyDir(dir: string, options: { allowExistingEmpty?: boolean } = {}) {
  if (existsSync(dir)) {
    if (options.allowExistingEmpty) {
      const entries = readdirSync(dir);
      if (entries.length > 0) {
        abort(`Directory '${dir}' already exists and is not empty.`);
      }
    } else {
      abort(`Directory '${dir}' already exists.`);
    }
  }
  mkdirSync(dir, { recursive: true });
}

/**
 * Reads a template text from the templates folder.
 * By default, looks relative to the current file (utils.ts -> ../templates).
 * You can pass baseDir if templates are next to the main CLI or elsewhere.
 */
export function readTemplate(name: string, baseDir?: string): string {
  const root = baseDir ?? __dirname;
  const tplPath = path.join(root, "templates", name);
  if (!existsSync(tplPath)) {
    abort(`Template not found: ${tplPath}`);
  }
  return readFileSync(tplPath, "utf8");
}

// -------------------------
// Prompts (readline)
// -------------------------

/** Console question, returns a string (trimmed) */
export function rlQuestion(query: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) =>
    rl.question(query, (answer) => {
      rl.close();
      resolve(answer.trim());
    }),
  );
}

// -------------------------
// npm package name
// -------------------------

/** Normalize npm package name (without scope) */
export function normalizePkgName(input: string): string {
  const trimmed = input.trim().toLowerCase().replace(/\s+/g, "-");
  const cleaned = trimmed.replace(/[^a-z0-9-_]/g, "-").replace(/-+/g, "-");
  const normalized = cleaned.replace(/^[_\-.]+/, "").replace(/[_\-.]+$/, "");
  return normalized || "my-app";
}

/** Simple validation of an npm package name (without scope) */
export function validatePkgNameOrDie(name: string) {
  const ok = /^[a-z0-9][a-z0-9-_]*$/.test(name);
  if (!ok) {
    abort(
      `Invalid package name "${name}". Allowed: lowercase letters, digits, hyphen and underscore; do not start with a symbol.`,
    );
  }
}

// (Optional, but convenient to re-export utils path)
export { __filename, __dirname };
