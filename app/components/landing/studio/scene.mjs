// The RitmoPass studio in miniature: a model studio on a plinth with four
// stations (salsa, yoga, pilates, weights), each with jointed mannequins.
// Static parts are built once; `stationFrame(name, t, lit)` rebuilds the
// moving parts of one station for time t (seconds).
import * as k from "./iso-kit.mjs";
import { add, sub, mul, mix, norm, rotate, ease, lerp, skeleton, mannequinItems, paint, rodSvg, discSvg } from "./mannequin.mjs";

export const WIDTH = 900;
export const HEIGHT = 600;

const PLINTH = { x: -236, y: -166, w: 472, d: 332, r: 8 };
const PLINTH_H = 14;
const FOOT_H = 6;
const WALL_T = 10;
const WALL_H = 116;
const IN_X = PLINTH.x + WALL_T; // inner face of the left wall
const IN_Y = PLINTH.y + WALL_T; // inner face of the back wall
const EDGE_X = PLINTH.x + PLINTH.w;
const EDGE_Y = PLINTH.y + PLINTH.d;

export const P = k.fitProjection(
  [...k.boxCorners(PLINTH, -PLINTH_H - FOOT_H, WALL_H), [EDGE_X, EDGE_Y, -PLINTH_H - FOOT_H]],
  WIDTH,
  HEIGHT,
  { pad: 14, azimuth: 45 },
);

const at = (p) => k.iso(p, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const depth = (p) => k.depthOf(p, P);
const byDepth = (points) => [...points].sort((a, b) => depth([a[0], a[1], 0]) - depth([b[0], b[1], 0]));
const slab = (plan, z, h, steps = 3, bevel = 0) => k.slabOf(plan, z, h, P, steps, bevel);

// ---------- Station layout ----------
export const STATIONS = ["salsa", "yoga", "pilates", "weights"];
export const CENTRES = {
  salsa: [-118, -80, 50],
  yoga: [-124, 72, 50],
  weights: [110, -86, 50],
  pilates: [118, 82, 30],
};
export const screenCentre = (name) => at(CENTRES[name]);

// ---------- Base, floor and walls (static, drawn first) ----------
function plinth() {
  const out = [`<path class="iso-halo" d="${k.haloOf(PLINTH, -PLINTH_H - FOOT_H, PLINTH_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(PLINTH, 26))) {
    out.push(S(k.cylinder(x, y, 9, -PLINTH_H - FOOT_H, 1.8, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 7, -PLINTH_H - FOOT_H + 1.8, FOOT_H - 1.8, P, 28), { tone: "mid" }));
  }
  // the plinth in two layers: a plywood core and a hardwood cap
  out.push(S(slab(k.insetPlan(PLINTH, 1.5), -PLINTH_H, PLINTH_H - 4, 8), { tone: "mid", crease: "none" }));
  out.push(S(slab(PLINTH, -4, 4, 8, 1.2), { tone: "mid" }));
  // label plate on the front (+y) face, with one engraved word
  const plateX = -70;
  const plate = { x: plateX, y: EDGE_Y, w: 96, d: 1, r: 0.4 };
  out.push(S(slab(plate, -PLINTH_H + 2.5, 8.5, 2), { tone: "mid" }));
  out.push(k.faceTextSvg(k.sideMatrix([plateX + 48, EDGE_Y + 1], -PLINTH_H + 7.9, P, "left"), "RITMOPASS · ESTUDIO", { size: 3.4, tone: "hi", anchor: "middle" }));
  out.push(D([at([plateX + 3, EDGE_Y + 1, -PLINTH_H + 6.7]), at([plateX + 93, EDGE_Y + 1, -PLINTH_H + 6.7])], { size: 0.5, tone: "mid" }));
  // corner screws on the cap
  const screws = k.corners(PLINTH, 7);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.55, tone: "mid" }));
  // ruler along the right (+x) face edge
  const ticks = k.sideTicks(PLINTH.y + 30, EDGE_Y - 30, 10, 5, EDGE_X, -4, [1.6, 3], P, "y");
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  return out.join("");
}

function floorBoards() {
  const out = [];
  const lines = [];
  for (let y = IN_Y + 14; y < EDGE_Y - 4; y += 14) lines.push(k.lineOnTop([IN_X, y], [EDGE_X - 1.2, y], 0, P));
  out.push(L(lines.join(""), { tone: "faint" }));
  // staggered board ends, each between two board lines
  const joints = [];
  let row = 0;
  for (let y = IN_Y; y < EDGE_Y - 18; y += 14, row++) {
    for (let x = IN_X + 40 + (row % 3) * 46; x < EDGE_X - 20; x += 138) joints.push(k.lineOnTop([x, y + (row ? 0 : 0)], [x, y + 14], 0, P));
  }
  out.push(L(joints.join(""), { tone: "faint" }));
  return out.join("");
}

function zones() {
  const out = [];
  // dance floor: a sprung square with a lighter top and a brass edge
  const dance = { x: -206, y: -138, w: 170, d: 104, r: 2 };
  out.push(S(slab(dance, 0, 0.8, 2), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(dance, 4), 0.8, P, 2), { tone: "faint" }));
  const danceLines = [];
  for (let x = dance.x + 28; x < dance.x + dance.w - 4; x += 28) danceLines.push(k.lineOnTop([x, dance.y + 4], [x, dance.y + dance.d - 4], 0.8, P));
  out.push(L(danceLines.join(""), { tone: "faint" }));
  // gym tiles: rubber squares
  const gym = { x: 26, y: -140, w: 190, d: 110, r: 1.5 };
  out.push(S(slab(gym, 0, 1.4, 2), { tone: "lo", crease: "none" }));
  const grid = [];
  for (let x = gym.x + 38; x < gym.x + gym.w - 1; x += 38) grid.push(k.lineOnTop([x, gym.y], [x, gym.y + gym.d], 1.4, P));
  for (let y = gym.y + 36.7; y < gym.y + gym.d - 1; y += 36.7) grid.push(k.lineOnTop([gym.x, y], [gym.x + gym.w, y], 1.4, P));
  out.push(L(grid.join(""), { tone: "faint" }));
  return out.join("");
}

function walls() {
  const out = [];
  const back = { x: PLINTH.x, y: PLINTH.y, w: PLINTH.w, d: WALL_T, r: 0 };
  const left = { x: PLINTH.x, y: PLINTH.y, w: WALL_T, d: PLINTH.d, r: 0 };
  out.push(S(slab(back, 0, WALL_H, 1, 0.8), { tone: "mid" }));
  out.push(S(slab(left, 0, WALL_H, 1, 0.8), { tone: "mid" }));
  // the corner post that joins them
  out.push(S(slab({ x: PLINTH.x, y: PLINTH.y, w: WALL_T, d: WALL_T, r: 0 }, 0, WALL_H + 1.2, 1), { tone: "mid" }));
  // skirting boards along both inner faces
  out.push(S(slab({ x: IN_X, y: IN_Y, w: EDGE_X - IN_X, d: 1.6, r: 0 }, 0, 6, 1), { tone: "mid", crease: "lo" }));
  out.push(S(slab({ x: IN_X, y: IN_Y, w: 1.6, d: EDGE_Y - IN_Y, r: 0 }, 0, 6, 1), { tone: "mid", crease: "lo" }));
  // wall cut lines on the top faces (plaster over block)
  out.push(L(k.lineOnTop([PLINTH.x + WALL_T / 2, PLINTH.y + WALL_T / 2], [EDGE_X, PLINTH.y + WALL_T / 2], WALL_H, P), { tone: "faint" }));
  out.push(L(k.lineOnTop([PLINTH.x + WALL_T / 2, PLINTH.y + WALL_T / 2], [PLINTH.x + WALL_T / 2, EDGE_Y], WALL_H, P), { tone: "faint" }));
  return out.join("");
}

// A rectangle on the back wall face (y = IN_Y), x0..x1, z0..z1.
const backRect = (x0, x1, z0, z1, y = IN_Y + 0.2) => k.pathOf([at([x0, y, z0]), at([x1, y, z0]), at([x1, y, z1]), at([x0, y, z1])], true);
// A rectangle on the left wall face (x = IN_X), y0..y1, z0..z1.
const leftRect = (y0, y1, z0, z1, x = IN_X + 0.2) => k.pathOf([at([x, y0, z0]), at([x, y1, z0]), at([x, y1, z1]), at([x, y0, z1])], true);

function wallFittings() {
  const out = [];
  // Mirror over the dance floor: frame slab and glass with sheen lines
  const m = { x0: -214, x1: -42, z0: 12, z1: 98 };
  out.push(S(slab({ x: m.x0, y: IN_Y, w: m.x1 - m.x0, d: 2.2, r: 0 }, m.z0, m.z1 - m.z0, 1), { tone: "mid" }));
  out.push(`<path class="rp-glass" d="${backRect(m.x0 + 3, m.x1 - 3, m.z0 + 3, m.z1 - 3, IN_Y + 2.3)}"/>`);
  const sheen = [];
  for (const [x, w] of [[-198, 22], [-170, 7], [-122, 26], [-90, 8]]) {
    // diagonal from bottom edge to top edge of the glass
    sheen.push(k.pathOf([at([x, IN_Y + 2.3, m.z0 + 3]), at([x + w, IN_Y + 2.3, m.z0 + 3]), at([x + w + 34, IN_Y + 2.3, m.z1 - 3]), at([x + 34, IN_Y + 2.3, m.z1 - 3])], true));
  }
  out.push(`<path class="rp-sheen" d="${sheen.join("")}"/>`);
  out.push(L(backRect(m.x0 + 3, m.x1 - 3, m.z0 + 3, m.z1 - 3, IN_Y + 2.3), { tone: "lo" }));
  // ballet barre on three brackets in front of the mirror
  const barreY = IN_Y + 9;
  for (const x of [-206, -128, -50]) {
    out.push(S(slab({ x: x - 1.6, y: IN_Y + 2.2, w: 3.2, d: 7.4, r: 0.6 }, 56.2, 2.6, 2), { tone: "mid" }));
    out.push(S(slab({ x: x - 3, y: IN_Y + 2.2, w: 6, d: 1.2, r: 0.3 }, 52, 10, 2), { tone: "mid" }));
    out.push(D([at([x - 1.6, IN_Y + 3.4, 54]), at([x + 1.6, IN_Y + 3.4, 60])], { size: 0.4, tone: "mid" }));
  }
  out.push(rodSvg([-212, barreY, 60], [-44, barreY, 60], 1.8, P));
  // Window over the gym, with mullions and a sill
  const w = { x0: 46, x1: 206, z0: 52, z1: 102 };
  out.push(S(slab({ x: w.x0 - 3, y: IN_Y, w: w.x1 - w.x0 + 6, d: 4, r: 0 }, w.z0 - 3, 3, 1), { tone: "mid" }));
  out.push(`<path class="rp-window" d="${backRect(w.x0, w.x1, w.z0, w.z1)}"/>`);
  const panes = [];
  for (let x = w.x0 + (w.x1 - w.x0) / 3; x < w.x1 - 1; x += (w.x1 - w.x0) / 3) panes.push(k.segment([x, IN_Y + 0.2, w.z0], [x, IN_Y + 0.2, w.z1], P));
  panes.push(k.segment([w.x0, IN_Y + 0.2, (w.z0 + w.z1) / 2 + 6], [w.x1, IN_Y + 0.2, (w.z0 + w.z1) / 2 + 6], P));
  out.push(L(backRect(w.x0, w.x1, w.z0, w.z1), { tone: "mid" }));
  // distant hills through the window (volcano line, El Salvador)
  const hills = [];
  const hz = (x) => w.z0 + 6 + 11 * Math.exp(-(((x - 104) / 24) ** 2)) + 5 * Math.exp(-(((x - 172) / 28) ** 2));
  for (let x = w.x0; x <= w.x1; x += 4) hills.push(at([x, IN_Y + 0.2, hz(x)]));
  out.push(`<path class="rp-hill" d="${k.pathOf([at([w.x0, IN_Y + 0.2, w.z0]), ...hills, at([w.x1, IN_Y + 0.2, w.z0])], true)}"/>`);
  out.push(L(panes.join(""), { tone: "mid" }));
  // wall clock between window and mirror
  const clock = [2, IN_Y + 1, 86];
  out.push(`<path class="pr-face-solid" d="${k.pathOf(Array.from({ length: 36 }, (_, i) => at([clock[0] + Math.cos((i / 36) * Math.PI * 2) * 11, IN_Y + 1, clock[2] + Math.sin((i / 36) * Math.PI * 2) * 11])), true)}"/>`);
  out.push(L(k.sideRing(clock, 11, "y", P, 36), { tone: "mid" }));
  out.push(L(k.sideRing(clock, 9, "y", P, 36), { tone: "faint" }));
  const ticksC = [];
  for (let i = 0; i < 12; i++) {
    const t = (i / 12) * Math.PI * 2;
    ticksC.push(k.segment([clock[0] + Math.cos(t) * 7.4, IN_Y + 1, clock[2] + Math.sin(t) * 7.4], [clock[0] + Math.cos(t) * 9, IN_Y + 1, clock[2] + Math.sin(t) * 9], P));
  }
  out.push(L(ticksC.join(""), { tone: "mid" }));
  // Wall bars (espaldera) on the left wall behind the yoga mats
  const wb = { y0: 18, y1: 112, z1: 104 };
  for (const y of [wb.y0, wb.y1]) out.push(S(slab({ x: IN_X, y: y - 2, w: 6, d: 4, r: 0.6 }, 0, wb.z1, 2, 0.4), { tone: "mid" }));
  const rungs = [];
  for (let z = 10; z < wb.z1 - 2; z += 9.4) rungs.push(rodSvg([IN_X + 3, wb.y0 + 2, z], [IN_X + 3, wb.y1 - 2, z], 1.15, P));
  out.push(rungs.join(""));
  // Speaker in the back corner of the dance floor
  const spk = { x: IN_X + 2, y: IN_Y + 2, w: 18, d: 16, r: 1.2 };
  out.push(S(slab(spk, 0, 38, 2, 0.5), { tone: "mid" }));
  for (const [z, r] of [[27, 4.6], [12, 6.2]]) {
    out.push(L(k.sideRing([spk.x + 9, spk.y + spk.d, z], r, "y", P, 28), { tone: "mid" }));
    out.push(L(k.sideRing([spk.x + 9, spk.y + spk.d, z], r * 0.45, "y", P, 20), { tone: "lo" }));
  }
  out.push(D([at([spk.x + 15, spk.y + spk.d, 35])], { size: 0.7, tone: "hi" }));
  return out.join("");
}

// ---------- Static props, per station ----------
function danceProps() {
  return "";
}

function yogaUnder() {
  const out = [];
  // two mats; the figure uses the first
  const mat = { x: -182, y: 55, w: 116, d: 34, r: 2.4 };
  out.push(S(slab(mat, 0, 0.9, 3), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(mat, 2.4), 0.9, P, 3), { tone: "faint" }));
  const mat2 = { x: -186, y: 104, w: 116, d: 34, r: 2.4 };
  out.push(S(slab(mat2, 0, 0.9, 3), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(mat2, 2.4), 0.9, P, 3), { tone: "faint" }));
  // a rolled mat and two cork blocks beside the second mat
  out.push(S(slab({ x: -62, y: 108, w: 9, d: 7, r: 1 }, 0.9, 14, 2, 0.4), { tone: "mid" }));
  out.push(S(slab({ x: -62, y: 118, w: 9, d: 14, r: 1 }, 0.9, 6, 2, 0.4), { tone: "mid" }));
  return out.join("");
}

function yogaOver() {
  const out = [];
  // the rolled mat lying across the front of mat 2 (a cylinder along x)
  out.push(rodSvg([-118, 148, 5], [-96, 148, 5], 5, P));
  out.push(discSvg([-96, 148, 5], 5, 0.1, "x", P, { hub: 1.4 }));
  // a plant in the front-left corner
  out.push(S(k.cylinder(-208, 144, 7, 0, 12, P, 28, 0.6), { tone: "mid" }));
  out.push(L(k.sideArc(-208, 144, 7, 9, P, 20), { tone: "faint" }));
  for (const [dx, dy, h, r] of [[0, 0, 28, 5], [-4, 3, 22, 4], [4, -2, 25, 4.4]]) {
    out.push(rodSvg([-208 + dx * 0.3, 144 + dy * 0.3, 12], [-208 + dx, 144 + dy, 12 + h], 0.6, P));
    out.push(`<g class="leaf">${rodSvg([-208 + dx, 144 + dy, 12 + h - r * 1.2], [-208 + dx * 1.8, 144 + dy * 1.8, 12 + h + r * 0.6], r, P, { r1: r * 0.3, cls: "lf" })}</g>`);
  }
  return out.join("");
}

function weightsUnder() {
  const out = [];
  // dumbbell rack against the back wall
  const rack = { x: 70, y: IN_Y + 1.6, w: 140, d: 20, r: 1 };
  for (const x of [rack.x + 2, rack.x + rack.w - 6]) out.push(S(slab({ x, y: rack.y + 2, w: 4, d: 16, r: 0.5 }, 1.4, 24, 2), { tone: "mid" }));
  out.push(S(slab({ x: rack.x, y: rack.y, w: rack.w, d: 10, r: 0.8 }, 26, 2.4, 2, 0.4), { tone: "mid" }));
  out.push(S(slab({ x: rack.x, y: rack.y + 10, w: rack.w, d: 10, r: 0.8 }, 14, 2.4, 2, 0.4), { tone: "mid" }));
  const bells = [];
  for (let i = 0; i < 6; i++) {
    const x = rack.x + 15 + i * 22;
    for (const [y, z, r] of [[rack.y + 5, 28.4 + 2.4, 2.4 + i * 0.12], [rack.y + 15, 16.4 + 3, 3 + i * 0.16]]) {
      const zc = z + r - 2.4;
      bells.push(discSvg([x - 6, y, zc], r, 3, "x", P));
      bells.push(rodSvg([x - 4.5, y, zc], [x + 4.5, y, zc], 0.9, P));
      bells.push(discSvg([x + 6, y, zc], r, 3, "x", P));
    }
  }
  out.push(bells.join(""));
  // squat stand: two uprights on base plates, with J-hooks
  for (const x of [76, 144]) {
    out.push(S(slab({ x: x - 8, y: -120, w: 16, d: 26, r: 1 }, 1.4, 1.6, 2, 0.4), { tone: "lo" }));
    out.push(S(slab({ x: x - 2.4, y: -110, w: 4.8, d: 4.8, r: 0.5 }, 3, 72, 2, 0.4), { tone: "mid" }));
    out.push(D([60, 52, 44, 36, 28].map((z) => at([x, -105.2, 3 + z])), { size: 0.45, tone: "mid" }));
    out.push(S(slab({ x: x - 1.8, y: -105.2, w: 3.6, d: 6, r: 0.4 }, 64, 3, 2), { tone: "mid" }));
    out.push(S(slab({ x: x - 1.8, y: -100.6, w: 3.6, d: 1.4, r: 0.3 }, 66, 3.4, 2), { tone: "mid" }));
  }
  return out.join("");
}

function weightsOver() {
  const out = [];
  // flat bench and two kettlebells at the front of the tiles
  const bench = { x: 180, y: -76, w: 18, d: 44, r: 2 };
  for (const y of [bench.y + 4, bench.y + bench.d - 8]) out.push(S(slab({ x: bench.x + 2, y, w: 14, d: 4, r: 0.6 }, 1.4, 14, 2), { tone: "mid" }));
  out.push(S(slab(bench, 15.4, 4, 3, 0.6), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(bench, 2.5), 19.4, P, 3), { tone: "faint" }));
  for (const [x, y, r] of [[160, -42, 5], [172, -38, 4]]) {
    out.push(S(k.cylinder(x, y, r, 1.4, r * 1.5, P, 24, 0.5), { tone: "mid" }));
    out.push(rodSvg([x - r * 0.55, y, r * 1.5 + 1.4], [x + r * 0.55, y, r * 1.5 + 1.4 + 0.01], r * 0.32, P));
  }
  return out.join("");
}

// The pilates reformer frame (under the carriage)
const REF = { x0: 50, x1: 194, y0: 62, y1: 102 };
function reformerUnder() {
  const out = [];
  const { x0, x1, y0, y1 } = REF;
  out.push(`<path class="iso-halo" d="${k.haloOf({ x: x0, y: y0, w: x1 - x0, d: y1 - y0, r: 2 }, 0, 4, P)}" style="filter:blur(5px)"/>`);
  for (const [x, y] of byDepth([[x0 + 4, y0 + 3], [x1 - 6, y0 + 3], [x0 + 4, y1 - 7], [x1 - 6, y1 - 7]])) out.push(S(slab({ x, y, w: 4, d: 4, r: 0.6 }, 0, 12, 2), { tone: "lo" }));
  // back rail (far side), cross members
  out.push(S(slab({ x: x0, y: y0, w: x1 - x0, d: 5, r: 0.8 }, 12, 8, 2, 0.4), { tone: "mid" }));
  out.push(S(slab({ x: x0, y: y0, w: 8, d: y1 - y0, r: 0.8 }, 12, 8, 2, 0.4), { tone: "mid" }));
  out.push(S(slab({ x: x1 - 8, y: y0, w: 8, d: y1 - y0, r: 0.8 }, 12, 8, 2, 0.4), { tone: "mid" }));
  // spring bar with pegs at the foot end
  out.push(S(slab({ x: x1 - 12, y: y0 + 6, w: 3, d: y1 - y0 - 12, r: 0.5 }, 16, 6, 2), { tone: "mid" }));
  // pulley risers at the head end
  for (const y of [y0 + 1, y1 - 5]) {
    out.push(S(slab({ x: x0 + 1, y, w: 4, d: 4, r: 0.5 }, 20, 26, 2, 0.4), { tone: "mid" }));
  }
  return out.join("");
}
function reformerRailFront() {
  const { x0, x1, y1 } = REF;
  const out = [S(slab({ x: x0, y: y1 - 5, w: x1 - x0, d: 5, r: 0.8 }, 12, 8, 2, 0.4), { tone: "mid" })];
  const ticks = k.sideTicks(x0 + 16, x1 - 16, 4, 5, y1, 19, [1, 2], P, "x");
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  return out.join("");
}
function reformerRisersFront() {
  const { x0, y0, y1 } = REF;
  const out = [];
  for (const y of [y0 + 3, y1 - 3]) out.push(discSvg([x0 + 3, y, 47], 3, 2.4, "y", P, { hub: 0.8 }));
  return out.join("");
}

function kiosk() {
  const out = [];
  const base = { x: -18, y: 128, w: 22, d: 16, r: 2 };
  out.push(`<path class="iso-halo" d="${k.haloOf(base, 0, 2, P)}" style="filter:blur(4px)"/>`);
  out.push(S(slab(base, 0, 2, 3, 0.5), { tone: "lo" }));
  out.push(S(slab({ x: -10, y: 133, w: 6, d: 6, r: 1 }, 2, 40, 2, 0.4), { tone: "mid" }));
  const head = { x: -16, y: 130, w: 18, d: 9, r: 1.2 };
  out.push(S(slab(head, 42, 26, 2, 0.6), { tone: "mid" }));
  // screen on the front (+y) face with a QR code and a status light
  const sy = head.y + head.d + 0.1;
  out.push(`<path class="rp-screen" d="${k.pathOf([at([-14.4, sy, 45]), at([0.4, sy, 45]), at([0.4, sy, 66]), at([-14.4, sy, 66])], true)}"/>`);
  const qr = [];
  const bits = "1110101110011011001110101001100111011011010011001011100110101110";
  for (let i = 0; i < 64; i++) {
    if (bits[i] === "1") {
      const cx = -12.6 + (i % 8) * 1.35;
      const cz = 63.6 - Math.floor(i / 8) * 1.35;
      qr.push(k.pathOf([at([cx, sy, cz]), at([cx + 1.2, sy, cz]), at([cx + 1.2, sy, cz - 1.2]), at([cx, sy, cz - 1.2])], true));
    }
  }
  out.push(`<path class="rp-qr" d="${qr.join("")}"/>`);
  out.push(`<circle class="rp-led" data-part="led" cx="${at([-7, sy, 47.6])[0].toFixed(1)}" cy="${at([-7, sy, 47.6])[1].toFixed(1)}" r="1.6"/>`);
  return out.join("");
}

export const STATIC = {
  base: plinth() + floorBoards() + zones() + walls() + wallFittings(),
  salsa: danceProps(),
  yogaUnder: yogaUnder(),
  yogaOver: yogaOver(),
  weightsUnder: weightsUnder(),
  weightsOver: weightsOver(),
  reformerUnder: reformerUnder(),
  reformerRailFront: reformerRailFront(),
  reformerRisersFront: reformerRisersFront(),
  kiosk: kiosk(),
};

// ---------- Motion ----------
const clamp01 = (v) => Math.max(0, Math.min(1, v));
// 0 → 1 → 0 bump over [a, b]
const bump = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI));
const ramp = (t, a, b) => ease(clamp01((t - a) / (b - a)));
const yawVec = (yaw) => [Math.cos(yaw), Math.sin(yaw), 0];
const Z = [0, 0, 1];

// Salsa, "on 1": 8 counts, 0.5 s a count. The leader breaks forward on 1,
// the follower back; every second bar she turns right under his arm.
const COUNT = 0.5;
function salsa(t, lit) {
  const bars = t / (COUNT * 8);
  const c = (t / COUNT) % 8; // 0..8
  const turnBar = Math.floor(bars) % 2 === 1;
  // weight shift of the couple along +x
  const shift = 3.2 * (bump(c, 0, 3) - bump(c, 4, 7));
  const man = { at: [-134 + shift, -80, 0], yaw: 0 };
  const woman = { at: [-102 + shift, -80, 0], yaw: Math.PI };
  const spin = turnBar ? ramp(c, 4.2, 7) * Math.PI * 2 : 0;
  const up = turnBar ? Math.min(ramp(c, 3.6, 4.6), 1 - ramp(c, 7, 7.9)) : 0;
  woman.yaw += spin;
  // feet
  const stepM = 8 * bump(c, 0, 3);
  const backM = 8 * bump(c, 4, 7);
  const hip = (c2) => Math.sin(c2 * Math.PI) * 1.4;
  const bodies = [];
  {
    const F = yawVec(man.yaw);
    const Lv = [-F[1], F[0], 0];
    const pel = add(man.at, [0, 0, 48.6 - 0.8 * Math.abs(Math.sin(c * Math.PI))]);
    const pelvis = add(pel, mul(Lv, hip(c)));
    const feet = {
      l: add(add(man.at, mul(Lv, 5.6)), add(mul(F, stepM), [0, 0, 2.6 + 1.6 * bump(c, 0, 1) + 1.6 * bump(c, 2, 3)])),
      r: add(add(man.at, mul(Lv, -5.6)), add(mul(F, -backM), [0, 0, 2.6 + 1.6 * bump(c, 4, 5) + 1.6 * bump(c, 6, 7)])),
    };
    const joinA = mix([-118 + shift, -80 + 9, 46], [-110 + shift, -76, 98], up); // his left + her right
    const joinB = [-118 + shift, -80 - 9, 46]; // his right + her left
    const hands = { l: joinA, r: mix(joinB, add(pelvis, add(mul(F, 9), add(mul(Lv, -12), [0, 0, 6]))), up) };
    bodies.push(skeleton("a", { pelvis, up: [0, 0, 1], forward: F, chestUp: [0.02 * Math.sin(c * Math.PI), 0, 1], feet, hands, elbowPole: { l: [0.2, 1, -1], r: [0.2, -1, -1] } }));
    // her
    const G = yawVec(woman.yaw);
    const Lw = [-G[1], G[0], 0];
    const pw = add(woman.at, [0, 0, 45.6 - 0.8 * Math.abs(Math.sin(c * Math.PI))]);
    const pelvisW = add(pw, mul(Lw, -hip(c)));
    const footOff = (side, back) => add(add(woman.at, mul(Lw, side * 5.8)), mul(G, back));
    const feetW = {
      l: add(footOff(1, 8 * bump(c, 4, 7) * (turnBar ? 0.2 : 1)), [0, 0, 2.4 + 1.6 * bump(c, 4, 5) + 1.6 * bump(c, 6, 7)]),
      r: add(footOff(-1, -8 * bump(c, 0, 3)), [0, 0, 2.4 + 1.6 * bump(c, 0, 1) + 1.6 * bump(c, 2, 3)]),
    };
    const handsW = { r: joinA, l: mix(joinB, add(pelvisW, add(mul(G, 4), add(mul(Lw, 13), [0, 0, 10]))), up) };
    bodies.push(skeleton("b", { pelvis: pelvisW, up: [0, 0, 1], forward: G, chestUp: [0, 0, 1], feet: feetW, hands: handsW, toes: { l: G, r: G }, elbowPole: { l: add(mul(Lw, 1), [0, 0, -1]), r: add(mul(Lw, -1), [0, 0, -1]) } }));
  }
  const items = [...mannequinItems(bodies[0], P, { lit }), ...mannequinItems(bodies[1], P, { lit })];
  return paint(items);
}

// Yoga: mountain → arms up → warrior II → mountain → tree → mountain.
const YOGA_C = [-124, 72];
function yogaKey(name) {
  const [cx, cy] = YOGA_C;
  const F = [0, 1, 0];
  const base = { forward: F, up: Z, toes: { l: [-0.25, 1, 0], r: [0.25, 1, 0] }, elbowPole: { l: [-1, 0, -0.6], r: [1, 0, -0.6] }, kneePole: { l: [-0.15, 1, 0], r: [0.15, 1, 0] } };
  if (name === "mountain") return { ...base, pelvis: [cx, cy, 46.2], feet: { l: [cx - 4.4, cy, 2.4], r: [cx + 4.4, cy, 2.4] }, hands: { l: [cx - 1.2, cy + 7.5, 63], r: [cx + 1.2, cy + 7.5, 63] } };
  if (name === "up") return { ...base, pelvis: [cx, cy, 46.2], feet: { l: [cx - 4.4, cy, 2.4], r: [cx + 4.4, cy, 2.4] }, hands: { l: [cx - 1, cy + 0.6, 94], r: [cx + 1, cy + 0.6, 94] }, elbowPole: { l: [-1, 0, 0], r: [1, 0, 0] } };
  if (name === "warrior")
    return {
      ...base,
      pelvis: [cx - 4, cy, 35],
      feet: { l: [cx - 42, cy, 2.4], r: [cx + 22, cy, 2.4] },
      toes: { l: [0.1, 1, 0], r: [1, 0, 0] },
      kneePole: { l: [0, 1, 0], r: [1, 0.4, 0] },
      hands: { l: [cx - 4 - 8.4 - 27, cy, 57.3], r: [cx - 4 + 8.4 + 27, cy, 57.3] },
      elbowPole: { l: [0, 0, -1], r: [0, 0, -1] },
    };
  // tree: stand on the left foot, right sole on the inner left thigh
  return {
    ...base,
    pelvis: [cx - 2.4, cy, 45.8],
    feet: { l: [cx - 4.2, cy, 2.4], r: [cx - 4.4, cy + 2.4, 27] },
    toes: { l: [-0.2, 1, 0], r: [0.1, 0.3, -1] },
    kneePole: { l: [0, 1, 0], r: [1, 0.25, 0] },
    hands: { l: [cx - 3.4, cy + 0.6, 93.4], r: [cx - 1.4, cy + 0.6, 93.4] },
    elbowPole: { l: [-1, 0, 0], r: [1, 0, 0] },
  };
}
const YOGA_SEQ = [
  ["mountain", 1.4],
  ["up", 1.3],
  ["warrior", 2.6],
  ["mountain", 1.2],
  ["tree", 2.8],
];
const YOGA_MOVE = 1.5;
const YOGA_CYCLE = YOGA_SEQ.reduce((s, [, hold]) => s + hold + YOGA_MOVE, 0);
const mixPose = (a, b, s) => {
  const v = (x, y) => mix(x, y, s);
  const pair = (x, y) => ({ l: v(x.l, y.l), r: v(x.r, y.r) });
  return {
    pelvis: v(a.pelvis, b.pelvis),
    forward: v(a.forward, b.forward),
    up: Z,
    feet: pair(a.feet, b.feet),
    hands: pair(a.hands, b.hands),
    toes: pair(a.toes, b.toes),
    elbowPole: pair(a.elbowPole, b.elbowPole),
    kneePole: pair(a.kneePole, b.kneePole),
  };
};
function yoga(t, lit) {
  let u = t % YOGA_CYCLE;
  let pose = null;
  for (let i = 0; i < YOGA_SEQ.length; i++) {
    const [name, hold] = YOGA_SEQ[i];
    const next = YOGA_SEQ[(i + 1) % YOGA_SEQ.length][0];
    if (u < hold) {
      pose = yogaKey(name);
      break;
    }
    u -= hold;
    if (u < YOGA_MOVE) {
      const s = ease(u / YOGA_MOVE);
      const a = yogaKey(name);
      const b = yogaKey(next);
      pose = mixPose(a, b, s);
      // lift a foot that travels
      for (const side of ["l", "r"]) {
        const moved = Math.hypot(a.feet[side][0] - b.feet[side][0], a.feet[side][1] - b.feet[side][1]);
        if (moved > 2 && Math.abs(a.feet[side][2] - b.feet[side][2]) < 1) pose.feet[side] = add(pose.feet[side], [0, 0, 5 * Math.sin(s * Math.PI)]);
      }
      break;
    }
    u -= YOGA_MOVE;
  }
  // breathing
  const breath = Math.sin((t / 4) * Math.PI * 2) * 0.5;
  pose.pelvis = add(pose.pelvis, [0, 0, breath * 0.3]);
  pose.chestUp = [0, -0.02 * breath, 1];
  return paint(mannequinItems(skeleton("b", pose), P, { lit }));
}

// Pilates footwork on the reformer: the legs press the carriage away from
// the footbar against three springs, then let it back slowly.
const BAR = { x: REF.x1 - 20, z: 50 };
const ANKLE = { x: REF.x1 - 23.5, z: 47.5 };
const CAR_TOP = 24;
const LEG_A = 23.5 + 22.5;
function pilatesState(t) {
  const cycle = 4.6;
  const u = t % cycle;
  const e = u < 1.7 ? ease(u / 1.7) : u < 2.2 ? 1 : u < 4.1 ? 1 - ease((u - 2.2) / 1.9) : 0;
  const dist = lerp(27, LEG_A * 0.975, e);
  const dz = ANKLE.z - (CAR_TOP + 6);
  const hipX = ANKLE.x - Math.sqrt(dist * dist - dz * dz);
  return { e, hipX, pelvisX: hipX - 2.4 };
}
export const CARRIAGE_REST = pilatesState(0).pelvisX;
function pilates(t, lit) {
  const { pelvisX } = pilatesState(t);
  const { y0, y1 } = REF;
  const yc = (y0 + y1) / 2;
  const out = [];
  // springs from the carriage's foot end to the spring bar
  const from = pelvisX + 8;
  const to = REF.x1 - 12;
  for (const y of [yc - 9, yc, yc + 9]) {
    const c = k.coil(from, to, [y, 19], 1.4, Math.max(6, (to - from) / 2.1), "x", P, 12);
    out.push(L(c.back, { tone: "lo" }), L(c.front, { tone: "mid" }));
    out.push(D([at([from, y, 19]), at([to, y, 19])], { size: 0.6, tone: "mid" }));
  }
  out.push(STATIC.reformerRailFront);
  // the carriage, its pads, headrest and shoulder blocks
  const car = { x: pelvisX - 44, y: y0 + 3, w: 52, d: y1 - y0 - 6, r: 2 };
  out.push(`<path class="iso-halo" d="${k.haloOf(k.insetPlan(car, 3), 20, 0.1, P)}" style="filter:blur(3px)"/>`);
  out.push(S(slab(car, 19.6, 2.4, 3, 0.4), { tone: "mid" }));
  out.push(S(slab(k.insetPlan(car, 1.2), 22, CAR_TOP - 22, 4, 0.6), { tone: "mid", crease: "lo" }));
  out.push(L(k.planOutline(k.insetPlan(car, 3.6), CAR_TOP, P, 4), { tone: "faint" }));
  out.push(S(slab({ x: car.x + 2, y: yc - 7, w: 11, d: 14, r: 2 }, CAR_TOP, 2.2, 3, 0.4), { tone: "mid" }));
  const blocks = [];
  for (const y of [yc - 12.6, yc + 9.4]) blocks.push(S(slab({ x: pelvisX - 28.6, y, w: 3.2, d: 3.2, r: 0.8 }, CAR_TOP, 9, 2, 0.4), { tone: "mid" }));
  // figure: lying on the back, head toward -x, feet on the bar
  const pelvis = [pelvisX, yc, CAR_TOP + 6];
  const pose = {
    pelvis,
    up: [-1, 0, 0],
    forward: [0, 0, 1],
    headUp: [-1, 0, 0.08],
    feet: { l: [ANKLE.x, yc + 5.2, ANKLE.z], r: [ANKLE.x, yc - 5.2, ANKLE.z] },
    toes: { l: [0.55, 0, 0.83], r: [0.55, 0, 0.83] },
    kneePole: { l: [0, 0.15, 1], r: [0, -0.15, 1] },
    hands: { l: [pelvisX + 2, yc + 14.6, CAR_TOP + 2.4], r: [pelvisX + 2, yc - 14.6, CAR_TOP + 2.4] },
    elbowPole: { l: [0, 1, 0.4], r: [0, -1, 0.4] },
  };
  const sk = skeleton("a", pose);
  const items = mannequinItems(sk, P, { lit });
  // the shoulder blocks stand just past the shoulders
  items.push({ depth: depth([pelvisX - 27, yc - 11, CAR_TOP + 4]) - 0.5, svg: blocks[0] });
  items.push({ depth: depth([pelvisX - 27, yc + 11, CAR_TOP + 4]) + 0.5, svg: blocks[1] });
  // footbar: two uprights and a padded bar, in front of the feet
  const foot = [];
  for (const y of [y0 + 3, y1 - 3]) foot.push(rodSvg([REF.x1 - 16, y, 20], [BAR.x, y, BAR.z], 1.5, P));
  foot.push(rodSvg([BAR.x, y0 + 1.5, BAR.z], [BAR.x, y1 - 1.5, BAR.z], 2.3, P));
  items.push({ depth: depth([BAR.x, y0 + 3, 35]) - 30, svg: foot[0] });
  items.push({ depth: depth([BAR.x + 1, yc, BAR.z]) + 30, svg: foot[2] + foot[1] });
  out.push(paint(items));
  out.push(STATIC.reformerRisersFront);
  return out.join("");
}

// Weights: a back squat with a barbell, two plates a side.
const SQ = [110, -86];
function weights(t, lit) {
  const cycle = 4.4;
  const u = t % cycle;
  const s = u < 1.5 ? ease(u / 1.5) : u < 1.8 ? 1 : u < 3 ? 1 - ease((u - 1.8) / 1.2) : 0;
  const [cx, cy] = SQ;
  const F = [0, 1, 0];
  const pelvis = [cx, cy - 6 * s, lerp(45.8, 28.5, s)];
  const lean = 0.5 * s + 0.06;
  const chestUp = norm([0, lean, 1]);
  const neck = add(pelvis, mul(chestUp, 25.5));
  const bar = add(add(neck, mul(chestUp, -3.4)), [0, -4.2, 0]);
  const hands = { l: add(bar, [-17, 0.6, 0.3]), r: add(bar, [17, 0.6, 0.3]) };
  const pose = {
    pelvis,
    up: Z,
    forward: F,
    chestUp,
    headUp: norm([0, lean * 0.4, 1]),
    feet: { l: [cx - 9.5, cy + 1, 3.8], r: [cx + 9.5, cy + 1, 3.8] },
    toes: { l: [-0.35, 1, 0], r: [0.35, 1, 0] },
    kneePole: { l: [-0.4, 1, 0], r: [0.4, 1, 0] },
    hands,
    elbowPole: { l: [-0.3, -1, -0.8], r: [0.3, -1, -0.8] },
  };
  const sk = skeleton("b", pose);
  const items = mannequinItems(sk, P, { lit });
  // barbell: three bar pieces and four plates, each sorted on its own
  const bx = bar[0];
  const piece = (x0, x1, r) => rodSvg([x0, bar[1], bar[2]], [x1, bar[1], bar[2]], r, P);
  items.push({ depth: depth(bar) - 4, svg: piece(bx - 22, bx + 22, 1.1) });
  for (const side of [-1, 1]) {
    const x0 = bx + side * 22;
    const x1 = bx + side * 56;
    const near = side > 0 ? 1 : -1;
    items.push({ depth: depth([bx + side * 30, bar[1], bar[2]]), svg: piece(Math.min(x0, x1), Math.max(x0, x1), 1.1) });
    const plates = [
      [bx + side * 40, 12.4, 3.2],
      [bx + side * 43.6, 10.2, 2.8],
    ];
    for (const [x, r, th] of plates) items.push({ depth: depth([x, bar[1], bar[2]]) + near * 0.1, svg: discSvg([x, bar[1], bar[2]], r, th, "x", P, { hub: 2.2 }) });
    items.push({ depth: depth([bx + side * 47, bar[1], bar[2]]) + near * 0.2, svg: discSvg([bx + side * 46.6, bar[1], bar[2]], 2.6, 2, "x", P) });
  }
  return paint(items);
}

export function stationFrame(name, t, lit) {
  if (name === "salsa") return salsa(t, lit);
  if (name === "yoga") return yoga(t, lit);
  if (name === "pilates") return pilates(t, lit);
  return weights(t, lit);
}

// Everything at time t, as one SVG body (used for the server render).
export function sceneBody(t, active) {
  const live = (name) => `<g data-station="${name}">${stationFrame(name, t, name === active)}</g>`;
  return [
    STATIC.base,
    live("salsa"),
    STATIC.yogaUnder,
    live("yoga"),
    STATIC.yogaOver,
    STATIC.weightsUnder,
    live("weights"),
    STATIC.weightsOver,
    STATIC.reformerUnder,
    live("pilates"),
    STATIC.kiosk,
  ].join("");
}

// Re-exported for the client component.
export { rotate, sub };
