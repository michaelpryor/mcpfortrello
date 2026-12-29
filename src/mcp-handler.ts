import { TrelloMCPAgentV2 } from "./trello-mcp-agent.js";
import { sessionNotFoundResponse } from "./session-retention.js";
import type { Env } from "./types.js";

const mcpServeHandler = TrelloMCPAgentV2.serve("/mcp", { binding: "MCP_OBJECT" });

/**
 * Streamable HTTP handler that returns the library 404 for unknown or expired
 * session IDs before the agents library attaches to a Durable Object.
 */
export const mcpApiHandler = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method === "POST") {
      const sessionId = request.headers.get("mcp-session-id");
      if (sessionId) {
        const id = env.MCP_OBJECT.idFromName(`streamable-http:${sessionId}`);
        const stub = env.MCP_OBJECT.get(id) as DurableObjectStub<TrelloMCPAgentV2>;
        try {
          const active = await stub.ensureSessionActive();
          if (!active) {
            return sessionNotFoundResponse();
          }
        } catch {
          return sessionNotFoundResponse();
        }
      }
    }

    return mcpServeHandler.fetch(request, env, ctx);
  },
};
