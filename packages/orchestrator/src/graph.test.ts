import { Command } from "@langchain/langgraph";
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

const thread = () => ({ configurable: { thread_id: crypto.randomUUID() } });

describe("createAgentGraph", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("routes to the agent named by the router, then ends on done", async () => {
    const fetchMock = stubOllama(["profile-analyst", "analysis", "done"]);

    const result = await createAgentGraph().invoke({ userMessage: "Analyze my profile" }, thread());

    expect(result.completedSteps).toEqual(["profile-analysis"]);
    expect(result.response).toBe("analysis");
    expect(result.agentStatuses["profile-analyst"]).toBe("complete");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("ends without running an agent when the router replies done", async () => {
    stubOllama(["done"]);

    const result = await createAgentGraph().invoke({ userMessage: "Nothing to do" }, thread());

    expect(result.completedSteps).toEqual([]);
  });

  it("pauses when the router asks for approval", async () => {
    const fetchMock = stubOllama(["human_approval"]);
    const graph = createAgentGraph();
    const config = thread();

    const result = await graph.invoke({ userMessage: "Apply for me" }, config);
    const state = await graph.getState(config);

    expect(result.humanApprovalNeeded).toBe(true);
    expect(state.next).toEqual(["human_approval"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("resumes routing after approval", async () => {
    const fetchMock = stubOllama(["human_approval", "resume-tailor", "tailored", "done"]);
    const graph = createAgentGraph();
    const config = thread();

    await graph.invoke({ userMessage: "Tailor my resume" }, config);
    const result = await graph.invoke(new Command({ resume: "approved" }), config);

    expect(result.humanApprovalNeeded).toBe(false);
    expect(result.humanApprovalResponse).toBe("approved");
    expect(result.completedSteps).toEqual(["resume-tailoring"]);
    expect((await graph.getState(config)).next).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("ends without calling the model again after rejection", async () => {
    const fetchMock = stubOllama(["human_approval"]);
    const graph = createAgentGraph();
    const config = thread();

    await graph.invoke({ userMessage: "Apply for me" }, config);
    const result = await graph.invoke(new Command({ resume: "rejected" }), config);

    expect(result.humanApprovalResponse).toBe("rejected");
    expect(result.completedSteps).toEqual([]);
    expect((await graph.getState(config)).next).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
