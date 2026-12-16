import type { CSSProperties } from "react";
import assets from "@/data/assets.json";
import imageMap from "@/data/image-map.json";
import type { ScreenNode, Stroke } from "@/lib/types";

const available = new Set(assets as string[]);
const optimized = imageMap as Record<string, { src: string; width: number; height: number }>;
const assetVersion = "3";

function rotationOf(rotation: number) {
  return rotation ? `rotate(${-rotation}deg)` : undefined;
}

function clipPathOf(node: ScreenNode) {
  const clip = node.clip;
  if (!clip || node.rotation) return undefined;
  const top = Math.max(0, clip.y - node.y);
  const left = Math.max(0, clip.x - node.x);
  const right = Math.max(0, node.x + node.w - (clip.x + clip.w));
  const bottom = Math.max(0, node.y + node.h - (clip.y + clip.h));
  if (top < 0.5 && left < 0.5 && right < 0.5 && bottom < 0.5) return undefined;
  const round = (value: number) => Math.round(value * 100) / 100;
  return `inset(${round(top)}px ${round(right)}px ${round(bottom)}px ${round(left)}px)`;
}

function fontFamilyOf(font: string) {
  if (font === "Inter") return '"Inter", -apple-system, BlinkMacSystemFont, sans-serif';
  if (font === "SF Pro Text") return '"SF Pro Text", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  return `"${font}", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
}

function alignOf(valign: string) {
  if (valign === "center") return "center";
  if (valign === "bottom") return "flex-end";
  return "flex-start";
}

function transformCase(textCase: string | null) {
  if (textCase === "UPPER") return "uppercase";
  if (textCase === "LOWER") return "lowercase";
  if (textCase === "TITLE") return "capitalize";
  return undefined;
}

function strokeShadow(stroke: Stroke | null) {
  if (!stroke || !stroke.weight) return null;
  if (stroke.align === "OUTSIDE") return `0 0 0 ${stroke.weight}px ${stroke.color}`;
  if (stroke.align === "CENTER") return `inset 0 0 0 ${stroke.weight / 2}px ${stroke.color}, 0 0 0 ${stroke.weight / 2}px ${stroke.color}`;
  return `inset 0 0 0 ${stroke.weight}px ${stroke.color}`;
}

export function renderNode(node: ScreenNode, index: number, options: { revealed?: boolean; zIndex?: number } = {}) {
  const base: CSSProperties = {
    position: "absolute",
    left: node.x,
    top: node.y,
    width: node.w,
    height: node.h,
    opacity: node.opacity,
    transform: rotationOf(node.rotation),
    clipPath: clipPathOf(node),
    zIndex: options.zIndex,
  };
  const key = node.id;

  if (node.kind === "box") {
    const shadow = [node.shadow, strokeShadow(node.stroke)].filter(Boolean).join(", ");
    return (
      <div
        key={key}
        data-node-id={node.id}
        style={{
          ...base,
          background: node.background ?? undefined,
          borderRadius: node.ellipse ? "50%" : node.radius ?? undefined,
          boxShadow: shadow || undefined,
          filter: node.filter ?? undefined,
          backdropFilter: node.backdrop ?? undefined,
          mixBlendMode: (node.blend ?? undefined) as CSSProperties["mixBlendMode"],
        }}
      />
    );
  }

  if (node.kind === "text") {
    const text = node.text;
    return (
      <div
        key={key}
        data-node-id={node.id}
        style={{
          ...base,
          display: "flex",
          flexDirection: "column",
          justifyContent: alignOf(text.valign),
          color: text.color,
          fontFamily: fontFamilyOf(text.font),
          fontWeight: text.weight,
          fontStyle: text.italic ? "italic" : "normal",
          fontSize: text.size,
          lineHeight: `${text.lineHeight}px`,
          letterSpacing: `${text.letterSpacing}px`,
          textAlign: text.align as CSSProperties["textAlign"],
          textTransform: transformCase(text.textCase) as CSSProperties["textTransform"],
          textDecorationLine: (text.decoration ?? undefined) as CSSProperties["textDecorationLine"],
          textShadow: text.shadow ?? undefined,
          whiteSpace: "pre-wrap",
          overflow: "hidden",
        }}
      >
        {text.value}
      </div>
    );
  }

  if (node.kind === "input") {
    const text = node.text;
    const shared: CSSProperties = {
      ...base,
      zIndex: 3,
      margin: 0,
      padding: 0,
      border: "none",
      outline: "none",
      background: "transparent",
      resize: "none",
      overflow: node.multiline ? "auto" : "hidden",
      overscrollBehavior: "contain",
      color: "#121212",
      caretColor: "#02672d",
      fontFamily: fontFamilyOf(text.font),
      fontWeight: text.weight,
      fontStyle: text.italic ? "italic" : "normal",
      fontSize: text.size,
      lineHeight: `${text.lineHeight}px`,
      letterSpacing: `${text.letterSpacing}px`,
      textAlign: text.align as CSSProperties["textAlign"],
    };
    const styled = { ...shared, "--ph": text.color } as CSSProperties;
    if (node.multiline) {
      return (
        <textarea
          key={key}
          data-node-id={node.id}
          className="field"
          aria-label={node.placeholder || "Field"}
          placeholder={node.placeholder || undefined}
          defaultValue={node.value || undefined}
          spellCheck={false}
          style={styled}
        />
      );
    }
    return (
      <input
        key={key}
        data-node-id={node.id}
        className="field"
        aria-label={node.placeholder || "Field"}
        type={node.password && !options.revealed ? "password" : "text"}
        placeholder={node.placeholder || undefined}
        defaultValue={node.value || undefined}
        autoComplete="off"
        spellCheck={false}
        style={styled}
      />
    );
  }

  if (node.kind === "loader") {
    return (
      <div key={key} className="loader" data-node-id={node.id} style={base}>
        <span className="bar bar-1" />
        <span className="bar bar-2" />
        <span className="bar bar-3" />
      </div>
    );
  }

  if (!available.has(node.file)) return null;

  const optimizedFile = optimized[node.file];

  return (
    <img
      key={key}
      src={`${optimizedFile ? optimizedFile.src : `/assets/${node.file}`}?v=${assetVersion}`}
      alt=""
      draggable={false}
      loading="eager"
      decoding="async"
      data-node-id={node.id}
      onError={(event) => {
        event.currentTarget.style.visibility = "hidden";
      }}
      style={{
        ...base,
        objectFit: node.fit as CSSProperties["objectFit"],
        borderRadius: node.radius ?? undefined,
        boxShadow: node.shadow ?? undefined,
      }}
    />
  );
}
