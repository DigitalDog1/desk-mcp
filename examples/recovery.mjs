// Real MCP client. Addresses only two local fixture forms by handle, never sends input.
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { mkdtemp, writeFile, readFile, rm, cp } from "node:fs/promises";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { uiKey } from "../lib/ui-key.mjs";

if (process.platform !== "win32") throw Error("Нужна Windows с интерактивным рабочим столом.");
const root = fileURLToPath(new URL("../", import.meta.url));
const fallback = process.argv.includes("--fallback");
const log = (message) => console.log(message);
const state = await mkdtemp(join(tmpdir(), "desk-recovery-"));
const children = [];
const client = new Client({ name: "recovery-check", version: "1.0.0" });
const readMarker = async (file) => {
  for (let n = 0; n < 180; n++) {
    const value = await readFile(join(state,file),"utf8").catch(()=>"");
    if (value) return value;
    if (children.some(p=>p.exitCode!==null)) throw Error("Тестовая форма закрылась.");
    await wait(100);
  }
  throw Error("Стенд не отвечает: "+file);
};
const form = async (side) => {
  const p = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-STA",
    "-ExecutionPolicy", "Bypass", "-File", join(root,"examples/recovery-window.ps1"),
    "-Side",side,"-State",state], {windowsHide:true,stdio:["ignore","ignore","inherit"]});
  children.push(p);
  const hwnd = Number(await readMarker(side+".hwnd"));
  assert(Number.isSafeInteger(hwnd) && hwnd>0);
  return hwnd;
};
let tempRoot;
const find = async (step, hwnd, selector, expected) => {
  const start = performance.now();
  const response = await client.callTool({name:"computer_find",arguments:{hwnd,...selector}});
  const elapsed = Math.round(performance.now()-start);
  const text = response.content[0].text;
  if (response.isError) {
    const code = /^code: (\w+)$/m.exec(text)?.[1];
    log(step+"    "+code+"    "+elapsed+" мс");
    if (code!==expected || process.argv.includes("--verbose")) log(text);
    assert.equal(code,expected);
    assert.equal(response.isError,true);
    assert(text.trim().split("\n").length>=2);
  } else {
    const data = JSON.parse(text);
    const item = data.elements?.[0];
    log(step+"    "+(item?.name ?? "нет кнопки")+"    "+elapsed+" мс");
    if (process.argv.includes("--verbose")) log(text);
    assert.equal(data.count,1);
    assert.equal(item.name,expected);
    assert.equal(item.type,"Button");
    assert.equal(item.id,"save");
    assert(item.rect);
  }
  assert(elapsed <= 9000,"Ответ занял больше 8 с плюс 1 с допуска.");
};
try {
  log("Desk MCP   /   "+(fallback?"резервный поиск PowerShell":"обычная конфигурация Windows"));
  log("Два окна, один клиент. Сервер не двигает мышь и не нажимает кнопки.\n");
  const [a,b] = await Promise.all([form("A"),form("B")]);
  assert.notEqual(a,b);
  let dir = root;
  if (fallback) {
    // Omit the optional native UIA layer in a temporary copy. Keep the real worker intact.
    tempRoot = await mkdtemp(join(root,".recovery-"));
    for (const name of ["server.mjs","worker.ps1","lib"])
      await cp(join(root,name),join(tempRoot,name),{recursive:true});
    dir = tempRoot;
  }
  await client.connect(new StdioClientTransport({command:process.execPath,
    args:[join(dir,"server.mjs")],cwd:dir,stderr:"pipe",
    env:{DESK_UI_TIMEOUT_MS:"8000",DESK_UI_COOLDOWN_MS:"90000",DESK_UIA_BUDGET_MS:"6000"}}));
  const key = (hwnd)=>uiKey("find",{hwnd});
  log("A   "+key(a)+"     B   "+key(b)+"\n");
  const save = {id:"save"};
  await find("1. A по имени      ",a,{name:"Сохранить A",type:"Button"},"Сохранить A");
  await find("2. A по ID         ",a,save,"Сохранить A");
  await find("3. B по ID         ",b,save,"Сохранить B");
  await find("4. B без совпадений",b,{id:"no-such-button"},"ElementNotFound");
  await wait(1450); // Let the 1.2 s cache expire.
  await writeFile(join(state,"pause"),"1");
  await readMarker("paused");
  log("\nПоток окна A приостановлен. Ждём ответ сервера.");
  await find("5. A с задержкой   ",a,save,"Timeout");
  await find("6. B после сбоя    ",b,save,"Сохранить B");
  await find("7. Снова A         ",a,save,"UIABlocked");
  log("\nВсе 7 проверок прошли. Сеанс MCP остался открытым до конца опыта.");
} catch (error) {
  console.error("Сценарий прерван:",error.message);
  process.exitCode = 1;
} finally {
  await client.close().catch(()=>{});
  for (const p of children) if (p.exitCode===null) p.kill();
  await wait(300);
  if (tempRoot) await rm(tempRoot,{recursive:true,force:true,maxRetries:3});
  await rm(state,{recursive:true,force:true,maxRetries:3});
}
