# VeriQ

VeriQ is a read-only intelligence agent for the QMS ecosystem. It shows live QMS Testnet status, block activity, public wallet balances and transaction details, and answers questions through a Gemini-powered assistant that reads the chain before it speaks. Intelligence you can verify.

## Tech stack

- React 18, Vite, TypeScript, Tailwind CSS
- viem for QMS RPC reads
- Bun API server using the Vercel AI SDK (`ai`) with the Google Gemini provider and Zod tool schemas

## Development

Prerequisites: Bun.

```bash
bun install
bun run server   # API on :3001 (QMS RPC + AI assistant)
bun run dev      # UI on :5173, proxies /api to :3001
```

Other commands: `bun run check` (lint and typecheck), `bun run build:web` (frontend production build).

### Environment variables

All are read only by the backend and never sent to the browser. There is no `VITE_` variable.

- `GOOGLE_GENERATIVE_AI_API_KEY` (required for AI answers): Gemini key. Without it VeriQ answers common questions directly from live RPC data.
- Optional: `VERIQ_MODEL` (default `gemini-3.8-flash`), `VERIQ_LOG=off`, `VERIQ_RATE_LIMIT=off`, `VERIQ_RATE_CHAT_PER_MIN`, `VERIQ_RATE_LOOKUP_PER_MIN`, `VERIQ_RATE_READ_PER_MIN`, `VERIQ_MAX_CONCURRENT_CHATS`.
- Optional, cross-origin callers only: `ALLOWED_ORIGINS` (comma-separated exact origins, no wildcards). Requests from the deployed app itself are same-origin and need nothing.
- Optional, standalone server only: `PORT` / `VERIQ_API_PORT` (default 3001), `VERIQ_API_HOST`, `VERIQ_TRUST_PROXY=true` (use `X-Real-IP` behind a proxy that overwrites it).

`.env.example` lists these names without values.

## Deployment (Vercel only)

One Vercel project serves the Vite frontend and the API on the same domain. The API runs as Vercel Functions on the Bun runtime (`bunVersion: "1.x"` in `vercel.json`).

- `server/app.ts` holds the request handler (routing, validation, rate limits, chat). `server/index.ts` mounts it on `Bun.serve()` for local use. `api/*.ts` mount the same handler as Vercel Functions through `server/vercel.ts`, so the logic exists once.
- Routes: `/api/health`, `/api/status`, `/api/network`, `/api/blocks`, `/api/ecosystem`, `/api/ecosystem?kind=projects&q=<query>` (VeriQ curated project catalog), `/api/chat`, `/api/wallet/<address>`, `/api/tx/<hash>`, `/api/tokens?q=<query>`, `/api/contracts?q=<query>`, `/api/address/<token-contract>?kind=distribution` (indexed holder concentration). One small file per route in `api/` (plain Vite projects do not support catch-all function files).
- `vercel.json`: install `bun install --frozen-lockfile`, build `bun run build:web`, output `dist`, chat and lookup functions limited to 60 s, and a single-page-app fallback that excludes `/api/`.

Steps:

1. Import the repository in Vercel.
2. Add `GOOGLE_GENERATIVE_AI_API_KEY` under Project Settings, Environment Variables (Production, and Preview if you want AI there).
3. Deploy.

### Limits

- Rate limiting is in memory, per function instance. It is not shared across Vercel instances and not global. Add Vercel Firewall rate limiting for a hard limit.
- Chat answers stream; a request is cut off after 60 s. Plan limits for function duration apply.
- Functions are stateless. Short in-memory caches (block data, network status) live only as long as an instance.

## Platform readiness

VeriQ chat supports user-provided images, PDFs and text documents within strict upload limits. See [`docs/PLATFORM_READINESS.md`](docs/PLATFORM_READINESS.md) for supported formats, privacy boundaries and the planned QMS platform integration model. Uploaded content is user-provided evidence, not independently verified QMS data.

## Network

QMS Testnet, chain ID 19480. RPC `https://rpc.testnet.qms.finance`, explorer `https://testnet.qmsscan.io`, faucet `https://faucet.testnet.qms.finance`.

VeriQ is read-only: it never signs transactions or handles keys.
