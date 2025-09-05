# `new-ts-app`

CLI utility for generating a minimal TypeScript-ESM project with optional tooling.
The project focuses on **template-based app creation**, quick start, and configuring essential development tools.

---

## 📂 Project Structure

```
new-ts-app/
  ├─ src/
  │   ├─ new-ts-app.ts        # main CLI
  │   ├─ utils.ts             # utilities (fs, exec, prompts, pkg.json, etc.)
  │   └─ templates/           # configuration and project file templates
  │       ├─ base/
  │       │   ├─ tsconfig.json.tpl
  │       │   └─ index.ts.tpl
  │       ├─ prettier/
  │       │   ├─ .prettierrc.json.tpl
  │       │   └─ .prettierignore.tpl
  │       ├─ eslint/
  │       │   ├─ .eslintrc.cjs.tpl
  │       │   └─ .eslintignore.tpl
  │       ├─ husky/
  │       │   ├─ husky.pre-commit.tpl
  │       │   ├─ husky.commit-msg.tpl
  │       │   ├─ .lintstagedrc.json.tpl
  │       │   └─ commitlint.config.cjs.tpl
  │       ├─ jest/
  │       │   ├─ jest.config.ts.tpl
  │       │   ├─ sum.ts.tpl
  │       │   └─ sum.test.ts.tpl
  │       └─ git/
  │           └─ gitignore.tpl
  └─ package.json             # generator metadata
```

---

## ⚙️ Features

- Create a project from scratch:
  - `tsconfig.json`, `src/index.ts`, `.gitignore`

- Optional features (**default = YES**):
  - **Prettier** (including import sorting via @trivago/prettier-plugin-sort-imports)
  - **ESLint** (+ React + a11y)
  - **Husky + lint-staged**
  - **Commitlint** (conventional commits)
  - **Jest** (+ ts-jest and an example `sum.ts` with a test)

- Git repository initialization (enabled by default)
- Automatic package name validation
- Supports `npm | pnpm | yarn`
- Asynchronous dependency installation
- Interactive prompts or CLI flags

---

## 🚀 Installation

```bash
# locally (via tsx)
npx tsx src/new-ts-app.ts my-app

# or install globally (after build)
npm install -g .
new-ts-app my-app
```

---

## 📖 Usage

### Create a new project

```bash
new-ts-app my-app
```

CLI:

- ask for the project name (if not provided),
- ask for a package manager,
- offer to enable/disable features (if --ask is set).

### Flags

- `--pm <npm|pnpm|yarn>` — choose the package manager (default npm)
- `--git / --no-git` — enable or disable git initialization
- `--no-prettier` — without Prettier
- `--no-eslint` — without ESLint
- `--no-husky` — without Husky and lint-staged
- `--no-commitlint` — without Commitlint
- `--no-jest` — without Jest
- `--ask` — ask interactive questions (otherwise defaults are used)

### Example

```bash
new-ts-app my-lib --pm pnpm --no-jest
```

---

## 🛠️ Generated scripts (package.json)

- `dev` — run via `tsx src/index.ts`
- `build` — compile to `dist/`
- `start` — run the built JS
- `format` — format with Prettier (if enabled)
- `lint` — ESLint check (if enabled)
- `test` — run Jest (if enabled)
- `prepare` — Husky (if enabled)

---

## 📂 Templates

All templates are located in `src/templates/` and organized by folders:

- `base/` — basic files (`tsconfig.json`, `index.ts`)
- `prettier/` — Prettier configs
- `eslint/` — ESLint configs
- `husky/` — Husky hooks, lint-staged, Commitlint
- `jest/` — Jest + code/test examples
- `git/` — `.gitignore` and other git-related files

---

## 📌 Git Commit

On first initialization, a commit of the form is created:

```
chore(my-app): init on 2025-08-22
```

where `my-app` is the package name, and the date is inserted automatically.

---

## 🔮 Ideas for extension

- `--template react` preset (auto-install React, ReactDOM, Vite)
- Vitest support as a Jest alternative
- CI workflow for GitHub Actions
- Auto-lint staged files on commits
- Configs for a monorepo

---

## 👩‍💻 For LLM

This is a **template project generator**.

- Main entry point: `src/new-ts-app.ts`.
- Helper functions (fs, prompts, exec): `src/utils.ts`.
- Templates are organized into folders under `src/templates/`:
  - `base/` — basic project files
  - `prettier/` — Prettier settings
  - `eslint/` — ESLint settings
  - `husky/` — Husky hooks, lint-staged, Commitlint
  - `jest/` — Jest and test examples (`sum.ts`, `sum.test.ts`)
  - `git/` — `.gitignore` and other git-files

- The generator supports choosing a package manager (`npm | pnpm | yarn`), automatic dependency installation, and tooling setup.
- All extra features are enabled by default but can be disabled via CLI flags (`--no-*`) or confirmed/declined interactively (`--ask`).
- After generation, the project is ready to go: `dev`, `build`, `start`, `format`, `lint`, `test`.
