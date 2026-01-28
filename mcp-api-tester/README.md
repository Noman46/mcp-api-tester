# MCP API Tester (Own Dog API)

Local MCP server (stdio) that can automatically test your Dog API running at `http://localhost:3000`.

## Setup

```bash
cd mcp-api-tester
npm install
```

Create a `.env` file:

```bash
API_AUTH_TOKEN=1amav3ryc0mp73x70ken
```

## Run

This server uses **stdio** transport (it’s meant to be spawned by an MCP client).

```bash
npm start
```

## Tools

- `fetch_api_spec(url)`: Fetches an OpenAPI/Swagger JSON and returns available endpoints.
- `run_happy_path_test(path, method)`: Calls the API using valid inputs inferred from the spec. Passes on `200`.
- `run_edge_case_test(path, method)`: Calls the API using intentionally invalid inputs. Passes on `400` (or other `4xx`).
- `generate_test_report()`: Returns a Markdown report aggregating recent test runs.

## Security Notes

- The API token is loaded from `.env` (`API_AUTH_TOKEN`).
- **No tool accepts a token argument**.
- The server injects `Authorization` automatically into every outgoing request.
- Any diagnostics are written to **stderr** via `console.error` to avoid corrupting MCP stdout.

