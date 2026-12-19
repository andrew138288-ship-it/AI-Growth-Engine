# Architecture

## Application boundaries

- `apps/web`: operator-facing Next.js application.
- `apps/api`: Fastify HTTP API; owns authentication, authorization and domain endpoints.
- Future workers: asynchronous research, media processing, scheduling and publishing jobs.
- `packages/*`: shared schemas, domain types and reusable adapters.

## Planned domain modules

1. Workspace and identity
2. Connected social accounts
3. Market research and source evidence
4. Competitor watchlists
5. Content briefs and assets
6. Approval and scheduling
7. Platform adapters
8. Analytics snapshots and attribution (later)

## Integration strategy

Use official platform APIs where available. Evaluate Postiz and Activepieces as replaceable integration services after testing supported networks, OAuth scopes, rate limits, publishing formats and webhook behavior. Metricool is an analytics/operations candidate, not assumed to expose every required API. Each adapter must publish a capability declaration and report unsupported actions explicitly.

## Reliability

- Scheduled jobs must be idempotent.
- Retry only transient failures with bounded exponential backoff.
- Persist request IDs, platform post IDs, timestamps and sanitized error details.
- Separate draft, approved, scheduled, publishing, published and failed states.
- Keep platform-specific rate limits and timezone handling in adapters.
