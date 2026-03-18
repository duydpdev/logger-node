import pluginJs from "@eslint/js";
import tsParser from "@typescript-eslint/parser";
import pluginImportX from "eslint-plugin-import-x";
import pluginPrettierRecommended from "eslint-plugin-prettier/recommended";
import globals from "globals";
import pluginTs from "typescript-eslint";

export default pluginTs.config(
  pluginJs.configs.recommended,
  pluginPrettierRecommended,
  pluginImportX.flatConfigs.recommended,

  {
    files: ["lib/**/*.ts"],
  },

  {
    extends: [...pluginTs.configs.recommended],

    languageOptions: {
      globals: globals.node,
      parser: tsParser,
      parserOptions: {
        project: ["./tsconfig.json", "./tsconfig.spec.json"],
        tsconfigRootDir: import.meta.dirname,
        sourceType: "module",
      },
    },

    rules: {
      "@typescript-eslint/no-explicit-any": "off",
      // Disable the &&-as-statement pattern used extensively in this codebase
      "@typescript-eslint/no-unused-expressions": "off",
      // Disable resolver-dependent import-x rules (resolver not configured for this project)
      "import-x/no-unresolved": "off",
      "import-x/namespace": "off",
      "import-x/default": "off",
      "import-x/no-duplicates": "off",
      "import-x/no-named-as-default": "off",
      "import-x/no-named-as-default-member": "off",
      "import-x/export": "off",
      "import-x/order": [
        "error",
        {
          groups: ["builtin", "external", "internal", "parent", "sibling", "index"],
          "newlines-between": "always",
        },
      ],
    },
  },

  {
    ignores: ["node_modules/*", "**/*.config.*", "dist/*", "*.cjs", ".yarn/*", "coverage/*", "docs/*"],
  },
);
