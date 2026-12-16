import http from "node:http";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const jobsFile = path.join(root, "data/asset-jobs.json");
const assetsDir = path.join(root, "public/assets");
const referenceDir = path.join(root, "design/reference");
const port = Number(process.env.ASSET_PORT || 3001);

const targets = {
  assets: assetsDir,
  reference: referenceDir,
};

function headers(extra = {}) {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    ...extra,
  };
}

function currentJobs() {
  if (!fs.existsSync(jobsFile)) return [];
  const jobs = JSON.parse(fs.readFileSync(jobsFile, "utf8"));
  return jobs.filter((job) => {
    const dir = targets[job.target];
    return dir && !fs.existsSync(path.join(dir, job.filename));
  });
}

function save(name, target, body) {
  const dir = targets[target];
  if (!dir) throw new Error("Unknown target");
  if (!/^[a-zA-Z0-9._-]+$/.test(name)) throw new Error("Invalid filename");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), body);
  if (target === "assets") {
    fs.writeFileSync(
      path.join(root, "data/assets.json"),
      JSON.stringify(fs.readdirSync(assetsDir))
    );
  }
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, `http://localhost:${port}`);

  if (request.method === "OPTIONS") {
    response.writeHead(204, headers());
    response.end();
    return;
  }

  if (request.method === "GET" && url.pathname === "/manifest") {
    const body = JSON.stringify(currentJobs());
    response.writeHead(200, headers({ "Content-Type": "application/json" }));
    response.end(body);
    return;
  }

  if (request.method === "POST" && url.pathname === "/asset") {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      try {
        const name = url.searchParams.get("name") || "";
        const target = url.searchParams.get("target") || "assets";
        save(name, target, Buffer.concat(chunks));
        const remaining = currentJobs().length;
        response.writeHead(200, headers({ "Content-Type": "application/json" }));
        response.end(JSON.stringify({ saved: name, remaining }));
        process.stdout.write(`${name} (${remaining} left)\n`);
      } catch (error) {
        response.writeHead(400, headers({ "Content-Type": "application/json" }));
        response.end(JSON.stringify({ error: error.message }));
      }
    });
    return;
  }

  response.writeHead(404, headers());
  response.end();
});

server.listen(port, () => {
  console.log(`Asset server on http://localhost:${port}`);
  console.log(`${currentJobs().length} items pending`);
});
