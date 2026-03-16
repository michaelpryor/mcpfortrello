import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { TrelloClient } from "../trello-client.js";

export function registerMemberTools(server: McpServer, client: TrelloClient): void {
  server.tool(
    "get_me",
    "Get the authenticated user's profile",
    {},
    async () => {
      const member = await client.get("/members/me", {
        fields: "id,fullName,username,email,url,avatarUrl",
      });
      return { content: [{ type: "text" as const, text: JSON.stringify(member, null, 2) }] };
    },
  );

  server.tool(
    "get_member",
    "Get a member's profile by ID or username",
    { member_id: z.string().describe("Member ID or username") },
    async ({ member_id }) => {
      const member = await client.get(`/members/${member_id}`, {
        fields: "id,fullName,username,avatarUrl",
      });
      return { content: [{ type: "text" as const, text: JSON.stringify(member, null, 2) }] };
    },
  );
}
