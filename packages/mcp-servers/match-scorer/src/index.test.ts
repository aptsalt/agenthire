import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { describe, expect, it } from "vitest";

describe("match-scorer MCP server", () => {
  it("starts over stdio and lists its tools", async () => {
    const client = new Client({ name: "smoke-test", version: "0.0.0" });
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [fileURLToPath(new URL("../dist/index.js", import.meta.url))],
        stderr: "pipe",
      }),
    );

    const { tools } = await client.listTools();
    await client.close();

    expect(tools).toHaveLength(3);
  });
});
