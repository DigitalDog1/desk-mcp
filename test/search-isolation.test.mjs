import test from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../server.mjs", import.meta.url));

test("computer_find: a numeric title and the same handle have separate cooldowns", {
  skip: process.platform !== "win32", timeout: 90_000,
}, async () => {
  const client = new Client({ name: "target-isolation", version: "1.0" });
  // The first call deliberately expires before the worker can finish a search.
  // A second independent timeout proves that this target was allowed to run.
  const transport = new StdioClientTransport({
    command: process.execPath, args: [script], stderr: "pipe",
    env: { ...process.env, DESK_UI_TIMEOUT_MS: "1", DESK_UI_COOLDOWN_MS: "90000" },
  });
  const check = async (target, code) => {
    const reply = await client.callTool({
      name: "computer_find", arguments: { ...target, id: "save" },
    });
    assert.equal(reply.isError, true);
    assert.equal(reply.content[0].text.trim().split(/\r?\n/).at(-1), "code: " + code);
  };
  try {
    let diagnostic = "";
    transport.stderr?.on("data", chunk => { diagnostic += chunk; });
    try { await client.connect(transport); }
    catch (e) { throw new Error(e.message + "\n" + diagnostic); }
    await check({ hwnd: 101 }, "Timeout");
    await check({ title: "101" }, "Timeout");
    await check({ hwnd: 101 }, "UIABlocked");
    await check({ title: " 101 " }, "UIABlocked");
  } finally { await client.close(); }
});
