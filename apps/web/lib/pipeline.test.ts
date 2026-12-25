import { describe, expect, it } from "vitest";
import { DEMO_PROFILE } from "@agenthire/shared";
import {
  buildProfileAnalystMessage,
  extractJSON,
  formatProfile,
  objectItems,
  parseStreamPayload,
} from "./pipeline.js";

describe("extractJSON", () => {
  it("reads a fenced block surrounded by prose", () => {
    expect(extractJSON('Sure {not json}\n```json\n{"summary":"ok"}\n```\ndone')).toEqual({
      summary: "ok",
    });
  });

  it("falls back to the outermost braces", () => {
    expect(extractJSON('Here you go: {"jobs":[{"title":"A"}]} Enjoy.')).toEqual({
      jobs: [{ title: "A" }],
    });
  });

  it("falls back to braces when the fence is broken", () => {
    expect(extractJSON('```json\noops\n``` {"a":1}')).toEqual({ a: 1 });
  });

  it("returns null for prose, truncated output and non-objects", () => {
    expect(extractJSON("no json here")).toBeNull();
    expect(extractJSON('{"jobs":[{"title":"A"')).toBeNull();
    expect(extractJSON("```json\n[1,2]\n```")).toBeNull();
  });
});

describe("profile prompt", () => {
  it("puts the profile in front of the request without the email address", () => {
    const prompt = buildProfileAnalystMessage("Find me a role", DEMO_PROFILE);
    expect(prompt).toContain(`Name: ${DEMO_PROFILE.name}`);
    expect(prompt).toContain(DEMO_PROFILE.skills[0]!.name);
    expect(prompt).toContain("Request: Find me a role");
    expect(prompt).not.toContain(DEMO_PROFILE.email);
  });

  it("keeps a partial profile", () => {
    expect(formatProfile({ title: "Engineer", skills: "bad" })).toBe("Title: Engineer");
  });

  it("sends only the message when there is no profile", () => {
    expect(buildProfileAnalystMessage("Hello", null)).toBe("Hello");
    expect(buildProfileAnalystMessage("Hello", undefined)).toBe("Hello");
  });
});

describe("parseStreamPayload", () => {
  it("keeps a pipeline error apart from agent events", () => {
    expect(parseStreamPayload('{"error":"Ollama is down"}')).toEqual({
      kind: "error",
      message: "Ollama is down",
    });
    expect(parseStreamPayload('{"agentName":"orchestrator","type":"message"}')).toMatchObject({
      kind: "event",
      event: { agentName: "orchestrator" },
    });
  });

  it("ignores malformed and unknown payloads", () => {
    expect(parseStreamPayload('{"agentName":')).toBeNull();
    expect(parseStreamPayload('{"id":"x"}')).toBeNull();
  });
});

describe("objectItems", () => {
  it("drops null and non-object entries a model put in a list of records", () => {
    const parsed = extractJSON('{"jobs":[{"title":"A"},null,"Staff Engineer",[1],{"title":"B"}]}');
    const jobs = objectItems(parsed?.["jobs"]);

    expect(jobs.map((job) => String(job["title"]))).toEqual(["A", "B"]);
  });

  it("reads anything that is not a list as empty", () => {
    expect(objectItems(undefined)).toEqual([]);
    expect(objectItems({ title: "A" })).toEqual([]);
  });
});
