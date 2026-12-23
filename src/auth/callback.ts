import type { Env, TrelloProps } from "../types.js";

// Inline script hash for CSP — computed from the script below
// Update this if you change the inline script
const CALLBACK_SCRIPT = `
(function() {
  var hash = window.location.hash.substring(1);
  var params = new URLSearchParams(hash);
  var token = params.get('token');
  var state = new URLSearchParams(window.location.search).get('state');
  var statusEl = document.getElementById('status');
  if (!token) {
    statusEl.textContent = 'Authorization was denied or failed. You can close this window.';
    return;
  }
  statusEl.textContent = 'Completing authorization...';
  fetch('/callback/complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: token, state: state })
  }).then(function(r) {
    return r.json();
  }).then(function(d) {
    if (d.redirectTo) {
      window.location.href = d.redirectTo;
    } else {
      statusEl.textContent = 'Error: ' + (d.error || 'Unknown error');
    }
  }).catch(function(e) {
    statusEl.textContent = 'Error: ' + e.message;
  });
})();
`.trim();

function callbackPageHtml(scriptHash: string): string {
  return `<!DOCTYPE html>
<html><head>
<meta charset="utf-8">
<title>MCP for Trello - Authorizing</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${scriptHash}'; connect-src 'self'; style-src 'unsafe-inline'">
<style>body{font-family:system-ui;display:flex;justify-content:center;align-items:center;min-height:100vh;margin:0;background:#1a1a2e;color:#e0e0e0}#status{font-size:18px;text-align:center;padding:40px}.notice{max-width:520px;margin:24px auto 0;padding:0 20px;color:#888;font-size:14px;line-height:1.5;text-align:center}</style>
</head><body>
<div>
<div id="status">Processing authorization...</div>
<p class="notice">mcpfortrello.com shuts down on March 15, 2027. Trello now has an official MCP server at https://mcp.trello.com/v1.</p>
</div>
<script>${CALLBACK_SCRIPT}</script>
</body></html>`;
}

async function computeScriptHash(script: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(script);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = new Uint8Array(hashBuffer);
  return btoa(String.fromCharCode(...hashArray));
}

export async function handleCallbackPage(): Promise<Response> {
  const scriptHash = await computeScriptHash(CALLBACK_SCRIPT);
  return new Response(callbackPageHtml(scriptHash), {
    headers: {
      "Content-Type": "text/html",
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function handleCallbackComplete(
  request: Request,
  env: Env,
): Promise<Response> {
  const { token, state } = (await request.json()) as {
    token?: string;
    state?: string;
  };

  if (!token || !state) {
    return new Response("Missing token or state", { status: 400 });
  }

  // Retrieve the saved OAuth request info
  const oauthReqInfoStr = await env.OAUTH_KV.get(`oauth_req:${state}`);
  if (!oauthReqInfoStr) {
    return new Response("Invalid or expired state", { status: 400 });
  }
  const oauthReqInfo = JSON.parse(oauthReqInfoStr);

  // Clean up the state key
  await env.OAUTH_KV.delete(`oauth_req:${state}`);

  // Verify the Trello token works by fetching the user's profile
  const trelloApiBase = env.TRELLO_API_BASE ?? "https://api.trello.com/1";
  const memberResponse = await fetch(
    `${trelloApiBase}/members/me?key=${encodeURIComponent(env.TRELLO_API_KEY)}&token=${encodeURIComponent(token)}`,
  );
  if (!memberResponse.ok) {
    return new Response("Invalid Trello token", { status: 400 });
  }
  const member = (await memberResponse.json()) as { id: string; username: string };

  // Complete the OAuth 2.1 authorization — store Trello credentials in encrypted props
  const props: TrelloProps = {
    trelloToken: token,
    trelloApiKey: env.TRELLO_API_KEY,
  };

  const { redirectTo } = await env.OAUTH_PROVIDER.completeAuthorization({
    request: oauthReqInfo,
    userId: member.id,
    metadata: { label: `Trello: ${member.username}` },
    scope: oauthReqInfo.scope,
    props,
  });

  return Response.json({ redirectTo });
}
