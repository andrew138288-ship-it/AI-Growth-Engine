# Delivery roadmap

## P0 — Foundation
- [x] Independent repository and monorepo scaffold.
- [x] Local PostgreSQL and Redis services.
- [x] Web control-panel shell and API health/readiness endpoints.
- [x] Workspace, user, membership/RBAC, social account, API integration, task and audit-log data models.
- [x] Email/password registration and login with workspace-owner bootstrap.
- [x] Authenticated workspace, member, social-account, integration, task and audit APIs.
- [x] AES-256-GCM encryption for provider secrets; secret values are never returned by list APIs.
- [x] Web login and functional account/API/task management screens, plus team and audit views.
- [ ] Add persistent background queue execution and retry/dead-letter policy.
- [ ] Add refresh-token/session revocation and password reset.
- [x] Add UI role editing with owner/admin permission boundaries.
- [ ] Add member invitations and account deactivation.
- [ ] Verify database migrations and clean Windows startup; CI build/typecheck/test are passing on the current P0 console baseline.

## P1 — Intelligence
- [x] Source-backed search workflow with saved evidence, provenance, relevance score and retrieval time.
- [x] Market research query workflow with country and industry scoping.
- [x] Competitor watchlist CRUD with one-click Tavily competitor research.
- [x] Research categories for market, competitor, trend and customer discovery.
- [ ] Automated competitor monitoring, scheduled refresh and change alerts.
- [ ] Audience pain-point clustering from permitted public social data.
- [ ] Evidence-backed opportunity scoring with uncertainty labels and market sizing.

## P2 — Content factory
- [ ] Brand voice and product knowledge profiles.
- [x] AI text copy generation with platform, language, goal, tone, topic and audience context.
- [x] Persisted content drafts and OWNER/ADMIN human approval/rejection workflow.
- [ ] Brand voice profiles, saved briefs and channel-specific localization variants.
- [ ] Image/video asset generation and storage pipeline.
- [ ] Subtitle rendering, transcription and voice/music workflow.
- [ ] Automated fact, brand, policy and rights review beyond generation guardrails.

## P3 — Social operations
- [ ] OAuth connection registry and official-platform permission matrix.
- [ ] Content calendar, timezone-aware scheduling and queue.
- [ ] Platform-specific content validation and publishing adapters.
- [ ] Human approval before publishing and outbound actions.
- [ ] Publish evidence, analytics snapshots and failure handling.

## Later
CRM, lead lifecycle, conversion attribution, order/revenue analytics and bounded AI optimization are out of P0-P3 scope.
