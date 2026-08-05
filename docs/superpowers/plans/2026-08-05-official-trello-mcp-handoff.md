# Official Trello MCP Handoff Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Change mcpfortrello.com's landing page and README to direct users to Trello's official MCP server at `https://mcp.trello.com/v1`, while leaving this server running unchanged.

**Architecture:** Content-only change, two direct edits. Task 1 replaces the `LANDING_HTML` string constant in `src/index.ts`; Task 2 updates `README.md` and `CLAUDE.md`. No new files, no new tests. Routing, OAuth, and tool code are untouched — the `OAuthProvider` config and the `/mcp` route stay exactly as they are.

**Tech Stack:** TypeScript (strict), Cloudflare Workers, Wrangler, pnpm.

## Global Constraints

- The official server URL is exactly `https://mcp.trello.com/v1` — no trailing slash, no `/mcp` suffix.
- Atlassian's documentation URL is exactly `https://support.atlassian.com/trello/docs/connect-trello-to-ai-assistants-with-trello-mcp/` — keep the trailing slash.
- `https://mcpfortrello.com/mcp` must still appear on the landing page exactly once, in the de-emphasized "still running" section. Never as a connect step.
- Keep the existing palette: background `#1a1a2e`, accent `#00d4aa`, muted text `#888`, code background `#2a2a4e`. This is not a redesign.
- Do not modify `src/index.ts` from `// Default handler for non-MCP routes` onward. Only the `LANDING_HTML` constant changes.
- `LANDING_HTML` lives inside a JavaScript template literal. Never introduce a backtick or a `${` sequence into the HTML.
- Never claim the server is deprecated, sunset, or shutting down. No shutdown date has been set.
- Commit messages use conventional commit prefixes (`feat:`, `fix:`, `docs:`).

---

### Task 1: Rewrite the landing page as a handoff

**Files:**
- Modify: `src/index.ts:10-47` (the `LANDING_HTML` constant only)

**Interfaces:**
- Consumes: nothing
- Produces: nothing

There is no test step. `LANDING_HTML` is a static string with no logic, the repo has no existing test suite, and `pnpm test` currently fails with "No test files found." Verification is typecheck plus a visual check of the rendered page.

- [ ] **Step 1: Replace the `LANDING_HTML` constant**

In `src/index.ts`, replace lines 10–47 — the entire `const LANDING_HTML = ...;` declaration, keeping the `// Landing page HTML` comment on line 9 — with:

```typescript
const LANDING_HTML = `<!DOCTYPE html>
<html><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MCP for Trello</title>
<style>
  body{font-family:system-ui,-apple-system,sans-serif;max-width:640px;margin:60px auto;padding:0 20px;background:#1a1a2e;color:#e0e0e0;line-height:1.6}
  h1{color:#00d4aa;margin-bottom:8px}
  .subtitle{color:#888;margin-top:0;font-size:18px}
  code{background:#2a2a4e;padding:4px 10px;border-radius:4px;font-size:15px;display:inline-block;margin:4px 0}
  .url{font-size:18px;padding:12px 16px;margin:16px 0;border:1px solid #00d4aa;border-radius:8px}
  a{color:#00d4aa}
  .steps{margin:24px 0}
  .steps li{margin:12px 0}
  .notice{border:1px solid #00d4aa;border-radius:8px;padding:16px 20px;margin:28px 0;background:#20203c}
  .notice p{margin:0}
  .legacy{margin-top:40px;padding-top:24px;border-top:1px solid #2a2a4e;color:#888;font-size:15px}
  .legacy code{background:#242440;color:#888;font-size:14px}
  .footer{margin-top:40px;color:#666;font-size:14px}
</style>
</head><body>
<h1>MCP for Trello</h1>
<p class="subtitle">Trello has an official MCP server now — use that one.</p>

<div class="notice">
<p>Atlassian shipped a first-party Trello MCP server. It's built and maintained by Trello, which makes it the better choice for new setups. This project is no longer the recommended way to connect Trello to an AI assistant.</p>
</div>

<div class="steps">
<h2>How to connect</h2>
<ol>
  <li>In Claude, go to <strong>Settings → Connectors → Add Custom Connector</strong></li>
  <li>Enter this URL:<br><code class="url">https://mcp.trello.com/v1</code></li>
  <li>Authorize the Trello workspace you want to give access to</li>
</ol>
<p>Setup for other clients is covered in <a href="https://support.atlassian.com/trello/docs/connect-trello-to-ai-assistants-with-trello-mcp/">Trello's MCP documentation</a>.</p>
</div>

<h2>What you get</h2>
<p>OAuth 2.0 with workspace-scoped access, on every Trello plan. Works with Claude, ChatGPT, Cursor, VS Code, and Gemini CLI. Two things worth knowing up front: each connection covers a single workspace, and your assistant can archive cards and lists but can't permanently delete them.</p>

<div class="legacy">
<p>This server is still running. Existing connections to <code>https://mcpfortrello.com/mcp</code> keep working, and no shutdown date is set.</p>
</div>

<div class="footer">
  <p>Open source: <a href="https://github.com/michaelpryor/mcpfortrello">github.com/michaelpryor/mcpfortrello</a></p>
  <p>MIT License</p>
</div>
</body></html>`;
```

- [ ] **Step 2: Verify the types still check**

Run: `pnpm typecheck`
Expected: exits 0, no output.

- [ ] **Step 3: Verify the rendered page**

Run: `pnpm dev`, then open `http://localhost:8787/` and confirm:

- The teal-bordered notice box sits directly under the heading
- Step 2 shows `https://mcp.trello.com/v1` in the bordered URL box
- `https://mcpfortrello.com/mcp` appears exactly once, in the muted section above the footer
- The Atlassian documentation link is present and points at the URL in Global Constraints

Stop the dev server with Ctrl-C.

- [ ] **Step 4: Commit**

```bash
git add src/index.ts
git commit -m "feat: point landing page at the official Trello MCP server"
```

---

### Task 2: Update README and CLAUDE.md

**Files:**
- Modify: `README.md:3-10`
- Modify: `CLAUDE.md:1-3`

**Interfaces:**
- Consumes: nothing
- Produces: nothing

- [ ] **Step 1: Rewrite the README intro and connect section**

Replace `README.md` lines 3–10 — the description paragraph and the whole `## Connect to Claude` section — with:

```markdown
A public [Model Context Protocol](https://modelcontextprotocol.io) server that connects Claude to Trello. Hosted at **mcpfortrello.com**.

> **Trello has an official MCP server now.** Atlassian ships a first-party server at
> `https://mcp.trello.com/v1`. It's the better choice for new setups. This project
> predates it and is no longer the recommended way to connect Trello to an AI assistant.

## Connect to Trello

1. In Claude, go to **Settings → Connectors → Add Custom Connector**
2. Enter: `https://mcp.trello.com/v1`
3. Authorize the Trello workspace you want to give access to

Setup for other clients is covered in [Trello's MCP documentation](https://support.atlassian.com/trello/docs/connect-trello-to-ai-assistants-with-trello-mcp/).

Existing connections to `https://mcpfortrello.com/mcp` keep working and no shutdown date is set. The rest of this README documents that server, which remains MIT-licensed and self-hostable.
```

Leave everything from `## Tools (43)` onward exactly as it is.

- [ ] **Step 2: Add the status note to CLAUDE.md**

`CLAUDE.md` currently opens with:

```markdown
# MCPforTrello

Public Trello MCP server at mcpfortrello.com. Open source (MIT).
```

Insert a status note directly after that paragraph, before `## Architecture`:

```markdown
> **Status:** Trello shipped an official MCP server at `https://mcp.trello.com/v1`.
> The landing page in `src/index.ts` and the README direct users there by design —
> don't "fix" them back to promoting this server. This server still runs for existing
> connections; no shutdown date is set.
```

- [ ] **Step 3: Verify nothing else regressed**

Run: `pnpm typecheck`
Expected: exits 0.

Docs-only changes, so this is a guard against an accidental stray edit.

- [ ] **Step 4: Commit**

```bash
git add README.md CLAUDE.md
git commit -m "docs: direct README and project context to the official Trello MCP server"
```

---

## Out of Scope

Per the spec, these are deliberately not part of this plan:

- Deprecation headers or warnings on the `/mcp` endpoint
- Migration notices delivered through MCP tool responses
- Archiving the GitHub repository
- Setting a sunset date
- Deploying — `pnpm deploy` is the user's call, not the implementer's
