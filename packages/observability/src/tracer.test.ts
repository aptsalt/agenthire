import { describe, expect, it } from "vitest";
import { withAgentSpan } from "./tracer.js";

describe("withAgentSpan", () => {
  it("returns the wrapped result", async () => {
    await expect(
      withAgentSpan("test", { agentName: "orchestrator" }, async () => 42),
    ).resolves.toBe(42);
  });

  it("rethrows errors from the wrapped function", async () => {
    await expect(
      withAgentSpan("test", { agentName: "orchestrator" }, async () => {
        throw new Error("boom");
      }),
    ).rejects.toThrow("boom");
  });
});
