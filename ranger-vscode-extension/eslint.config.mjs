import tsParser from "@typescript-eslint/parser";
import tsPlugin from "@typescript-eslint/eslint-plugin";

export default [
  { ignores: ["**/out/**", "**/node_modules/**"] },
  {
    files: ["client/src/**/*.ts", "server/src/**/*.ts"],
    languageOptions: { parser: tsParser, ecmaVersion: 2022, sourceType: "module" },
    plugins: { "@typescript-eslint": tsPlugin },
    rules: {},
  },
];
