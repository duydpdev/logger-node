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

## [2026-03-18] - Đọc `commitlint.config.*` trước khi commit; gom commits hợp lý

- **Mistake:** Subagents hardcode conventional commits format (`test: ...`, `refactor: ...`) thay vì đọc config của project. Đồng thời tạo quá nhiều commits nhỏ cho từng step thay vì gom thành commits có ý nghĩa.
- **New Rule:**
  1. Trước khi commit lần đầu, đọc `commitlint.config.*` để biết `headerPattern` — đừng giả định format. Project này dùng `[type] subject`, project khác có thể khác.
  2. Gom các step/task liên quan thành **1 commit per logical change** khi hoàn thành phase, không phải 1 commit mỗi bước nhỏ. Git history phải readable.

---

## [2026-03-18] - Husky v9: kiểm tra `.husky/_` directory; commit cần `CI_WORKER_REPOSITORY_TOKEN`

- **Mistake:** Subagents commit mà không đảm bảo husky hooks active. Husky v9 dùng `core.hooksPath=.husky/_` — nếu `.husky/_` chưa tồn tại thì hooks không chạy dù `.husky/pre-commit` có sẵn.
- **New Rule:**
  1. Đầu session, kiểm tra `.husky/_` tồn tại: `ls .husky/_`. Nếu không có, chạy `node node_modules/.bin/husky` để tạo.
  2. Mọi `git commit` phải chạy với `CI_WORKER_REPOSITORY_TOKEN="" git commit ...` vì pre-commit hook dùng `yarn lint-staged` — yarn yêu cầu env var này (khai báo trong `.yarnrc.yml`). Nếu không set, hook fail ngay khi yarn khởi động.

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
