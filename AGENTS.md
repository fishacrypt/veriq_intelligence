# VeriQ

> Built with Arc Studio - money-powered apps in minutes

This is the **project memory** - what Arc Studio remembers about building this app. It helps future agents (or humans) understand and extend the project.

---

## What This App Does

VeriQ: read-only QMS Ecosystem Intelligence Agent (QMS Testnet, chain 19480). Dashboard UI + Bun API (`server/`) exposing RPC tools to Gemini via the AI SDK (ai v7: use `stopWhen: stepCountIs(n)`, default is 1 step so tool answers never get written). API runs on :3001 (`bun run server`), Vite proxies /api. Set GOOGLE_GENERATIVE_AI_API_KEY in .env for Gemini; otherwise the server uses direct mode. Never invent ecosystem projects: add confirmed ones to `src/lib/qms-knowledge.ts`.

## Tech Stack

- Frontend: React 18, Vite, TypeScript, Tailwind CSS
- Web3: wagmi v2, viem v2, ConnectKit
- Contracts: Solidity 0.8.28 + Foundry. Sources in `contracts/`, unit tests in `contracts/test/*.t.sol`. Build with `bun run contracts:build` (`forge build`), test with `bun run contracts:test` (`forge test`).
- Wallet: injected (MetaMask, etc.)
- Chain: Arc Testnet (Chain ID: 5042002, imported from `viem/chains`)
- Token: USDC (6 decimals) (Address: 0x3600000000000000000000000000000000000000, Chain: Arc Testnet)
- Toasts: Sonner

## Key Files

- `src/App.tsx` - Main application logic
- `src/components/` - UI components
- `src/config.ts` - wagmi config (chains, connectors, transports)

## Share links

- Starter apps already ship `getShareBase`, `buildShareLink` and `installShareSync` in `src/lib/share.ts`; import them instead of rewriting them.
- Keep shareable state in the URL path or query, not in the `#fragment`.
- Never put a secret (private key, claim secret, seed phrase, session token, API key) in the URL path or query, encoded or not: every in-app path and query is mirrored to the visitor's studio.arc.io address bar and browser history and reaches servers. A bearer claim secret goes only in the `#fragment` appended to the share link (`` `${await buildShareLink('/claim')}#${secret}` ``) and is read from `location.hash` on load. A link to the app's own share URL shown inside the app must be copy-only or open in a new tab with `target="_blank" rel="noopener noreferrer"`.
- Build every link a user copies or sends with `buildShareLink()` from `src/lib/share.ts`.
- Keep the `installShareSync()` call in `src/main.tsx` when editing it; it keeps the Studio address bar in step with in-app navigation.
- Navigate inside the app with relative links.

## To Run

```bash
bun install
bun run dev
```

## Backend notes (phase 3)

- `server/app.ts` is the portable handler (routing, validation, CORS, rate limits). `server/index.ts` is only the Bun wrapper.
- `server/intent.ts` decides per message: live (fetch RPC data first, one model step, no tools), static (facts in the prompt, no tools) or unknown (read-only tools, max 3 steps).
- `server/qms.ts` conventions: `ok:false` + `errorKind` (`invalid-input` or `rpc-error`) means unknown data; `found:false` means the chain says it does not exist; `"0"` is a real zero. Fees come only from receipts; no block number means pending.
- Rate limiting is per process. Do not describe it as global protection.
- Secrets pasted into chat are withheld by `detectSecret` and never reach the model or logs.

## Deployment (Vercel only)

- Frontend and API share one Vercel project and domain. The browser always calls same-origin `/api/*`; there is no `VITE_API_URL`.
- API = Vercel Functions on the Bun runtime (`bunVersion: "1.x"`). `api/*.ts` (one file per route; plain Vite projects have no catch-all function files) call `server/vercel.ts`, which calls the same `handle()` in `server/app.ts` as the local `Bun.serve()` in `server/index.ts`. Never duplicate route logic.
- `vercel.json` SPA rewrite excludes `/api/`. Rate limiting stays per instance, never describe it as global.
