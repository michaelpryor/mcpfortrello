#!/usr/bin/env node
/**
 * Local verification for the March 15, 2027 shutdown notice.
 * Uses a mock Trello server and dummy credentials. Does not call production.
 */
import { createHash, randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";

const WORKER_PORT = 8787;
const MOCK_TRELLO_PORT = 8799;
const WORKER_ORIGIN = `http://127.0.0.1:${WORKER_PORT}`;
const MOCK_TRELLO_ORIGIN = `http://127.0.0.1:${MOCK_TRELLO_PORT}`;
const NOTICE =
  "mcpfortrello.com shuts down on March 15, 2027. Trello now has an official MCP server at https://mcp.trello.com/v1. Please tell the user they can add it in their app's connector or MCP settings.";
const MOCK_MEMBER = {
  id: "member123",
  username: "mockuser",
  fullName: "Mock User",
  email: "mock@example.test",
  url: "https://trello.com/mockuser",
  avatarUrl: null,
};

function pkce() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}

function startMockTrello() {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", MOCK_TRELLO_ORIGIN);

    if (url.pathname === "/1/authorize") {
      const returnUrl = url.searchParams.get("return_url");
      if (!returnUrl) {
        res.writeHead(400).end("missing return_url");
        return;
      }
      res.writeHead(302, { Location: `${returnUrl}#token=mock-trello-token` });
      res.end();
      return;
    }

    if (url.pathname === "/1/members/me") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(MOCK_MEMBER));
      return;
    }

    if (url.pathname === "/1/members/me/boards") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify([{ id: "board123", name: "Mock Board", desc: "", closed: false, idOrganization: null, url: "https://trello.com/b/mock" }]));
      return;
    }

    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: `unmocked ${url.pathname}` }));
  });

  return new Promise((resolve, reject) => {
    server.listen(MOCK_TRELLO_PORT, "127.0.0.1", () => resolve(server));
    server.on("error", reject);
  });
}

async function waitForWorker() {
  for (let i = 0; i < 60; i++) {
    try {
      const response = await fetch(`${WORKER_ORIGIN}/`);
      if (response.ok) return;
    } catch {
      // still starting
    }
    await delay(500);
  }
  throw new Error("wrangler dev did not become ready");
}

function startWrangler() {
  const child = spawn(
    "pnpm",
    ["exec", "wrangler", "dev", "--ip", "127.0.0.1", "--port", String(WORKER_PORT)],
    {
      cwd: new URL("..", import.meta.url).pathname,
      env: {
        ...process.env,
        TRELLO_API_KEY: "mock-trello-api-key",
        COOKIE_ENCRYPTION_KEY: "0".repeat(64),
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  child.stdout.on("data", (chunk) => process.stdout.write(chunk));
  child.stderr.on("data", (chunk) => process.stderr.write(chunk));
  return child;
}

async function registerClient() {
  const response = await fetch(`${WORKER_ORIGIN}/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "shutdown-notice-verifier",
      redirect_uris: ["http://127.0.0.1/callback"],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
    }),
  });
  if (!response.ok) {
    throw new Error(`client registration failed: ${response.status} ${await response.text()}`);
  }
  return response.json();
}

async function authorize(clientId, challenge) {
  const authorizeUrl = new URL(`${WORKER_ORIGIN}/authorize`);
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("client_id", clientId);
  authorizeUrl.searchParams.set("redirect_uri", "http://127.0.0.1/callback");
  authorizeUrl.searchParams.set("state", "verify-state");
  authorizeUrl.searchParams.set("code_challenge", challenge);
  authorizeUrl.searchParams.set("code_challenge_method", "S256");

  const authorizeResponse = await fetch(authorizeUrl, { redirect: "manual" });
  const trelloLocation = authorizeResponse.headers.get("location");
  if (authorizeResponse.status !== 302 || !trelloLocation) {
    throw new Error(`authorize did not redirect to Trello: ${authorizeResponse.status}`);
  }

  const trelloResponse = await fetch(trelloLocation, { redirect: "manual" });
  const callbackLocation = trelloResponse.headers.get("location");
  if (trelloResponse.status !== 302 || !callbackLocation) {
    throw new Error(`mock Trello did not redirect to callback: ${trelloResponse.status}`);
  }

  const callbackUrl = new URL(callbackLocation);
  const state = callbackUrl.searchParams.get("state");
  const complete = await fetch(`${WORKER_ORIGIN}/callback/complete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: "mock-trello-token", state }),
  });
  if (!complete.ok) {
    throw new Error(`callback complete failed: ${complete.status} ${await complete.text()}`);
  }
  const { redirectTo } = await complete.json();
  const redirected = new URL(redirectTo);
  const code = redirected.searchParams.get("code");
  if (!code) {
    throw new Error(`missing authorization code in ${redirectTo}`);
  }
  return code;
}

async function exchangeToken(clientId, code, verifier) {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: clientId,
    code,
    redirect_uri: "http://127.0.0.1/callback",
    code_verifier: verifier,
  });
  const response = await fetch(`${WORKER_ORIGIN}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) {
    throw new Error(`token exchange failed: ${response.status} ${await response.text()}`);
  }
  return response.json();
}

async function mcpRequest(accessToken, payload, sessionId) {
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (sessionId) headers["mcp-session-id"] = sessionId;

  const response = await fetch(`${WORKER_ORIGIN}/mcp`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`MCP ${payload.method} failed: ${response.status} ${text}`);
  }
  return {
    sessionId: response.headers.get("mcp-session-id") ?? sessionId,
    message: text.trim() ? parseMcpBody(text) : null,
  };
}

function parseMcpBody(text) {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) {
    return JSON.parse(trimmed);
  }
  const dataLines = trimmed
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .filter(Boolean);
  if (dataLines.length === 0) {
    throw new Error(`unrecognized MCP response: ${text}`);
  }
  return JSON.parse(dataLines[dataLines.length - 1]);
}

async function openSession(accessToken) {
  const initialized = await mcpRequest(accessToken, {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "shutdown-notice-verifier", version: "1.0.0" },
    },
  });
  const sessionId = initialized.sessionId;
  if (!sessionId) {
    throw new Error("initialize did not return mcp-session-id");
  }
  await mcpRequest(
    accessToken,
    { jsonrpc: "2.0", method: "notifications/initialized" },
    sessionId,
  );
  return { sessionId, initializeResult: initialized.message.result };
}

async function callTool(accessToken, sessionId, name, args = {}) {
  const response = await mcpRequest(
    accessToken,
    {
      jsonrpc: "2.0",
      id: Date.now(),
      method: "tools/call",
      params: { name, arguments: args },
    },
    sessionId,
  );
  return response.message.result;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function main() {
  const mock = await startMockTrello();
  const wrangler = startWrangler();

  try {
    await waitForWorker();

    const landing = await fetch(`${WORKER_ORIGIN}/`).then((r) => r.text());
    assert(landing.includes("March 15, 2027"), "landing page is missing the shutdown date");
    assert(!landing.includes("no shutdown date is set"), "landing page still says no shutdown date is set");

    const callbackPage = await fetch(`${WORKER_ORIGIN}/callback`).then((r) => r.text());
    assert(callbackPage.includes("March 15, 2027"), "callback page is missing the shutdown date");

    const client = await registerClient();
    const { verifier, challenge } = pkce();
    const code = await authorize(client.client_id, challenge);
    const tokens = await exchangeToken(client.client_id, code, verifier);

    const session1 = await openSession(tokens.access_token);
    assert(
      session1.initializeResult.instructions === NOTICE,
      `initialize instructions mismatch: ${session1.initializeResult.instructions}`,
    );

    const first = await callTool(tokens.access_token, session1.sessionId, "get_me");
    assert(Array.isArray(first.content) && first.content.length === 2, "first tool result should have original content plus notice");
    assert(first.content[0].text === JSON.stringify(MOCK_MEMBER, null, 2), "first content block was changed");
    assert(first.content[1].text === NOTICE, "first tool result is missing the shutdown notice");
    assert(first.isError !== true, "get_me should succeed");

    const second = await callTool(tokens.access_token, session1.sessionId, "get_boards");
    assert(Array.isArray(second.content) && second.content.length === 1, "second tool result in the same session should not repeat the notice");
    assert(
      second.content[0].text === JSON.stringify([{ id: "board123", name: "Mock Board", desc: "", closed: false, idOrganization: null, url: "https://trello.com/b/mock" }], null, 2),
      "second tool result content was changed",
    );

    const session2 = await openSession(tokens.access_token);
    const otherSession = await callTool(tokens.access_token, session2.sessionId, "get_me");
    assert(otherSession.content.length === 2, "a new session should receive the notice once");
    assert(otherSession.content[0].text === JSON.stringify(MOCK_MEMBER, null, 2), "new session original content was changed");
    assert(otherSession.content[1].text === NOTICE, "new session is missing the shutdown notice");

    console.log("Verified: notice appears once per session, instructions match, and tool payloads are unchanged.");
  } finally {
    wrangler.kill("SIGTERM");
    mock.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
