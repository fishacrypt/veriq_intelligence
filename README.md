# VeriQ

VeriQ is a read-only intelligence agent for the QMS ecosystem. It shows live QMS Testnet status, block activity, public wallet balances and transaction details, and answers questions through a Gemini-powered assistant that reads the chain before it speaks. Intelligence you can verify.

Built with [Arc Studio](https://studio.arc.io)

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

Backend (Railway service). All are read only by the API server and never sent to the browser.

- `GOOGLE_GENERATIVE_AI_API_KEY` (required for AI answers): Gemini key. Without it VeriQ answers common questions directly from live RPC data.
- `NODE_ENV=production`: enables the production origin policy.
- `ALLOWED_ORIGINS`: comma-separated frontend origins allowed to call the API, exact match, no wildcards (for example your Vercel production domain). With none set, only same-origin browser requests are accepted. `VERIQ_ALLOWED_ORIGINS` still works as an alias.
- `VERIQ_TRUST_PROXY=true`: use the proxy's `X-Real-IP` as the client address for rate limiting. Set on Railway, which overwrites that header. Leave unset when the server is reachable directly.
- `PORT`: injected by Railway. Locally the server uses 3001 (or `VERIQ_API_PORT`).
- Optional: `VERIQ_MODEL` (default `gemini-3.8-flash`), `VERIQ_API_HOST` (default `0.0.0.0`), `VERIQ_LOG=off`, `VERIQ_RATE_LIMIT=off`, `VERIQ_RATE_CHAT_PER_MIN`, `VERIQ_RATE_LOOKUP_PER_MIN`, `VERIQ_RATE_READ_PER_MIN`, `VERIQ_MAX_CONCURRENT_CHATS`.

Frontend (Vercel project):

- `VITE_API_URL`: public URL of the Railway backend (for example `https://<service>.up.railway.app`). Read at build time; in local development the Vite proxy is used instead. Public values only: every `VITE_` variable is visible in the browser.

`.env.example` lists these names without values.

## Deployment

Frontend on Vercel, backend on Railway, data from QMS Testnet. No database or other service is needed. Nothing is deployed by this repository on its own.

### Backend: Railway

1. Create a Railway service from this repository (root directory). Railway detects Bun from `bun.lock`.
2. Service settings:
   - Start command: `bun run server/index.ts` (same as `bun run start`)
   - Healthcheck path: `/health` (answers without calling the RPC, so a QMS outage never restarts the service). `/status` and `/network` also work.
   - Build command: leave empty. There is no backend build step.
3. Variables: `GOOGLE_GENERATIVE_AI_API_KEY`, `NODE_ENV=production`, `VERIQ_TRUST_PROXY=true`, `ALLOWED_ORIGINS=<your Vercel origin>`.
4. Generate a public domain and copy it for `VITE_API_URL`.

This repository has no `railway.json`: Railway has deprecated config files and does not let new services use them, so these settings live in the dashboard.

### Frontend: Vercel

1. Import the repository. `vercel.json` sets the install command, build command (`bun run build:web`), output directory (`dist`) and the single-page-app fallback.
2. Set `VITE_API_URL` to the Railway public URL (no trailing slash, no secrets), then deploy.
3. Add the final Vercel domain to Railway `ALLOWED_ORIGINS` and redeploy the backend. Preview URLs differ per deployment, so add one only if you need to test it.

### Notes

- Rate limiting is in memory, per process. It protects a single instance only and is not global.
- A plain `bun run build` is intentionally not defined, so Railway's builder does not try to run a frontend build for the backend service. Use `bun run build:web` for the frontend.

## Network

QMS Testnet, chain ID 19480. RPC `https://rpc.testnet.qms.finance`, explorer `https://testnet.qmsscan.io`, faucet `https://faucet.testnet.qms.finance`.

VeriQ is read-only: it never signs transactions or handles keys.
