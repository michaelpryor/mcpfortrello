import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { TrelloClient } from "../trello-client.js";

export function registerBoardMemberTools(server: McpServer, client: TrelloClient): void {
  server.tool(
    "add_board_member",
    "Add or invite a member to a board",
    {
      board_id: z.string().describe("The board ID"),
      member_id: z.string().optional().describe("Member ID (use this or email)"),
      email: z.string().email().optional().describe("Email to invite (use this or member_id)"),
      type: z.enum(["admin", "normal", "observer"]).optional().describe("Member type (default: normal)"),
    },
    async ({ board_id, member_id, email, type }) => {
      if (!member_id && !email) {
        return { content: [{ type: "text" as const, text: "Provide either member_id or email" }], isError: true };
      }
      const body: Record<string, unknown> = {};
      if (type) body.type = type;
      if (email) body.email = email;

      const path = member_id
        ? `/boards/${board_id}/members/${member_id}`
        : `/boards/${board_id}/members`;

      const result = await client.put(path, body);
      return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    "remove_board_member",
    "Remove a member from a board",
    {
      board_id: z.string().describe("The board ID"),
      member_id: z.string().describe("The member ID to remove"),
    },
    async ({ board_id, member_id }) => {
      await client.delete(`/boards/${board_id}/members/${member_id}`);
      return { content: [{ type: "text" as const, text: `Member ${member_id} removed from board ${board_id}` }] };
    },
  );
}
