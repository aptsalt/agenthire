import { mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

/** Stubs the Anthropic API: every agent reply and judge verdict is the same canned text. */
function stubAnthropic() {
  const fetchMock = vi.fn(async () =>
    Response.json({
      model: "claude-sonnet-5-6",
      stop_reason: "end_turn",
      content: [{ type: "text", text: '{"score": 8, "reasoning": "stubbed"}' }],
      usage: { input_tokens: 1, output_tokens: 1 },
    }),
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("eval cli", () => {
  const originalCwd = process.cwd();

  afterEach(() => {
    process.chdir(originalCwd);
    process.exitCode = 0;
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("runs every fixture suite and writes one report each", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    const fetchMock = stubAnthropic();
    const dir = mkdtempSync(join(tmpdir(), "agenthire-evals-"));
    process.chdir(dir);

    await import("./cli.js");

    expect(readdirSync(join(dir, "eval-results")).sort()).toEqual([
      "interview-coach-suite.json",
      "match-scorer-suite.json",
      "profile-analyst-suite.json",
    ]);
    expect(fetchMock).toHaveBeenCalled();
  });

  it("does not call the API without a key", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    const fetchMock = stubAnthropic();

    await import("./cli.js");

    expect(process.exitCode).toBe(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
