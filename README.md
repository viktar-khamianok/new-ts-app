# `new-ts-app`

CLI-утилита для генерации минимального TypeScript-ESM проекта с опциональными инструментами.
Проект ориентирован на **шаблонное создание приложений**, быстрый старт и настройку базовых инструментов разработки.

---

## 📂 Структура проекта

```
new-ts-app/
  ├─ src/
  │   ├─ new-ts-app.ts        # основной CLI
  │   ├─ utils.ts             # утилиты (fs, exec, prompts, pkg.json и пр.)
  │   └─ templates/           # шаблоны конфигураций и файлов проекта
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
  └─ package.json             # метаинформация генератора
```

---

## ⚙️ Возможности

- Создание проекта с нуля:
  - `tsconfig.json`, `src/index.ts`, `.gitignore`

- Опциональные фичи (**default = YES**):
  - **Prettier** (включая сортировку импортов через @trivago/prettier-plugin-sort-imports)
  - **ESLint** (+ React + a11y)
  - **Husky + lint-staged**
  - **Commitlint** (conventional commits)
  - **Jest** (+ ts-jest и пример `sum.ts` с тестом)

- Инициализация git-репозитория (по умолчанию включена)
- Автоматическая валидация имени пакета
- Поддержка `npm | pnpm | yarn`
- Асинхронная установка зависимостей
- Интерактивные вопросы или CLI-флаги

---

## 🚀 Установка

```bash
# локально (через tsx)
npx tsx src/new-ts-app.ts my-app

# или установить глобально (после сборки)
npm install -g .
new-ts-app my-app
```

---

## 📖 Использование

### Создание нового проекта

```bash
new-ts-app my-app
```

CLI:

- спросит имя проекта (если не передано),
- уточнит пакетный менеджер,
- предложит включить/отключить фичи (если указан `--ask`).

### Флаги

- `--pm <npm|pnpm|yarn>` — выбрать пакетный менеджер (по умолчанию npm)
- `--git / --no-git` — включить или отключить инициализацию git
- `--no-prettier` — без Prettier
- `--no-eslint` — без ESLint
- `--no-husky` — без Husky и lint-staged
- `--no-commitlint` — без Commitlint
- `--no-jest` — без Jest
- `--ask` — задавать интерактивные вопросы (иначе берутся дефолты)

### Пример

```bash
new-ts-app my-lib --pm pnpm --no-jest
```

---

## 🛠️ Сгенерированные скрипты (`package.json`)

- `dev` — запуск через `tsx src/index.ts`
- `build` — компиляция в `dist/`
- `start` — запуск собранного JS
- `format` — форматирование Prettier (если выбрано)
- `lint` — проверка ESLint (если выбрано)
- `test` — запуск Jest (если выбрано)
- `prepare` — Husky (если выбрано)

---

## 📂 Шаблоны

Все шаблоны лежат в `src/templates/` и разложены по папкам:

- `base/` — базовые файлы (`tsconfig.json`, `index.ts`)
- `prettier/` — конфиги Prettier
- `eslint/` — конфиги ESLint
- `husky/` — хуки Husky, lint-staged, Commitlint
- `jest/` — Jest + примеры кода/тестов
- `git/` — `.gitignore` и прочие git-связанные файлы

---

## 📌 Git Commit

При первой инициализации создаётся коммит вида:

```
chore(my-app): init on 2025-08-22
```

где `my-app` — имя пакета, а дата подставляется автоматически.

---

## 🔮 Идеи для расширения

- Шаблон `--template react` (автоустановка React, ReactDOM, Vite)
- Поддержка Vitest как альтернативы Jest
- CI-workflow для GitHub Actions
- Авто-линт staged файлов при коммитах
- Конфиги для Monorepo

---

## 👩‍💻 Для LLM

Это **генератор шаблонного проекта**.

- Основная точка входа: `src/new-ts-app.ts`.
- Вспомогательные функции (работа с fs, prompts, exec): `src/utils.ts`.
- Шаблоны разложены по папкам внутри `src/templates/`:
  - `base/` — базовые файлы проекта
  - `prettier/` — настройки Prettier
  - `eslint/` — настройки ESLint
  - `husky/` — хуки Husky, lint-staged, Commitlint
  - `jest/` — Jest и пример тестов (`sum.ts`, `sum.test.ts`)
  - `git/` — `.gitignore` и другие git-файлы

- Генератор поддерживает выбор пакетного менеджера (`npm | pnpm | yarn`), автоматическую установку зависимостей и настройку инструментов.
- Все дополнительные фичи включены по умолчанию, но могут быть отключены CLI-флагами (`--no-*`) или подтверждены/отклонены интерактивно (`--ask`).
- После генерации проект готов к работе: `dev`, `build`, `start`, `format`, `lint`, `test`.
