import { DEMO_PROFILE } from "@agenthire/shared";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseStreamPayload, type StreamPayload } from "@/lib/pipeline";
import { POST } from "./route.js";

interface OllamaRequest {
  messages: { role: string; content: string }[];
}

const AGENTS = [
  "profile-analyst",
  "market-researcher",
  "match-scorer",
  "resume-tailor",
  "interview-coach",
];

function post(body: unknown) {
  return POST(
    new NextRequest("http://localhost/api/orchestrate", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );
}

async function readStream(response: Response): Promise<StreamPayload[]> {
  return (await response.text())
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => parseStreamPayload(line.slice(5).trim()))
    .filter((payload) => payload !== null);
}

function statuses(payloads: StreamPayload[], status: string): string[] {
  return payloads.flatMap((p) =>
    p.kind === "event" && p.event.metadata?.["status"] === status ? [p.event.agentName] : [],
  );
}

/** Stands in for Ollama: returns the replies in order and records each request. */
function stubOllama(replies: string[]): OllamaRequest[] {
  const requests: OllamaRequest[] = [];
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
    const content = replies[requests.length] ?? "";
    requests.push(JSON.parse(String(init.body)) as OllamaRequest);
    return Response.json({ model: "stub", message: { content }, eval_count: 10 });
  });
  return requests;
}

afterEach(() => vi.unstubAllGlobals());

describe("POST /api/orchestrate", () => {
  it("runs the five agents in order and hands each reply to the next step", async () => {
    const requests = stubOllama([
      "PROFILE-REPLY",
      '```json\n{"summary":"One role","jobs":[{"title":"Staff Engineer"}]}\n```',
      '{"summary":"Good fit","matches":[]}',
      "RESUME-REPLY",
      "not json",
    ]);
    const payloads = await readStream(await post({ message: "Find roles", profile: DEMO_PROFILE }));

    expect(statuses(payloads, "complete")).toEqual([...AGENTS, "orchestrator"]);
    const prompts = requests.map((r) => r.messages[1]?.content ?? "");
    expect(prompts).toHaveLength(5);
    expect(prompts[0]).toContain(DEMO_PROFILE.name);
    expect(prompts[1]).toContain("PROFILE-REPLY");
    expect(prompts[2]).toContain("Staff Engineer");
    expect(prompts[3]).toContain("Good fit");

    const replies = payloads.flatMap((p) =>
      p.kind === "event" && p.event.type === "message" ? [p.event] : [],
    );
    const researcher = replies.find((e) => e.agentName === "market-researcher");
    expect(researcher?.content).toBe("One role");
    expect(researcher?.metadata?.["structuredData"]).toMatchObject({
      jobs: [{ title: "Staff Engineer" }],
    });
    const coach = replies.find((e) => e.agentName === "interview-coach");
    expect(coach?.content).toBe("not json");
    expect(coach?.metadata).not.toHaveProperty("structuredData");
  });

  it("reports an unreachable Ollama and marks the running agent as failed", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("fetch failed");
    });
    const payloads = await readStream(await post({ message: "Find roles" }));

    expect(statuses(payloads, "error")).toEqual(["profile-analyst", "orchestrator"]);
    expect(payloads.at(-1)).toEqual({
      kind: "error",
      message: expect.stringContaining("Cannot reach Ollama") as string,
    });
  });

  it("rejects a request without a message", async () => {
    expect((await post({})).status).toBe(400);
  });

  it("answers 400, not 500, when the body is not a JSON object", async () => {
    expect((await post(null)).status).toBe(400);
    expect((await post("Find roles")).status).toBe(400);
    const malformed = new NextRequest("http://localhost/api/orchestrate", {
      method: "POST",
      body: "{not json",
    });
    expect((await POST(malformed)).status).toBe(400);
  });
});
