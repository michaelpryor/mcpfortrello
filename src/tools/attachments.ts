import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { TrelloClient } from "../trello-client.js";

export function registerAttachmentTools(server: McpServer, client: TrelloClient): void {
  server.tool(
    "get_attachments",
    "List all attachments on a card",
    { card_id: z.string().describe("The card ID") },
    async ({ card_id }) => {
      const attachments = await client.get(`/cards/${card_id}/attachments`, {
        fields: "id,name,url,bytes,mimeType,isUpload,date,pos",
      });
      return { content: [{ type: "text" as const, text: JSON.stringify(attachments, null, 2) }] };
    },
  );

  server.tool(
    "add_attachment",
    "Add a URL attachment to a card (file uploads not supported — use URLs only)",
    {
      card_id: z.string().describe("The card ID"),
      url: z.string().url().describe("URL to attach"),
      name: z.string().optional().describe("Display name for the attachment"),
    },
    async ({ card_id, url, name }) => {
      const body: Record<string, unknown> = { url };
      if (name !== undefined) body.name = name;
      const attachment = await client.post(`/cards/${card_id}/attachments`, body);
      return { content: [{ type: "text" as const, text: JSON.stringify(attachment, null, 2) }] };
    },
  );

  server.tool(
    "delete_attachment",
    "Remove an attachment from a card",
    {
      card_id: z.string().describe("The card ID"),
      attachment_id: z.string().describe("The attachment ID"),
    },
    async ({ card_id, attachment_id }) => {
      await client.delete(`/cards/${card_id}/attachments/${attachment_id}`);
      return { content: [{ type: "text" as const, text: `Attachment ${attachment_id} deleted from card ${card_id}` }] };
    },
  );
}
