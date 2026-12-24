import { afterEach, describe, expect, it, vi } from "vitest";
import { createAgentGraph } from "./graph.js";

/** Stubs the Ollama HTTP API with one canned reply per call. */
function stubOllama(replies: string[]) {
  const queue = [...replies];
  const fetchMock = vi.fn(async () =>
    Response.json({ message: { content: queue.shift() ?? "done" } }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("createAgentGraph", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("routes to the agent named by the router, then ends on done", async () => {
    const fetchMock = stubOllama(["profile-analyst", "analysis", "done"]);

    const result = await createAgentGraph().invoke({ userMessage: "Analyze my profile" });

    expect(result.completedSteps).toEqual(["profile-analysis"]);
    expect(result.response).toBe("analysis");
    expect(result.agentStatuses["profile-analyst"]).toBe("complete");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("ends without running an agent when the router replies done", async () => {
    stubOllama(["done"]);

    const result = await createAgentGraph().invoke({ userMessage: "Nothing to do" });

    expect(result.completedSteps).toEqual([]);
  });
});
