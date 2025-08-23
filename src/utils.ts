import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { spawnSync, SpawnSyncReturns, spawn } from "node:child_process";
import * as path from "node:path";
import * as readline from "node:readline";
import { fileURLToPath } from "node:url";

// ---- __dirname в ESM ----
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
  // позволим расширение структуры
  [key: string]: unknown;
};

// -------------------------
// Общие утилиты
// -------------------------

export function abort(msg: string): never {
  console.error(msg);
  process.exit(1);
}

/** Проверка наличия исполняемого файла в PATH */
export function which(cmd: string): boolean {
  const tool = process.platform === "win32" ? "where" : "which";
  return spawnSync(tool, [cmd], { stdio: "ignore" }).status === 0;
}

/** Синхронный запуск команды с отображением вывода; при ошибке — печать stderr и выход */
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

/** Синхронный запуск команды c захватом stdout/stderr; возвращает stdout (utf8) */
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

/** Асинхронный запуск команды с «живым» выводом */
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

/** Синхронный запуск команды, возвращает stdout/stderr */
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

/** Запись файла в UTF-8, опционально с BOM (по умолчанию: с BOM) */
export function writeFileUtf8(filePath: string, content: string, withBOM: boolean = true) {
  const dir = path.dirname(filePath);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
  const BOM = "\uFEFF";
  writeFileSync(filePath, (withBOM ? BOM : "") + content, { encoding: "utf8" });
}

/** Запись JSON с BOM */
export function writeJson(filePath: string, obj: unknown, withBOM: boolean = false) {
  writeFileUtf8(filePath, JSON.stringify(obj, null, 2), withBOM);
}

/** Чтение JSON с типизацией */
export function readJson<T = unknown>(filePath: string): T {
  const raw = readFileSync(filePath, "utf8");
  return JSON.parse(raw) as T;
}

/** Универсальный апдейтер JSON-файла */
export async function updateJsonFile<T extends object>(
  filePath: string,
  updater: (obj: T) => void | Promise<void>,
): Promise<void> {
  const obj = readJson<T>(filePath);
  await Promise.resolve(updater(obj));
  writeJson(filePath, obj);
}

/** Апдейтер package.json по cwd */
export async function updatePkg(
  cwd: string,
  updater: (pkg: PackageJson) => void | Promise<void>,
): Promise<void> {
  const pkgPath = path.join(cwd, "package.json");
  await updateJsonFile<PackageJson>(pkgPath, updater);
}

/**
 * Гарантирует, что каталог подходит под условие и создан.
 * По умолчанию — как раньше: каталог не должен существовать.
 * options:
 *  - allowExistingEmpty: разрешить существование пустой папки.
 */
export function ensureEmptyDir(dir: string, options: { allowExistingEmpty?: boolean } = {}) {
  if (existsSync(dir)) {
    if (options.allowExistingEmpty) {
      const entries = readdirSync(dir);
      if (entries.length > 0) {
        abort(`Папка '${dir}' уже существует и не пуста.`);
      }
    } else {
      abort(`Папка '${dir}' уже существует.`);
    }
  }
  mkdirSync(dir, { recursive: true });
}

/**
 * Читает текст шаблона из папки templates.
 * По умолчанию ищет относительно текущего файла (utils.ts -> ../templates).
 * Можно передать baseDir, если шаблоны лежат рядом с основным CLI или в другом месте.
 */
export function readTemplate(name: string, baseDir?: string): string {
  const root = baseDir ?? __dirname;
  const tplPath = path.join(root, "templates", name);
  if (!existsSync(tplPath)) {
    abort(`Шаблон не найден: ${tplPath}`);
  }
  return readFileSync(tplPath, "utf8");
}

// -------------------------
// Промпты (readline)
// -------------------------

/** Вопрос в консоли, возвращает строку (обрезает пробелы) */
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
// Имя npm-пакета
// -------------------------

/** Нормализация имени npm-пакета (без scope) */
export function normalizePkgName(input: string): string {
  const trimmed = input.trim().toLowerCase().replace(/\s+/g, "-");
  const cleaned = trimmed.replace(/[^a-z0-9-_]/g, "-").replace(/-+/g, "-");
  const normalized = cleaned.replace(/^[_\-.]+/, "").replace(/[_\-.]+$/, "");
  return normalized || "my-app";
}

/** Простая валидация имени npm-пакета (без scope) */
export function validatePkgNameOrDie(name: string) {
  const ok = /^[a-z0-9][a-z0-9-_]*$/.test(name);
  if (!ok) {
    abort(
      `Недопустимое имя пакета "${name}". Разрешены маленькие латинские буквы, цифры, дефис и подчёркивание, не начинай с символа.`,
    );
  }
}

// (Необязательно, но удобно реэкспортировать путь к utils)
export { __filename, __dirname };
