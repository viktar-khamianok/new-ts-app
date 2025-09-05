// eslint.config.js — flat config for ESLint v9+
import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import jsxA11y from "eslint-plugin-jsx-a11y";
import react from "eslint-plugin-react";
import tseslint from "typescript-eslint";

/** @type {import('eslint').Linter.FlatConfig[]} */
export default [
  // Ignore instead of .eslintignore
  { ignores: ["dist/**", "node_modules/**", "coverage/**"] },

  // Base JS rules
  js.configs.recommended,

  // TypeScript (non–type-aware, so a project is not required)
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

  // Compatibility with Prettier (disables conflicting rules)
  prettier,
];
