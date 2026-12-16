export interface ClipRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface BaseNode {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  opacity: number;
  rotation: number;
  clip?: ClipRect | null;
  pinned?: boolean;
}

export interface TextStyle {
  value: string;
  font: string;
  weight: number;
  italic: boolean;
  size: number;
  lineHeight: number;
  letterSpacing: number;
  align: string;
  valign: string;
  color: string;
  textCase: string | null;
  decoration: string | null;
  paragraphSpacing: number;
  paragraphIndent: number;
  shadow: string | null;
}

export interface TextNode extends BaseNode {
  kind: "text";
  text: TextStyle;
}

export interface Stroke {
  color: string;
  weight: number;
  align: string;
  dashes: number[] | null;
}

export interface BoxNode extends BaseNode {
  kind: "box";
  background: string | null;
  radius: string | null;
  ellipse: boolean;
  blend: string | null;
  stroke: Stroke | null;
  shadow: string | null;
  filter: string | null;
  backdrop: string | null;
}

export interface AssetNode extends BaseNode {
  kind: "asset";
  file: string;
  fit: string;
  radius: string | null;
  shadow: string | null;
}

export interface InputNode extends BaseNode {
  kind: "input";
  placeholder: string;
  multiline: boolean;
  password: boolean;
  value: string;
  text: Omit<
    TextStyle,
    "value" | "textCase" | "decoration" | "paragraphSpacing" | "paragraphIndent" | "shadow"
  >;
}

export type ScreenNode = TextNode | BoxNode | AssetNode | InputNode | LoaderNode;

export interface LoaderNode extends BaseNode {
  kind: "loader";
}

export interface OverlayRow {
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  nodes: ScreenNode[];
}

export interface Overlay {
  x: number;
  y: number;
  w: number;
  h: number;
  rows: OverlayRow[];
}

export interface Hotspot {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  destination: string | null;
  back: boolean;
  url: string | null;
  overlay?: Overlay;
  pinned?: boolean;
  attach?: boolean;
  choice?: boolean;
  choiceMark?: { x: number; y: number; w: number; h: number };
  signOut?: boolean;
  toggle?: boolean;
  reveal?: boolean;
  requireInputs?: boolean;
  filter?: string;
  select?: "airport" | "terminal";
}

export interface Screen {
  id: string;
  name: string;
  width: number;
  height: number;
  scroll: boolean;
  background: string | null;
  nodes: ScreenNode[];
  hotspots: Hotspot[];
  timer: { after: number; destination: string } | null;
  nav?: { x: number; y: number; w: number; h: number; gap: number } | null;
  demo?: Record<string, string>;
  list?: { kind: "alerts" | "reports"; startY: number; cardHeight: number; gap: number };
  home?: boolean;
  success?: "report" | "verify";
  detail?: "report" | "alert";
  evidence?: { top: number; submitY: number };
  commit?: "report" | "verify";
  notifications?: boolean;
}

export interface Payload {
  screens: Record<string, Screen>;
  order: string[];
}
