import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { TrelloClient } from "../trello-client.js";

export function registerActionTools(server: McpServer, client: TrelloClient): void {
  server.tool(
    "get_actions",
    "Get activity history for a card or board. Filterable by action type (e.g., commentCard, updateCard, addMemberToCard, createCard).",
    {
      card_id: z.string().optional().describe("Card ID (use this or board_id)"),
      board_id: z.string().optional().describe("Board ID (use this or card_id)"),
      filter: z.string().optional().describe("Comma-separated action types to filter (e.g., 'commentCard,updateCard')"),
      limit: z.number().optional().describe("Max actions to return (default 50, max 1000)"),
    },
    async ({ card_id, board_id, filter, limit }) => {
      if (!card_id && !board_id) {
        return { content: [{ type: "text" as const, text: "Provide either card_id or board_id" }], isError: true };
      }
      const path = card_id ? `/cards/${card_id}/actions` : `/boards/${board_id}/actions`;
      const params: Record<string, string> = {};
      if (filter) params.filter = filter;
      if (limit) params.limit = String(limit);
      const actions = await client.get(path, params);
      return { content: [{ type: "text" as const, text: JSON.stringify(actions, null, 2) }] };
    },
  );
}
