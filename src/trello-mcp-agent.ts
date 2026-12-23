import { McpAgent } from "agents/mcp";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { TrelloClient } from "./trello-client.js";
import type { Env, TrelloProps } from "./types.js";
import { registerBoardTools } from "./tools/boards.js";
import { registerListTools } from "./tools/lists.js";
import { registerCardTools } from "./tools/cards.js";
import { registerLabelTools } from "./tools/labels.js";
import { registerCommentTools } from "./tools/comments.js";
import { registerChecklistTools } from "./tools/checklists.js";
import { registerAttachmentTools } from "./tools/attachments.js";
import { registerCustomFieldTools } from "./tools/custom-fields.js";
import { registerSearchTools } from "./tools/search.js";
import { registerMemberTools } from "./tools/members.js";
import { registerOrganizationTools } from "./tools/organizations.js";
import { registerBoardMemberTools } from "./tools/board-members.js";
import { registerActionTools } from "./tools/actions.js";
import {
  SHUTDOWN_NOTICE,
  SessionNoticeGate,
  wrapServerToolsWithSessionNotice,
} from "./shutdown-notice.js";

export class TrelloMCPAgent extends McpAgent<Env, unknown, TrelloProps> {
  server = new McpServer(
    {
      name: "MCP for Trello",
      version: "1.0.0",
    },
    {
      instructions: SHUTDOWN_NOTICE,
    },
  );

  private noticeGate = new SessionNoticeGate(this.ctx.storage);

  async init() {
    wrapServerToolsWithSessionNotice(this.server, () => this.noticeGate.take());

    const props = this.props;
    if (!props?.trelloToken || !props?.trelloApiKey) {
      // No credentials — register a single tool that explains the situation
      this.server.tool(
        "not_authenticated",
        "User is not authenticated with Trello",
        {},
        async () => ({
          content: [{ type: "text" as const, text: "Not authenticated. Please reconnect to Trello through the MCP connector settings." }],
          isError: true,
        }),
      );
      return;
    }

    const client = new TrelloClient(
      props.trelloApiKey,
      props.trelloToken,
      this.env.TRELLO_API_BASE,
    );

    registerBoardTools(this.server, client);
    registerListTools(this.server, client);
    registerCardTools(this.server, client);
    registerLabelTools(this.server, client);
    registerCommentTools(this.server, client);
    registerChecklistTools(this.server, client);
    registerAttachmentTools(this.server, client);
    registerCustomFieldTools(this.server, client);
    registerSearchTools(this.server, client);
    registerMemberTools(this.server, client);
    registerOrganizationTools(this.server, client);
    registerBoardMemberTools(this.server, client);
    registerActionTools(this.server, client);
  }
}
