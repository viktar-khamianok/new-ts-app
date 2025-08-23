import type { JestConfigWithTsJest } from "ts-jest";

const config: JestConfigWithTsJest = {
  testEnvironment: "node",
  preset: "ts-jest",
  transform: { "^.+\\.(ts|tsx)$": ["ts-jest", { useESM: true }] },
  moduleFileExtensions: ["ts", "tsx", "js", "jsx", "json"],
};
export default config;
