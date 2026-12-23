import type { OAuthHelpers } from "@cloudflare/workers-oauth-provider";

export interface Env {
  OAUTH_KV: KVNamespace;
  TRELLO_API_KEY: string;
  COOKIE_ENCRYPTION_KEY: string;
  MCP_OBJECT: DurableObjectNamespace;
  OAUTH_PROVIDER: OAuthHelpers;
  /** Optional override for local mock Trello. Production uses the default API origin. */
  TRELLO_API_BASE?: string;
  /** Optional override for local mock Trello authorize. Production uses trello.com. */
  TRELLO_AUTHORIZE_URL?: string;
}

export type TrelloProps = {
  trelloToken: string;
  trelloApiKey: string;
  [key: string]: unknown;
};
