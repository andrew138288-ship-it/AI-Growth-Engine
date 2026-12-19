# Delivery roadmap

## P0 — Foundation
- [x] Independent repository and monorepo scaffold.
- [x] Local PostgreSQL and Redis services.
- [x] Web control-panel shell and API health/readiness endpoints.
- [x] Workspace, user, membership/RBAC, social account, API integration, task and audit-log data models.
- [x] Email/password registration and login with workspace-owner bootstrap.
- [x] Authenticated workspace, social-account, integration and task APIs.
- [x] AES-256-GCM encryption for provider secrets; secret values are never returned by list APIs.
- [ ] Add persistent background queue execution and retry/dead-letter policy.
- [ ] Add refresh-token/session revocation and password reset.
- [x] Add web login and functional account/API/task management screens, plus team and audit views.
- [ ] Add UI role editing and member invitations.
- [ ] Verify install, migration, build and startup in a clean Windows environment.

## P1 — Intelligence
- [ ] Source registry with provenance, retrieval time and terms notes.
- [ ] Market brief workflow by country, vertical and product category.
- [ ] Competitor watchlists and public content snapshots.
- [ ] Audience pain-point clustering from permitted public data.
- [ ] Evidence-backed opportunity scoring with uncertainty labels.

## P2 — Content factory
- [ ] Brand voice and product knowledge profiles.
- [ ] Content briefs, localized copy and channel-specific variants.
- [ ] Asset pipeline for images, short video, captions and voice.
- [ ] Fact, brand, policy and rights review.
- [ ] Human approval queue and version history.

## P3 — Social operations
- [ ] OAuth connection registry and official-platform permission matrix.
- [ ] Content calendar, timezone-aware scheduling and queue.
- [ ] Platform-specific content validation and publishing adapters.
- [ ] Human approval before publishing and outbound actions.
- [ ] Publish evidence, analytics snapshots and failure handling.

## Later
CRM, lead lifecycle, conversion attribution, order/revenue analytics and bounded AI optimization are out of P0-P3 scope.
