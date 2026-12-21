// Turns the homelab data into boxes and lines, ready to be drawn as SVG.
// HomelabDiagram.astro has two drawings: the large one with everything, and a
// small one for phones that has the devices only. MiniDiagram.astro on the home
// page has a third one, with a few of those devices.
import type { Diagram, DiagramLink, DiagramNode, Point, ServiceGroup } from './diagram';

export type { Point };
export type Box = { left: number; right: number; top: number; bottom: number };
/** `ids` holds every link that this line stands for; the small drawing merges some. */
export type Line = {
  ids: string[];
  from: string;
  to: string;
  label: string;
  kind: DiagramLink['kind'];
  labelAt?: Point;
  points: Point[];
};
export type Layout = {
  width: number;
  height: number;
  nodes: { node: DiagramNode; box: Box }[];
  groups: { group: ServiceGroup; box: Box }[];
  links: Line[];
  /** Where the explanation of solid and dashed lines is drawn. */
  legend: Box;
};

const DEVICE = { width: 124, height: 50 };
const SERVICE = { width: 138, height: 34 };
const SMALL_DEVICE = { width: 100, height: 44 };
const SMALL_SERVER = { width: 100, height: 100 };
// Corners that the nodes leave free.
const LEGEND: Box = { left: 44, right: 168, top: 632, bottom: 676 };
const SMALL_LEGEND: Box = { left: 256, right: 360, top: 206, bottom: 246 };
// Space around the contents of a box. The top is larger to fit a title.
const GROUP_PADDING = { side: 10, top: 26 };
const HOST_PADDING = { side: 14, top: 36 };

const centredAt = ({ x, y }: { x: number; y: number }, size: { width: number; height: number }): Box => ({
  left: x - size.width / 2,
  right: x + size.width / 2,
  top: y - size.height / 2,
  bottom: y + size.height / 2,
});

const around = (boxes: Box[], padding: { side: number; top: number }): Box => ({
  left: Math.min(...boxes.map((box) => box.left)) - padding.side,
  right: Math.max(...boxes.map((box) => box.right)) + padding.side,
  top: Math.min(...boxes.map((box) => box.top)) - padding.top,
  bottom: Math.max(...boxes.map((box) => box.bottom)) + padding.side,
});

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);
const nearestPoint = (box: Box, [x, y]: Point): Point => [
  clamp(x, box.left, box.right),
  clamp(y, box.top, box.bottom),
];

/** The middle of the part that two ranges share, or undefined if they share nothing. */
function sharedMiddle(min1: number, max1: number, min2: number, max2: number): number | undefined {
  const [start, end] = [Math.max(min1, min2), Math.min(max1, max2)];
  return start < end ? (start + end) / 2 : undefined;
}

function route(from: Box, to: Box, via?: Point[]): Point[] {
  const middle = (box: Box): Point => [(box.left + box.right) / 2, (box.top + box.bottom) / 2];
  const [fromX, fromY] = middle(from);
  const [toX, toY] = middle(to);

  if (!via) {
    // Boxes that face each other get one straight line.
    const x = sharedMiddle(from.left, from.right, to.left, to.right);
    if (x !== undefined) return [nearestPoint(from, [x, toY]), nearestPoint(to, [x, fromY])];
    const y = sharedMiddle(from.top, from.bottom, to.top, to.bottom);
    if (y !== undefined) return [nearestPoint(from, [toX, y]), nearestPoint(to, [fromX, y])];
  }
  // The others go around the corner, or through the points given in the data.
  const corners = via ?? [[toX, fromY] as Point];
  return [nearestPoint(from, corners[0]), ...corners, nearestPoint(to, corners[corners.length - 1])];
}

export function largeLayout(d: Diagram): Layout {
  const boxes = new Map(d.nodes.map((node) => [node.id, centredAt(node, node.parent ? SERVICE : DEVICE)]));
  const boxOf = (id: string) => boxes.get(id)!;

  // A group and the device it is in grow with their services.
  const groups = d.groups.map((group) => {
    const services = d.nodes.filter((node) => node.group === group.id);
    return { group, host: services[0].parent!, box: around(services.map(({ id }) => boxOf(id)), GROUP_PADDING) };
  });
  for (const { host } of groups) {
    const inside = groups.filter((group) => group.host === host).map(({ box }) => box);
    boxes.set(host, around(inside, HOST_PADDING));
  }

  const nodes = d.nodes.map((node) => ({ node, box: boxOf(node.id) }));
  const links = d.links.map((link) => ({
    ids: [link.id],
    from: link.from,
    to: link.to,
    label: link.label,
    kind: link.kind,
    labelAt: link.labelAt,
    points: route(boxOf(link.from), boxOf(link.to), link.via),
  }));
  return { ...canvasFor(nodes), nodes, groups: groups.map(({ group, box }) => ({ group, box })), links, legend: LEGEND };
}

export function smallLayout(d: Diagram): Layout {
  const devices = d.nodes.filter((node) => !node.parent);
  const hosts = new Set(d.nodes.map((node) => node.parent));
  const nodes = devices.map((node) => ({
    node,
    box: centredAt(node.small ?? node, hosts.has(node.id) ? SMALL_SERVER : SMALL_DEVICE),
  }));
  const boxOf = (id: string) => nodes.find(({ node }) => node.id === id)!.box;
  const deviceOf = (id: string) => d.nodes.find((node) => node.id === id)?.parent ?? id;

  // Links between the same two devices become one line.
  const merged = new Map<string, DiagramLink[]>();
  for (const link of d.links) {
    const ends = [deviceOf(link.from), deviceOf(link.to)];
    if (ends[0] === ends[1]) continue;
    const pair = ends.sort().join(' ');
    merged.set(pair, [...(merged.get(pair) ?? []), link]);
  }
  const links = [...merged.values()].map((same) => {
    const [from, to] = [deviceOf(same[0].from), deviceOf(same[0].to)];
    const points = route(boxOf(from), boxOf(to), same[0].smallVia);
    // One cable is enough to make the line between two devices a real one.
    const kind = same.some((link) => link.kind === 'physical') ? ('physical' as const) : ('logical' as const);
    return { ids: same.map(({ id }) => id), from, to, label: same[0].label, kind, points };
  });
  return { ...canvasFor(nodes), nodes, groups: [], links, legend: SMALL_LEGEND };
}

/** The small drawing with only the devices in miniNodeIds, and no legend. */
export function miniLayout(d: Diagram) {
  const nodeOf = (id: string) => d.nodes.find((node) => node.id === id);
  const isShown = (id: string) => d.miniNodeIds.includes(nodeOf(id)?.parent ?? id);
  const hasMoved = (id: string) => nodeOf(id)?.mini !== undefined;

  const { nodes, groups, links, height } = smallLayout({
    ...d,
    nodes: d.miniNodeIds
      .flatMap((id) => d.nodes.filter((node) => node.id === id || node.parent === id))
      .map((node) => ({ ...node, small: node.mini ?? node.small })),
    links: d.links
      .filter(({ from, to }) => isShown(from) && isShown(to))
      // The detours were made for the place that the device has moved away from.
      .map((link) => (hasMoved(link.from) || hasMoved(link.to) ? { ...link, smallVia: undefined } : link)),
  });
  // Starts at the leftmost box, so the drawing sits in the middle of its frame.
  const left = Math.min(...nodes.map(({ box }) => box.left)) - 2;
  const right = Math.max(...nodes.map(({ box }) => box.right)) + 2;
  return { nodes, groups, links, left, width: right - left, height };
}

// 2 leaves room for the borders of the outermost boxes.
function canvasFor(nodes: { box: Box }[]) {
  return {
    width: Math.max(...nodes.map(({ box }) => box.right)) + 2,
    height: Math.max(...nodes.map(({ box }) => box.bottom)) + 2,
  };
}

/** Where a link's text goes: by the middle of its longest part, unless the data says otherwise. */
export function labelSpot({ points, labelAt }: Line): { x: number; y: number; beside: boolean } {
  if (labelAt) return { x: labelAt[0], y: labelAt[1], beside: false };
  const parts = points.slice(1).map(([x, y], i) => ({ x, y, px: points[i][0], py: points[i][1] }));
  const length = (part: (typeof parts)[number]) => Math.abs(part.x - part.px) + Math.abs(part.y - part.py);
  const longest = parts.reduce((best, part) => (length(part) > length(best) ? part : best));
  const beside = longest.x === longest.px;
  const [x, y] = [(longest.x + longest.px) / 2, (longest.y + longest.py) / 2];
  return beside ? { x: x + 8, y, beside } : { x, y: y - 11, beside };
}

/** SVG has no line wrapping, so a long label is split in two by hand. */
export function splitLabel(text: string, maxLength: number): string[] {
  const spaces = [...text.matchAll(/ /g)].map((match) => match.index);
  if (text.length <= maxLength || spaces.length === 0) return [text];
  const middle = text.length / 2;
  const at = spaces.reduce((best, i) => (Math.abs(i - middle) < Math.abs(best - middle) ? i : best));
  return [text.slice(0, at), text.slice(at + 1)];
}
