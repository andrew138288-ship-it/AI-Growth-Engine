# AI Growth Engine

An evidence-driven platform for overseas social growth: market intelligence, audience and competitor research, AI-assisted content production, compliant publishing, and later CRM/conversion optimization.

## Delivery scope

- **P0 — Foundation:** monorepo, local infrastructure, API health endpoint, web control panel, environment validation and CI.
- **P1 — Intelligence:** source-backed market, audience and competitor research workflows.
- **P2 — Content factory:** briefs, localized copy, creative assets, review and approval.
- **P3 — Social operations:** account connections, platform capability registry, scheduling, publishing adapters and evidence logs.
- **Later:** CRM, sales conversion, attribution and bounded AI optimization.

## Principles

1. Official APIs and platform terms first; no credential scraping or bypassing platform controls.
2. Human approval before publishing, outbound messages, ad spend, or other consequential actions.
3. Research claims and operational results carry source/evidence metadata.
4. Never commit secrets, tokens, cookies, or customer personal data.
5. Integrate mature tools only after verifying their APIs, permissions, and real end-to-end behavior.

## Stack

Node.js 22 · pnpm workspaces · TypeScript · Next.js · Fastify · PostgreSQL · Redis · Docker Compose.

## Quick start

Requirements: Node.js 22+, pnpm 9+, Docker Desktop.

```bash
corepack enable
pnpm install
cp .env.example .env
docker compose up -d
pnpm dev
```

Web: http://localhost:3000  
API health: http://localhost:4000/health

See `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`, and `docs/SECURITY.md`.

## Status

Initial P0 scaffold. Integrations are not considered complete until credentials, platform permissions, and live end-to-end tests are verified.
