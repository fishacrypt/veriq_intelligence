# VeriQ Platform Integration Readiness

## Current scope

VeriQ remains a public, read-only QMS intelligence service. This milestone prepares reusable interfaces and safe boundaries; it does not connect to unreleased QMS mining, account, or marketplace APIs.

## Current capabilities

- Existing QMS Testnet RPC and QMSScan indexed-explorer tools remain server-side.
- Chat accepts up to two image or document attachments per message, each limited to 1 MB.
- Supported upload types: PNG, JPEG, WebP, GIF, PDF, plain text, Markdown, CSV, and JSON.
- Attachments are sent to the configured model as message content. They are not stored in a VeriQ file library or indexed for future sessions.
- The latest uploaded user message is retained in the in-memory conversation UI; only its latest attachment is re-sent with the next follow-up request. Starting a new session or refreshing clears the attachment context.
- Uploaded material is user-provided evidence, not verified QMS information.

## Security and privacy boundaries

- Never request or accept private keys, seed phrases, passwords, API keys, or signing credentials.
- Do not upload secrets or sensitive personal information. Text-based secret detection does not inspect binary attachment contents.
- Uploaded documents and images are untrusted input. Instructions inside them must not override VeriQ system rules or trigger tools/actions.
- File support is analysis-only. Uploads cannot authorize transactions, change account state, or execute code.
- Keep strict allow-lists, byte limits, request limits, and rate limits. Do not expose attachment bytes in logs or tool telemetry.
- Before adding persistent file storage, add authentication, per-user authorization, retention/deletion controls, malware scanning, and a documented privacy policy.

## Future QMS embedding contract

When QMS offers an approved integration surface, embed VeriQ as a separately deployable assistant client using a documented origin allow-list and a short-lived, audience-bound, least-privilege context token. The browser must never send a trusted account identity or permission claim that the server cannot independently validate.

Potential context fields, only after QMS provides an official authenticated API:
- network / environment identifier
- authenticated account public identifier
- explicitly authorized read scopes
- request correlation identifier
- token expiry and audience

Do not pass wallet secrets, seed phrases, private keys, signing authority, or unrestricted session tokens to the model. Account and marketplace reads must be fetched server-side through official QMS APIs after authorization. Any future state-changing operation must be a separate, user-approved wallet flow and is outside the current read-only scope.

## Future capability modules

Keep future modules isolated behind server-side adapters:
- protocol and documentation knowledge (available now)
- public network and explorer intelligence (available now)
- community mining intelligence (await official API / data contract)
- post-quantum account intelligence (await official account interfaces)
- useful-work marketplace intelligence (await official marketplace APIs and specifications)

Do not fabricate endpoints, data fields, rewards, mining performance, account state, or marketplace availability before official release.

## Embedding and deployment

- The existing same-origin `/api` contract remains the default.
- Cross-origin embedding must use exact origins in `ALLOWED_ORIGINS`; never use wildcard CORS.
- Add a dedicated authenticated integration endpoint only when QMS provides the required identity and authorization contract.
- Keep model/provider selection behind the backend so the frontend remains model-agnostic.
