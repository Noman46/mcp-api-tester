#!/usr/bin/env node
import "dotenv/config";

import axios from "axios";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

/**
 * Local MCP server that tests the Own Dog API.
 *
 * IMPORTANT (stdio):
 * - Do NOT write to stdout (console.log) or you may corrupt the JSON-RPC stream.
 * - Use console.error for diagnostics (stderr).
 */

const BASE_URL = "http://localhost:3000";
const DEFAULT_SPEC_URL = `${BASE_URL}/swagger.json`;

function getAuthToken() {
  const token = process.env.API_AUTH_TOKEN;
  if (!token) {
    throw new Error("Missing API_AUTH_TOKEN in environment (.env).");
  }
  return token;
}

// Axios client that ALWAYS injects Authorization header (no token arguments accepted).
const api = axios.create({
  baseURL: BASE_URL,
  timeout: 15_000,
  validateStatus: () => true, // tools decide Pass/Fail, not axios
});

api.interceptors.request.use((config) => {
  const token = getAuthToken();
  config.headers = config.headers ?? {};
  config.headers["Authorization"] = token;
  return config;
});

let lastSpec = null;
let lastSpecUrl = null;

/**
 * Parse OpenAPI v3 or Swagger/OpenAPI v2 "paths" into a flat list.
 */
function listEndpointsFromSpec(spec) {
  const paths = spec?.paths ?? {};
  const endpoints = [];

  for (const [path, methods] of Object.entries(paths)) {
    if (!methods || typeof methods !== "object") continue;
    for (const method of Object.keys(methods)) {
      const m = method.toLowerCase();
      if (["get", "post", "put", "patch", "delete", "options", "head"].includes(m)) {
        endpoints.push({ path, method: m });
      }
    }
  }

  endpoints.sort((a, b) => (a.path === b.path ? a.method.localeCompare(b.method) : a.path.localeCompare(b.path)));
  return endpoints;
}

async function fetchAndCacheSpec(url) {
  const specUrl = url || DEFAULT_SPEC_URL;
  const res = await api.get(specUrl);
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Failed to fetch API spec from ${specUrl} (status ${res.status}).`);
  }
  lastSpec = res.data;
  lastSpecUrl = specUrl;
  return lastSpec;
}

async function ensureSpecLoaded() {
  if (lastSpec) return lastSpec;
  return await fetchAndCacheSpec(DEFAULT_SPEC_URL);
}

function normalizePath(p) {
  if (!p) return "/";
  return p.startsWith("/") ? p : `/${p}`;
}

function getOperation(spec, path, method) {
  const p = normalizePath(path);
  const m = (method || "get").toLowerCase();
  const op = spec?.paths?.[p]?.[m];
  if (!op) {
    const available = listEndpointsFromSpec(spec)
      .map((e) => `${e.method.toUpperCase()} ${e.path}`)
      .join(", ");
    throw new Error(`Operation not found: ${m.toUpperCase()} ${p}. Available: ${available || "(none)"}`);
  }
  return { path: p, method: m, operation: op };
}

function isOpenApi3(spec) {
  return typeof spec?.openapi === "string";
}

function getParameters(spec, operation) {
  // OAS3 supports parameters at path-item level and operation level.
  // For our simple API, operation.parameters is enough, but we merge defensively.
  const params = [];

  if (isOpenApi3(spec)) {
    // merge path-level params too
    // (path-item is spec.paths[path], but we don't have the path here; caller can pass combined later if needed)
  }

  if (Array.isArray(operation?.parameters)) params.push(...operation.parameters);
  return params;
}

function chooseValidValueFromSchema(schema) {
  const s = schema ?? {};
  if (s.type === "integer" || s.type === "number") {
    if (typeof s.minimum === "number") return s.minimum;
    return 1;
  }
  if (s.type === "boolean") return false;
  if (s.type === "string") return s.example ?? "example";
  return s.example ?? "example";
}

function chooseInvalidValueFromSchema(schema) {
  const s = schema ?? {};
  if (s.type === "integer" || s.type === "number") {
    if (typeof s.minimum === "number") return s.minimum - 1; // e.g., 0 when min is 1
    return "not-an-integer";
  }
  if (s.type === "boolean") return "not-a-boolean";
  if (s.type === "string") return 12345;
  return null;
}

function buildRequestFromOperation({ spec, operation, mode }) {
  const params = getParameters(spec, operation);

  const query = {};
  for (const p of params) {
    if (p?.in !== "query") continue;
    const schema = p?.schema ?? {};
    const value = mode === "edge" ? chooseInvalidValueFromSchema(schema) : chooseValidValueFromSchema(schema);
    if (value !== null && value !== undefined) query[p.name] = value;
  }

  // Request bodies (OAS3) - if present, try to pull a JSON example.
  let data = undefined;
  const requestBody = isOpenApi3(spec) ? operation?.requestBody : undefined;
  if (requestBody && mode === "happy") {
    const jsonContent = requestBody?.content?.["application/json"];
    data =
      jsonContent?.example ??
      (jsonContent?.examples
        ? Object.values(jsonContent.examples)[0]?.value
        : undefined);
  }

  if (requestBody && mode === "edge") {
    // Intentionally malformed body
    data = { invalid: true };
  }

  return { params: query, data };
}

const server = new McpServer({
  name: "own-dog-api-tester",
  version: "1.0.0",
});

server.registerTool(
  "fetch_api_spec",
  {
    description: "Fetch an OpenAPI/Swagger JSON spec and list available endpoints.",
    inputSchema: {
      url: z.string().url().describe("URL to swagger/openapi JSON, e.g. http://localhost:3000/swagger.json"),
    },
  },
  async ({ url }) => {
    try {
      const spec = await fetchAndCacheSpec(url);
      const endpoints = listEndpointsFromSpec(spec);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                specUrl: lastSpecUrl,
                openapi: spec?.openapi ?? spec?.swagger ?? null,
                endpoints,
              },
              null,
              2,
            ),
          },
        ],
      };
    } catch (err) {
      console.error(err);
      return {
        content: [{ type: "text", text: `Error: ${err?.message || String(err)}` }],
      };
    }
  },
);

const testInputSchema = {
  path: z.string().min(1).describe("Endpoint path, e.g. /breeds"),
  method: z
    .string()
    .min(1)
    .describe("HTTP method, e.g. GET"),
};

const testResults = [];

function recordResult(result) {
  testResults.push({ ...result, timestamp: new Date().toISOString() });
  // keep last N to avoid unbounded growth
  if (testResults.length > 200) testResults.splice(0, testResults.length - 200);
}

server.registerTool(
  "run_happy_path_test",
  {
    description: "Call an endpoint with valid inputs (inferred from the spec). Passes on HTTP 200.",
    inputSchema: testInputSchema,
  },
  async ({ path, method }) => {
  const normalizedPath = normalizePath(path);
  const normalizedMethod = method.toLowerCase();

  try {
    const spec = await ensureSpecLoaded();
    const { operation } = getOperation(spec, normalizedPath, normalizedMethod);
    const { params, data } = buildRequestFromOperation({ spec, operation, mode: "happy" });

    const started = Date.now();
    const res = await api.request({
      url: normalizedPath,
      method: normalizedMethod,
      params,
      data,
      headers: data ? { "Content-Type": "application/json" } : undefined,
    });
    const durationMs = Date.now() - started;

    const ok = res.status === 200;
    recordResult({
      kind: "happy",
      path: normalizedPath,
      method: normalizedMethod.toUpperCase(),
      expected: "200",
      status: res.status,
      ok,
      durationMs,
    });

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              result: ok ? "Pass" : "Fail",
              endpoint: `${normalizedMethod.toUpperCase()} ${normalizedPath}`,
              status: res.status,
              durationMs,
              usedQuery: params,
            },
            null,
            2,
          ),
        },
      ],
    };
  } catch (err) {
    console.error(err);
    recordResult({
      kind: "happy",
      path: normalizedPath,
      method: normalizedMethod.toUpperCase(),
      expected: "200",
      status: null,
      ok: false,
      error: err?.message || String(err),
    });
    return { content: [{ type: "text", text: `Fail: ${err?.message || String(err)}` }] };
  }
},
);

server.registerTool(
  "run_edge_case_test",
  {
    description: "Call an endpoint with intentionally invalid inputs. Passes on HTTP 400 (or other 4xx).",
    inputSchema: testInputSchema,
  },
  async ({ path, method }) => {
  const normalizedPath = normalizePath(path);
  const normalizedMethod = method.toLowerCase();

  try {
    const spec = await ensureSpecLoaded();
    const { operation } = getOperation(spec, normalizedPath, normalizedMethod);
    const { params, data } = buildRequestFromOperation({ spec, operation, mode: "edge" });

    const started = Date.now();
    const res = await api.request({
      url: normalizedPath,
      method: normalizedMethod,
      params,
      data,
      headers: data ? { "Content-Type": "application/json" } : undefined,
    });
    const durationMs = Date.now() - started;

    // Expect the API to reject invalid input gracefully (ideally 400)
    const ok = res.status === 400 || (res.status >= 400 && res.status < 500);
    recordResult({
      kind: "edge",
      path: normalizedPath,
      method: normalizedMethod.toUpperCase(),
      expected: "400 (or other 4xx)",
      status: res.status,
      ok,
      durationMs,
    });

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              result: ok ? "Pass" : "Fail",
              endpoint: `${normalizedMethod.toUpperCase()} ${normalizedPath}`,
              expected: "400 (or other 4xx)",
              status: res.status,
              durationMs,
              sentQuery: params,
            },
            null,
            2,
          ),
        },
      ],
    };
  } catch (err) {
    console.error(err);
    recordResult({
      kind: "edge",
      path: normalizedPath,
      method: normalizedMethod.toUpperCase(),
      expected: "400 (or other 4xx)",
      status: null,
      ok: false,
      error: err?.message || String(err),
    });
    return { content: [{ type: "text", text: `Fail: ${err?.message || String(err)}` }] };
  }
},
);

server.registerTool(
  "generate_test_report",
  {
    description: "Generate a Markdown summary aggregating recent test runs.",
  },
  async () => {
  try {
    const lines = [];
    lines.push("## Own Dog API – Automated Test Report");
    lines.push("");
    lines.push(`- **Base URL**: \`${BASE_URL}\``);
    lines.push(`- **Spec URL**: \`${lastSpecUrl || DEFAULT_SPEC_URL}\``);
    lines.push(`- **Generated**: ${new Date().toISOString()}`);
    lines.push("");

    if (testResults.length === 0) {
      lines.push("_No tests have been run yet._");
      return { content: [{ type: "text", text: lines.join("\n") }] };
    }

    const passCount = testResults.filter((r) => r.ok).length;
    const failCount = testResults.length - passCount;
    lines.push(`- **Results**: ${passCount} passed, ${failCount} failed (total ${testResults.length})`);
    lines.push("");

    lines.push("| Test | Endpoint | Expected | Actual | Result | When |");
    lines.push("|---|---|---:|---:|---|---|");
    for (const r of testResults) {
      const testName = r.kind === "happy" ? "Happy path" : "Edge case";
      const endpoint = `${r.method} ${r.path}`;
      const expected = String(r.expected);
      const actual = r.status === null || r.status === undefined ? "ERR" : String(r.status);
      const result = r.ok ? "Pass" : "Fail";
      const when = r.timestamp;
      lines.push(`| ${testName} | \`${endpoint}\` | ${expected} | ${actual} | **${result}** | ${when} |`);
      if (!r.ok && r.error) {
        lines.push(`|  |  |  |  | Error: \`${String(r.error).replaceAll("`", "'")}\` |  |`);
      }
    }

    return { content: [{ type: "text", text: lines.join("\n") }] };
  } catch (err) {
    console.error(err);
    return { content: [{ type: "text", text: `Error: ${err?.message || String(err)}` }] };
  }
},
);

async function main() {
  try {
    // Early validation so tool calls fail less mysteriously.
    getAuthToken();
  } catch (err) {
    console.error(err);
  }

  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

