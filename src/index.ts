import { OAuthProvider } from "@cloudflare/workers-oauth-provider";
import { TrelloMCPAgent } from "./trello-mcp-agent.js";
import { handleAuthorize } from "./auth/authorize.js";
import { handleCallbackPage, handleCallbackComplete } from "./auth/callback.js";
import type { Env } from "./types.js";

export { TrelloMCPAgent };

// Landing page HTML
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
  .footer{margin-top:40px;color:#666;font-size:14px}
</style>
</head><body>
<h1>MCP for Trello</h1>
<p class="subtitle">Connect Claude to your Trello boards</p>

<div class="steps">
<h2>How to connect</h2>
<ol>
  <li>In Claude, go to <strong>Settings → Connectors → Add Custom Connector</strong></li>
  <li>Enter this URL:<br><code class="url">https://mcpfortrello.com/mcp</code></li>
  <li>Authorize with your Trello account when prompted</li>
  <li>Start using Trello from Claude!</li>
</ol>
</div>

<h2>What can it do?</h2>
<p>Full Trello API access — boards, lists, cards, labels, comments, checklists, attachments, custom fields, search, and more. 43 tools total.</p>

<div class="footer">
  <p>Open source: <a href="https://github.com/michaelpryor/mcpfortrello">github.com/michaelpryor/mcpfortrello</a></p>
  <p>MIT License</p>
</div>
</body></html>`;

// Default handler for non-MCP routes
const defaultHandler: ExportedHandler<Env> = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    // Landing page
    if (path === "/" || path === "") {
      return new Response(LANDING_HTML, {
        headers: { "Content-Type": "text/html" },
      });
    }

    // OAuth authorize — redirect to Trello
    if (path === "/authorize") {
      return handleAuthorize(request, env);
    }

    // Trello callback — serves HTML that captures the token fragment
    if (path === "/callback" && request.method === "GET") {
      return handleCallbackPage();
    }

    // Trello callback completion — receives token via POST from the callback page
    if (path === "/callback/complete" && request.method === "POST") {
      return handleCallbackComplete(request, env);
    }

    return new Response("Not found", { status: 404 });
  },
};

// OAuth Provider — handles /mcp, /token, /register, /.well-known/*
export default new OAuthProvider({
  apiRoute: "/mcp",
  apiHandler: TrelloMCPAgent.serve("/mcp", { binding: "MCP_OBJECT" }),
  defaultHandler,
  authorizeEndpoint: "/authorize",
  tokenEndpoint: "/token",
  clientRegistrationEndpoint: "/register",
});
