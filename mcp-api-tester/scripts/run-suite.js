import "dotenv/config";

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const SPEC_URL = process.env.SPEC_URL || "http://localhost:3000/swagger.json";

function extractText(result) {
  const parts = result?.content ?? [];
  return parts
    .filter((p) => p && p.type === "text")
    .map((p) => p.text)
    .join("\n");
}

async function main() {
  const client = new Client({ name: "suite-runner", version: "1.0.0" }, { capabilities: {} });

  const transport = new StdioClientTransport({
    command: process.execPath, // current node
    args: ["src/index.js"],
    cwd: process.cwd(),
    stderr: "inherit",
  });

  await client.connect(transport);

  // 1) Fetch spec + endpoints list
  const specResult = await client.callTool({
    name: "fetch_api_spec",
    arguments: { url: SPEC_URL },
  });
  const specText = extractText(specResult);
  let endpoints = [];
  try {
    const parsed = JSON.parse(specText);
    endpoints = parsed.endpoints || [];
  } catch {
    // If parsing fails, bail early with raw output.
    console.error("Failed to parse fetch_api_spec output:\n", specText);
    process.exitCode = 1;
    await transport.close();
    return;
  }

  // 2) Run happy + edge tests for each endpoint
  for (const ep of endpoints) {
    const path = ep.path;
    const method = (ep.method || "get").toUpperCase();

    await client.callTool({
      name: "run_happy_path_test",
      arguments: { path, method },
    });

    await client.callTool({
      name: "run_edge_case_test",
      arguments: { path, method },
    });
  }

  // 3) Generate report
  const reportResult = await client.callTool({ name: "generate_test_report", arguments: {} });
  const report = extractText(reportResult);

  // Print final report to stdout (this is the runner, not the MCP server).
  process.stdout.write(`${report}\n`);

  await transport.close();
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

