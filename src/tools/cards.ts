import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { TrelloClient } from "../trello-client.js";

const cardRoleEnum = z.enum(["board", "link", "mirror", "separator"]).optional()
  .describe("Card display role. Use 'board' with a Trello board URL as name to render as a board link. Use 'link' with an external URL to render as a rich preview. Use 'mirror' with a Trello card URL. Use 'separator' for a visual divider.");

export function registerCardTools(server: McpServer, client: TrelloClient): void {
  server.tool(
    "get_cards",
    "Get all cards in a list or on a board. Provide either list_id or board_id.",
    {
      list_id: z.string().optional().describe("The list ID (use this or board_id)"),
      board_id: z.string().optional().describe("The board ID (use this or list_id)"),
    },
    async ({ list_id, board_id }) => {
      if (!list_id && !board_id) {
        return { content: [{ type: "text" as const, text: "Provide either list_id or board_id" }], isError: true };
      }
      const path = list_id ? `/lists/${list_id}/cards` : `/boards/${board_id}/cards`;
      const cards = await client.get(path, {
        fields: "id,name,desc,closed,idList,idBoard,url,pos,due,labels,cardRole",
      });
      return { content: [{ type: "text" as const, text: JSON.stringify(cards, null, 2) }] };
    },
  );

  server.tool(
    "get_card",
    "Get a card by ID with full details",
    { card_id: z.string().describe("The card ID") },
    async ({ card_id }) => {
      const card = await client.get(`/cards/${card_id}`, {
        fields: "id,name,desc,closed,idList,idBoard,url,pos,due,start,dueComplete,labels,idMembers,cardRole,cover",
        members: "true",
        member_fields: "id,fullName,username",
        checklists: "all",
        checklist_fields: "id,name,pos",
        attachments: "true",
        attachment_fields: "id,name,url,bytes,mimeType,date",
      });
      return { content: [{ type: "text" as const, text: JSON.stringify(card, null, 2) }] };
    },
  );

  server.tool(
    "create_card",
    "Create a new card. For smart cards (board links, rich link previews, mirrors), set the URL as the name and use the appropriate cardRole.",
    {
      idList: z.string().describe("The list ID to create the card in"),
      name: z.string().describe("Card name. For smart cards, set this to the URL"),
      desc: z.string().optional().describe("Card description (Markdown supported)"),
      pos: z.string().optional().describe("Position: 'top', 'bottom', or a positive number"),
      due: z.string().optional().describe("Due date in ISO 8601 format"),
      start: z.string().optional().describe("Start date in ISO 8601 format"),
      idMembers: z.string().optional().describe("Comma-separated member IDs"),
      idLabels: z.string().optional().describe("Comma-separated label IDs"),
      cardRole: cardRoleEnum,
    },
    async ({ idList, name, desc, pos, due, start, idMembers, idLabels, cardRole }) => {
      const body: Record<string, unknown> = { idList, name };
      if (desc !== undefined) body.desc = desc;
      if (pos !== undefined) body.pos = pos;
      if (due !== undefined) body.due = due;
      if (start !== undefined) body.start = start;
      if (idMembers !== undefined) body.idMembers = idMembers;
      if (idLabels !== undefined) body.idLabels = idLabels;
      if (cardRole !== undefined) body.cardRole = cardRole;
      const card = await client.post("/cards", body);
      return { content: [{ type: "text" as const, text: JSON.stringify(card, null, 2) }] };
    },
  );

  server.tool(
    "update_card",
    "Update a card's attributes",
    {
      card_id: z.string().describe("The card ID"),
      name: z.string().optional().describe("New card name"),
      desc: z.string().optional().describe("New description"),
      closed: z.boolean().optional().describe("Archive/unarchive the card"),
      idList: z.string().optional().describe("Move to a different list"),
      idBoard: z.string().optional().describe("Move to a different board"),
      pos: z.string().optional().describe("Position: 'top', 'bottom', or a positive number"),
      due: z.string().optional().describe("Due date in ISO 8601 format (null to remove)"),
      start: z.string().optional().describe("Start date in ISO 8601 format (null to remove)"),
      dueComplete: z.boolean().optional().describe("Mark due date as complete"),
      idMembers: z.string().optional().describe("Comma-separated member IDs (replaces all)"),
      idLabels: z.string().optional().describe("Comma-separated label IDs (replaces all)"),
      cardRole: cardRoleEnum,
    },
    async ({ card_id, ...fields }) => {
      const body: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(fields)) {
        if (value !== undefined) body[key] = value;
      }
      const card = await client.put(`/cards/${card_id}`, body);
      return { content: [{ type: "text" as const, text: JSON.stringify(card, null, 2) }] };
    },
  );

  server.tool(
    "set_card_cover",
    "Set or remove a card's cover image or color",
    {
      card_id: z.string().describe("The card ID"),
      idAttachment: z.string().optional().describe("Attachment ID to use as cover image (use get_attachments to find IDs)"),
      color: z.enum(["yellow", "purple", "blue", "red", "green", "orange", "black", "sky", "pink", "lime"]).optional()
        .describe("Solid color cover (alternative to attachment)"),
      size: z.enum(["normal", "full"]).optional().default("full")
        .describe("Cover size: 'normal' shows header only, 'full' shows full image"),
      brightness: z.enum(["light", "dark"]).optional()
        .describe("Text brightness on cover. Auto-detected if omitted"),
      remove: z.boolean().optional().describe("Set to true to remove the cover entirely"),
    },
    async ({ card_id, idAttachment, color, size, brightness, remove }) => {
      if (remove) {
        const card = await client.put(`/cards/${card_id}`, { cover: { idAttachment: "", color: "", size: "normal", brightness: "light" } });
        return { content: [{ type: "text" as const, text: `Cover removed from card ${card_id}` }] };
      }
      if (!idAttachment && !color) {
        return { content: [{ type: "text" as const, text: "Provide either idAttachment or color" }], isError: true };
      }
      const cover: Record<string, unknown> = { size };
      if (idAttachment) cover.idAttachment = idAttachment;
      if (color) cover.color = color;
      if (brightness) cover.brightness = brightness;
      const card = await client.put(`/cards/${card_id}`, { cover });
      return { content: [{ type: "text" as const, text: JSON.stringify(card, null, 2) }] };
    },
  );

  server.tool(
    "delete_card",
    "Permanently delete a card",
    { card_id: z.string().describe("The card ID") },
    async ({ card_id }) => {
      await client.delete(`/cards/${card_id}`);
      return { content: [{ type: "text" as const, text: `Card ${card_id} deleted` }] };
    },
  );

  server.tool(
    "add_card_member",
    "Add a member to a card",
    {
      card_id: z.string().describe("The card ID"),
      member_id: z.string().describe("The member ID to add"),
    },
    async ({ card_id, member_id }) => {
      await client.post(`/cards/${card_id}/idMembers`, { value: member_id });
      return { content: [{ type: "text" as const, text: `Member ${member_id} added to card ${card_id}` }] };
    },
  );

  server.tool(
    "remove_card_member",
    "Remove a member from a card",
    {
      card_id: z.string().describe("The card ID"),
      member_id: z.string().describe("The member ID to remove"),
    },
    async ({ card_id, member_id }) => {
      await client.delete(`/cards/${card_id}/idMembers/${member_id}`);
      return { content: [{ type: "text" as const, text: `Member ${member_id} removed from card ${card_id}` }] };
    },
  );
}
