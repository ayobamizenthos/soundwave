import fs from "node:fs";

const figma = JSON.parse(fs.readFileSync("design/figma.json", "utf8"));
const byId = new Map();
(function index(node) {
  byId.set(node.id, node);
  (node.children || []).forEach(index);
})(figma.document);

const groups = [
  { name: "splash-mark", groupId: "1:1300", vectors: ["1:1301", "1:1302"] },
  { name: "splash-signal", groupId: "1:1303", vectors: ["1:1304", "1:1305", "1:1306"] },
];

for (const { name, groupId, vectors } of groups) {
  const group = byId.get(groupId);
  const origin = group.absoluteBoundingBox;
  const body = vectors
    .map((id) => {
      const node = byId.get(id);
      const svg = fs.readFileSync(`public/assets/vec-${id.replace(":", "-")}.svg`, "utf8");
      const inner = svg.slice(svg.indexOf(">") + 1, svg.lastIndexOf("</svg>"));
      const dx = node.absoluteBoundingBox.x - origin.x;
      const dy = node.absoluteBoundingBox.y - origin.y;
      return `<g transform="translate(${dx} ${dy})">${inner}</g>`;
    })
    .join("");
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${origin.width}" height="${origin.height}" ` +
    `viewBox="0 0 ${origin.width} ${origin.height}" overflow="visible">${body}</svg>`;
  fs.writeFileSync(`public/assets/${name}.svg`, svg);
  console.log(name, origin.width, origin.height);
}
