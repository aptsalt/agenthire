import { describe, expect, it } from "vitest";
import { getDefaultConfig } from "./llm-client.js";

describe("getDefaultConfig", () => {
  it("returns a copy, so callers cannot mutate the defaults", () => {
    const first = getDefaultConfig("ollama");
    first.maxTokens = 1;

    expect(getDefaultConfig("ollama").maxTokens).toBe(4096);
  });

  it("selects the requested provider", () => {
    expect(getDefaultConfig("anthropic").provider).toBe("anthropic");
    expect(getDefaultConfig("ollama").provider).toBe("ollama");
  });
});
