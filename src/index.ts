import { OAuthProvider } from "@cloudflare/workers-oauth-provider";
import { TrelloMCPAgent } from "./trello-mcp-agent.js";
import { handleAuthorize } from "./auth/authorize.js";
import { handleCallbackPage, handleCallbackComplete } from "./auth/callback.js";
import { refuseNewSignIn } from "./auth/signups-closed.js";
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
<p>This server is still running for existing connections to <code>https://mcpfortrello.com/mcp</code>. New connections are closed. mcpfortrello.com shuts down on March 15, 2027. Trello now has an official MCP server at <a href="https://mcp.trello.com/v1">https://mcp.trello.com/v1</a>.</p>
</div>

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

    // New sign-ins are closed. Existing grants keep working through /token and /mcp.
    if (path === "/authorize") {
      return handleAuthorize(request, env);
    }

    if (path === "/callback" && request.method === "GET") {
      return handleCallbackPage();
    }

    if (path === "/callback/complete" && request.method === "POST") {
      return handleCallbackComplete(request, env);
    }

    return new Response("Not found", { status: 404 });
  },
};

// OAuth Provider — handles /mcp, /token, /register, /.well-known/*
// Registration stays configured so discovery metadata remains usable for refresh.
const oauthProvider = new OAuthProvider({
  apiRoute: "/mcp",
  apiHandler: TrelloMCPAgent.serve("/mcp", { binding: "MCP_OBJECT" }),
  defaultHandler,
  authorizeEndpoint: "/authorize",
  tokenEndpoint: "/token",
  clientRegistrationEndpoint: "/register",
});

async function handleFetch(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
): Promise<Response> {
  const refused = await refuseNewSignIn(request);
  if (refused) {
    return refused;
  }
  return oauthProvider.fetch(request, env, ctx);
}

export default {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const response = await handleFetch(request, env, ctx);
    // WebSocket upgrades cannot be reconstructed as a normal Response.
    if (response.status === 101 || (response as Response & { webSocket?: unknown }).webSocket) {
      return response;
    }
    const secured = new Response(response.body, response);
    const defaults: Record<string, string> = {
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Frame-Options": "DENY",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    };
    const type = (response.headers.get("Content-Type") ?? "").toLowerCase();
    if (type.startsWith("text/html")) {
      defaults["Content-Security-Policy"] = "frame-ancestors 'none'";
      defaults["Content-Security-Policy-Report-Only"] =
        "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
    } else {
      defaults["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'";
    }
    for (const [name, value] of Object.entries(defaults)) {
      if (!secured.headers.has(name)) secured.headers.set(name, value);
    }
    return secured;
  },
};
