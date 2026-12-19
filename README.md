# AI Growth Engine

An evidence-driven platform for overseas social growth: market intelligence, audience and competitor research, AI-assisted content production, compliant publishing, and later CRM/conversion optimization.

## Delivery scope

| Phase | Module | Scope |
| --- | --- | --- |
| P0 | Foundation | Database, users and roles, workspace/account center, API integration management, task center |
| P1 | Market intelligence | Country research, competitor watchlists, trend discovery, customer discovery |
| P2 | AI content factory | Topics, copy, image/video production, subtitles, content review |
| P3 | Social operations | Account authorization, channel adaptation, scheduling, publishing and publish history |

## Stack

Node.js 22 · pnpm workspaces · TypeScript · Next.js · Fastify · PostgreSQL · Redis · Prisma · Docker Compose.

## Quick start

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
Workspace console: http://localhost:3000/console  
API health: http://localhost:4000/health  
API readiness: http://localhost:4000/ready

Set a strong `JWT_SECRET` and a 64-character hex `CREDENTIALS_ENCRYPTION_KEY` in `.env` before using account or integration management. Generate an encryption key with `openssl rand -hex 32`. Never commit `.env`.

## P0 API

- `POST /auth/register`, `POST /auth/login`, `GET /auth/me`
- `GET /workspace`, `GET /members`, `PATCH /members/:id/role`
- `GET/POST/PATCH/DELETE /accounts` — social account inventory; OAuth is a P3 integration.
- `GET/POST/DELETE /integrations` — provider credentials encrypted at rest with AES-256-GCM; secrets never returned by list APIs.
- `GET/POST /tasks`, `POST /tasks/:id/cancel` — persistent task records; worker execution/retries remain pending.
- `GET /audit-logs` — workspace audit trail.

Authenticated endpoints require `Authorization: Bearer <token>`. Write operations require OWNER, ADMIN or OPERATOR role; role assignment is restricted to OWNER/ADMIN with owner protection.

## P1 API

- `POST /research/search` — source-backed search for MARKET, COMPETITOR, TREND or CUSTOMER topics.
- `GET /research/runs`, `GET /research/runs/:id` — saved research runs and evidence sources.
- `GET/POST/DELETE /competitors` — competitor watchlist.

Configure a Tavily credential through the console using provider name `tavily`. Research uses Tavily's official Search API and stores the source title, URL, snippet, relevance score and retrieval timestamp. Automated recurring competitor monitoring and alerting are still pending.

## P2 API

- `POST /content/generate` — generate platform-oriented text copy with the OpenAI Responses API.
- `GET /content` — list workspace content drafts.
- `POST /content/:id/submit-review` — submit a draft for human review.
- `POST /content/:id/decision` — OWNER/ADMIN approval or rejection.

Configure an OpenAI credential through API integrations using provider name `openai`. Generated copy is saved as a draft; no social publishing is performed. Image/video generation, subtitle rendering and advanced content QA remain pending.

## Principles

1. Official APIs and platform terms first; no credential scraping or bypassing platform controls.
2. Human approval before publishing, outbound messages, ad spend, or other consequential actions.
3. Research claims and operational results carry source/evidence metadata.
4. Never commit secrets, tokens, cookies, or customer personal data.
5. Integrations are not marked live until credentials, permissions and end-to-end behavior are verified.

See `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`, and `docs/SECURITY.md`.

## Current status

P0 workspace foundations and the first P1 research workflow are implemented on `develop`. CI is required before merging. P2 content generation and P3 publishing are roadmap scope and are not yet delivered.
