import type { Hotspot, Screen, ScreenNode } from "@/lib/types";

export const taskScreens = new Set(["1:2736", "1:2833", "1:2947"]);

interface Unit {
  top: number;
  bottom: number;
  nodeIds: string[];
  spotIds: string[];
  text: string;
  card: boolean;
  section: boolean;
  matches: boolean;
}

function center(node: { y: number; h: number }) {
  return node.y + node.h / 2;
}

function within(node: { y: number; h: number }, top: number, bottom: number) {
  const y = center(node);
  return y >= top && y < bottom;
}

function buildUnits(screen: Screen) {
  const flowNodes = screen.nodes.filter((node) => !node.pinned);
  const flowSpots = screen.hotspots.filter((spot) => !spot.pinned);
  const cards = flowNodes.filter(
    (node): node is Extract<ScreenNode, { kind: "box" }> =>
      node.kind === "box" && node.w > 320 && node.w < 360 && node.h > 80 && node.h < 105 && node.x < 30,
  );
  const anchors = cards.length
    ? []
    : flowNodes.filter(
        (node): node is Extract<ScreenNode, { kind: "box" }> =>
          node.kind === "box" && node.w <= 12 && node.h <= 12 && node.x < 25 && node.y > 250,
      );

  const bands = cards.length
    ? cards
        .map((card) => ({ top: card.y, bottom: card.y + card.h }))
        .sort((a, b) => a.top - b.top)
    : anchors
        .map((anchor) => anchor.y)
        .sort((a, b) => a - b)
        .map((top, index, tops) => {
          const next = tops[index + 1];
          const previous = tops[index - 1];
          const step = next ? next - top : top - (previous ?? top - 128);
          return { top, bottom: next ?? top + step };
        });

  if (!bands.length) return null;

  const labels = flowNodes.filter(
    (node): node is Extract<ScreenNode, { kind: "text" }> =>
      node.kind === "text" &&
      node.x < 20 &&
      node.y > 250 &&
      node.y < screen.height - 120 &&
      node.text.value.trim().length > 0 &&
      node.text.value.trim().length <= 10,
  );
  const lines = flowNodes.filter(
    (node) => node.kind === "box" && node.w > 250 && node.h <= 3 && node.x > 40,
  );

  const sectionNodes = labels.map((label) => {
    const line = lines.find((candidate) => Math.abs(candidate.y - label.y) < 16);
    const members = [label.id, ...(line ? [line.id] : [])];
    const bottom = Math.max(label.y + label.h, line ? line.y + line.h : label.y + label.h);
    return { top: label.y, bottom, nodeIds: members, text: label.text.value };
  });

  const getSectionFor = (top: number) =>
    sectionNodes.filter((section) => section.top < top).sort((a, b) => b.top - a.top)[0];

  const units: Unit[] = [];

  for (const section of sectionNodes) {
    units.push({
      top: section.top,
      bottom: section.bottom,
      nodeIds: section.nodeIds,
      spotIds: [],
      text: section.text,
      card: false,
      section: true,
      matches: false,
    });
  }

  for (const band of bands) {
    const nodeIds = flowNodes.filter((node) => within(node, band.top, band.bottom)).map((node) => node.id);
    const spotIds = flowSpots.filter((spot) => within(spot, band.top, band.bottom)).map((spot) => spot.id);
    const section = getSectionFor(band.top);
    const text = flowNodes
      .filter((node) => nodeIds.includes(node.id) && node.kind === "text")
      .map((node) => (node as Extract<ScreenNode, { kind: "text" }>).text.value)
      .concat(section ? section.text : [])
      .join(" ");
    units.push({
      top: band.top,
      bottom: band.bottom,
      nodeIds,
      spotIds,
      text,
      card: true,
      section: false,
      matches: false,
    });
  }

  units.sort((a, b) => a.top - b.top);
  return units;
}

export interface TaskSearchLayout {
  hidden: Set<string>;
  offset: Map<string, number>;
  empty: boolean;
  total: number;
}

export function searchTasks(screen: Screen, query: string): TaskSearchLayout | null {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return null;

  const units = buildUnits(screen);
  if (!units) return null;

  const cards = units.filter((unit) => unit.card);
  for (const card of cards) {
    const haystack = card.text.toLowerCase();
    card.matches = terms.every((term) => haystack.includes(term));
  }

  for (const section of units.filter((unit) => unit.section)) {
    const boundary = nextSectionTop(units, section);
    section.matches = cards.some(
      (card) => card.matches && card.top > section.top && card.top < boundary,
    );
  }

  const hidden = new Set<string>();
  const offset = new Map<string, number>();
  let shift = 0;

  units.forEach((unit, index) => {
    if (unit.matches) {
      for (const id of unit.nodeIds) offset.set(id, -shift);
      for (const id of unit.spotIds) offset.set(id, -shift);
      return;
    }
    for (const id of unit.nodeIds) hidden.add(id);
    for (const id of unit.spotIds) hidden.add(id);
    const next = units[index + 1];
    const gap = next ? Math.max(0, next.top - unit.bottom) : 0;
    shift += unit.bottom - unit.top + gap;
  });

  return {
    hidden,
    offset,
    empty: cards.length > 0 && cards.every((card) => !card.matches),
    total: cards.length,
  };
}

function nextSectionTop(units: Unit[], section: Unit) {
  const following = units.filter((unit) => unit.section && unit.top > section.top).sort((a, b) => a.top - b.top)[0];
  return following ? following.top : Number.POSITIVE_INFINITY;
}
