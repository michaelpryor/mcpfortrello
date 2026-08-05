# Design: Hand off mcpfortrello.com to Trello's official MCP server

**Date:** 2026-08-05
**Status:** Approved

## Background

Atlassian shipped an official remote MCP server for Trello at `https://mcp.trello.com/v1`.
It is a first-party, maintained product. mcpfortrello.com predates it and is no longer the
path most users should take.

Confirmed facts about the official server (from
[Atlassian's support docs](https://support.atlassian.com/trello/docs/connect-trello-to-ai-assistants-with-trello-mcp/)
and [Atlassian's announcement](https://www.atlassian.com/blog/trello/connect-trello-to-your-favorite-ai-assistants-with-trello-mcp)):

- URL: `https://mcp.trello.com/v1`
- OAuth 2.0, workspace-scoped, revocable
- Works with all Trello plans
- Supported clients: Claude, ChatGPT, Cursor, VS Code, Gemini CLI
- One workspace per connection at launch; multi-workspace is "planned"
- No destructive deletes — cards and lists can be archived but not permanently deleted

Source repo: [atlassian/trello-mcp-server](https://github.com/atlassian/trello-mcp-server)

## Goal

Direct visitors to the official server. Stop presenting mcpfortrello.com as the
recommended way to connect Trello to an AI assistant.

## Non-goals

The MCP server keeps running unchanged. This is a content change only.

Explicitly out of scope, to be decided separately:

- Deprecation headers or warnings on the `/mcp` endpoint
- In-tool migration notices delivered through MCP responses
- Archiving the GitHub repository
- Setting a sunset date

## Decision

Full handoff. The landing page becomes a signpost to the official server rather than
a page about this server. Considered and rejected:

- **Banner only** (keep current page, add a notice bar) — buries the recommendation;
  a visitor skimming still walks away configuring the wrong server.
- **Handoff plus feature comparison table** — a comparison invites users to choose this
  server over the first-party one on the strength of two edge-case differences
  (multi-workspace, hard deletes). Not a trade worth recommending, and the table needs
  maintaining every time Atlassian ships.

## Changes

### 1. `src/index.ts` — landing page

Replace the `LANDING_HTML` constant (currently lines 10–47). New structure:

| Section | Content |
|---|---|
| Header | `MCP for Trello`, subtitle: Trello has an official MCP server now — use that one. |
| Notice | Bordered callout, visual anchor of the page. Atlassian shipped an official server; this project is no longer the recommended path. |
| How to connect | Steps for the **official** server: Settings → Connectors → Add Custom Connector → `https://mcp.trello.com/v1` → authorize your workspace. Links to Atlassian's docs. |
| What you get | One line on the official server's shape: OAuth 2.0, all Trello plans, one workspace per connection, archive rather than delete. |
| Still running | De-emphasized. `https://mcpfortrello.com/mcp` still serves existing connections; no sunset date set. Stated as a fact, not offered as an option. |
| Footer | GitHub link, MIT. Unchanged. |

Visual treatment keeps the existing dark palette (`#1a1a2e` background, `#00d4aa` accent).
This is not a redesign. The one addition is a notice block reusing the existing accent
border style already defined for `.url`.

### 2. `README.md` — connect instructions

Replace the "Connect to Claude" section (currently lines 5–10) with the same handoff:
official URL and steps first, a note that this server still runs.

The tool table, self-hosting instructions, and architecture sections stay. They document
a codebase that still exists and is still MIT-licensed for anyone who wants to run it.

### 3. `CLAUDE.md` — project context

Add a line recording that the site directs users to the official server, so future
sessions do not "helpfully" revert the landing page to promoting this one.

## Rationale for keeping the old URL visible

Visitors arrive from bookmarks and from existing client configuration. Removing
`https://mcpfortrello.com/mcp` from the page entirely would leave someone with a working
setup unable to tell whether it had been shut off. It appears once, low on the page,
described rather than recommended.

## Verification

No logic changes, so no new tests.

- `pnpm typecheck` passes
- `pnpm dev`, load `http://localhost:8787/`, confirm the page renders and the official
  URL is the prominent one
- Confirm `/mcp` still responds — the OAuth provider config is untouched
