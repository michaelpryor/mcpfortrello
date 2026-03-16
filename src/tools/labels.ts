import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { TrelloClient } from "../trello-client.js";

const trelloColors = z.enum([
  "yellow", "purple", "blue", "red", "green", "orange",
  "black", "sky", "pink", "lime",
]).optional().describe("Label color");

export function registerLabelTools(server: McpServer, client: TrelloClient): void {
  server.tool(
    "get_labels",
    "Get all labels on a board",
    { board_id: z.string().describe("The board ID") },
    async ({ board_id }) => {
      const labels = await client.get(`/boards/${board_id}/labels`);
      return { content: [{ type: "text" as const, text: JSON.stringify(labels, null, 2) }] };
    },
  );

  server.tool(
    "create_label",
    "Create a label on a board",
    {
      board_id: z.string().describe("The board ID"),
      name: z.string().describe("Label name"),
      color: trelloColors,
    },
    async ({ board_id, name, color }) => {
      const body: Record<string, unknown> = { name, idBoard: board_id };
      if (color !== undefined) body.color = color;
      const label = await client.post("/labels", body);
      return { content: [{ type: "text" as const, text: JSON.stringify(label, null, 2) }] };
    },
  );

  server.tool(
    "update_label",
    "Update a label's name or color",
    {
      label_id: z.string().describe("The label ID"),
      name: z.string().optional().describe("New label name"),
      color: trelloColors,
    },
    async ({ label_id, name, color }) => {
      const body: Record<string, unknown> = {};
      if (name !== undefined) body.name = name;
      if (color !== undefined) body.color = color;
      const label = await client.put(`/labels/${label_id}`, body);
      return { content: [{ type: "text" as const, text: JSON.stringify(label, null, 2) }] };
    },
  );

  server.tool(
    "delete_label",
    "Delete a label from a board",
    { label_id: z.string().describe("The label ID") },
    async ({ label_id }) => {
      await client.delete(`/labels/${label_id}`);
      return { content: [{ type: "text" as const, text: `Label ${label_id} deleted` }] };
    },
  );

  server.tool(
    "add_label_to_card",
    "Add an existing label to a card",
    {
      card_id: z.string().describe("The card ID"),
      label_id: z.string().describe("The label ID to add"),
    },
    async ({ card_id, label_id }) => {
      await client.post(`/cards/${card_id}/idLabels`, { value: label_id });
      return { content: [{ type: "text" as const, text: `Label ${label_id} added to card ${card_id}` }] };
    },
  );

  server.tool(
    "remove_label_from_card",
    "Remove a label from a card",
    {
      card_id: z.string().describe("The card ID"),
      label_id: z.string().describe("The label ID to remove"),
    },
    async ({ card_id, label_id }) => {
      await client.delete(`/cards/${card_id}/idLabels/${label_id}`);
      return { content: [{ type: "text" as const, text: `Label ${label_id} removed from card ${card_id}` }] };
    },
  );
}
