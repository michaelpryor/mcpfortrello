import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { TrelloClient } from "../trello-client.js";

interface TrelloBoard {
  id: string;
  name: string;
  desc: string;
  closed: boolean;
  idOrganization: string | null;
  url: string;
}

interface TrelloMember {
  id: string;
  fullName: string;
  username: string;
}

interface TrelloLabel {
  id: string;
  name: string;
  color: string | null;
}

export function registerBoardTools(server: McpServer, client: TrelloClient): void {
  server.tool(
    "get_boards",
    "List all boards for the authenticated user",
    {},
    async () => {
      const boards = await client.get<TrelloBoard[]>("/members/me/boards", {
        fields: "id,name,desc,closed,idOrganization,url",
        filter: "open",
      });
      return { content: [{ type: "text" as const, text: JSON.stringify(boards, null, 2) }] };
    },
  );

  server.tool(
    "get_board",
    "Get a board by ID",
    { board_id: z.string().describe("The board ID") },
    async ({ board_id }) => {
      const board = await client.get<TrelloBoard>(`/boards/${board_id}`, {
        fields: "id,name,desc,closed,idOrganization,url",
      });
      return { content: [{ type: "text" as const, text: JSON.stringify(board, null, 2) }] };
    },
  );

  server.tool(
    "create_board",
    "Create a new board",
    {
      name: z.string().describe("Board name"),
      desc: z.string().optional().describe("Board description"),
      idOrganization: z.string().optional().describe("Workspace ID"),
      defaultLists: z.boolean().optional().describe("Create default lists (To Do, Doing, Done). Defaults to true"),
    },
    async ({ name, desc, idOrganization, defaultLists }) => {
      const body: Record<string, unknown> = { name };
      if (desc !== undefined) body.desc = desc;
      if (idOrganization !== undefined) body.idOrganization = idOrganization;
      if (defaultLists !== undefined) body.defaultLists = defaultLists;
      const board = await client.post<TrelloBoard>("/boards", body);
      return { content: [{ type: "text" as const, text: JSON.stringify(board, null, 2) }] };
    },
  );

  server.tool(
    "update_board",
    "Update a board (name, description, closed status). Note: board deletion is intentionally not supported — it is irreversible and too destructive to expose to an AI agent. Use closed=true to archive a board instead.",
    {
      board_id: z.string().describe("The board ID"),
      name: z.string().optional().describe("New board name"),
      desc: z.string().optional().describe("New board description"),
      closed: z.boolean().optional().describe("Archive/unarchive the board. Use this instead of deleting — board deletion is not available."),
    },
    async ({ board_id, name, desc, closed }) => {
      const body: Record<string, unknown> = {};
      if (name !== undefined) body.name = name;
      if (desc !== undefined) body.desc = desc;
      if (closed !== undefined) body.closed = closed;
      const board = await client.put<TrelloBoard>(`/boards/${board_id}`, body);
      return { content: [{ type: "text" as const, text: JSON.stringify(board, null, 2) }] };
    },
  );

  server.tool(
    "get_board_members",
    "Get all members of a board",
    { board_id: z.string().describe("The board ID") },
    async ({ board_id }) => {
      const members = await client.get<TrelloMember[]>(`/boards/${board_id}/members`, {
        fields: "id,fullName,username",
      });
      return { content: [{ type: "text" as const, text: JSON.stringify(members, null, 2) }] };
    },
  );

  server.tool(
    "get_board_labels",
    "Get all labels on a board",
    { board_id: z.string().describe("The board ID") },
    async ({ board_id }) => {
      const labels = await client.get<TrelloLabel[]>(`/boards/${board_id}/labels`);
      return { content: [{ type: "text" as const, text: JSON.stringify(labels, null, 2) }] };
    },
  );
}
