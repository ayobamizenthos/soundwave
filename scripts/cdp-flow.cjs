const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const outDir = path.join(process.cwd(), "design", "shots");
const photo = path.join(process.cwd(), "public", "assets", "fill-65ad4b0f0692e3d9042311cf0286d3cdd95cc291.png");
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cdp-flow-"));
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const proc = spawn(chrome, [
  "--headless=new",
  "--disable-gpu",
  "--hide-scrollbars",
  "--no-first-run",
  "--no-default-browser-check",
  "--remote-debugging-port=9334",
  `--user-data-dir=${profile}`,
  "about:blank",
]);

async function waitForDebugger() {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch("http://127.0.0.1:9334/json/version");
      if (response.ok) return true;
    } catch {}
    await sleep(250);
  }
  throw new Error("debugger unavailable");
}

function connect(url) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    socket.onopen = () => resolve(socket);
    socket.onerror = () => reject(new Error("socket failed"));
  });
}

async function main() {
  await waitForDebugger();
  const created = await fetch("http://127.0.0.1:9334/json/new?about:blank", { method: "PUT" }).then((r) => r.json());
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
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const messageId = ++id;
      pending.set(messageId, { resolve, reject });
      socket.send(JSON.stringify({ id: messageId, method, params }));
    });
  const evaluate = async (expression) => {
    const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
  };
  const shot = async (label) => {
    const data = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    fs.writeFileSync(path.join(outDir, `flow-${label}.png`), Buffer.from(data.data, "base64"));
    console.log(`shot ${label}`);
  };
  const visit = async (screen, wait = 1300) => {
    await send("Page.navigate", { url: `http://localhost:3100/?screen=${screen}` });
    await sleep(wait);
  };
  const click = async (selector, wait = 600) => {
    const found = await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return false; el.click(); return true; })()`);
    if (!found) throw new Error(`missing ${selector}`);
    await sleep(wait);
  };
  const clickText = async (selector, text, wait = 600) => {
    const found = await evaluate(
      `(() => { const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((node) => node.textContent.includes(${JSON.stringify(text)})); if (!el) return false; el.click(); return true; })()`,
    );
    if (!found) throw new Error(`missing text ${text}`);
    await sleep(wait);
  };
  const type = async (selector, value, wait = 300) => {
    await evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      const setter = Object.getOwnPropertyDescriptor(el.constructor.prototype, "value").set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event("input", { bubbles: true }));
    })()`);
    await sleep(wait);
  };
  const upload = async (selector, files) => {
    const doc = await send("DOM.getDocument", { depth: -1 });
    const node = await send("DOM.querySelector", { nodeId: doc.root.nodeId, selector });
    await send("DOM.setFileInputFiles", { nodeId: node.nodeId, files });
    await sleep(900);
  };

  try {
    await send("Page.enable");
    await send("Runtime.enable");
    await send("DOM.enable");
    await send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
      screenWidth: 390,
      screenHeight: 844,
    });

    await visit("1:1445", 2600);
    await shot("debug-start");
    console.log("body:", (await evaluate("document.body.innerText")).slice(0, 160).replace(/\n/g, " / "));
    console.log("hotspots:", await evaluate(`[...document.querySelectorAll("[data-hotspot]")].map((el) => el.dataset.hotspot).join(" | ")`));
    console.log("screen:", await evaluate(`document.querySelector(".screen")?.dataset.screen`));
    await click('[data-hotspot="I1:1458;8931:42678;8931:42678"]', 300).catch(() => {});
    const overlayOpen = await evaluate(`Boolean(document.querySelector(".overlay"))`);
    if (!overlayOpen) await click('[data-hotspot^="I1:1458"]', 500);
    await shot("overlay");
    await clickText(".overlay-row", "Unusual Illness Observation");
    await click('[data-hotspot="1:1466"]');
    await type('textarea[placeholder="Describe what you observed"]', "Passenger presented with a persistent cough and elevated temperature at the screening point.");
    await shot("step1");
    await click('[data-hotspot="1:1476"]');
    await click('[data-hotspot="1:1482"]');
    await shot("step1-back");
    await click('[data-hotspot="1:1476"]');
    await click('[data-hotspot="select-airport"]', 500);
    await shot("airport-menu");
    await clickText(".live-select-row", "NAIA Abuja");
    await click('[data-hotspot="select-terminal"]', 500);
    await shot("terminal-menu");
    await clickText(".live-select-row", "Terminal B");
    await type('input[placeholder="Enter specific location"]', "Arrivals corridor, beside carousel 3");
    await shot("step2");
    await click('[data-hotspot="1:1512"]');
    await click('button[aria-label="Add photo"]');
    await shot("photo-sheet");
    await clickText(".live-sheet button", "Cancel");
    await upload('input[type="file"][multiple]', [photo]);
    await shot("step3-photo");
    await click('[data-hotspot="1:1543"]', 700);
    await shot("sending");
    await sleep(1700);
    await shot("success");
    await sleep(1800);
    await shot("history");
    await click(".live-outline-button");
    await shot("detail-new");
    const history = await evaluate(`document.body.innerText`);
    const newReference = (history.match(/SW-10\d\d/) ?? [])[0];
    console.log("history has new ref:", newReference, "| under review:", history.includes("Under Review"));
    const reportLocation = await evaluate(`(() => { const card = document.querySelector(".live-report"); return card ? card.innerText : ""; })()`);
    console.log("top report:", reportLocation.replace(/\n/g, " | "));

    await visit("1:3155");
    const counts = await evaluate(`document.querySelector(".live-tabs")?.innerText.replace(/\\n/g, " ")`);
    console.log("alert tabs:", counts);
    await type('input[placeholder^="Search"]', "SW-1054", 500);
    const filtered = await evaluate(`document.querySelectorAll(".live-alert").length`);
    console.log("search results:", filtered);
    await shot("alerts-search");
    await evaluate(`(() => { const input = document.querySelector('input[placeholder^="Search"]'); const setter = Object.getOwnPropertyDescriptor(input.constructor.prototype, "value").set; setter.call(input, ""); input.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    await sleep(300);
    await clickText(".live-tab", "Pending", 400);
    await shot("alerts-pending");

    await visit("1:3245");
    await click('[data-hotspot="1:3289"]');
    await click('[data-hotspot="1:3448"]');
    await click('[data-hotspot="1:4064"]');
    await click('[data-hotspot="1:3526"]');
    await click('[data-hotspot="1:4035"]');
    await shot("verify-step3");
    await click('[data-hotspot="manual-1:3530-3"]', 700);
    await sleep(1700);
    await shot("verify-success");
    await sleep(1800);
    await shot("alerts-after-verify");
    const afterCounts = await evaluate(`document.querySelector(".live-tabs")?.innerText.replace(/\\n/g, " ")`);
    console.log("alert tabs after verify:", afterCounts);

    await visit("1:4071", 1000);
    await shot("home-after");
    const activity = await evaluate(`document.querySelector(".live-stack:last-of-type")?.innerText ?? ""`);

    console.log("errors:", errors.length ? errors.join(" | ") : "none");
    socket.close();
    proc.kill();
  } catch (error) {
    console.error("flow failed:", error.message);
    console.log("errors:", errors.join(" | "));
    socket.close();
    proc.kill();
    process.exit(1);
  }
}

main();
