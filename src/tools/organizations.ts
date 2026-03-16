import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { TrelloClient } from "../trello-client.js";

export function registerOrganizationTools(server: McpServer, client: TrelloClient): void {
  server.tool(
    "get_organizations",
    "List the authenticated user's workspaces (organizations)",
    {},
    async () => {
      const orgs = await client.get("/members/me/organizations", {
        fields: "id,name,displayName,url",
      });
      return { content: [{ type: "text" as const, text: JSON.stringify(orgs, null, 2) }] };
    },
  );

  server.tool(
    "get_organization_boards",
    "List all boards in a workspace",
    { organization_id: z.string().describe("Organization/workspace ID") },
    async ({ organization_id }) => {
      const boards = await client.get(`/organizations/${organization_id}/boards`, {
        fields: "id,name,desc,closed,url",
        filter: "open",
      });
      return { content: [{ type: "text" as const, text: JSON.stringify(boards, null, 2) }] };
    },
  );
}
