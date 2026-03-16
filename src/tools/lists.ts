import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { TrelloClient } from "../trello-client.js";

interface TrelloList {
  id: string;
  name: string;
  closed: boolean;
  idBoard: string;
  pos: number;
}

export function registerListTools(server: McpServer, client: TrelloClient): void {
  server.tool(
    "get_lists",
    "Get all lists on a board",
    { board_id: z.string().describe("The board ID") },
    async ({ board_id }) => {
      const lists = await client.get<TrelloList[]>(`/boards/${board_id}/lists`, {
        filter: "open",
      });
      return { content: [{ type: "text" as const, text: JSON.stringify(lists, null, 2) }] };
    },
  );

  server.tool(
    "get_list",
    "Get a specific list by ID",
    { list_id: z.string().describe("The list ID") },
    async ({ list_id }) => {
      const list = await client.get<TrelloList>(`/lists/${list_id}`);
      return { content: [{ type: "text" as const, text: JSON.stringify(list, null, 2) }] };
    },
  );

  server.tool(
    "create_list",
    "Create a new list on a board",
    {
      board_id: z.string().describe("The board ID"),
      name: z.string().describe("List name"),
      pos: z.string().optional().describe("Position: 'top', 'bottom', or a positive number"),
    },
    async ({ board_id, name, pos }) => {
      const body: Record<string, unknown> = { name, idBoard: board_id };
      if (pos !== undefined) body.pos = pos;
      const list = await client.post<TrelloList>("/lists", body);
      return { content: [{ type: "text" as const, text: JSON.stringify(list, null, 2) }] };
    },
  );

  server.tool(
    "update_list",
    "Update a list (name, position, closed status)",
    {
      list_id: z.string().describe("The list ID"),
      name: z.string().optional().describe("New list name"),
      pos: z.string().optional().describe("Position: 'top', 'bottom', or a positive number"),
      closed: z.boolean().optional().describe("Archive/unarchive the list"),
    },
    async ({ list_id, name, pos, closed }) => {
      const body: Record<string, unknown> = {};
      if (name !== undefined) body.name = name;
      if (pos !== undefined) body.pos = pos;
      if (closed !== undefined) body.closed = closed;
      const list = await client.put<TrelloList>(`/lists/${list_id}`, body);
      return { content: [{ type: "text" as const, text: JSON.stringify(list, null, 2) }] };
    },
  );

  server.tool(
    "archive_list",
    "Archive (close) a list",
    { list_id: z.string().describe("The list ID") },
    async ({ list_id }) => {
      const list = await client.put<TrelloList>(`/lists/${list_id}`, { closed: true });
      return { content: [{ type: "text" as const, text: JSON.stringify(list, null, 2) }] };
    },
  );
}
