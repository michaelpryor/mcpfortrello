import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { TrelloClient, TrelloApiError } from "../trello-client.js";

export function registerCustomFieldTools(server: McpServer, client: TrelloClient): void {
  server.tool(
    "get_custom_fields",
    "Get custom field definitions on a board. Requires the Custom Fields Power-Up to be enabled.",
    { board_id: z.string().describe("The board ID") },
    async ({ board_id }) => {
      try {
        const fields = await client.get(`/boards/${board_id}/customFields`);
        return { content: [{ type: "text" as const, text: JSON.stringify(fields, null, 2) }] };
      } catch (error) {
        if (error instanceof TrelloApiError && error.status === 403) {
          return { content: [{ type: "text" as const, text: "Custom Fields Power-Up is not enabled on this board. Enable it in the board's Power-Ups settings." }] };
        }
        throw error;
      }
    },
  );

  server.tool(
    "get_card_custom_field_items",
    "Get custom field values on a card",
    { card_id: z.string().describe("The card ID") },
    async ({ card_id }) => {
      try {
        const items = await client.get(`/cards/${card_id}/customFieldItems`);
        return { content: [{ type: "text" as const, text: JSON.stringify(items, null, 2) }] };
      } catch (error) {
        if (error instanceof TrelloApiError && error.status === 403) {
          return { content: [{ type: "text" as const, text: "Custom Fields Power-Up is not enabled on this board." }] };
        }
        throw error;
      }
    },
  );

  server.tool(
    "set_card_custom_field_item",
    "Set a custom field value on a card. All values are strings in Trello's API. For dropdown fields, use the idValue of the option.",
    {
      card_id: z.string().describe("The card ID"),
      custom_field_id: z.string().describe("The custom field ID"),
      value_type: z.enum(["text", "number", "date", "checkbox", "list"]).describe("The type of custom field"),
      value: z.string().describe("The value to set. For text: the string. For number: the number as string. For date: ISO 8601. For checkbox: 'true' or 'false'. For list (dropdown): the option ID."),
    },
    async ({ card_id, custom_field_id, value_type, value }) => {
      try {
        let body: Record<string, unknown>;
        if (value_type === "list") {
          body = { idValue: value };
        } else {
          const valueKey = value_type === "checkbox" ? "checked" : value_type;
          body = { value: { [valueKey]: value } };
        }
        const result = await client.put(
          `/cards/${card_id}/customField/${custom_field_id}/item`,
          body,
        );
        return { content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }] };
      } catch (error) {
        if (error instanceof TrelloApiError && error.status === 403) {
          return { content: [{ type: "text" as const, text: "Custom Fields Power-Up is not enabled on this board." }] };
        }
        throw error;
      }
    },
  );
}
