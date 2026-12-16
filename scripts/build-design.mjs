import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { PNG } from "pngjs";

const root = path.resolve(import.meta.dirname, "..");
const design = JSON.parse(fs.readFileSync(path.join(root, "design/figma-paths.json"), "utf8"));
const fallbackPath = path.join(root, "design/figma.json");
const fallback = fs.existsSync(fallbackPath) ? JSON.parse(fs.readFileSync(fallbackPath, "utf8")) : null;
const fallbackFills = new Map();
if (fallback) {
  (function indexFillSources(node) {
    fallbackFills.set(node.id, node.fills || []);
    (node.children || []).forEach(indexFillSources);
  })(fallback.document);
}
const fillImagesPath = path.join(root, "data/fill-images.json");
const fillImages = fs.existsSync(fillImagesPath)
  ? JSON.parse(fs.readFileSync(fillImagesPath, "utf8"))
  : {};
const fileKey = "ROUykpF9J8fTquHPYsLk0l";
const assetsDir = path.join(root, "public/assets");
const referenceDir = path.join(root, "design/reference");
fs.mkdirSync(assetsDir, { recursive: true });
fs.mkdirSync(referenceDir, { recursive: true });

function readToken() {
  if (process.env.FIGMA_TOKEN) return process.env.FIGMA_TOKEN.trim();
  const candidate = path.resolve(root, "..", "soundwave.env");
  if (fs.existsSync(candidate)) {
    const raw = fs.readFileSync(candidate, "utf8");
    const match = raw.match(/FIGMA_TOKEN=(.+)/);
    if (match) return match[1].trim();
  }
  throw new Error("FIGMA_TOKEN missing");
}

const token = readToken();
const byId = new Map();
function index(node) {
  byId.set(node.id, node);
  (node.children || []).forEach(index);
}
design.document.children.forEach(index);

const navInstanceIds = new Set();
(function findNavInstances(node) {
  if (node.type === "INSTANCE") {
    const queue = [...(node.children || [])];
    while (queue.length) {
      const child = queue.pop();
      if (child.name === "Soundwave Nav Bar") {
        navInstanceIds.add(node.id);
        break;
      }
      if (child.children) queue.push(...child.children);
    }
  }
  (node.children || []).forEach(findNavInstances);
})(design.document);

function safe(id) {
  return id.replace(/[^a-zA-Z0-9]/g, "-");
}

function rgba(color, alpha = 1) {
  const r = Math.round(color.r * 255);
  const g = Math.round(color.g * 255);
  const b = Math.round(color.b * 255);
  const a = Number(((color.a ?? 1) * alpha).toFixed(4));
  return { css: a >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${a})`, a };
}

function gradientHandles(fill, node) {
  if (fill.gradientHandlePositions) return fill.gradientHandlePositions;
  if (!node) return null;
  const sources = fallbackFills.get(node.id) || [];
  const match = sources.find(
    (f) =>
      f.type === fill.type &&
      JSON.stringify(f.gradientStops) === JSON.stringify(fill.gradientStops),
  );
  return match?.gradientHandlePositions || null;
}

function fillCss(fill, node) {
  if (!fill || fill.visible === false) return null;
  if (fill.type === "SOLID") {
    const c = rgba(fill.color, fill.opacity ?? 1);
    return { solid: c.css };
  }
  if (fill.type === "GRADIENT_LINEAR" || fill.type === "GRADIENT_RADIAL") {
    const sorted = (fill.gradientStops || [])
      .slice()
      .sort((a, b) => a.position - b.position);
    const colorStops = sorted.map((s) => rgba(s.color).css);
    if (fill.type === "GRADIENT_LINEAR") {
      const handles = gradientHandles(fill, node);
      let dx;
      let dy;
      if (handles && handles.length >= 2) {
        dx = handles[1].x - handles[0].x;
        dy = handles[1].y - handles[0].y;
      } else {
        const t = fill.gradientTransform || [
          [1, 0, 0],
          [0, 1, 0],
        ];
        dx = t[0][0];
        dy = t[1][0];
      }
      let angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
      if (angle < 0) angle += 360;
      const bbox = node?.absoluteBoundingBox;
      const width = bbox?.width;
      const height = bbox?.height;
      let stops = colorStops.map((c, i) => `${c} ${(sorted[i].position * 100).toFixed(3)}%`);
      if (handles && handles.length >= 2 && width && height) {
        const rad = (angle * Math.PI) / 180;
        const ux = Math.sin(rad);
        const uy = -Math.cos(rad);
        const lineLength = Math.abs(width * Math.sin(rad)) + Math.abs(height * Math.cos(rad));
        const project = (h) => (h.x * width * ux + h.y * height * uy) / lineLength;
        const start = project(handles[0]);
        const span = project(handles[1]) - start;
        if (span > 0) {
          stops = colorStops.map(
            (c, i) => `${c} ${((start + sorted[i].position * span) * 100).toFixed(3)}%`,
          );
        }
      }
      return { gradient: `linear-gradient(${angle.toFixed(3)}deg, ${stops.join(", ")})` };
    }
    return {
      gradient: `radial-gradient(circle at 50% 50%, ${colorStops
        .map((c, i) => `${c} ${(sorted[i].position * 100).toFixed(3)}%`)
        .join(", ")})`,
    };
  }
  return null;
}

function backgroundFor(node) {
  const layers = [];
  for (const fill of node.fills || []) {
    if (fill.visible === false) continue;
    if (fill.type === "IMAGE") continue;
    const css = fillCss(fill, node);
    if (css?.solid) layers.push(css.solid);
    if (css?.gradient) layers.push(css.gradient);
  }
  return layers.length ? layers.join(", ") : null;
}

function strokeStyle(node) {
  const strokes = node.strokes || [];
  const stroke = strokes.find((s) => s.visible !== false);
  if (!stroke) return null;
  let color = null;
  if (stroke.type === "SOLID") color = rgba(stroke.color, stroke.opacity ?? 1).css;
  else if (stroke.type?.startsWith("GRADIENT")) {
    const stop = (stroke.gradientStops || [])[0];
    color = stop ? rgba(stop.color).css : null;
  }
  if (!color || !node.strokeWeight) return null;
  return { color, weight: node.strokeWeight, align: node.strokeAlign || "INSIDE", dashes: node.strokeDashes || null };
}

function effectsFor(node) {
  const shadows = [];
  let filter = null;
  let backdrop = null;
  for (const effect of node.effects || []) {
    if (effect.visible === false) continue;
    if (effect.type === "DROP_SHADOW" || effect.type === "INNER_SHADOW") {
      const c = rgba(effect.color, effect.color.a ?? 1).css;
      const inset = effect.type === "INNER_SHADOW" ? "inset " : "";
      const spread = effect.spread ?? 0;
      shadows.push(`${inset}${(effect.offset?.x ?? 0).toFixed(2)}px ${(effect.offset?.y ?? 0).toFixed(2)}px ${(effect.radius ?? 0).toFixed(2)}px ${spread.toFixed(2)}px ${c}`);
    } else if (effect.type === "LAYER_BLUR") {
      filter = `blur(${(effect.radius ?? 0).toFixed(2)}px)`;
    } else if (effect.type === "BACKGROUND_BLUR") {
      backdrop = `blur(${(effect.radius ?? 0).toFixed(2)}px)`;
    }
  }
  return { shadows: shadows.length ? shadows.join(", ") : null, filter, backdrop };
}

function radiusFor(node) {
  if (node.rectangleCornerRadii) {
    const [a, b, c, d] = node.rectangleCornerRadii;
    return `${a}px ${b}px ${c}px ${d}px`;
  }
  if (node.cornerRadius !== undefined && node.cornerRadius !== 0) return `${node.cornerRadius}px`;
  return null;
}

function weightOf(style) {
  if (style.fontWeight && style.fontWeight >= 100) return style.fontWeight;
  const key = `${style.fontStyle || ""} ${style.fontPostscriptName || ""}`.toLowerCase();
  if (key.includes("black") || key.includes("heavy")) return 900;
  if (key.includes("extrabold") || key.includes("ultrabold")) return 800;
  if (key.includes("semibold") || key.includes("demibold")) return 600;
  if (key.includes("bold")) return 700;
  if (key.includes("medium")) return 500;
  if (key.includes("light")) return 300;
  return 400;
}

const assetJobs = new Map();
function requestAsset(nodeId, format, scale, filename) {
  assetJobs.set(`${filename}`, { nodeId, format, scale, filename });
  return filename;
}

function buildText(node, box) {
  const style = node.style || {};
  const fill = (node.fills || []).find((f) => f.visible !== false);
  const color = fill?.type === "SOLID" ? rgba(fill.color, fill.opacity ?? 1).css : fill?.gradientStops?.[0] ? rgba(fill.gradientStops[0].color).css : "#000000";
  const effects = effectsFor(node);
  const textCase = style.textCase && style.textCase !== "ORIGINAL" ? style.textCase : null;
  const lineHeight = style.lineHeightPx ?? (style.fontSize || 14) * (style.lineHeightPercentFontSize ? style.lineHeightPercentFontSize / 100 : 1.2);
  return {
    kind: "text",
    id: node.id,
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    opacity: node.opacity ?? 1,
    rotation: node.rotation || 0,
    text: {
      value: node.characters || "",
      font: style.fontFamily || "Lato",
      weight: weightOf(style),
      italic: /italic|oblique/i.test(style.fontStyle || ""),
      size: style.fontSize || 14,
      lineHeight,
      letterSpacing: style.letterSpacing || 0,
      align: (style.textAlignHorizontal || "LEFT").toLowerCase(),
      valign: (style.textAlignVertical || "TOP").toLowerCase(),
      color,
      textCase,
      decoration: style.textDecoration && style.textDecoration !== "NONE" ? style.textDecoration.toLowerCase() : null,
      paragraphSpacing: style.paragraphSpacing || 0,
      paragraphIndent: style.paragraphIndent || 0,
      shadow: effects.shadows,
    },
  };
}

const singleLineFields = new Set([
  "Enter your personnel ID",
  "Enter Password",
  "Enter specific location",
  "Write action here",
  "Describe the actions taken",
  "Search Tasks, date, ID",
]);

const multilineFields = new Set([
  "Describe what you observed",
  "Add a brief observation if necessary...",
]);

const maskedValue = /^[\u2022\u00b7.]{6,}$/;

function buildInput(node, box, ancestors) {
  const value = node.characters || "";
  const multiline = multilineFields.has(value);
  const password = value === "Enter Password" || maskedValue.test(value.trim());
  if (!multiline && !singleLineFields.has(value) && !password) return null;
  const style = node.style || {};
  const fill = (node.fills || []).find((f) => f.visible !== false);
  const color = fill?.type === "SOLID" ? rgba(fill.color, fill.opacity ?? 1).css : "#8a8a8a";
  const lineHeight = style.lineHeightPx ?? (style.fontSize || 14) * (style.lineHeightPercentFontSize ? style.lineHeightPercentFontSize / 100 : 1.2);
  let w = box.w;
  let h = box.h;
  const bounds = node.absoluteBoundingBox;
  const card = [...ancestors].reverse().find((a) => {
    const p = a.absoluteBoundingBox;
    return p && p.width >= 200 && p.height >= 40 && p.width >= box.w + 60;
  });
  if (card && bounds) {
    const p = card.absoluteBoundingBox;
    const rightPad = password ? 40 : 12;
    w = Math.max(box.w, p.width - (bounds.x - p.x) - rightPad);
    if (multiline && p.height >= 60) {
      h = Math.max(box.h, p.height - (bounds.y - p.y) * 2);
    }
  }
  return {
    kind: "input",
    id: node.id,
    x: box.x,
    y: box.y,
    w,
    h,
    opacity: node.opacity ?? 1,
    rotation: 0,
    placeholder: maskedValue.test(value.trim()) ? "" : value,
    multiline,
    password,
    value: maskedValue.test(value.trim()) && password ? "Soundwave2026" : "",
    text: {
      font: style.fontFamily || "Lato",
      weight: weightOf(style),
      italic: /italic|oblique/i.test(style.fontStyle || ""),
      size: style.fontSize || 14,
      lineHeight,
      letterSpacing: style.letterSpacing || 0,
      align: (style.textAlignHorizontal || "LEFT").toLowerCase(),
      valign: (style.textAlignVertical || "TOP").toLowerCase(),
      color,
    },
  };
}

function buildBox(node, box) {
  const background = backgroundFor(node);
  const stroke = strokeStyle(node);
  const effects = effectsFor(node);
  const radius = radiusFor(node);
  if (!background && !stroke && !effects.shadows && !effects.filter && !effects.backdrop) return null;
  return {
    kind: "box",
    id: node.id,
    x: box.x,
    y: box.y,
    w: box.w,
    h: box.h,
    opacity: node.opacity ?? 1,
    rotation: node.rotation || 0,
    blend: node.blendMode && node.blendMode !== "PASS_THROUGH" && node.blendMode !== "NORMAL" ? node.blendMode.toLowerCase() : null,
    background,
    radius,
    ellipse: node.type === "ELLIPSE",
    stroke,
    shadow: effects.shadows,
    filter: effects.filter,
    backdrop: effects.backdrop,
  };
}

function hexOf(color) {
  return (
    "#" +
    [color.r, color.g, color.b]
      .map((v) => Math.round(v * 255).toString(16).padStart(2, "0"))
      .join("")
  );
}

function svgForVector(node) {
  const fg = node.fillGeometry || [];
  const sg = node.strokeGeometry || [];
  if (!fg.length && !sg.length) return null;
  const fills = (node.fills || []).filter((f) => f.visible !== false);
  if (fills.some((f) => f.type && f.type.startsWith("GRADIENT"))) return null;
  const solidFill = fills.find((f) => f.type === "SOLID");
  const strokes = (node.strokes || []).filter((s) => s.visible !== false);
  const solidStroke = strokes.find((s) => s.type === "SOLID");
  const box = node.absoluteBoundingBox;
  const parts = [];
  if (solidFill) {
    const alpha = (solidFill.color.a ?? 1) * (solidFill.opacity ?? 1);
    for (const g of fg) {
      parts.push(
        `<path d="${g.path}" fill="${hexOf(solidFill.color)}" fill-opacity="${alpha.toFixed(4)}" fill-rule="${g.windingRule === "EVENODD" ? "evenodd" : "nonzero"}"/>`
      );
    }
  }
  if (solidStroke) {
    const alpha = (solidStroke.color.a ?? 1) * (solidStroke.opacity ?? 1);
    for (const g of sg) {
      parts.push(
        `<path d="${g.path}" fill="${hexOf(solidStroke.color)}" fill-opacity="${alpha.toFixed(4)}" fill-rule="${g.windingRule === "EVENODD" ? "evenodd" : "nonzero"}"/>`
      );
    }
  }
  if (!parts.length) return null;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${box.width}" height="${box.height}" viewBox="0 0 ${box.width} ${box.height}" overflow="visible">${parts.join("")}</svg>`;
}

const screens = [];
const screenIds = new Set();
function collectScreens(node) {
  if (node.type === "FRAME" && node.absoluteBoundingBox) {
    const { width, height } = node.absoluteBoundingBox;
    if (width >= 370 && width <= 391 && height >= 800 && height <= 1100) {
      if (!screenIds.has(node.id)) {
        screenIds.add(node.id);
        screens.push(node);
      }
    }
  }
  (node.children || []).forEach(collectScreens);
}
design.document.children.forEach(collectScreens);

function hasMaskChild(node) {
  return (node.children || []).some((c) => c.isMask && c.visible !== false);
}

function intersectRect(a, b) {
  if (!a) return { x: b.x, y: b.y, w: b.w, h: b.h };
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.w, b.x + b.w);
  const bottom = Math.min(a.y + a.h, b.y + b.h);
  if (right <= x || bottom <= y) return { x, y, w: 0, h: 0 };
  return { x, y, w: right - x, h: bottom - y };
}

function walkScreen(node, origin, out, ancestors, clip = null) {
  if (node.visible === false) return;
  if (node.id === "1:1307") return;
  if (node.name === "StatusBar" || node.name === "HomeIndicator" || node.name === "Home Indicator") return;
  const b = node.absoluteBoundingBox;
  if (!b) return;
  const box = { x: b.x - origin.x, y: b.y - origin.y, w: b.width, h: b.height };
  const parentOpacity = ancestors.reduce((acc, n) => acc * (n.opacity ?? 1), 1);

  if (node.type === "INSTANCE" && ["1:4250", "1:4254", "1:4258", "1:4262"].includes(node.componentId)) {
    out.push({
      kind: "loader",
      id: node.id,
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
      opacity: parentOpacity * (node.opacity ?? 1),
      rotation: 0,
      clip,
    });
    return;
  }

  if (node.id === "1:1299") {
    const parts = [
      { id: "splash-mark", groupId: "1:1300", file: "splash-mark.svg" },
      { id: "splash-signal", groupId: "1:1303", file: "splash-signal.svg" },
    ];
    for (const part of parts) {
      const group = (node.children || []).find((child) => child.id === part.groupId);
      if (!group?.absoluteBoundingBox) continue;
      const g = group.absoluteBoundingBox;
      out.push({
        kind: "asset",
        id: part.id,
        x: g.x - origin.x,
        y: g.y - origin.y,
        w: g.width,
        h: g.height,
        opacity: parentOpacity * (node.opacity ?? 1),
        rotation: 0,
        file: part.file,
        fit: "fill",
        radius: null,
        shadow: null,
        clip,
      });
    }
    return;
  }

  if (hasMaskChild(node)) {
    const filename = `mask-${safe(node.id)}.png`;
    out.push({
      kind: "asset",
      id: node.id,
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
      opacity: parentOpacity * (node.opacity ?? 1),
      rotation: node.rotation || 0,
      file: requestAsset(node.id, "png", 2, filename),
      fit: "fill",
      radius: radiusFor(node),
      shadow: effectsFor(node).shadows,
      clip,
    });
    return;
  }

  if (node.isMask) return;

  if (node.type === "TEXT") {
    const input = buildInput(node, box, ancestors);
    if (input) {
      input.clip = clip;
      out.push(input);
      return;
    }
    const text = buildText(node, box);
    text.clip = clip;
    out.push(text);
    return;
  }

  const isVector = ["VECTOR", "BOOLEAN_OPERATION", "STAR", "POLYGON", "LINE", "REGULAR_POLYGON"].includes(node.type);
  if (isVector) {
    const visibleFills = (node.fills || []).some((f) => f.visible !== false);
    const visibleStrokes = (node.strokes || []).some((s) => s.visible !== false);
    if (!visibleFills && !visibleStrokes) return;
    const lineStroke = (node.strokes || []).find((s) => s.visible !== false && s.type === "SOLID");
    const weight = node.strokeWeight || 1;
    if (lineStroke && (box.h < 1 || box.w < 1)) {
      const horizontal = box.w >= box.h;
      const solid = rgba(lineStroke.color, lineStroke.opacity ?? 1);
      const half = weight === 1;
      out.push({
        kind: "box",
        id: node.id,
        x: horizontal ? box.x : box.x - (half ? 1 : weight / 2),
        y: horizontal ? box.y - (half ? 1 : weight / 2) : box.y,
        w: horizontal ? box.w : half ? 2 : weight,
        h: horizontal ? (half ? 2 : weight) : box.h,
        opacity: parentOpacity * (node.opacity ?? 1),
        rotation: 0,
        background: half ? rgba(lineStroke.color, 0.5).css : solid.css,
        radius: null,
        shadow: null,
        clip,
      });
      return;
    }
    const svg = svgForVector(node);
    let filename;
    if (svg) {
      filename = `vec-${safe(node.id)}.svg`;
      fs.writeFileSync(path.join(assetsDir, filename), svg);
    } else {
      filename = `vec-${safe(node.id)}.svg`;
      requestAsset(node.id, "svg", 1, filename);
    }
    out.push({
      kind: "asset",
      id: node.id,
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
      opacity: parentOpacity * (node.opacity ?? 1),
      rotation: node.rotation || 0,
      file: filename,
      fit: "fill",
      radius: null,
      shadow: effectsFor(node).shadows,
      clip,
    });
    return;
  }

  const imageFills = (node.fills || []).filter((f) => f.type === "IMAGE" && f.visible !== false);
  if (imageFills.length) {
    const plainFill =
      imageFills.length === 1 &&
      imageFills[0].scaleMode === "FILL" &&
      imageFills[0].imageRef &&
      fillImages[imageFills[0].imageRef]
        ? fillImages[imageFills[0].imageRef]
        : null;
    const filename = plainFill || `img-${safe(node.id)}.png`;
    out.push({
      kind: "asset",
      id: node.id,
      x: box.x,
      y: box.y,
      w: box.w,
      h: box.h,
      opacity: parentOpacity,
      rotation: node.rotation || 0,
      file: plainFill ? filename : requestAsset(node.id, "png", 2, filename),
      fit: plainFill ? "cover" : "fill",
      radius: radiusFor(node),
      shadow: effectsFor(node).shadows,
      clip,
    });
    return;
  }

  const visual = buildBox(node, box);
  if (visual) {
    visual.opacity = parentOpacity * (node.opacity ?? 1);
    visual.clip = clip;
    out.push(visual);
  }

  const childClip = node.clipsContent ? intersectRect(clip, box) : clip;
  (node.children || []).forEach((child) => walkScreen(child, origin, out, [...ancestors, node], childClip));
}

function collectInteractions(node, list) {
  if (node.visible === false) return;
  if (Array.isArray(node.interactions)) {
    for (const interaction of node.interactions) {
      if (!interaction) continue;
      const actions = (interaction.actions || []).filter(Boolean);
      const destination = actions.find((a) => a.type === "NODE")?.destinationId;
      const back = actions.some((a) => a.type === "BACK" || a.navigation === "BACK");
      const url = actions.find((a) => a.type === "URL")?.url;
      if (destination || back || url) {
        const action = actions.find((a) => a.type === "NODE");
        list.push({
          nodeId: node.id,
          trigger: interaction.trigger?.type || "ON_CLICK",
          timeout: interaction.trigger?.timeout ?? null,
          destination: destination || null,
          back: !!back,
          url: url || null,
          navigation: action?.navigation || null,
          overlay: action?.overlayRelativePosition || null,
          box: node.absoluteBoundingBox,
        });
      }
    }
  }
  (node.children || []).forEach((c) => collectInteractions(c, list));
}

const payload = { screens: {}, order: [], meta: { fileKey, generated: new Date().toISOString() } };

function textIn(node) {
  if (node.type === "TEXT") return node.characters || "";
  for (const child of node.children || []) {
    const value = textIn(child);
    if (value) return value;
  }
  return "";
}

function overlayRows(frame, origin) {
  const rows = [];
  for (const child of frame.children || []) {
    if (child.visible === false) continue;
    const b = child.absoluteBoundingBox;
    if (!b) continue;
    const nodes = [];
    walkScreen(child, b, nodes, []);
    rows.push({
      x: b.x - origin.x,
      y: b.y - origin.y,
      w: b.width,
      h: b.height,
      text: textIn(child),
      nodes,
    });
  }
  if (!rows.length) {
    const nodes = [];
    walkScreen(frame, origin, nodes, []);
    rows.push({ x: 0, y: 0, w: origin.width, h: origin.height, text: textIn(frame), nodes });
  }
  return rows;
}

const targetOverrides = { "1:474": "1:1361", "1:438": "1:1361" };

const screenActions = {
  "1:2337": [{ x: 16, y: 588, w: 343, h: 44, signOut: true }],
  "1:2413": [
    { x: 311, y: 270, w: 48, h: 38, destination: "1:2246" },
    { x: 34, y: 638, w: 309, h: 40, destination: "1:3245" },
  ],
  "1:2543": [
    { x: 311, y: 270, w: 48, h: 38, destination: "1:2246" },
    { x: 311, y: 484, w: 48, h: 38, destination: "1:1588" },
  ],
  "1:2646": [{ x: 31, y: 596, w: 309, h: 40, destination: "1:3245" }],
  "1:3155": [{ x: 31, y: 596, w: 309, h: 40, destination: "1:3245" }],
  "1:4071": [{ x: 34, y: 641, w: 309, h: 40, destination: "1:3245" }],
  "1:1516": [{ x: 111, y: 211, w: 65, h: 89, attach: true }],
  "1:3530": [{ x: 16, y: 715, w: 344, h: 40, destination: "1:3567" }],
  "1:3608": [
    { x: 111, y: 359, w: 65, h: 89, attach: true },
    { x: 16, y: 715, w: 344, h: 40, destination: "1:3567" },
  ],
  "1:3831": [{ x: 111, y: 546, w: 65, h: 89, attach: true }],
  "1:3880": [{ x: 111, y: 602, w: 65, h: 89, attach: true }],
  "1:4212": [{ x: 111, y: 323, w: 65, h: 89, attach: true }],
};

for (const screen of screens) {
  const origin = screen.absoluteBoundingBox;
  const nodes = [];
  walkScreen(screen, origin, nodes, []);
  const interactions = [];
  collectInteractions(screen, interactions);
  const hotspots = [];
  const fieldNodes = nodes.filter((node) => node.kind === "input");
  let timer = null;
  for (const interaction of interactions) {
    if (interaction.trigger === "AFTER_TIMEOUT" && interaction.destination && screenIds.has(interaction.destination) && interaction.nodeId === screen.id) {
      timer = { after: (interaction.timeout ?? 0) * 1000, destination: interaction.destination };
      continue;
    }
    if (interaction.trigger === "ON_CLICK" && interaction.box) {
      const destination = targetOverrides[interaction.destination] || interaction.destination;
      const overlayHost = interaction.navigation === "OVERLAY" && interaction.destination ? byId.get(interaction.destination) : null;
      const hotspot = {
        id: interaction.nodeId,
        x: interaction.box.x - origin.x,
        y: interaction.box.y - origin.y,
        w: interaction.box.width,
        h: interaction.box.height,
        destination: overlayHost ? null : destination,
        back: interaction.back,
        url: interaction.url,
      };
      if (overlayHost) {
        const relative = interaction.overlay || { x: 0, y: interaction.box.height };
        hotspot.overlay = {
          w: overlayHost.absoluteBoundingBox.width,
          h: overlayHost.absoluteBoundingBox.height,
          x: hotspot.x + relative.x,
          y: hotspot.y + relative.y,
          rows: overlayRows(overlayHost, overlayHost.absoluteBoundingBox),
        };
      }
      if (hotspot.destination && !screenIds.has(hotspot.destination) && byId.has(hotspot.destination)) {
        hotspot.choice = true;
        hotspot.choiceMark = { x: hotspot.x, y: hotspot.y, w: hotspot.w, h: hotspot.h };
        hotspot.destination = null;
        hotspot.x = 16;
        hotspot.w = 343;
        const centerY = hotspot.y + hotspot.h / 2;
        hotspot.y = centerY - 27.5;
        hotspot.h = 55;
      }
      if (screen.id === "1:1445" && Math.abs(hotspot.y - 321) < 2 && Math.abs(hotspot.h - 40) < 2) {
        hotspot.toggle = true;
        hotspot.destination = null;
      }
      const passwordField = fieldNodes.find((field) => field.password);
      if (
        passwordField &&
        hotspot.w <= 26 &&
        hotspot.h <= 26 &&
        hotspot.x > passwordField.x + passwordField.w &&
        hotspot.y >= passwordField.y - 14 &&
        hotspot.y <= passwordField.y + passwordField.h + 14
      ) {
        hotspot.reveal = true;
      } else if (
        fieldNodes.some(
          (field) =>
            hotspot.w >= field.w &&
            hotspot.h >= 24 &&
            hotspot.h <= 72 &&
            hotspot.x <= field.x - 4 &&
            hotspot.y <= field.y - 4 &&
            hotspot.x + hotspot.w >= field.x + field.w + 4 &&
            hotspot.y + hotspot.h >= field.y + field.h + 4,
        )
      ) {
        continue;
      }
      hotspots.push(hotspot);
    }
  }
  if (screen.id === "1:1337" && !hotspots.some((spot) => spot.requireInputs)) {
    hotspots.push({
      id: "sign-in",
      x: 16,
      y: 723,
      w: 343,
      h: 40,
      destination: "1:1438",
      back: false,
      url: null,
      requireInputs: true,
    });
  }
  for (const action of screenActions[screen.id] || []) {
    hotspots.push({
      id: `manual-${screen.id}-${hotspots.length}`,
      destination: action.destination ?? null,
      back: false,
      url: null,
      ...action,
    });
  }
  const height = origin.height;
  const contentHeight = nodes.reduce((bottom, node) => Math.max(bottom, node.y + node.h), height);
  let nav = null;
  for (const navId of navInstanceIds) {
    const source = byId.get(navId);
    const box = source?.absoluteBoundingBox;
    if (!box) continue;
    if (
      box.x < origin.x ||
      box.y < origin.y ||
      box.x + box.width > origin.x + origin.width + 1 ||
      box.y + box.height > origin.y + origin.height + 1
    ) {
      continue;
    }
    nav = {
      x: box.x - origin.x,
      y: box.y - origin.y,
      w: box.width,
      h: box.height,
      gap: height - (box.y - origin.y + box.height),
    };
    const prefix = `I${navId};`;
    for (const node of nodes) {
      if (node.id.startsWith(prefix)) node.pinned = true;
    }
    for (const spot of hotspots) {
      if (spot.id.startsWith(prefix)) spot.pinned = true;
    }
    break;
  }
  payload.screens[screen.id] = {
    id: screen.id,
    name: screen.name,
    width: origin.width,
    height: contentHeight,
    scroll: contentHeight > height + 1,
    background: backgroundFor(screen),
    nodes,
    hotspots,
    nav,
    timer,
  };
  if (screen.id === "1:1337") {
    payload.screens[screen.id].demo = {
      "I1:1355;8931:42699": "SW-10482",
      "I1:1356;8931:42733": "Soundwave2026",
    };
  }
  payload.order.push(screen.id);
}

for (const screen of Object.values(payload.screens)) {
  screen.hotspots = screen.hotspots.filter((hotspot) => {
    if (!hotspot.choice) return true;
    return !screen.hotspots.some(
      (other) => other.destination && screenIds.has(other.destination) && Math.abs(other.y - hotspot.y) < 2 && Math.abs(other.w - hotspot.w) < 2,
    );
  });
}


const alertListIds = ["1:2646", "1:3084", "1:3155"];
for (const id of alertListIds) {
  const screen = payload.screens[id];
  if (!screen) continue;
  screen.list = { kind: "alerts", startY: 276, cardHeight: 181, gap: 12 };
  for (const hotspot of screen.hotspots) {
    if (hotspot.y >= 225 && hotspot.y <= 270 && hotspot.w < 130) {
      hotspot.destination = null;
      hotspot.filter = hotspot.x < 125 ? "All" : hotspot.x < 240 ? "Pending" : "Verified";
    }
  }
}

const reportListIds = ["1:1588", "1:1734", "1:1793"];
for (const id of reportListIds) {
  const screen = payload.screens[id];
  if (!screen) continue;
  screen.list = { kind: "reports", startY: 185, cardHeight: 189, gap: 16 };
  for (const hotspot of screen.hotspots) {
    if (hotspot.y >= 120 && hotspot.y <= 175 && hotspot.w < 130) {
      hotspot.destination = null;
      hotspot.filter = hotspot.x < 130 ? "All" : hotspot.x < 250 ? "Under Review" : "Closed";
    }
  }
}

payload.screens["1:4071"].home = true;
payload.screens["1:1554"].success = "report";
payload.screens["1:3573"].success = "verify";
payload.screens["1:1685"].detail = "report";
payload.screens["1:3245"].detail = "alert";
payload.screens["1:2246"].notifications = true;

for (const successId of ["1:1554", "1:3573"]) {
  if (payload.screens[successId]?.timer) payload.screens[successId].timer.after = 1800;
}

for (const id of ["1:1516", "1:3530"]) {
  const screen = payload.screens[id];
  screen.evidence = { top: id === "1:1516" ? 190 : 330, submitY: 700 };
  screen.commit = id === "1:1516" ? "report" : "verify";
  screen.hotspots = screen.hotspots.filter((hotspot) => hotspot.y < screen.evidence.top || hotspot.y >= screen.evidence.submitY);
}

const form = payload.screens["1:1480"];
form.hotspots = form.hotspots.filter((hotspot) => Math.abs(hotspot.y - 236) > 2);
form.hotspots.push({ id: "select-airport", x: 16, y: 236, w: 343, h: 40, destination: null, back: false, url: null, select: "airport" });
form.hotspots.push({ id: "select-terminal", x: 16, y: 321, w: 343, h: 40, destination: null, back: false, url: null, select: "terminal" });

for (const hotspot of payload.screens["1:3567"].hotspots) {
  if (hotspot.destination === "1:3880") hotspot.destination = "1:3530";
}

fs.writeFileSync(path.join(root, "data/screens.json"), JSON.stringify(payload));
fs.writeFileSync(path.join(root, "data/flow.json"), JSON.stringify(
  Object.fromEntries(Object.entries(payload.screens).map(([id, s]) => [id, { hotspots: s.hotspots, timer: s.timer }])),
  null,
  2
));

const exportJobs = [
  ...Array.from(assetJobs.values()).map((job) => ({
    id: job.nodeId,
    filename: job.filename,
    format: job.format,
    scale: job.scale,
    target: "assets",
  })),
  ...screens.map((screen) => ({
    id: screen.id,
    filename: `ref-${safe(screen.id)}.png`,
    format: "png",
    scale: 1,
    target: "reference",
  })),
];
fs.writeFileSync(path.join(root, "data/asset-jobs.json"), JSON.stringify(exportJobs, null, 1));

const jobs = Array.from(assetJobs.values()).filter((j) => j.format !== "svg");
const vectorJobs = Array.from(assetJobs.values()).filter((j) => j.format === "svg");

async function api(ids, format, scale, attempt = 0) {
  const params = new URLSearchParams({ ids: ids.join(","), format });
  if (scale && format !== "svg") params.set("scale", String(scale));
  const response = await fetch(`https://api.figma.com/v1/images/${fileKey}?${params.toString()}`, {
    headers: { "X-Figma-Token": token },
  });
  if (response.status === 429 || response.status >= 500) {
    if (attempt >= 8) throw new Error(`Figma ${response.status}`);
    const wait = Math.min(60000, 5000 * 2 ** attempt);
    process.stdout.write(`retry ${response.status} in ${Math.round(wait / 1000)}s\n`);
    await new Promise((r) => setTimeout(r, wait));
    return api(ids, format, scale, attempt + 1);
  }
  if (!response.ok) throw new Error(`Figma ${response.status} ${await response.text()}`);
  return response.json();
}

async function downloadJobs(jobsList, batchSize = 20) {
  const groups = new Map();
  for (const job of jobsList) {
    const key = `${job.format}:${job.scale}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(job);
  }
  let done = 0;
  for (const group of groups.values()) {
    const scale = group[0].scale;
    const format = group[0].format;
    for (let i = 0; i < group.length; i += batchSize) {
      const batch = group.slice(i, i + batchSize);
      const pending = batch.filter((j) => !fs.existsSync(path.join(assetsDir, j.filename)));
      if (!pending.length) {
        done += batch.length;
        continue;
      }
      const data = await api(pending.map((j) => j.nodeId), format, scale);
      if (data.err) throw new Error(data.err);
      for (const job of pending) {
        const url = data.images[job.nodeId];
        if (!url) {
          process.stdout.write(`missing ${job.nodeId}\n`);
          continue;
        }
        const response = await fetch(url);
        if (!response.ok) throw new Error(`asset ${response.status} ${job.nodeId}`);
        const buffer = Buffer.from(await response.arrayBuffer());
        fs.writeFileSync(path.join(assetsDir, job.filename), buffer);
        done++;
      }
      process.stdout.write(`assets ${done}/${jobsList.length}\n`);
      await new Promise((r) => setTimeout(r, 400));
    }
  }
}

const skipAssets = process.argv.includes("--no-assets");
if (!skipAssets) {
  await downloadJobs(vectorJobs);
  await downloadJobs(jobs);
}

fs.writeFileSync(path.join(root, "data/assets.json"), JSON.stringify(fs.readdirSync(assetsDir)));

const fontSet = new Set();
for (const screen of Object.values(payload.screens)) {
  for (const node of screen.nodes) {
    if (node.kind === "text") fontSet.add(`${node.text.font} ${node.text.weight} ${node.text.italic ? "italic" : ""}`);
  }
}

console.log("screens:", screens.length, "nodes:", Object.values(payload.screens).reduce((a, s) => a + s.nodes.length, 0));
console.log("assets:", vectorJobs.length, "svg +", jobs.length, "png");
console.log("fonts:", [...fontSet].join(" | "));
