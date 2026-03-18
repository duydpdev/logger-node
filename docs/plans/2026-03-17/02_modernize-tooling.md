# Plan: Modernize @duydpdev/logger

## Context

Logger lib đang dùng tooling cũ (Yarn 1, TypeScript 4, Jest 26, ESLint 8, không có CI/CD). Mục tiêu align với stack của `@duydpdev/style-generator`: Yarn 4 Berry, TypeScript 5, Vite build, Vitest, ESLint flat config, semantic-release, GitHub Actions CI/CD.

---

## Phase 1: Package.json + Yarn 4 Bootstrap

**File:** `package.json` — full replacement

Key changes:

- `name`: `@duydpdev/logger`
- `type`: `"module"`
- `main`/`module`/`types`/`exports`: dual ESM + CJS pointing to `dist/`
- Scripts: `build` (tsc + vite), `test`/`test:coverage`/`test:watch` (vitest), `lint`/`lint:fix`, `prettier`/`prettier:fix`, `release`, `prepare` (husky)
- Keep in `dependencies`: `axios`, `dayjs`, `rxjs`
- Remove from `dependencies`: `express` (không dùng trong source)
- Add `peerDependencies`: `reflect-metadata >=0.1.13`
- `packageManager`: `yarn@4.10.3`

**Add devDeps (explicit):**

- `typescript` ^5.9.3
- `vite` ^7.3.1
- `vite-plugin-dts` ^4.5.4
- `vitest` ^4.0.18
- `@vitest/coverage-v8` ^4.0.18
- `eslint` ^10.0.2
- `@eslint/js` ^10.0.1
- `typescript-eslint` ^8.56.1
- `@typescript-eslint/parser` ^8.56.1
- `eslint-plugin-import-x` ^4.16.1
- `eslint-plugin-prettier` ^5.5.5
- `eslint-config-prettier` ^10.1.8
- `globals` ^17.4.0
- `prettier` ^3.8.1
- `husky` ^9.1.7
- `lint-staged` ^16.3.2
- `commitlint` ^20.4.3
- `@commitlint/types` ^20.4.3
- `semantic-release` ^25.0.3
- `@semantic-release/changelog` ^6.0.3
- `@semantic-release/git` ^10.0.1
- `@semantic-release/github`
- `@semantic-release/npm`
- `@types/node` ^20.0.0

**Keep devDeps:** `rxjs-marbles ^7.0.1` (no spec files yet, but keep for when tests are written)

**Remove devDeps (explicit):** `@deboxsoft/cpx`, `@types/express`, `@types/jest`, `@types/node ^14`, `@typescript-eslint/eslint-plugin` (bundled in `typescript-eslint`), `eslint ^8`, `eslint-config-prettier ^8`, `eslint-plugin-import`, `eslint-plugin-jest`, `eslint-plugin-nestjs`, `eslint-plugin-prettier ^4`, `husky ^4`, `jest`, `jest-junit`, `lint-staged ^13`, `npm-run-all`, `prettier ^2`, `pretty-quick`, `rimraf`, `ts-jest`, `ts-node`

**Scripts (full list):**

```json
"build": "tsc --noEmit && vite build",
"test": "vitest run",
"test:watch": "vitest",
"test:coverage": "vitest run --coverage",
"lint": "eslint .",
"lint:fix": "eslint . --fix",
"prettier": "prettier .",
"prettier:fix": "prettier --write .",
"release": "semantic-release",
"prepare": "husky"
```

> `prettier` and `prettier:fix` are required by `lint-staged.config.js`.

**File:** `.yarnrc.yml` — new (copy verbatim từ style-generator, scope `duydpdev` giống nhau)

**Action:** Run `corepack enable && yarn set version 4.10.3` → xóa `yarn.lock` cũ → `yarn install`

---

## Phase 2: TypeScript Config

**File:** `tsconfig.json` — replace

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022"],
    "strict": true,
    "noImplicitAny": false,
    "noUnusedLocals": false,
    "noUnusedParameters": false,
    "noFallthroughCasesInSwitch": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "emitDecoratorMetadata": true,
    "experimentalDecorators": true,
    "useDefineForClassFields": false
  },
  "include": ["lib"],
  "exclude": ["node_modules", "**/*.spec.ts", "dist"]
}
```

Critical: `useDefineForClassFields: false` bắt buộc để decorator NestJS hoạt động khi `target >= ES2022`.
`noEmit: true` vì Vite xử lý emit; `tsc` chỉ dùng để typecheck.

**Delete:** `tsconfig.spec.json`

---

## Phase 3: Vite Build

**File:** `vite.config.ts` — new

```typescript
import path from "node:path";
import { defineConfig } from "vite";
import dts from "vite-plugin-dts";

export default defineConfig({
  plugins: [dts({ insertTypesEntry: true, tsconfigPath: "./tsconfig.json", rollupTypes: true })],
  build: {
    lib: {
      entry: path.resolve(__dirname, "./lib/index.ts"),
      formats: ["es", "cjs"],
      fileName: "index",
    },
    sourcemap: true,
    copyPublicDir: false,
    rollupOptions: {
      external: ["axios", "dayjs", "rxjs", "path", "node:path", "reflect-metadata"],
      output: { preserveModules: false },
    },
  },
});
```

---

## Phase 4: Vitest

**File:** `vitest.config.ts` — new

- `include: ["lib/**/*.spec.ts"]` — giữ naming convention `.spec.ts`
- `setupFiles: ["./lib/setup-vitest.ts"]`
- Coverage thresholds: 80% (giữ nguyên như Jest config cũ)

**File:** `lib/setup-vitest.ts` — new (thay thế `lib/setup-jest.ts`)

```typescript
import { vi } from "vitest";
console.info = vi.fn();
console.error = vi.fn();
console.warn = vi.fn();
console.log = vi.fn();
console.debug = vi.fn();
console.trace = vi.fn();
```

**Delete:** `jest.config.js`, `lib/setup-jest.ts`

---

## Phase 5: ESLint Flat Config

**File:** `eslint.config.js` — new (flat config ESLint 10)

- Target `lib/**/*.ts`
- Dùng `pluginTs.configs.recommended` (NOT `strictTypeChecked`/`stylisticTypeChecked` — logger source uses `any` extensively)
- `@typescript-eslint/no-explicit-any: "off"` — giữ behavior hiện tại
- Import order: use `eslint-plugin-import-x` (not legacy `eslint-plugin-import`). Config uses `pluginImportX.flatConfigs.recommended` + `pluginImportX.flatConfigs.typescript`
- Globals: `node`

**Delete:** `.eslintrc.js`

---

## Phase 6: Prettier

**File:** `.prettierrc` — update

Giữ style hiện tại của logger (không đổi để tránh diff lớn):

```json
{
  "printWidth": 140,
  "singleQuote": false,
  "trailingComma": "all",
  "semi": true,
  "endOfLine": "lf",
  "arrowParens": "always"
}
```

Upgrade Prettier từ 2.x → 3.x (backward compatible với config này).

---

## Phase 7: Husky 9 + lint-staged

**Directory:** `.husky/` — new

`.husky/pre-commit`:

```sh
yarn lint-staged
yarn tsc --noEmit
```

> **Note:** `yarn test` is intentionally omitted from pre-commit because no spec files exist yet. Add after tests are written.

`.husky/commit-msg`:

```sh
yarn commitlint --edit $1
```

**File:** `lint-staged.config.js` — replace với ESM export:

```js
export default {
  "*.{ts,tsx}": "yarn lint:fix",
  "*.{json,md,yml,yaml}": "yarn prettier:fix",
};
```

---

## Phase 8: Commitlint + Release

**File:** `commitlint.config.ts` — copy verbatim từ style-generator

- Format: `[type] subject`
- Types: feat, fix, perf, chore, docs, style, refactor, test, ci, build, revert, release, temp, conf, wip

**File:** `release.config.cjs` — copy verbatim từ style-generator

- Branches: `main` (stable), `develop` (prerelease `DEV`)
- Release rules: `feat` → minor, `fix/perf/style/refactor` → patch
- Plugins: commit-analyzer, notes-generator, changelog, npm (publish: false), git, github

**File:** `changelog-template.hbs` — copy verbatim từ style-generator

> **Note:** Điền GitHub repo URL thực tế vào `package.json` (`repository.url`) trước khi chạy release.

---

## Phase 9: GitHub Actions CI/CD

Tạo `.github/workflows/`:

| File             | Nguồn           | Thay đổi                                                                  |
| ---------------- | --------------- | ------------------------------------------------------------------------- |
| `ci.yml`         | style-generator | `build:all` → `build`                                                     |
| `release.yml`    | style-generator | `build:all` → `build`                                                     |
| `deploy.yml`     | style-generator | `build:all` → `build` (verify file exists in style-generator before copy) |
| `back-merge.yml` | style-generator | copy verbatim (verify file exists in style-generator before copy)         |

CI pipeline: lint → typecheck (`tsc --noEmit`) → build → test

---

## Phase 10: Source Code Fixes

1. **`lib/index.ts` line 11** — xóa export `ibm-cos` (file không tồn tại → build fail)

2. **`lib/common-logger.service.ts`** — đổi import:

   ```diff
   - import * as path from "path";
   + import path from "node:path";
   ```

3. **`lib/utils/helper-functions.ts`** — fix strict TypeScript: tham số nhận `process.env.LOG_LEVEL` có type `string | undefined`, cần update signature:

   ```diff
   - getLogLevel(logLevel: string, level: string)
   + getLogLevel(logLevel: string | undefined, level: string)
   ```

4. Sau khi apply, chạy `yarn tsc --noEmit` để phát hiện thêm strict errors nếu có.

---

## Phase 11: Cleanup

- Update `.gitignore`: thêm `.husky/_/`, `.yarn/cache`, `coverage/`

---

## Verification

```bash
yarn tsc --noEmit       # Typecheck pass
yarn build              # dist/ có index.js + index.cjs + index.d.ts
yarn test               # Tất cả spec files pass, coverage >= 80%
yarn lint               # Zero warnings/errors
yarn prettier --check . # Zero formatting issues
```

---

## Files Summary

| File                               | Action                               |
| ---------------------------------- | ------------------------------------ |
| `package.json`                     | Rewrite                              |
| `.yarnrc.yml`                      | New (copy từ style-generator)        |
| `tsconfig.json`                    | Replace                              |
| `tsconfig.spec.json`               | Delete                               |
| `vite.config.ts`                   | New                                  |
| `vitest.config.ts`                 | New                                  |
| `jest.config.js`                   | Delete                               |
| `eslint.config.js`                 | New                                  |
| `.eslintrc.js`                     | Delete                               |
| `.prettierrc`                      | Update (Prettier 3)                  |
| `commitlint.config.ts`             | New (copy từ style-generator)        |
| `release.config.cjs`               | New (copy từ style-generator)        |
| `changelog-template.hbs`           | New (copy từ style-generator)        |
| `lint-staged.config.js`            | Replace                              |
| `.husky/pre-commit`                | New                                  |
| `.husky/commit-msg`                | New                                  |
| `.github/workflows/ci.yml`         | New                                  |
| `.github/workflows/release.yml`    | New                                  |
| `.github/workflows/deploy.yml`     | New                                  |
| `.github/workflows/back-merge.yml` | New                                  |
| `lib/index.ts`                     | Remove IBM COS export (line 11)      |
| `lib/setup-jest.ts`                | Delete                               |
| `lib/setup-vitest.ts`              | New                                  |
| `lib/common-logger.service.ts`     | Minor: `node:path` import            |
| `lib/utils/helper-functions.ts`    | Fix: `string \| undefined` signature |
