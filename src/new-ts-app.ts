#!/usr/bin/env node
// Bootstrap TS ESM project with interactive prompts and templates from ./templates.
// Features (all default: Yes): Prettier, ESLint(+react,a11y), Husky+lint-staged, Commitlint, Jest.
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

// __dirname of this file (not utils)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const program = new Command()
  .name("new-ts-app")
  .description("Create a minimal TypeScript ESM project with tsx and (optionally) git init")
  .argument("[name]", "Project name / folder")
  .option("--pm <pm>", "Package manager: npm | pnpm | yarn")
  .option("--git", "Initialize git (overrides --no-git)")
  .option("--no-git", "Do not initialize git")
  // features (default: true) + can be disabled via --no-*
  .option("--no-prettier", "Do not add Prettier")
  .option("--no-eslint", "Do not add ESLint (+react, a11y)")
  .option("--no-husky", "Do not add Husky + lint-staged")
  .option("--no-commitlint", "Do not add Commitlint (conventional)")
  .option("--no-jest", "Do not add Jest + ts-jest")
  // question mode
  .option("--ask", "Ask interactive questions even when defaults are present")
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
  // 1) Collect options
  const rawName = await askProjectName(cliName, opts.ask === true);
  const name = normalizePkgName(rawName);
  validatePkgNameOrDie(name);

  const pm = await askPm(opts.pm, opts.ask === true);
  const initGit = await decideGit(opts.git, opts.noGit, opts.ask === true);

  // Extra features (default true, can be disabled by flags; if --ask, prompt)
  const addPrettier = await decideFeature("Add Prettier? [Y/n]: ", opts.prettier, opts.ask);
  const addEslint = await decideFeature(
    "Add ESLint (+react, a11y, ts)? [Y/n]: ",
    opts.eslint,
    opts.ask,
  );
  const addHusky = await decideFeature("Add Husky + lint-staged? [Y/n]: ", opts.husky, opts.ask);
  const addCommitlint = await decideFeature(
    "Add Commitlint (conventional)? [Y/n]: ",
    opts.commitlint,
    opts.ask,
  );
  const addJest = await decideFeature(
    "Add Jest + ts-jest and an example test? [Y/n]: ",
    opts.jest,
    opts.ask,
  );

  // 2) Tool checks
  ensureTools(pm);

  // 3) Create project directory
  const projDir = path.resolve(process.cwd(), name);
  ensureEmptyDir(projDir);

  // 4) Initialize with package manager (async)
  await pmInit(pm, projDir);

  // 5) Base dev dependencies (async)
  await pmAdd(pm, ["typescript", "tsx", "@types/node"], projDir, true);

  // 6) Base package.json
  await updatePkg(projDir, (pkg) => {
    pkg.name = name;
    pkg.type = "module";
    pkg.main = "dist/index.js";
    pkg.scripts ??= {};
    pkg.scripts.dev ??= "tsx src/index.ts";
    pkg.scripts.build ??= "tsc -p .";
    pkg.scripts.start ??= "node dist/index.js";
  });

  // 7) Base templates: tsconfig, index.ts, .gitignore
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

  // 8) Git init (if enabled) — without commit
  if (initGit) await ensureGitRepo(projDir);

  // 9) Additional features via templates
  if (addPrettier) await setupPrettier(pm, projDir);
  if (addEslint) await setupEslint(pm, projDir);
  if (addHusky) await setupHusky(pm, projDir, initGit);
  if (addCommitlint) await setupCommitlint(pm, projDir, initGit);
  if (addJest) await setupJest(pm, projDir);

  // 10) One final init commit (only if git is enabled)
  if (initGit) {
    const date = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
    await finalInitCommit(projDir, name, date);
  }

  // 11) Tips + summary
  console.log("\nDone.");
  console.log("Commands:");
  const runDev = pm === "npm" ? "npm run dev" : pm === "pnpm" ? "pnpm dev" : "yarn dev";
  const runBuild = pm === "npm" ? "npm run build" : pm === "pnpm" ? "pnpm build" : "yarn build";
  const runStart = pm === "npm" ? "npm start" : pm === "pnpm" ? "pnpm start" : "yarn start";
  console.log(`  ${runDev}    # run via tsx (ESM)`);
  console.log(`  ${runBuild}  # compile to dist/`);
  console.log(`  ${runStart}  # run built JS`);

  const mark = (b: boolean) => (b ? "✔" : "✖");
  console.log("\nEnabled features:");
  console.log(`  ${mark(addPrettier)} Prettier`);
  console.log(`  ${mark(addEslint)} ESLint (+react, a11y)`);
  console.log(`  ${mark(addHusky)} Husky + lint-staged`);
  console.log(`  ${mark(addCommitlint)} Commitlint (conventional)`);
  console.log(`  ${mark(addJest)} Jest + ts-jest`);
}

// ---------- questions / decisions ----------

async function askProjectName(initial?: string, forceAsk = false): Promise<string> {
  let name = (initial ?? "").trim();
  if (!name || forceAsk) {
    while (true) {
      const ans = (await rlQuestion("Project name (required): ")).trim();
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
    const ans = (await rlQuestion(`Package manager [npm|pnpm|yarn] (default ${def}): `))
      .trim()
      .toLowerCase();
    if (!ans) return def;
    if (ans === "npm" || ans === "pnpm" || ans === "yarn") return ans;
    console.log("Invalid input. Using default:", def);
    return def;
  }
  return def;
}

/** Decision for git:
 *  - if gitFlag === true -> yes
 *  - if noGitFlag === true -> no
 *  - otherwise, if forceAsk -> ask
 *  - otherwise -> default yes
 */
async function decideGit(
  gitFlag?: boolean,
  noGitFlag?: boolean,
  forceAsk = false,
): Promise<boolean> {
  if (gitFlag === true) return true;
  if (noGitFlag === true) return false;
  if (forceAsk) {
    const ans = (await rlQuestion("Initialize git? [Y/n]: ")).toLowerCase();
    return !ans || ans === "y" || ans === "yes";
  }
  return true; // default
}

/** Decision for a feature with default true. If value is explicitly provided — use it. If --ask — prompt. Otherwise — true. */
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
  if (!which("node")) abort("Node.js not found. Install Node.js and restart the terminal.");
  if (!which(pm)) abort(`${pm} not found. Install it and add to PATH.`);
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
    console.warn("git not found, skipping repository initialization.");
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
    console.log("git: nothing to commit — skipping final init commit");
    return;
  }

  await exec("git", ["commit", "-m", `"chore(${pkgName}): init on ${date}"`], cwd);
  console.log("git: final init commit created");
}

function hasAnythingToCommit(cwd: string): boolean {
  // Check staged changes
  const res = execSyncOut("git", ["diff", "--cached", "--quiet"], cwd);
  if (res.status === 0) return false; // no changes
  if (res.status === 1) return true; // there are changes

  // fallback
  const res2 = execSyncOut("git", ["status", "--porcelain"], cwd);
  return res2.stdout.trim().length > 0;
}

// ---------- setups (templates) ----------

async function setupPrettier(pm: Pm, cwd: string) {
  console.log("\n• Installing Prettier...");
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
    // you can lint the whole repo — ESLint will pick up staged files from lint-staged
    pkg.scripts.lint ??= "eslint .";
  });
}

async function setupEslint(pm: Pm, cwd: string) {
  console.log("\n• Installing ESLint (+ TS, React, a11y)...");
  await pmAdd(
    pm,
    [
      "eslint",
      "typescript-eslint", // new combo package
      "eslint-plugin-react",
      "eslint-plugin-jsx-a11y",
      "eslint-config-prettier",
    ],
    cwd,
    true,
  );

  // write flat-config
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
  console.log("\n• Setting up Husky + lint-staged...");
  if (!gitEnabled) {
    console.warn("Git is disabled — Husky and lint-staged are skipped.");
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
  console.log("\n• Setting up Commitlint...");
  if (!gitEnabled) {
    console.warn("Git is disabled — Commitlint is skipped.");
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
  console.log("\n• Installing Jest + ts-jest...");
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
