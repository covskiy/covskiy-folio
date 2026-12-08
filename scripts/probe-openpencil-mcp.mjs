// Probe the running OpenPencil desktop app over its local HTTP MCP endpoint.
// Usage: node scripts/probe-openpencil-mcp.mjs [url]
const url = process.argv[2] || "http://127.0.0.1:7600/mcp";

async function rpc(body, sessionId) {
  const headers = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
  };
  if (sessionId) headers["mcp-session-id"] = sessionId;
  const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
  const text = await res.text();
  let data = null;
  if (text.startsWith("event:") || text.includes("data:")) {
    const line = text.split("\n").find((l) => l.startsWith("data:"));
    if (line) data = JSON.parse(line.slice(5).trim());
  } else if (text.trim()) {
    data = JSON.parse(text);
  }
  return { status: res.status, sessionId: res.headers.get("mcp-session-id"), data };
}

const init = await rpc({
  jsonrpc: "2.0",
  id: 1,
  method: "initialize",
  params: {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "mcode-probe", version: "1.0.0" },
  },
});
console.log("initialize:", init.status, JSON.stringify(init.data?.result?.serverInfo ?? init.data));

const sessionId = init.sessionId;
await rpc({ jsonrpc: "2.0", method: "notifications/initialized" }, sessionId);

const list = await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" }, sessionId);
const tools = list.data?.result?.tools ?? [];
console.log(`tools/list: ${list.status} вЂ” ${tools.length} tools`);
console.log(
  "sample:",
  tools
    .slice(0, 12)
    .map((t) => t.name)
    .join(", "),
);

const call = await rpc(
  {
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: { name: "list_documents", arguments: {} },
  },
  sessionId,
);
console.log(
  "list_documents:",
  call.status,
  JSON.stringify(call.data?.result ?? call.data).slice(0, 800),
);

const pages = await rpc(
  { jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "list_pages", arguments: {} } },
  sessionId,
);
console.log(
  "list_pages:",
  pages.status,
  JSON.stringify(pages.data?.result ?? pages.data).slice(0, 600),
);
