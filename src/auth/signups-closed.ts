/** Official Trello MCP server, used wherever a person is told where to connect. */
export const OFFICIAL_MCP_URL = "https://mcp.trello.com/v1";

export const SIGNUPS_CLOSED_MESSAGE =
  "New connections to mcpfortrello.com are closed. Existing connections keep working. Trello now has an official MCP server at https://mcp.trello.com/v1.";

const SIGNUPS_CLOSED_HTML = `<!DOCTYPE html>
<html><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MCP for Trello - New connections closed</title>
<style>
  body{font-family:system-ui,-apple-system,sans-serif;max-width:640px;margin:60px auto;padding:0 20px;background:#1a1a2e;color:#e0e0e0;line-height:1.6}
  h1{color:#00d4aa;margin-bottom:8px}
  a{color:#00d4aa}
  .notice{border:1px solid #00d4aa;border-radius:8px;padding:16px 20px;margin:28px 0;background:#20203c}
  .notice p{margin:0}
</style>
</head><body>
<h1>New connections are closed</h1>
<div class="notice">
<p>mcpfortrello.com is no longer accepting new connections. Existing connections keep working. mcpfortrello.com shuts down on March 15, 2027.</p>
</div>
<p>Use Trello's official MCP server at <a href="${OFFICIAL_MCP_URL}">${OFFICIAL_MCP_URL}</a>.</p>
</body></html>`;

export function signupsClosedPage(): Response {
  return new Response(SIGNUPS_CLOSED_HTML, {
    status: 403,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "X-Frame-Options": "DENY",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export function signupsClosedJson(extraHeaders?: HeadersInit): Response {
  return Response.json(
    { error: SIGNUPS_CLOSED_MESSAGE },
    { status: 403, headers: extraHeaders },
  );
}

export function signupsClosedOAuthError(
  request: Request,
  error: string,
): Response {
  const headers = new Headers({ "Content-Type": "application/json" });
  const origin = request.headers.get("Origin");
  if (origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "*");
    headers.set("Access-Control-Allow-Headers", "Authorization, *");
  }
  return new Response(
    JSON.stringify({
      error,
      error_description: SIGNUPS_CLOSED_MESSAGE,
    }),
    { status: 403, headers },
  );
}

/**
 * Refuses requests that would create a new OAuth client or finish a new grant.
 * Refresh-token grants, revocation, discovery, and /mcp stay on the provider.
 */
export async function refuseNewSignIn(
  request: Request,
): Promise<Response | null> {
  const url = new URL(request.url);

  if (url.pathname === "/register") {
    if (request.method === "OPTIONS") {
      return null;
    }
    return signupsClosedOAuthError(request, "access_denied");
  }

  if (url.pathname === "/token" && request.method === "POST") {
    const grantType = await readGrantType(request);
    if (grantType === "authorization_code") {
      return signupsClosedOAuthError(request, "invalid_grant");
    }
  }

  return null;
}

async function readGrantType(request: Request): Promise<string | null> {
  const contentType = request.headers.get("Content-Type") || "";
  if (!contentType.includes("application/x-www-form-urlencoded")) {
    return null;
  }
  try {
    const formData = await request.clone().formData();
    const grantType = formData.get("grant_type");
    return typeof grantType === "string" ? grantType : null;
  } catch {
    return null;
  }
}
