#!/usr/bin/env node
// Bootstrap TS ESM проекта с интерактивными вопросами и шаблонами из ./templates.
// Фичи (все default: Yes): Prettier, ESLint(+react,a11y), Husky+lint-staged, Commitlint, Jest.
import { Command } from "commander";
import { existsSync, mkdirSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

import {
  abort,
  ensureEmptyDir,
  exec,
  execSyncOut,
  normalizePkgName,
  readTemplate,
  rlQuestion,
  updatePkg,
  validatePkgNameOrDie,
  which,
  writeFileUtf8,
} from "./utils.js";

type Pm = "npm" | "pnpm" | "yarn";

// __dirname текущего файла (а не utils)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const program = new Command()
  .name("new-ts-app")
  .description("Создать минимальный TypeScript ESM проект с tsx и (опционально) git init")
  .argument("[name]", "Имя проекта / папки")
  .option("--pm <pm>", "Пакетный менеджер: npm | pnpm | yarn")
  .option("--git", "Инициализировать git (перекрывает --no-git)")
  .option("--no-git", "Не инициализировать git")
  // фичи (default: true) + можно отключить через --no-*
  .option("--no-prettier", "Не добавлять Prettier")
  .option("--no-eslint", "Не добавлять ESLint (+react, a11y)")
  .option("--no-husky", "Не добавлять Husky + lint-staged")
  .option("--no-commitlint", "Не добавлять Commitlint (conventional)")
  .option("--no-jest", "Не добавлять Jest + ts-jest")
  // режим вопросов
  .option("--ask", "Задать вопросы интерактивно даже при наличии дефолтов")
  .action(main);

program.parseAsync().catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});

// ---------------- main ----------------

async function main(
  cliName: string | undefined,
  opts: {
    pm?: string;
    git?: boolean;
    noGit?: boolean;
    prettier?: boolean;
    eslint?: boolean;
    husky?: boolean;
    commitlint?: boolean;
    jest?: boolean;
    ask?: boolean;
  },
) {
  // 1) Сбор опций
  const rawName = await askProjectName(cliName, opts.ask === true);
  const name = normalizePkgName(rawName);
  validatePkgNameOrDie(name);

  const pm = await askPm(opts.pm, opts.ask === true);
  const initGit = await decideGit(opts.git, opts.noGit, opts.ask === true);

  // Доп. фичи (default true, можно отключить флагами; если --ask, спросим)
  const addPrettier = await decideFeature("Добавить Prettier? [Y/n]: ", opts.prettier, opts.ask);
  const addEslint = await decideFeature(
    "Добавить ESLint (+react, a11y, ts)? [Y/n]: ",
    opts.eslint,
    opts.ask,
  );
  const addHusky = await decideFeature(
    "Добавить Husky + lint-staged? [Y/n]: ",
    opts.husky,
    opts.ask,
  );
  const addCommitlint = await decideFeature(
    "Добавить Commitlint (conventional)? [Y/n]: ",
    opts.commitlint,
    opts.ask,
  );
  const addJest = await decideFeature(
    "Добавить Jest + ts-jest и пример теста? [Y/n]: ",
    opts.jest,
    opts.ask,
  );

  // 2) Проверки инструментов
  ensureTools(pm);

  // 3) Создать директорию проекта
  const projDir = path.resolve(process.cwd(), name);
  ensureEmptyDir(projDir);

  // 4) Инициализация менеджером пакетов (async)
  await pmInit(pm, projDir);

  // 5) Dev-зависимости базовые (async)
  await pmAdd(pm, ["typescript", "tsx", "@types/node"], projDir, true);

  // 6) package.json базовый
  await updatePkg(projDir, (pkg) => {
    pkg.name = name;
    pkg.type = "module";
    pkg.main = "dist/index.js";
    pkg.scripts ??= {};
    pkg.scripts.dev ??= "tsx src/index.ts";
    pkg.scripts.build ??= "tsc -p .";
    pkg.scripts.start ??= "node dist/index.js";
  });

  // 7) Базовые шаблоны: tsconfig, index.ts, .gitignore
  writeFileUtf8(
    path.join(projDir, "tsconfig.json"),
    readTemplate("tsconfig.json.tpl", __dirname),
    false,
  );

  const srcDir = path.join(projDir, "src");
  mkdirSync(srcDir, { recursive: true });

  const indexPath = path.join(srcDir, "index.ts");
  if (!existsSync(indexPath)) {
    writeFileUtf8(indexPath, readTemplate("index.ts.tpl", __dirname), true);
  }

  writeFileUtf8(
    path.join(projDir, ".gitignore"),
    readTemplate("git/gitignore.tpl", __dirname),
    false,
  );

  // 8) Git init (если включён) — без коммита
  if (initGit) await ensureGitRepo(projDir);

  // 9) Доп. фичи по шаблонам
  if (addPrettier) await setupPrettier(pm, projDir);
  if (addEslint) await setupEslint(pm, projDir);
  if (addHusky) await setupHusky(pm, projDir, initGit);
  if (addCommitlint) await setupCommitlint(pm, projDir, initGit);
  if (addJest) await setupJest(pm, projDir);

  // 10) Один финальный init-коммит (только если git включён)
  if (initGit) {
    const date = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
    await finalInitCommit(projDir, name, date);
  }

  // 11) Подсказки + сводка
  console.log("\nГотово.");
  console.log("Команды:");
  const runDev = pm === "npm" ? "npm run dev" : pm === "pnpm" ? "pnpm dev" : "yarn dev";
  const runBuild = pm === "npm" ? "npm run build" : pm === "pnpm" ? "pnpm build" : "yarn build";
  const runStart = pm === "npm" ? "npm start" : pm === "pnpm" ? "pnpm start" : "yarn start";
  console.log(`  ${runDev}    # запуск через tsx (ESM)`);
  console.log(`  ${runBuild}  # компиляция в dist/`);
  console.log(`  ${runStart}  # запуск собранного JS`);

  const mark = (b: boolean) => (b ? "✔" : "✖");
  console.log("\nПодключённые фичи:");
  console.log(`  ${mark(addPrettier)} Prettier`);
  console.log(`  ${mark(addEslint)} ESLint (+react, a11y)`);
  console.log(`  ${mark(addHusky)} Husky + lint-staged`);
  console.log(`  ${mark(addCommitlint)} Commitlint (conventional)`);
  console.log(`  ${mark(addJest)} Jest + ts-jest`);
}

// ---------- вопросы / решения ----------

async function askProjectName(initial?: string, forceAsk = false): Promise<string> {
  let name = (initial ?? "").trim();
  if (!name || forceAsk) {
    while (true) {
      const ans = (await rlQuestion("Имя проекта (обязательно): ")).trim();
      if (!ans) continue;
      name = ans;
      break;
    }
  }
  return name;
}

async function askPm(initial?: string, forceAsk = false): Promise<Pm> {
  const def: Pm = ["npm", "pnpm", "yarn"].includes((initial ?? "").toLowerCase())
    ? (initial as Pm)
    : "npm";
  if (!initial || forceAsk) {
    const ans = (await rlQuestion(`Пакетный менеджер [npm|pnpm|yarn] (по умолчанию ${def}): `))
      .trim()
      .toLowerCase();
    if (!ans) return def;
    if (ans === "npm" || ans === "pnpm" || ans === "yarn") return ans;
    console.log("Неверный ввод. Использую значение по умолчанию:", def);
    return def;
  }
  return def;
}

/** Решение по git:
 *  - если gitFlag === true -> да
 *  - если noGitFlag === true -> нет
 *  - иначе, если forceAsk -> спросить
 *  - иначе -> по умолчанию да
 */
async function decideGit(
  gitFlag?: boolean,
  noGitFlag?: boolean,
  forceAsk = false,
): Promise<boolean> {
  if (gitFlag === true) return true;
  if (noGitFlag === true) return false;
  if (forceAsk) {
    const ans = (await rlQuestion("Инициализировать git? [Y/n]: ")).toLowerCase();
    return !ans || ans === "y" || ans === "yes";
  }
  return true; // дефолт
}

/** Решение по фиче с дефолтом true. Если value явно передан — используем его. Если --ask — спросим. Иначе — true. */
async function decideFeature(prompt: string, value: boolean | undefined, ask?: boolean) {
  if (typeof value === "boolean") return value;
  if (ask) {
    const ans = (await rlQuestion(prompt)).toLowerCase();
    return !ans || ans === "y" || ans === "yes";
  }
  return true;
}

// ---------- pm helpers (async) ----------

function ensureTools(pm: Pm) {
  if (!which("node")) abort("Node.js не найден. Установи Node.js и перезапусти терминал.");
  if (!which(pm)) abort(`${pm} не найден. Установи и добавь в PATH.`);
}

async function pmInit(pm: Pm, cwd: string) {
  if (pm === "npm") await exec("npm", ["init", "-y"], cwd);
  else if (pm === "pnpm") await exec("pnpm", ["init"], cwd);
  else await exec("yarn", ["init", "-y"], cwd);
}

async function pmAdd(pm: Pm, deps: string[], cwd: string, isDev: boolean = false) {
  if (!deps.length) return;
  const devFlag = isDev ? ["-D"] : [];
  if (pm === "npm") await exec("npm", ["i", ...devFlag, ...deps], cwd);
  else if (pm === "pnpm") await exec("pnpm", ["add", ...devFlag, ...deps], cwd);
  else await exec("yarn", ["add", ...devFlag, ...deps], cwd);
}

async function ensureGitRepo(cwd: string) {
  if (!which("git")) {
    console.warn("git не найден, пропускаю инициализацию репозитория.");
    return;
  }
  const res = execSyncOut("git", ["rev-parse", "--is-inside-work-tree"], cwd);
  if (res.status !== 0) {
    await exec("git", ["init"], cwd);
  }
}

async function finalInitCommit(cwd: string, pkgName: string, date: string) {
  if (!which("git")) return;

  await exec("git", ["add", "-A"], cwd);

  if (!hasAnythingToCommit(cwd)) {
    console.log("git: ничего коммитить — пропускаю финальный init-коммит");
    return;
  }

  await exec("git", ["commit", "-m", `"chore(${pkgName}): init on ${date}"`], cwd);
  console.log("git: создан финальный init-коммит");
}

function hasAnythingToCommit(cwd: string): boolean {
  // Проверка staged изменений
  const res = execSyncOut("git", ["diff", "--cached", "--quiet"], cwd);
  if (res.status === 0) return false; // нет изменений
  if (res.status === 1) return true; // есть изменения

  // fallback
  const res2 = execSyncOut("git", ["status", "--porcelain"], cwd);
  return res2.stdout.trim().length > 0;
}

// ---------- setups (шаблоны) ----------

async function setupPrettier(pm: Pm, cwd: string) {
  console.log("\n• Устанавливаю Prettier...");
  await pmAdd(pm, ["prettier", "@trivago/prettier-plugin-sort-imports"], cwd, true);

  writeFileUtf8(
    path.join(cwd, ".prettierrc.json"),
    readTemplate("prettier/.prettierrc.json.tpl", __dirname),
    false,
  );

  writeFileUtf8(
    path.join(cwd, ".prettierignore"),
    readTemplate("prettier/.prettierignore.tpl", __dirname),
    false,
  );

  // VSCode settings
  const vscodeDir = path.join(cwd, ".vscode");
  mkdirSync(vscodeDir, { recursive: true });
  writeFileUtf8(
    path.join(vscodeDir, "settings.json"),
    readTemplate("prettier/vscode-settings.json.tpl", __dirname),
    false,
  );

  await updatePkg(cwd, (pkg) => {
    pkg.scripts ??= {};
    // можно линтить весь репо — ESLint сам возьмёт staged файлы из lint-staged
    pkg.scripts.lint ??= "eslint .";
  });
}

async function setupEslint(pm: Pm, cwd: string) {
  console.log("\n• Устанавливаю ESLint (+ TS, React, a11y)...");
  await pmAdd(
    pm,
    [
      "eslint",
      "typescript-eslint", // новый пакет-комбайн
      "eslint-plugin-react",
      "eslint-plugin-jsx-a11y",
      "eslint-config-prettier",
    ],
    cwd,
    true,
  );

  // пишем flat-config
  writeFileUtf8(
    path.join(cwd, "eslint.config.js"),
    readTemplate("eslint/eslint.config.js.tpl", __dirname),
    true,
  );

  await updatePkg(cwd, (pkg) => {
    pkg.scripts = pkg.scripts ?? {};
    pkg.scripts.lint ??= 'eslint "src/**/*.{ts,tsx}"';
  });
}

async function setupHusky(pm: Pm, cwd: string, gitEnabled: boolean) {
  console.log("\n• Настраиваю Husky + lint-staged...");
  if (!gitEnabled) {
    console.warn("Git отключён — Husky и lint-staged пропущены.");
    return;
  }

  await pmAdd(pm, ["husky", "lint-staged"], cwd, true);

  // prepare script
  await updatePkg(cwd, (pkg) => {
    pkg.scripts = pkg.scripts ?? {};
    pkg.scripts.prepare ??= "husky";
  });

  // init husky
  await exec(getPmRunner(pm), ["run", "prepare"], cwd);

  // pre-commit hook -> lint-staged
  writeFileUtf8(
    path.join(cwd, ".husky", "pre-commit"),
    readTemplate("husky/husky.pre-commit.tpl", __dirname),
    false,
  );

  // lint-staged config
  writeFileUtf8(
    path.join(cwd, ".lintstagedrc.json"),
    readTemplate("husky/.lintstagedrc.json.tpl", __dirname),
    false,
  );
}

async function setupCommitlint(pm: Pm, cwd: string, gitEnabled: boolean) {
  console.log("\n• Настраиваю Commitlint...");
  if (!gitEnabled) {
    console.warn("Git отключён — Commitlint пропущен.");
    return;
  }

  await pmAdd(pm, ["@commitlint/cli", "@commitlint/config-conventional"], cwd, true);

  writeFileUtf8(
    path.join(cwd, "commitlint.config.cjs"),
    readTemplate("husky/commitlint.config.cjs.tpl", __dirname),
    true,
  );

  // commit-msg hook
  writeFileUtf8(
    path.join(cwd, ".husky", "commit-msg"),
    readTemplate("husky/husky.commit-msg.tpl", __dirname),
    false,
  );
}

async function setupJest(pm: Pm, cwd: string) {
  console.log("\n• Устанавливаю Jest + ts-jest...");
  await pmAdd(pm, ["jest", "ts-jest", "@types/jest"], cwd, true);

  writeFileUtf8(
    path.join(cwd, "jest.config.ts"),
    readTemplate("jest/jest.config.ts.tpl", __dirname),
    true,
  );

  const srcDir = path.join(cwd, "src");
  mkdirSync(srcDir, { recursive: true });

  const sumPath = path.join(srcDir, "sum.ts");
  if (!existsSync(sumPath)) {
    writeFileUtf8(sumPath, readTemplate("jest/sum.ts.tpl", __dirname), true);
  }

  const testPath = path.join(srcDir, "sum.test.ts");
  if (!existsSync(testPath)) {
    writeFileUtf8(testPath, readTemplate("jest/sum.test.ts.tpl", __dirname), true);
  }

  await updatePkg(cwd, (pkg) => {
    pkg.scripts = pkg.scripts ?? {};
    pkg.scripts.test ??= "jest --passWithNoTests";
  });
}

function getPmRunner(pm: Pm): string {
  return pm; // npm|pnpm|yarn
}
