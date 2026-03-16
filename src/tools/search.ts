import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { TrelloClient } from "../trello-client.js";

export function registerSearchTools(server: McpServer, client: TrelloClient): void {
  server.tool(
    "search",
    "Full-text search across Trello (cards, boards, members). Supports Trello search operators like list:, label:, @member, is:open, is:archived, has:attachments, due:day, etc. Important: to scope search to a specific board, use the board_ids parameter instead of the board: query operator (the operator breaks on board names with spaces).",
    {
      query: z.string().describe("Search query. Supports Trello operators like 'label:bug is:open'. Do NOT use board: operator — use the board_ids parameter instead."),
      modelTypes: z.string().optional().describe("Comma-separated types to search: cards, boards, organizations (default: cards)"),
      board_ids: z.string().optional().describe("Comma-separated board IDs to limit search scope. Preferred over the board: query operator."),
      cards_limit: z.number().optional().describe("Max card results (default 10, max 1000)"),
      partial: z.boolean().optional().describe("Match partial words (default false)"),
    },
    async ({ query, modelTypes, board_ids, cards_limit, partial }) => {
      const params: Record<string, string> = { query };
      if (modelTypes) params.modelTypes = modelTypes;
      if (board_ids) params.idBoards = board_ids;
      if (cards_limit) params.cards_limit = String(cards_limit);
      if (partial) params.partial = "true";
      const results = await client.get("/search", params);
      return { content: [{ type: "text" as const, text: JSON.stringify(results, null, 2) }] };
    },
  );
}
