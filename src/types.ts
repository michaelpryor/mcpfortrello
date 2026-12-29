import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider";

export interface Env {
  OAUTH_KV: KVNamespace;
  TRELLO_API_KEY: string;
  COOKIE_ENCRYPTION_KEY: string;
  SESSION_STORAGE_KEY: string;
  MCP_OBJECT: DurableObjectNamespace;
  OAUTH_PROVIDER: OAuthHelpers;
}

export type TrelloProps = {
  trelloToken: string;
  trelloApiKey: string;
  [key: string]: unknown;
};
