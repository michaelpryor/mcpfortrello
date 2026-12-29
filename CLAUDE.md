# MCPforTrello

Public Trello MCP server at mcpfortrello.com. Open source (MIT).

> **Status:** Trello shipped an official MCP server at `https://mcp.trello.com/v1`.
> The landing page in `src/index.ts` and the README direct users there by design —
> don't "fix" them back to promoting this server. This server still runs for existing
> connections. mcpfortrello.com shuts down on March 15, 2027.

## Architecture

- **Cloudflare Workers** with `@cloudflare/workers-oauth-provider` for OAuth 2.1
- **McpAgent** Durable Object from `agents` package for MCP sessions
- OAuth 2.1 bridges to Trello's `/1/authorize` token flow
- Trello credentials stored in encrypted OAuth grant `props`

## Development

```bash
pnpm install
pnpm dev          # wrangler dev on localhost:8787
pnpm typecheck    # tsc --noEmit
pnpm test         # vitest
pnpm run deploy   # wrangler deploy — plain `pnpm deploy` hits pnpm's own subcommand and fails
```

## Secrets

Stored in 1Password Claude vault, set via `wrangler secret put`:
- `TRELLO_API_KEY` — from Trello Power-Up registration
- `COOKIE_ENCRYPTION_KEY` — `openssl rand -hex 32`

Local development: copy `.dev.vars.example` to `.dev.vars` and fill in values.

## Key Files

- `src/index.ts` — OAuthProvider config, landing page, route handlers
- `src/trello-mcp-agent.ts` — McpAgent DO, registers all tools
- `src/mcp-handler.ts` — MCP HTTP handler with session retention checks
- `src/session-retention.ts` — session idle TTL and storage helpers
- `src/trello-client.ts` — Typed Trello REST API client
- `src/auth/` — OAuth authorize + Trello callback handlers
- `src/tools/` — 13 tool modules, ~43 tools total

## Security Rules

- NEVER commit `.dev.vars`, API keys, or real Trello data
- All tool inputs validated with Zod
- Callback page uses strict CSP + X-Frame-Options: DENY
- `workers_dev: false` in wrangler.jsonc — all traffic through custom domain

## Trello

Board: https://trello.com/b/mIIu82zI/mcpfortrello
