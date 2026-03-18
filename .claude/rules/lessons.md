---
trigger: always_on
---

# Lessons Learned

> **Self-Improvement Loop:** This file tracks mistakes, user corrections, and important project-specific patterns. **Review this file at the start of every session.**

Whenever the user corrects you on a mistake:

1. Identify the pattern or root cause.
2. Add a new entry here with the date, description, and the new rule to follow.

---

## Example Entry

### [2026-03-01] - Avoid Hardcoding API Keys

- **Mistake:** Hardcoded development API key in a test file.
- **New Rule:** ALWAYS use `process.env.TEST_API_KEY` for any test environments. Never commit literal tokens.

---

_(Add new lessons below this line)_

---

## [2026-03-18] - Commit format phải là `[type] subject`, không phải `type: subject`

- **Mistake:** Subagents commit theo conventional commits format (`test: ...`, `refactor: ...`) thay vì format của project.
- **New Rule:** Commit message PHẢI dùng format `[type] subject` — ví dụ `[test] add masking tests`, `[refactor] rewrite CommonLoggerService`. Xem `commitlint.config.ts` để biết các type hợp lệ: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `revert`, `ci`, `perf`, `build`, `temp`, `conf`, `wip`.

---

## [2026-03-18] - Chạy `yarn install` để activate husky hooks trước khi commit

- **Mistake:** Subagents commit mà không đảm bảo husky đã được install. `.git/hooks/` chỉ có `.sample` files — husky chưa được init nên `pre-commit` (lint-staged, tsc) và `commit-msg` (commitlint) không bao giờ chạy.
- **New Rule:** Trước khi commit lần đầu trong một session mới, kiểm tra `.git/hooks/pre-commit` có tồn tại không. Nếu không có (chỉ có `.sample`), chạy `yarn install` để `prepare` script kích hoạt husky. Sau đó mọi commit sẽ tự động qua lint-staged + tsc + commitlint.

---

## [2026-03-17] - Luôn tạo task.md khi tạo plan mới, dùng cấu trúc thư mục theo ngày

Context: Tạo plan tại `docs/superpowers/plans/2026-03-17-name.md` — sai cả cấu trúc lẫn thiếu task.md. Bị user correct.

Rule: Khi tạo plan mới, luôn dùng cấu trúc `docs/plans/YYYY-MM-DD/NN-plan-name.md` và tạo `docs/plans/YYYY-MM-DD/task.md` trong cùng thư mục. `docs/` bị gitignore global — user tự sync, không cần commit.

---

## [2026-03-17] - Kiểm tra `.claude/CLAUDE.md` trước khi tạo root `CLAUDE.md`

Context: Khi `/init` chạy, root `CLAUDE.md` không tồn tại nên tạo file mới. Không kiểm tra `.claude/CLAUDE.md` đã có sẵn — kết quả là tạo duplicate thay vì update file đúng.

Rule: Trước khi tạo hoặc sửa bất kỳ `CLAUDE.md` nào, kiểm tra cả hai nơi:
1. `.claude/CLAUDE.md` — file project instructions chính được Claude Code load
2. `CLAUDE.md` (root) — vị trí thay thế

Nếu `.claude/CLAUDE.md` đã tồn tại → update nó. Không tạo file mới ở root.

---

## [2026-03-17] - After executing a plan, tick checkboxes in the plan file itself

Context: After executing `01-claude-config`, the plan file checkboxes were never updated (`- [ ]` remained). When writing `task.md`, the correct status could not be derived because the plan file was stale.

Rule: After completing each step during plan execution, update the checkbox in the plan file from `- [ ]` to `- [x]`. The plan file is the source of truth for completion status — `task.md` mirrors it, not the other way around.
