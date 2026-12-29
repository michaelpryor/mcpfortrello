import { env, fetchMock, SELF } from "cloudflare:test";
import { listDurableObjectIds, runInDurableObject } from "cloudflare:test";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  SESSION_IDLE_TTL_MS,
  SESSION_LAST_ACTIVITY_KEY,
  isSealedProps,
} from "../src/session-retention.js";
import type { Env } from "../src/types.js";

const ORIGIN = "https://mcpfortrello.com";
const REDIRECT_URI = "https://client.example/callback";
const TRELLO_TOKEN = "trello-test-token-value";
const MOCK_MEMBER = {
  id: "member123",
  username: "mcp-tester",
  fullName: "MCP Tester",
  email: "tester@example.com",
  url: "https://trello.com/mcp-tester",
  avatarUrl: null,
};

type TokenResponse = {
  access_token: string;
  token_type: string;
};

type SessionStorageSnapshot = {
  keys: string[];
  props: unknown;
  initialized: unknown;
  lastActivityAt: unknown;
  tables: string[];
};

function base64Url(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (const byte of view) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function pkcePair(): Promise<{ verifier: string; challenge: string }> {
  const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return { verifier, challenge: base64Url(digest) };
}

function mockTrello(): void {
  fetchMock
    .get("https://api.trello.com")
    .intercept({ path: /\/1\/members\/me/ })
    .reply(200, MOCK_MEMBER)
    .times(20);
}

async function registerClient(): Promise<string> {
  const response = await SELF.fetch(`${ORIGIN}/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "session-retention-test",
      redirect_uris: [REDIRECT_URI],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    }),
  });
  expect(response.status).toBe(201);
  const body = (await response.json()) as { client_id: string };
  return body.client_id;
}

async function signIn(): Promise<string> {
  const clientId = await registerClient();
  const { verifier, challenge } = await pkcePair();
  const authorizeUrl = new URL(`${ORIGIN}/authorize`);
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("client_id", clientId);
  authorizeUrl.searchParams.set("redirect_uri", REDIRECT_URI);
  authorizeUrl.searchParams.set("code_challenge", challenge);
  authorizeUrl.searchParams.set("code_challenge_method", "S256");
  authorizeUrl.searchParams.set("state", "client-state");

  const authorizeResponse = await SELF.fetch(authorizeUrl, { redirect: "manual" });
  expect(authorizeResponse.status).toBe(302);
  const trelloLocation = authorizeResponse.headers.get("Location");
  expect(trelloLocation).toBeTruthy();
  const returnUrl = new URL(trelloLocation!).searchParams.get("return_url");
  expect(returnUrl).toBeTruthy();
  const oauthState = new URL(returnUrl!).searchParams.get("state");
  expect(oauthState).toBeTruthy();

  const callbackResponse = await SELF.fetch(`${ORIGIN}/callback/complete`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: TRELLO_TOKEN, state: oauthState }),
  });
  expect(callbackResponse.status).toBe(200);
  const callbackBody = (await callbackResponse.json()) as { redirectTo: string };
  const redirected = new URL(callbackBody.redirectTo);
  const code = redirected.searchParams.get("code");
  expect(code).toBeTruthy();

  const tokenResponse = await SELF.fetch(`${ORIGIN}/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: code!,
      redirect_uri: REDIRECT_URI,
      client_id: clientId,
      code_verifier: verifier,
    }),
  });
  const tokenText = await tokenResponse.text();
  expect(tokenResponse.status, tokenText).toBe(200);
  const tokens = JSON.parse(tokenText) as TokenResponse;
  expect(tokens.access_token).toBeTruthy();
  return tokens.access_token;
}

async function mcpPost(
  accessToken: string,
  body: unknown,
  sessionId?: string,
): Promise<Response> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    Accept: "application/json, text/event-stream",
    "Content-Type": "application/json",
  };
  if (sessionId) {
    headers["mcp-session-id"] = sessionId;
  }
  return SELF.fetch(`${ORIGIN}/mcp`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

async function readMcpBody(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) {
    return response.text();
  }

  const decoder = new TextDecoder();
  let body = "";
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    const chunk = await Promise.race([
      reader.read(),
      new Promise<{ done: true; value: undefined }>((resolve) =>
        setTimeout(() => resolve({ done: true, value: undefined }), 250),
      ),
    ]);
    if (chunk.value) {
      body += decoder.decode(chunk.value, { stream: true });
    }
    if (chunk.done || body.includes("jsonrpc")) {
      break;
    }
  }
  await reader.cancel().catch(() => undefined);
  return body;
}

async function initializeSession(accessToken: string): Promise<string> {
  const response = await mcpPost(accessToken, {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "session-retention-test", version: "1.0.0" },
    },
  });
  const body = await readMcpBody(response);
  expect(response.status, body).toBe(200);
  const sessionId = response.headers.get("mcp-session-id");
  expect(sessionId).toBeTruthy();

  const initialized = await mcpPost(
    accessToken,
    { jsonrpc: "2.0", method: "notifications/initialized" },
    sessionId!,
  );
  expect(initialized.status).toBe(202);
  return sessionId!;
}

async function callGetMe(accessToken: string, sessionId: string): Promise<string> {
  const response = await mcpPost(
    accessToken,
    {
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: { name: "get_me", arguments: {} },
    },
    sessionId,
  );
  const body = await readMcpBody(response);
  expect(response.status, body).toBe(200);
  return body;
}

function sessionStub(sessionId: string) {
  const typedEnv = env as unknown as Env;
  const id = typedEnv.MCP_OBJECT.idFromName(`streamable-http:${sessionId}`);
  return typedEnv.MCP_OBJECT.get(id);
}

async function readSessionStorage(sessionId: string): Promise<SessionStorageSnapshot> {
  return runInDurableObject(sessionStub(sessionId), async (_instance, state) => {
    const listed = await state.storage.list();
    const tables = state.storage.sql
      .exec<{ name: string }>(
        "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
      )
      .toArray()
      .map((row) => row.name);
    return {
      keys: [...listed.keys()],
      props: listed.get("props"),
      initialized: listed.get("initialized"),
      lastActivityAt: listed.get(SESSION_LAST_ACTIVITY_KEY),
      tables,
    };
  });
}

async function evictSession(sessionId: string): Promise<void> {
  // vitest-pool-workers 0.12 has no evictDurableObject helper. abort() tears
  // down the in-memory instance so the next request reconstructs from storage.
  try {
    await runInDurableObject(sessionStub(sessionId), async (_instance, state) => {
      state.abort("test eviction");
    });
  } catch {
    // abort() resets the Durable Object and rejects the in-flight callback.
  }
}

describe("MCP session retention", () => {
  beforeAll(() => {
    fetchMock.activate();
    fetchMock.disableNetConnect();
  });

  beforeEach(() => {
    mockTrello();
  });

  afterEach(() => {
    fetchMock.deactivate();
    fetchMock.activate();
    fetchMock.disableNetConnect();
  });

  it("creates a working session, survives eviction, expires, and accepts a new session after 404", async () => {
    const accessToken = await signIn();
    const sessionId = await initializeSession(accessToken);

    const firstCall = await callGetMe(accessToken, sessionId);
    expect(firstCall).toContain("mcp-tester");

    const stored = await readSessionStorage(sessionId);
    expect(stored.initialized).toBe(true);
    expect(typeof stored.lastActivityAt).toBe("number");
    expect(isSealedProps(stored.props)).toBe(true);
    expect(JSON.stringify(stored.props)).not.toContain(TRELLO_TOKEN);

    await evictSession(sessionId);

    const afterEviction = await callGetMe(accessToken, sessionId);
    expect(afterEviction).toContain("mcp-tester");

    const afterEvictionStorage = await readSessionStorage(sessionId);
    expect(isSealedProps(afterEvictionStorage.props)).toBe(true);
    expect(JSON.stringify(afterEvictionStorage.props)).not.toContain(TRELLO_TOKEN);

    const scheduledAlarm = await runInDurableObject(
      sessionStub(sessionId),
      async (_instance, state) => state.storage.getAlarm(),
    );
    expect(scheduledAlarm).toBeGreaterThan(Date.now());

    try {
      await runInDurableObject(sessionStub(sessionId), async (instance, state) => {
        await state.storage.put(
          SESSION_LAST_ACTIVITY_KEY,
          Date.now() - SESSION_IDLE_TTL_MS - 1000,
        );
        await instance.alarm();
      });
    } catch (error) {
      expect(String(error)).toContain("session discarded");
    }

    const expiredStorage = await readSessionStorage(sessionId);
    expect(expiredStorage.initialized).toBeUndefined();
    expect(expiredStorage.props).toBeUndefined();
    expect(expiredStorage.lastActivityAt).toBeUndefined();
    expect(expiredStorage.keys).not.toContain("props");
    expect(expiredStorage.keys).not.toContain("initialized");
    expect(expiredStorage.keys).not.toContain(SESSION_LAST_ACTIVITY_KEY);
    expect(expiredStorage.keys).not.toContain("shutdownNoticeShown");

    const stale = await mcpPost(
      accessToken,
      {
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: { name: "get_me", arguments: {} },
      },
      sessionId,
    );
    expect(stale.status).toBe(404);
    expect(await stale.json()).toEqual({
      jsonrpc: "2.0",
      error: { code: -32001, message: "Session not found" },
      id: null,
    });

    const afterStaleProbe = await readSessionStorage(sessionId);
    expect(afterStaleProbe.props).toBeUndefined();
    expect(afterStaleProbe.initialized).toBeUndefined();
    expect(afterStaleProbe.lastActivityAt).toBeUndefined();

    const unknown = await mcpPost(
      accessToken,
      {
        jsonrpc: "2.0",
        id: 4,
        method: "tools/list",
        params: {},
      },
      "missing-session-id",
    );
    expect(unknown.status).toBe(404);
    const unknownStorage = await readSessionStorage("missing-session-id");
    expect(unknownStorage.props).toBeUndefined();
    expect(unknownStorage.initialized).toBeUndefined();
    expect(unknownStorage.keys).toEqual([]);

    const replacementSessionId = await initializeSession(accessToken);
    expect(replacementSessionId).not.toBe(sessionId);
    const replacementCall = await callGetMe(accessToken, replacementSessionId);
    expect(replacementCall).toContain("mcp-tester");

    const ids = await listDurableObjectIds((env as unknown as Env).MCP_OBJECT);
    expect(ids.length).toBeGreaterThan(0);
  });

  it("returns 404 for an idle session before the cleanup alarm fires", async () => {
    const accessToken = await signIn();
    const sessionId = await initializeSession(accessToken);
    await callGetMe(accessToken, sessionId);

    await runInDurableObject(sessionStub(sessionId), async (_instance, state) => {
      await state.storage.put(
        SESSION_LAST_ACTIVITY_KEY,
        Date.now() - SESSION_IDLE_TTL_MS - 1000,
      );
    });

    const stale = await mcpPost(
      accessToken,
      {
        jsonrpc: "2.0",
        id: 5,
        method: "tools/call",
        params: { name: "get_me", arguments: {} },
      },
      sessionId,
    );
    expect(stale.status).toBe(404);
    expect(await stale.json()).toMatchObject({
      error: { code: -32001, message: "Session not found" },
    });

    const wiped = await readSessionStorage(sessionId);
    expect(wiped.props).toBeUndefined();
    expect(wiped.initialized).toBeUndefined();
    expect(wiped.lastActivityAt).toBeUndefined();

    const replacementSessionId = await initializeSession(accessToken);
    const replacementCall = await callGetMe(accessToken, replacementSessionId);
    expect(replacementCall).toContain("mcp-tester");
  });
});
