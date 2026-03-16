import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { TrelloClient } from "../trello-client.js";

export function registerChecklistTools(server: McpServer, client: TrelloClient): void {
  server.tool(
    "get_card_checklists",
    "Get all checklists on a card",
    { card_id: z.string().describe("The card ID") },
    async ({ card_id }) => {
      const checklists = await client.get(`/cards/${card_id}/checklists`);
      return { content: [{ type: "text" as const, text: JSON.stringify(checklists, null, 2) }] };
    },
  );

  server.tool(
    "create_checklist",
    "Create a checklist on a card",
    {
      card_id: z.string().describe("The card ID"),
      name: z.string().describe("Checklist name"),
      pos: z.string().optional().describe("Position: 'top', 'bottom', or a positive number"),
    },
    async ({ card_id, name, pos }) => {
      const body: Record<string, unknown> = { idCard: card_id, name };
      if (pos !== undefined) body.pos = pos;
      const checklist = await client.post("/checklists", body);
      return { content: [{ type: "text" as const, text: JSON.stringify(checklist, null, 2) }] };
    },
  );

  server.tool(
    "delete_checklist",
    "Delete a checklist",
    { checklist_id: z.string().describe("The checklist ID") },
    async ({ checklist_id }) => {
      await client.delete(`/checklists/${checklist_id}`);
      return { content: [{ type: "text" as const, text: `Checklist ${checklist_id} deleted` }] };
    },
  );

  server.tool(
    "add_checkitem",
    "Add an item to a checklist",
    {
      checklist_id: z.string().describe("The checklist ID"),
      name: z.string().describe("Check item text"),
      pos: z.string().optional().describe("Position: 'top', 'bottom', or a positive number"),
      checked: z.boolean().optional().describe("Initial checked state (default false)"),
    },
    async ({ checklist_id, name, pos, checked }) => {
      const body: Record<string, unknown> = { name };
      if (pos !== undefined) body.pos = pos;
      if (checked !== undefined) body.checked = checked;
      const item = await client.post(`/checklists/${checklist_id}/checkItems`, body);
      return { content: [{ type: "text" as const, text: JSON.stringify(item, null, 2) }] };
    },
  );

  server.tool(
    "update_checkitem",
    "Update a check item (toggle state, rename, reposition)",
    {
      card_id: z.string().describe("The card ID the checklist is on"),
      checkitem_id: z.string().describe("The check item ID"),
      name: z.string().optional().describe("New text"),
      state: z.enum(["complete", "incomplete"]).optional().describe("Check state"),
      pos: z.string().optional().describe("Position: 'top', 'bottom', or a positive number"),
    },
    async ({ card_id, checkitem_id, name, state, pos }) => {
      const body: Record<string, unknown> = {};
      if (name !== undefined) body.name = name;
      if (state !== undefined) body.state = state;
      if (pos !== undefined) body.pos = pos;
      const item = await client.put(`/cards/${card_id}/checkItem/${checkitem_id}`, body);
      return { content: [{ type: "text" as const, text: JSON.stringify(item, null, 2) }] };
    },
  );
}
