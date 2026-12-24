import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { runEvalSuite } from "./runner.js";
import type { EvalSuiteConfig } from "./types.js";

const FIXTURES_DIR = new URL("../fixtures/", import.meta.url);
const RESULTS_DIR = "eval-results";

function loadSuites(): EvalSuiteConfig[] {
  return readdirSync(FIXTURES_DIR)
    .filter((file) => file.endsWith(".json"))
    .map((file) => JSON.parse(readFileSync(new URL(file, FIXTURES_DIR), "utf-8")) as EvalSuiteConfig);
}

async function main(): Promise<void> {
  if (!process.env["ANTHROPIC_API_KEY"]) {
    console.error("ANTHROPIC_API_KEY is not set. The evals call the Anthropic API, which is billed.");
    process.exitCode = 1;
    return;
  }

  mkdirSync(RESULTS_DIR, { recursive: true });

  for (const suite of loadSuites()) {
    const report = await runEvalSuite(suite);
    writeFileSync(`${RESULTS_DIR}/${suite.id}.json`, JSON.stringify(report, null, 2));
    const passed = report.results.filter((result) => result.passed).length;
    console.log(`${suite.name}: ${passed}/${report.results.length} passed`);
    if (report.passRate < suite.passingThreshold) process.exitCode = 1;
  }
}

await main();
