import type { Env } from "../types.js";

export async function handleAuthorize(
  request: Request,
  env: Env,
): Promise<Response> {
  const oauthReqInfo = await env.OAUTH_PROVIDER.parseAuthRequest(request);
  if (!oauthReqInfo.clientId) {
    return new Response("Missing client_id", { status: 400 });
  }

  // Generate a random state parameter to link callback back to this OAuth request
  const state = crypto.randomUUID();

  // Store the OAuth request info in KV so the callback can complete the authorization
  await env.OAUTH_KV.put(`oauth_req:${state}`, JSON.stringify(oauthReqInfo), {
    expirationTtl: 600, // 10 minutes
  });

  // Build the Trello authorization URL
  const trelloAuthUrl = new URL(env.TRELLO_AUTHORIZE_URL ?? "https://trello.com/1/authorize");
  trelloAuthUrl.searchParams.set("key", env.TRELLO_API_KEY);
  trelloAuthUrl.searchParams.set("name", "MCP for Trello");
  trelloAuthUrl.searchParams.set("scope", "read,write");
  trelloAuthUrl.searchParams.set("response_type", "token");
  trelloAuthUrl.searchParams.set("expiration", "never");

  // Trello redirects back to return_url with the token in the URL fragment
  const callbackUrl = new URL("/callback", request.url);
  callbackUrl.searchParams.set("state", state);
  trelloAuthUrl.searchParams.set("return_url", callbackUrl.toString());

  return Response.redirect(trelloAuthUrl.toString(), 302);
}
