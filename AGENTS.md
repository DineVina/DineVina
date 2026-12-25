# DineVina Agent Guidelines

Tài liệu này dành cho contributor/agent tiếp tục phát triển repo. Mục tiêu là giữ thay đổi nhỏ, kiểm thử được và không làm vỡ tích hợp F3/F5/F7.

## Nghiên cứu giải pháp kỹ thuật

- Khi gặp vấn đề hoặc use case kỹ thuật lạ, trước khi quyết định tự xây dựng giải pháp từ đầu, hãy tìm trên GitHub các issue, discussion, repository hoặc implementation liên quan; ưu tiên nguồn chính thức của công nghệ đang dùng.
- Đánh giá mức độ phù hợp với phiên bản và kiến trúc của repo, tính bảo trì, bảo mật và license trước khi áp dụng hoặc thêm dependency. Kiểm chứng giải pháp trong ngữ cảnh dự án, không sao chép máy móc.
- Nếu không tìm được giải pháp phù hợp hoặc không truy cập được GitHub, tiếp tục với phương án phù hợp nhất và ghi ngắn gọn lý do khi bàn giao hoặc trong PR.

## Branch và commit

- Base branch chính cho PA4 là `dev`.
- Agent tạo pull request vào `dev` và bàn giao cho thành viên xem xét.
- Chỉ con người thực hiện merge pull request; agent không được merge hoặc bật auto-merge.
- Branch docs/research theo mẫu: `research/PA4_<Ten>`.
- Branch implementation theo mẫu: `feat/PA4_F<n>_<Ten>`.
- Commit nhỏ theo phạm vi: model/migration, API, seed, backend test, frontend UI, E2E test.
- Không commit file untracked cá nhân hoặc artifact không liên quan.
- Không commit secret, `.env`, credential, database local, test output, `node_modules`, `dist`, `playwright-report`, `test-results`.
- Không đưa attribution của AI/agent/bot vào author, co-author, commit message hoặc PR body.
- Không rewrite/force-push branch đã public nếu chưa có xác nhận rõ ràng của owner.

## Tài liệu khi hoàn thành code

- Trước khi mở PR, agent phải cập nhật hoặc bổ sung tài liệu phù hợp và đưa tài liệu đó vào cùng PR với code. Với thay đổi nhỏ, cập nhật tài liệu liên quan hiện có (ví dụ README, hướng dẫn sử dụng hoặc vận hành); nếu chưa có tài liệu phù hợp, tạo một ghi chú ngắn trong `docs/`. Ghi rõ hành vi thay đổi và cách sử dụng hoặc kiểm tra khi cần.
- Với feature tương đối lớn hoặc thay đổi có quyết định kiến trúc đáng kể, tạo ADR trong `docs/adr/` hoặc cập nhật ADR liên quan nếu quyết định hiện có được bổ sung. Ví dụ: thay đổi kiến trúc, data model, API contract, tích hợp hoặc luồng nghiệp vụ ảnh hưởng nhiều thành phần. ADR cần nêu bối cảnh, quyết định, các phương án chính và hệ quả; nếu thay thế một quyết định đã được chấp nhận, tạo ADR mới và liên kết hai ADR để giữ lịch sử.
- Trong PR body, liên kết tài liệu hoặc ADR đã thêm/sửa để reviewer kiểm tra cùng code. Sau khi hoàn tất tài liệu và các bước kiểm tra phù hợp, mở PR vào `dev` để con người review; không merge hoặc bật auto-merge.

## Environment & Infisical

- Repo liên kết Infisical Cloud (`https://app.infisical.com`, org `DineVina`, environments `dev` và `prod`) qua `.infisical.yaml`.
- Skill đa agent: `.agents/skills/infisical-env-sync/SKILL.md`; tài liệu chi tiết: `deployment/infisical-env-sync.md`.
- Bind profile riêng cho repo (không ghi đè profile mặc định khác): `infisical profile bind dinevina`.
- Pull/validate/push `.env`: `./scripts/sync-env.sh` (`-e <dev|prod>`, `--check`, `--push`).
- Hoặc inject trực tiếp không ghi file `.env`: `infisical run --env=dev -- <command>`.
- Tuyệt đối không in giá trị secret ra terminal/chat/log, không commit `.env`, `.env.bak`, và hỏi xác nhận trước khi `--push`.

## Ranh giới tài liệu: GitHub và Hugging Face

- **GitHub `docs/`** là nguồn duy nhất cho engineering docs: `docs/adr/`, `docs/test-cases/`, `docs/*.md`. Thêm file Markdown mới bằng `git add` bình thường và cập nhật mục lục [docs/README.md](docs/README.md). Spec Kit nằm ở `src/specs/`.
- **Hugging Face** (dataset công khai https://huggingface.co/datasets/DineVina/DineVina-artifacts) là nguồn duy nhất cho course/media artifacts: `docs/PAs/`, `docs/weekly-reports/`, `docs/meeting-minutes/`, `docs/ai-usage/`, `docs/git-commit-log/`, cùng PDF, ZIP, ảnh và video. Bản local của các thư mục này được gitignore.
- Không đưa cùng một file lên cả hai nơi, không thêm workflow tự đồng bộ. Giữ nguyên đường dẫn `docs/PAs/...` trên Hugging Face vì `src/specs/**` đang link tới.
- Để upload, cần quyền ghi trong organization DineVina và Hugging Face CLI đã đăng nhập bằng token cá nhân; không chia sẻ token. Sau khi kiểm tra nội dung được phép công khai, chạy `bash scripts/upload-docs-hf.sh`.
- Script chỉ upload 5 thư mục course artifacts ở trên, bỏ qua `docs/ans/`, `docs/specs/`, `node_modules` và một số tên file nhạy cảm. Tên thư mục local phải khớp với dataset, nếu không sẽ tạo bản trùng. Script không xóa file trên Hub khi file local bị xóa.
- Không rewrite lịch sử Git.

## Backend

Backend nằm trong `backend/app`, dùng FastAPI + SQLAlchemy. Migration PostgreSQL thủ công nằm trong `backend/migrations`.

Database tự quản lý trên GCP, trạng thái triển khai và lệnh SSH: [deployment/gcp-database.md](deployment/gcp-database.md). Quyết định kiến trúc: [ADR 0001](deployment/adr/0001-gcp-self-hosted-database.md). Backend EC2 đã dùng PostgreSQL GCP; Auth và Storage Supabase chưa chuyển.

Chạy lint:

```bash
PYTHONPATH=backend .venv/bin/ruff check backend/app backend/tests
```

Chạy test:

```bash
PYTHONPATH=backend .venv/bin/pytest backend/tests -q
```

Chạy server local:

```bash
PYTHONPATH=backend .venv/bin/uvicorn app.main:app --reload --port 8000
```

### F7 backend contract

Các endpoint partner yêu cầu actor headers tương thích F5:

```text
X-User-Id: partner-demo
X-User-Role: partner_staff
X-Partner-Venues: v-hcmc-001,v-hcmc-002
```

Endpoint chính:

- `GET/PUT /api/partner/venues/{venue_id}/availability-settings`
- `GET/POST /api/partner/venues/{venue_id}/blocked-slots`
- `DELETE /api/partner/venues/{venue_id}/blocked-slots/{blocked_slot_id}`
- `GET /api/venues/{venue_id}/availability?date=YYYY-MM-DD&party_size=N`
- `GET /api/partner/venues/{venue_id}/dashboard`

Khi thay schema:

1. cập nhật SQLAlchemy model;
2. thêm/cập nhật migration SQL idempotent trong `backend/migrations`;
3. cập nhật fixture/seed nếu cần;
4. bổ sung regression test trước khi merge.

## Frontend (Monorepo Workspaces)

Frontend được tách theo role thành monorepo workspaces dưới `apps/` và `packages/shared`, dùng React + TypeScript + Vite:

- `apps/web`: Customer SPA (port `5173`, domain `dinevina.duckdns.org`)
- `apps/partner`: Partner Portal F5 + F7 (port `5174`, domain `dinevina-partner.duckdns.org`)
- `apps/admin`: Admin Portal kiểm toán & hỗ trợ (port `5175`, domain `dinevina-admin.duckdns.org`)
- `packages/shared`: types, API clients (`@dinevina/shared`), components và CSS dùng chung

Mỗi app giữ `vercel.json` với `ignoreCommand` kiểm tra `. ../../packages/shared`; script `scripts/gcp/build-changed-apps.sh` dùng chính `ignoreCommand` này để chỉ build app có thay đổi khi deploy lên GCP Nginx (`deployment/gcp-frontend/nginx-sites.conf`).

### Package manager cho agent & contributor (ưu tiên `bun`, fallback `npm`)

- **Ưu tiên dùng `bun` (`bun`, `bunx`) nếu máy đã cài (`command -v bun >/dev/null 2>&1`), nếu không có mới fallback sang `npm` / `npx`.**
- Có thể dùng wrapper thống nhất từ root repo để tự chọn `bun` trước rồi fallback `npm`:

```bash
./scripts/frontend.sh install
./scripts/frontend.sh dev:web       # hoặc dev:partner, dev:admin
./scripts/frontend.sh build         # build cả 3 apps
./scripts/frontend.sh test:e2e
```

- **Giữ đồng bộ `package-lock.json` ở root cho CI và member dùng `npm`:**
  - Repo dùng `package-lock.json` ở root làm lockfile chung; `bun.lock` được gitignore ở local.
  - Nếu bạn thêm/xóa/cập nhật package bằng `bun add` hoặc `bun remove`, **bắt buộc** đồng bộ lại `package-lock.json` trước khi commit (nếu dùng `./scripts/frontend.sh add <pkg>` thì script tự chạy bước này):

```bash
./scripts/frontend.sh sync:lock
```

### Lệnh Frontend thường dùng

Build kiểm tra production (tất cả portals):

```bash
bun run build   # fallback: npm run build
```

Chạy dev server từng portal:

```bash
bun run dev:web      # http://127.0.0.1:5173
bun run dev:partner  # http://127.0.0.1:5174
bun run dev:admin    # http://127.0.0.1:5175
```

Vite proxy `/api` tới `http://127.0.0.1:8000`.

### Frontend Quality Hook (<= 20 KB & UI/UX/A11y)

- Repo cấu hình sẵn hook & rules đa agent dùng chung `scripts/hooks/run-hook.sh` → `scripts/hooks/check-frontend-file.mjs` (ưu tiên `bun`, fallback `node`):
  - **Devin CLI:** `.devin/hooks.v1.json`
  - **Antigravity:** `.agents/hooks.json`, `.agents/rules/frontend-standards.md`, `.agent/rules/frontend-standards.md`
  - **Claude Code:** `.claude/settings.json`, `CLAUDE.md`
  - **Cursor:** `.cursor/hooks.json`, `.cursor/rules/frontend-standards.mdc`
  - **Gemini CLI:** `.gemini/settings.json`, `GEMINI.md`
  - **Windsurf:** `.windsurf/hooks.json`, `.windsurf/rules/frontend-standards.md`
  - **GitHub Copilot & Universal Agent Skills:** `.github/copilot-instructions.md`, `.agents/skills/dinevina-frontend-standards/SKILL.md`
  - **Git `pre-commit` (mọi editor/agent):** `scripts/hooks/pre-commit.sh`
- Để kích hoạt Git `pre-commit` hook ở máy local (chạy 1 lần):

```bash
./scripts/hooks/install-git-hooks.sh
```

- Để cài bộ UI/UX/React skills (`ui-ux-pro-max`, `impeccable`, `frontend-patterns`, `web-design-guidelines`, `vercel-react-best-practices`) bằng `bunx` (fallback `npx`):

```bash
./scripts/install-skills.sh
```

- Quy tắc bắt buộc với file `.js`, `.jsx`, `.mjs`, `.cjs`, `.ts`, `.tsx`, `.html`:
  - **Dung lượng tối đa 20 KB** mỗi file (file cũ đang vượt 20 KB như `App.tsx` chỉ được sửa nếu làm giảm dung lượng dần về <= 20 KB; không được làm phình thêm).
  - Không dùng `dangerouslySetInnerHTML`, `eval()`, `new Function()`, `document.write()`, `@ts-ignore`, `@ts-nocheck`.
  - File `.html` phải có `<html lang="...">`, `<meta name="viewport" ...>`, và `<title>`.
  - File `.jsx`/`.tsx` phải đảm bảo accessibility cơ bản: `<img alt=...>`, không `tabIndex > 0`, không inline `outline: none/0`, không gắn `onClick` lên `<div>`/`<span>` mà thiếu `role`/`tabIndex`/keyboard handler.
- Chạy kiểm tra thủ công:

```bash
./scripts/frontend.sh check:files
```

## Playwright E2E

Playwright đã được cấu hình ở root:

- Config: `playwright.config.ts` (boot FastAPI `:8000` + `apps/web` `:5173` + `apps/partner` `:5174` + `apps/admin` `:5175`)
- Tests: `tests-e2e/`
- Script: `bun run test:e2e` (fallback: `npm run test:e2e`)

Chạy:

```bash
bun run test:e2e   # fallback: npm run test:e2e
```

Nếu máy chưa có browser:

```bash
bunx playwright install chromium   # fallback: npx playwright install chromium
```

Không commit:

```text
test-results/
playwright-report/
```

Khi sửa UI F7 hoặc API contract, cập nhật E2E tương ứng. Ưu tiên assert theo role/heading/text ổn định; tránh selector strict dễ trùng text.

## Dữ liệu demo F7

Fixture chính: `backend/app/fixtures/f7_availability_dashboard_fixture.json`.

Venue demo thường dùng:

- `v-hcmc-001`
- `v-hcmc-002`

Seed được gọi trong `ensure_db_seeded()` và idempotent. Không dùng migration/seed để xóa dữ liệu thật trừ khi có yêu cầu rõ ràng.

## PR checklist

Trước khi mở/merge PR implementation:

- [ ] `PYTHONPATH=backend .venv/bin/ruff check backend/app backend/tests`
- [ ] `PYTHONPATH=backend .venv/bin/pytest backend/tests -q`
- [ ] `bun run build` (hoặc `npm run build`)
- [ ] `bun run test:e2e` (hoặc `npm run test:e2e`)
- [ ] `./scripts/frontend.sh check:files`
- [ ] Nếu thay đổi `package.json` hoặc `apps/*/package.json` / `packages/*/package.json`, đã sync `package-lock.json` (`./scripts/frontend.sh sync:lock`)
- [ ] migration SQL và SQLAlchemy model khớp nhau
- [ ] tài liệu cho thay đổi nhỏ hoặc ADR cho feature lớn đã được thêm/cập nhật và liên kết trong PR body
- [ ] không commit artifact/cache/database/secret
- [ ] PR body ghi summary và test plan, không attribution AI/agent/bot
