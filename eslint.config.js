// eslint.config.js — flat config для ESLint v9+

import js from "@eslint/js";
import tseslint from "typescript-eslint";
import react from "eslint-plugin-react";
import jsxA11y from "eslint-plugin-jsx-a11y";
import prettier from "eslint-config-prettier";

/** @type {import('eslint').Linter.FlatConfig[]} */
export default [
  // Игнор вместо .eslintignore
  { ignores: ["dist/**", "node_modules/**", "coverage/**"] },

  // Базовые правила JS
  js.configs.recommended,

  // TypeScript (без type-aware, чтобы не требовать project)
  ...tseslint.configs.recommended,

  // React + a11y
  {
    files: ["**/*.{ts,tsx,js,jsx}"],
    plugins: {
      react,
      "jsx-a11y": jsxA11y,
    },
    settings: { react: { version: "detect" } },
    rules: {
      "react/react-in-jsx-scope": "off",
    },
  },

  // Совместимость с Prettier (выключает конфликтующие правила)
  prettier,
];
