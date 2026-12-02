// Ember Coast Loop: one closed circuit you can recognise from a single screenshot — a long
// start straight along the bottom, a tight hairpin on the right, S-curves across the top, and a
// narrow wooden bridge over the lagoon on the left. The centreline is a closed Catmull-Rom
// spline sampled densely; every car measures its progress as the nearest sample index, so lap
// counting, AI steering and the minimap all read the same track.
import { FIELD } from './config.js';

/** Control points of the loop, in playfield pixels, in driving order. */
export const CONTROL = [
  [300, 590], [620, 605], [920, 585], [1085, 540], [1155, 430],
  [1130, 315], [1010, 255], [870, 305], [760, 235], [610, 285],
  [480, 215], [350, 250], [245, 330], [180, 420], [175, 510],
  [215, 575],
];

/** Samples per spline segment; 16 segments give a dense, smooth centreline. */
const SAMPLES_PER_SEGMENT = 44;
/** Full asphalt width; the bridge is narrower, so the left side is a real bottleneck. */
const WIDTH_FULL = 104;
const WIDTH_BRIDGE = 62;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    2 * p1
    + (-p0 + p2) * t
    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
    + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

/** The lagoon the bridge crosses: left edge, between the S-curves and the start straight. */
function inBridgeZone(x, y) {
  return x < 265 && y > 315 && y < 585;
}

export function buildTrack() {
  const n = CONTROL.length;
  const points = [];
  for (let s = 0; s < n; s += 1) {
    const p0 = CONTROL[(s - 1 + n) % n];
    const p1 = CONTROL[s];
    const p2 = CONTROL[(s + 1) % n];
    const p3 = CONTROL[(s + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k += 1) {
      const t = k / SAMPLES_PER_SEGMENT;
      points.push({
        x: catmull(p0[0], p1[0], p2[0], p3[0], t),
        y: catmull(p0[1], p1[1], p2[1], p3[1], t),
        width: WIDTH_FULL,
        angle: 0,
        curve: 0,
      });
    }
  }
  const count = points.length;
  // Start the numbering mid-way along the bottom straight, so the start/finish line sits on
  // open asphalt and the grid behind it does too (not on the narrow bridge).
  const rotated = points.slice(SAMPLES_PER_SEGMENT).concat(points.slice(0, SAMPLES_PER_SEGMENT));
  for (let i = 0; i < count; i += 1) points[i] = rotated[i];
  // Tangents, then curvature: how sharply the road turns ahead, for AI braking and the curbs.
  for (let i = 0; i < count; i += 1) {
    const a = points[(i - 1 + count) % count];
    const b = points[(i + 1) % count];
    points[i].angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  for (let i = 0; i < count; i += 1) {
    const before = points[(i - 6 + count) % count].angle;
    const after = points[(i + 6) % count].angle;
    let diff = after - before;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    points[i].curve = Math.abs(diff);
  }
  // Narrow the bridge, with a smooth taper on either side of it.
  for (let i = 0; i < count; i += 1) {
    if (inBridgeZone(points[i].x, points[i].y)) points[i].width = WIDTH_BRIDGE;
  }
  for (let pass = 0; pass < 10; pass += 1) {
    for (let i = 0; i < count; i += 1) {
      const prev = points[(i - 1 + count) % count].width;
      const next = points[(i + 1) % count].width;
      points[i].width = Math.min(points[i].width, (prev + next) / 2 + 3);
    }
  }
  // The start/finish line sits at sample 0, on the long bottom straight.
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  return {
    points,
    count,
    bounds: { minX, minY, maxX, maxY },
    /** The lagoon, drawn under the bridge. */
    lagoon: { x: 95, y: 330, width: 185, height: 235 },
    field: FIELD,
  };
}

/** Distance from a point to the centreline near `hint` (a previous sample index). */
export function nearestSample(track, x, y, hint) {
  const { points, count } = track;
  let best = hint;
  let bestDist = Infinity;
  // The car moves at most a few samples a step, so a small window around the last index is
  // exact in practice; a wide sweep only runs when the hint is stale (a reset).
  const window = hint >= 0 ? 40 : count;
  const start = hint >= 0 ? hint - window : 0;
  for (let k = 0; k < window * 2 + 1 && k < count; k += 1) {
    const i = (((start + k) % count) + count) % count;
    const dx = points[i].x - x;
    const dy = points[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return { index: best, distance: Math.sqrt(bestDist) };
}
