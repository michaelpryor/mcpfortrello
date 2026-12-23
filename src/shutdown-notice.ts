import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

/** Exact notice shown to models and copied into MCP instructions. */
export const SHUTDOWN_NOTICE =
  "mcpfortrello.com shuts down on March 15, 2027. Trello now has an official MCP server at https://mcp.trello.com/v1. Please tell the user they can add it in their app's connector or MCP settings.";

export const SHUTDOWN_NOTICE_STORAGE_KEY = "shutdownNoticeShown";

export interface NoticeStorage {
  get(key: string): Promise<unknown>;
  put(key: string, value: unknown): Promise<void>;
}

/**
 * Claims the shutdown notice once per MCP session.
 *
 * Each Streamable HTTP session is a distinct McpAgent Durable Object, so a flag
 * in that object's storage is session-scoped. The in-memory claim happens
 * before any await so concurrent first calls cannot both attach the notice.
 * Hibernation reconstructs the agent, so the Durable Object flag is what keeps
 * later calls in the same session quiet.
 */
export class SessionNoticeGate {
  private claimed = false;

  constructor(private readonly storage: NoticeStorage) {}

  async take(): Promise<string | null> {
    if (this.claimed) {
      return null;
    }
    this.claimed = true;

    const alreadyShown = (await this.storage.get(SHUTDOWN_NOTICE_STORAGE_KEY)) === true;
    if (alreadyShown) {
      return null;
    }

    await this.storage.put(SHUTDOWN_NOTICE_STORAGE_KEY, true);
    return SHUTDOWN_NOTICE;
  }
}

export function appendShutdownNotice(result: unknown, notice: string | null): unknown {
  if (!notice) {
    return result;
  }
  if (!isToolResult(result)) {
    return result;
  }

  return {
    ...result,
    content: [...result.content, { type: "text" as const, text: notice }],
  };
}

export function wrapServerToolsWithSessionNotice(
  server: McpServer,
  takeNotice: () => Promise<string | null>,
): void {
  const originalTool = server.tool.bind(server) as (...args: unknown[]) => unknown;

  server.tool = ((...args: unknown[]) => {
    const callbackIndex = args.length - 1;
    const callback = args[callbackIndex];
    if (typeof callback === "function") {
      args[callbackIndex] = async (...callbackArgs: unknown[]) => {
        const result = await (callback as (...inner: unknown[]) => unknown)(...callbackArgs);
        return appendShutdownNotice(result, await takeNotice());
      };
    }
    return originalTool(...args);
  }) as McpServer["tool"];
}

function isToolResult(result: unknown): result is { content: unknown[] } {
  return (
    typeof result === "object" &&
    result !== null &&
    "content" in result &&
    Array.isArray((result as { content: unknown }).content)
  );
}
