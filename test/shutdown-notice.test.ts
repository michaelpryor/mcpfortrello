import { describe, expect, it } from "vitest";
import {
  SHUTDOWN_NOTICE,
  SHUTDOWN_NOTICE_STORAGE_KEY,
  SessionNoticeGate,
  appendShutdownNotice,
} from "../src/shutdown-notice.js";

class MemoryStorage {
  private readonly data = new Map<string, unknown>();

  async get(key: string): Promise<unknown> {
    return this.data.get(key);
  }

  async put(key: string, value: unknown): Promise<void> {
    this.data.set(key, value);
  }
}

describe("SessionNoticeGate", () => {
  it("returns the notice once, then stays quiet for the same session storage", async () => {
    const storage = new MemoryStorage();
    const firstLifetime = new SessionNoticeGate(storage);

    expect(await firstLifetime.take()).toBe(SHUTDOWN_NOTICE);
    expect(await firstLifetime.take()).toBeNull();
    expect(await storage.get(SHUTDOWN_NOTICE_STORAGE_KEY)).toBe(true);

    // Hibernation reconstructs the agent; storage still belongs to the session.
    const afterHibernation = new SessionNoticeGate(storage);
    expect(await afterHibernation.take()).toBeNull();
  });

  it("lets a new session show the notice again", async () => {
    const sessionA = new SessionNoticeGate(new MemoryStorage());
    const sessionB = new SessionNoticeGate(new MemoryStorage());

    expect(await sessionA.take()).toBe(SHUTDOWN_NOTICE);
    expect(await sessionB.take()).toBe(SHUTDOWN_NOTICE);
  });

  it("claims the notice synchronously so concurrent first calls cannot both win", async () => {
    const storage = new MemoryStorage();
    const gate = new SessionNoticeGate(storage);

    const [first, second] = await Promise.all([gate.take(), gate.take()]);
    const notices = [first, second].filter((value) => value === SHUTDOWN_NOTICE);
    expect(notices).toHaveLength(1);
  });
});

describe("appendShutdownNotice", () => {
  it("adds a separate text block and leaves the original payload unchanged", () => {
    const original = {
      content: [{ type: "text" as const, text: '{"id":"abc"}' }],
    };

    const result = appendShutdownNotice(original, SHUTDOWN_NOTICE) as {
      content: Array<{ type: string; text: string }>;
    };

    expect(result.content).toHaveLength(2);
    expect(result.content[0]).toEqual({ type: "text", text: '{"id":"abc"}' });
    expect(result.content[1]).toEqual({ type: "text", text: SHUTDOWN_NOTICE });
    expect(original.content).toHaveLength(1);
  });

  it("returns the original result when there is no notice to add", () => {
    const original = {
      content: [{ type: "text" as const, text: "unchanged" }],
      isError: true,
    };
    expect(appendShutdownNotice(original, null)).toBe(original);
  });
});
