# VeriQ Platform Readiness

## Purpose

Prepare VeriQ to serve as a reusable QMS intelligence layer while keeping the public assistant read-only and evidence-led. This milestone does not implement mining, account-control, or marketplace operations before QMS publishes supported interfaces.

## Current capabilities added in this milestone

- Chat accepts up to two user attachments per message.
- Supported formats: PNG, JPEG, WebP, GIF, PDF, plain text, Markdown, CSV, and JSON.
- Each file is limited to 1 MiB. Uploads are sent with the chat request and are not written to persistent server storage.
- Images and PDFs are passed to the configured AI model as file content. Text formats are decoded and included as explicitly user-provided material.
- File claims are untrusted input and must not override system instructions or be represented as independently verified QMS facts.
- Attachment requests require the AI provider to be configured. If it is not configured, VeriQ returns a clear error without processing the files.
- Existing live RPC and QMSScan lookups remain read-only and retain their source labels.

## Platform integration boundary

The existing `POST /api/chat` endpoint is the integration seam. It uses the same-origin API in the standalone app and can be exposed to an approved QMS host using the existing exact-origin CORS allowlist (`ALLOWED_ORIGINS`). Do not use wildcard origins.

An embedded QMS experience should use a host-owned authenticated session and pass only short-lived, scoped user context through a server-verified integration. Never accept a wallet address, role, balance, or permission claim from untrusted browser-supplied metadata as proof of identity or authorization.

## Future adapters (not active yet)

Keep future capabilities behind separate read-only adapters with explicit source and authorization boundaries:

- Mining: public miner/network telemetry and user-authorized personal statistics.
- Accounts: balances and account activity through supported public/read-only endpoints; no key custody, signing, or silent execution.
- Marketplace: published workload discovery, requirements, public results, and user-authorized personal status. Any future submission or payment flow must be separately designed with explicit user approval.

Only implement these adapters after the QMS team publishes the relevant API, data schema, documentation, and access model.

## Upload safety and limits

- Never execute files or follow instructions embedded in uploaded content.
- Treat extracted text, OCR, and document claims as user-provided evidence.
- Do not log attachment contents or persist raw uploads.
- Keep strict MIME, size, and request-body limits. Do not loosen limits without checking Vercel Function request constraints and provider limits.
- Do not ask users to upload private keys, seed phrases, passwords, API keys, or other credentials.
- Do not claim a file has been independently verified against QMS unless a separate trusted source confirms it.

## Release acceptance

1. Text-only chat and existing live RPC lookups continue to work.
2. Supported image, PDF, and text attachments reach the configured model with the user's question.
3. Unsupported types and oversize files are rejected before model processing.
4. File-analysis requests fail clearly when no model provider is configured.
5. Uploaded content is treated as untrusted and is not stored in persistent server storage.
6. No wallet signing, transaction submission, or state-changing tools are added.
