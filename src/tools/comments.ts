import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { TrelloClient } from "../trello-client.js";

export function registerCommentTools(server: McpServer, client: TrelloClient): void {
  server.tool(
    "get_comments",
    "Get comments on a card",
    {
      card_id: z.string().describe("The card ID"),
      limit: z.number().optional().describe("Max comments to return (default 50)"),
    },
    async ({ card_id, limit }) => {
      const comments = await client.get(`/cards/${card_id}/actions`, {
        filter: "commentCard",
        limit: String(limit || 50),
      });
      return { content: [{ type: "text" as const, text: JSON.stringify(comments, null, 2) }] };
    },
  );

  server.tool(
    "add_comment",
    "Add a comment to a card",
    {
      card_id: z.string().describe("The card ID"),
      text: z.string().describe("Comment text"),
    },
    async ({ card_id, text }) => {
      const comment = await client.post(`/cards/${card_id}/actions/comments`, { text });
      return { content: [{ type: "text" as const, text: JSON.stringify(comment, null, 2) }] };
    },
  );

  server.tool(
    "update_comment",
    "Edit an existing comment on a card",
    {
      card_id: z.string().describe("The card ID"),
      comment_id: z.string().describe("The comment action ID"),
      text: z.string().describe("Updated comment text"),
    },
    async ({ card_id, comment_id, text }) => {
      const comment = await client.put(`/cards/${card_id}/actions/${comment_id}/comments`, { text });
      return { content: [{ type: "text" as const, text: JSON.stringify(comment, null, 2) }] };
    },
  );
}
