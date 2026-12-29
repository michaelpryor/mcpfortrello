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
import {
  SESSION_IDLE_TTL_MS,
  SESSION_LAST_ACTIVITY_KEY,
  isSessionExpired,
  sealProps,
  unsealProps,
} from "./session-retention.js";

type AgentAlarmHost = {
  alarm?: () => Promise<void>;
};

export class TrelloMCPAgentV2 extends McpAgent<Env, unknown, TrelloProps> {
  server = new McpServer({
    name: "MCP for Trello",
    version: "1.0.0",
  }, {
    instructions: SHUTDOWN_NOTICE,
  });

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

    const client = new TrelloClient(props.trelloApiKey, props.trelloToken);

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

  /**
   * Persist session props in sealed form. Plain credentials stay in memory on
   * `this.props` so tools keep working after hibernation, when `onStart`
   * reloads storage and calls `_init` again.
   */
  async _init(props: TrelloProps) {
    const plain = await unsealProps(props ?? {}, this.requireSessionStorageKey());
    const sealed = await sealProps(plain, this.requireSessionStorageKey());
    await this.ctx.storage.put("props", sealed);
    if (!(await this.ctx.storage.get("transportType"))) {
      await this.ctx.storage.put("transportType", "unset");
    }
    this.props = plain;
    if (!this.initRun) {
      this.initRun = true;
      await this.init();
    }
    await this.recordActivity();
  }

  async isInitialized() {
    const initialized = (await this.ctx.storage.get("initialized")) === true;
    if (!initialized) {
      return false;
    }
    if (await this.hasExpired()) {
      await this.discardSessionStorage();
      return false;
    }
    return true;
  }

  /**
   * Used by the Worker handler before routing a request that carries a session
   * ID. Missing or expired sessions are wiped so a probe does not leave data.
   */
  async ensureSessionActive(): Promise<boolean> {
    const initialized = (await this.ctx.storage.get("initialized")) === true;
    if (!initialized || (await this.hasExpired())) {
      await this.discardSessionStorage();
      return false;
    }
    await this.recordActivity();
    return true;
  }

  async alarm() {
    // McpAgent constructs an Agent on the same storage. That Agent uses the
    // Durable Object alarm for scheduled tasks. Run it first, then apply
    // session expiry, and keep whichever alarm should fire next.
    const agent = (this as unknown as { _agent?: AgentAlarmHost })._agent;
    if (agent?.alarm) {
      await agent.alarm();
    }

    if (await this.hasExpired()) {
      await this.discardSessionStorage();
      return;
    }

    await this.scheduleExpiryAlarm();
  }

  private requireSessionStorageKey(): string {
    const secret = this.env.SESSION_STORAGE_KEY;
    if (!secret) {
      throw new Error("SESSION_STORAGE_KEY is not configured");
    }
    return secret;
  }

  private async hasExpired(): Promise<boolean> {
    const lastActivityAt = await this.ctx.storage.get(SESSION_LAST_ACTIVITY_KEY);
    if (typeof lastActivityAt !== "number") {
      const initialized = (await this.ctx.storage.get("initialized")) === true;
      return initialized;
    }
    return isSessionExpired(lastActivityAt);
  }

  private async recordActivity(): Promise<void> {
    await this.ctx.storage.put(SESSION_LAST_ACTIVITY_KEY, Date.now());
    await this.scheduleExpiryAlarm();
  }

  private async scheduleExpiryAlarm(): Promise<void> {
    const lastActivityAt = await this.ctx.storage.get<number>(SESSION_LAST_ACTIVITY_KEY);
    if (typeof lastActivityAt !== "number") {
      return;
    }

    const expiryAt = lastActivityAt + SESSION_IDLE_TTL_MS;
    const existing = await this.ctx.storage.getAlarm();
    // Keep an earlier alarm set by the agents library; our handler reschedules.
    if (existing !== null && existing < expiryAt) {
      return;
    }
    await this.ctx.storage.setAlarm(expiryAt);
  }

  private async discardSessionStorage(): Promise<void> {
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.close(1000, "session expired");
      } catch {
        // Socket may already be closed.
      }
    }
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
    // Drop the in-memory instance so a later request reconstructs from empty storage
    // instead of talking to Agent tables that deleteAll() just removed.
    this.ctx.abort("session discarded");
  }
}
