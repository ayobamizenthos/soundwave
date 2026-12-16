const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const outDir = path.join(process.cwd(), "design", "shots");
fs.mkdirSync(outDir, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cdp-profile-"));

const targets = process.argv.slice(2);
if (!targets.length) {
  console.error("usage: node cdp-shot.cjs <screen:path> ...");
  process.exit(1);
}

const proc = spawn(chrome, [
  "--headless=new",
  "--disable-gpu",
  "--hide-scrollbars",
  "--no-first-run",
  "--no-default-browser-check",
  "--remote-debugging-port=9333",
  `--user-data-dir=${profile}`,
  "about:blank",
]);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitForDebugger() {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch("http://127.0.0.1:9333/json/version");
      if (response.ok) return response.json();
    } catch {}
    await sleep(250);
  }
  throw new Error("debugger unavailable");
}

function connect(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    socket.onopen = () => resolve(socket);
    socket.onerror = (event) => reject(new Error(String(event.message ?? event)));
  });
}

async function main() {
  await waitForDebugger();
  const created = await fetch("http://127.0.0.1:9333/json/new?about:blank", { method: "PUT" }).then((response) => response.json());
  const socket = await connect(created.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const errors = [];
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
      return;
    }
    if (message.method === "Runtime.exceptionThrown") {
      errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    }
    if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
      errors.push(message.params.args.map((arg) => arg.value ?? arg.description ?? "").join(" "));
    }
    if (message.method === "Log.entryAdded" && message.params.entry.level === "error") {
      errors.push(`${message.params.entry.text} ${message.params.entry.url ?? ""}`);
    }
    if (message.method === "Network.responseReceived" && message.params.response.status >= 400) {
      errors.push(`${message.params.response.status} ${message.params.response.url}`);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const messageId = ++id;
      pending.set(messageId, { resolve, reject });
      socket.send(JSON.stringify({ id: messageId, method, params }));
    });

  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Network.enable");
  const width = Number(process.env.CDP_WIDTH ?? 390);
  const height = Number(process.env.CDP_HEIGHT ?? 844);
  await send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 2,
    mobile: true,
    screenWidth: width,
    screenHeight: height,
  });

  for (const target of targets) {
    const [screen, rest] = target.split("=");
    const [label, wait] = (rest ?? screen).split("@");
    const base = process.env.CDP_BASE ?? "http://localhost:3100";
    const url = `${base}/?screen=${screen}&freeze=1`;
    errors.length = 0;
    await send("Page.navigate", { url });
    await sleep(wait ? Number(wait) : 1600);
    const shot = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    const name = `cdp-${label ?? screen.replace(":", "-")}.png`;
    fs.writeFileSync(path.join(outDir, name), Buffer.from(shot.data, "base64"));
    console.log(`${name} ${errors.length ? `errors: ${errors.join(" | ")}` : "clean"}`);
  }

  socket.close();
  proc.kill();
}

main().catch((error) => {
  console.error(error);
  proc.kill();
  process.exit(1);
});
