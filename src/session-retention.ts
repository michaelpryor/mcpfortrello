import type { TrelloProps } from "./types.js";

/** Idle sessions are removed after 7 days without activity. */
export const SESSION_IDLE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const SESSION_LAST_ACTIVITY_KEY = "sessionLastActivityAt";

const SEALED_PROPS_VERSION = 1;

export type SealedProps = {
  v: typeof SEALED_PROPS_VERSION;
  iv: string;
  data: string;
};

export function isSealedProps(value: unknown): value is SealedProps {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const candidate = value as Partial<SealedProps>;
  return (
    candidate.v === SEALED_PROPS_VERSION &&
    typeof candidate.iv === "string" &&
    typeof candidate.data === "string"
  );
}

export function isSessionExpired(
  lastActivityAt: unknown,
  now = Date.now(),
  ttlMs = SESSION_IDLE_TTL_MS,
): boolean {
  return typeof lastActivityAt === "number" && now - lastActivityAt >= ttlMs;
}

export function sessionNotFoundResponse(): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      error: {
        code: -32001,
        message: "Session not found",
      },
      id: null,
    }),
    {
      status: 404,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, mcp-session-id",
        "Access-Control-Expose-Headers": "mcp-session-id",
      },
    },
  );
}

export async function sealProps(
  props: TrelloProps,
  secret: string,
): Promise<SealedProps> {
  const key = await importAesKey(secret);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(props ?? {}));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, encoded);
  return {
    v: SEALED_PROPS_VERSION,
    iv: bytesToBase64(iv),
    data: bytesToBase64(new Uint8Array(cipher)),
  };
}

export async function unsealProps(
  stored: unknown,
  secret: string,
): Promise<TrelloProps> {
  if (!isSealedProps(stored)) {
    if (isPlainProps(stored)) {
      return stored;
    }
    return {} as TrelloProps;
  }

  const key = await importAesKey(secret);
  const iv = base64ToBytes(stored.iv);
  const data = base64ToBytes(stored.data);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
  return JSON.parse(new TextDecoder().decode(plain)) as TrelloProps;
}

function isPlainProps(value: unknown): value is TrelloProps {
  return typeof value === "object" && value !== null && !isSealedProps(value);
}

async function importAesKey(secret: string): Promise<CryptoKey> {
  const raw = decodeSecret(secret);
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}

function decodeSecret(secret: string): Uint8Array {
  const trimmed = secret.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    const bytes = new Uint8Array(32);
    for (let i = 0; i < 32; i++) {
      bytes[i] = Number.parseInt(trimmed.slice(i * 2, i * 2 + 2), 16);
    }
    return bytes;
  }
  return new TextEncoder().encode(trimmed);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
