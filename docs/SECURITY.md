# Security baseline

- Review repository visibility before adding sensitive implementation details.
- Never commit access tokens, API keys, OAuth client secrets, cookies, session exports or customer personal data.
- Use least-privilege OAuth scopes and support token revocation.
- Encrypt provider tokens at rest using a managed key; never return tokens to the browser.
- Require authenticated users and role-based permissions for workspace operations.
- Require human approval for publishing, outbound messaging, ad spend, account changes and other consequential actions.
- Record audit events for authorization, approval and execution.
- Respect platform terms, community rules, privacy law, copyright and data-retention limits.
- Sanitize logs and redact secrets from exceptions.
