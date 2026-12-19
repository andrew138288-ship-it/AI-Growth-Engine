# P3 publishing setup

Apply the additive Prisma changes before starting the API. For a disposable development database run `pnpm --filter @growth/api db:push`. Review the schema diff and back up existing data before production migration. Keep the API running for the 30-second queue poller.

## Server configuration

Set WEB_ORIGIN to the frontend origin without a trailing slash, e.g. https://console.example.org. Register that origin plus **/reddit-return** as the redirect URI in each app. This shared popup route is used for all four platforms. Set NEXT_PUBLIC_API_BASE_URL before building the frontend. Use HTTPS for production. Keep JWT_SECRET and a stable 64-hex-character CREDENTIALS_ENCRYPTION_KEY on the API server only.

| Channel | Server variables | Supported delivery |
| --- | --- | --- |
| Facebook | FACEBOOK_CLIENT_ID, FACEBOOK_CLIENT_SECRET, FACEBOOK_GRAPH_VERSION (supported vN.N version) | Page feed text. Connect imports up to 100 Pages with CREATE_CONTENT. |
| TikTok | TIKTOK_CLIENT_ID (client key), TIKTOK_CLIENT_SECRET | Direct Post video via verified URL, comments, duet and stitch disabled |
| YouTube | YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET | MP4 upload with title, description, visibility and audience selection |
| Reddit | REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET, REDDIT_USER_AGENT | Subreddit text post |

Set PUBLISH_MEDIA_ORIGIN to one trusted HTTPS origin such as https://media.example.org. Use a dedicated public media host without private resources or redirects. Use immutable MP4 paths without query strings or fragments. Keep media available until processing finishes. YouTube delivery requires video/mp4 and Content-Length. TikTok requires verification of the URL domain or prefix. WebM exports need conversion and hosting first.

## Operator flow

1. Configure the relevant provider app permissions and enable its APIs. Use a test account first. Allow popups.
2. As owner/admin, open Social accounts, connect the provider and verify the destination.
3. Approve a matching platform draft in AI content. Preview the media, choose visibility and audience or applicable disclosures, and confirm a future local time. Facebook sends title and body, TikTok uses the body as caption, YouTube uses title and description.
4. Refresh the publishing calendar. Cancel while QUEUED. SUBMITTED records a provider identifier and does not guarantee public visibility. Check provider processing or moderation separately. For CHECK_REQUIRED or a stale SENDING state, reconcile the remote post before taking further action. BLOCKED means preflight failed. No automatic retry. A draft and destination pair is single use, including after cancellation. Create a new approved draft to reschedule.
5. Disconnect by removing the account and separately revoke provider-side permissions if needed.

## References

- https://developers.facebook.com/docs/pages-api/posts/
- https://developers.tiktok.com/doc/content-posting-api-reference-direct-post
- https://developers.google.com/youtube/v3/guides/using_resumable_upload_protocol
