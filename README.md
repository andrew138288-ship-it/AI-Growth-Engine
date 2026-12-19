# AI Growth Engine

An evidence-driven platform for overseas social growth: market intelligence, audience and competitor research, AI-assisted content production, compliant publishing, and later CRM/conversion optimization.

## Delivery scope

| Phase | Module | Scope |
| --- | --- | --- |
| P0 | Foundation | Database, users and roles, workspace/account center, API integration management, task center |
| P1 | Market intelligence | Country research, competitor monitoring, trend discovery, customer discovery |
| P2 | AI content factory | Topics, copy, image/video production, subtitles, content review |
| P3 | Social operations | Account authorization, channel adaptation, scheduling, publishing and publish history |

## Stack

Node.js 22 · pnpm workspaces · TypeScript · Next.js · Fastify · PostgreSQL · Redis · Prisma · Docker Compose.

## Quick start (Windows / macOS / Linux)

Requirements: Node.js 22+, pnpm 9+, Docker Desktop.

```bash
corepack enable
pnpm install
cp .env.example .env
docker compose up -d
pnpm db:generate
pnpm db:push
pnpm dev
```

Web: http://localhost:3000  
API health: http://localhost:4000/health  
API readiness (checks PostgreSQL): http://localhost:4000/ready

Set a strong `JWT_SECRET` and a 64-character hex `CREDENTIALS_ENCRYPTION_KEY` in `.env` before using account or integration management. Generate an encryption key with `openssl rand -hex 32`. Never commit `.env`.

## P0 API

- `POST /auth/register` — create user and owner workspace.
- `POST /auth/login` — authenticate and receive an 8-hour bearer token.
- `GET /auth/me` — current user and role.
- `GET /workspace` — workspace summary.
- `GET/POST/PATCH /accounts` — social account inventory (OAuth connection is a later P3 integration).
- `GET/POST/DELETE /integrations` — provider credential metadata; secrets are AES-256-GCM encrypted at rest and never returned by list APIs.
- `GET/POST /tasks`, `POST /tasks/:id/cancel` — task center API. Persistent worker execution/retries are still pending.

Authenticated endpoints require `Authorization: Bearer <token>`. Write operations require OWNER, ADMIN or OPERATOR role. Each account, integration and task change is audited.

## Principles

1. Official APIs and platform terms first; no credential scraping or bypassing platform controls.
2. Human approval before publishing, outbound messages, ad spend, or other consequential actions.
3. Research claims and operational results carry source/evidence metadata.
4. Never commit secrets, tokens, cookies, or customer personal data.
5. Integrations are not marked live until credentials, permissions and end-to-end behavior are verified.

See `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`, and `docs/SECURITY.md`.

## Current status

P0 foundation APIs and data models are under implementation on `develop`. The repository's CI must pass and the app must be exercised against a local PostgreSQL instance before P0 is called complete. P1-P3 are roadmap scope, not yet delivered.
