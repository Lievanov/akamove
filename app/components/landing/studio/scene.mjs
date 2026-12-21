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
export const STEPS = ["checkin", ...STATIONS];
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
  out.push(`<path class="rp-ok" d="${k.pathOf([at([-13.2, sy, 55.6]), at([-10.4, sy, 52.6]), at([-5.4, sy, 60])])}"/>`);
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
// One person, all day: they walk in, scan their pass at the kiosk, then
// take each class in turn (salsa, yoga, pilates, weights) and come back.
const clamp01 = (v) => Math.max(0, Math.min(1, v));
// 0 → 1 → 0 bump over [a, b]
const bump = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI));
const ramp = (t, a, b) => ease(clamp01((t - a) / (b - a)));
const yawVec = (yaw) => [Math.cos(yaw), Math.sin(yaw), 0];
const leftOf = (F) => [-F[1], F[0], 0];
const Z = [0, 0, 1];
const BUILD = "a";
const STAND_Z = 49.4;
const UP_Y = Math.PI / 2; // facing +y, toward the viewer's left

// Fill a pose's optional fields so any two poses can be blended.
function full(p) {
  const chestUp = p.chestUp ?? p.up ?? Z;
  return {
    pelvis: p.pelvis,
    up: p.up ?? Z,
    forward: p.forward,
    chestUp,
    headUp: p.headUp ?? chestUp,
    feet: p.feet,
    hands: p.hands,
    toes: p.toes ?? { l: p.forward, r: p.forward },
    elbowPole: p.elbowPole ?? { l: mul(p.forward, -1), r: mul(p.forward, -1) },
    kneePole: p.kneePole ?? { l: p.forward, r: p.forward },
  };
}
function mixPose(a0, b0, s) {
  const a = full(a0);
  const b = full(b0);
  const v = (x, y) => mix(x, y, s);
  const n = (x, y) => norm(mix(x, y, s));
  const pair = (x, y, f) => ({ l: f(x.l, y.l), r: f(x.r, y.r) });
  return {
    pelvis: v(a.pelvis, b.pelvis),
    up: n(a.up, b.up),
    forward: n(a.forward, b.forward),
    chestUp: n(a.chestUp, b.chestUp),
    headUp: n(a.headUp, b.headUp),
    feet: pair(a.feet, b.feet, v),
    hands: pair(a.hands, b.hands, v),
    toes: pair(a.toes, b.toes, n),
    elbowPole: pair(a.elbowPole, b.elbowPole, n),
    kneePole: pair(a.kneePole, b.kneePole, n),
  };
}

// Standing still, or walking with stride phase `phase` and amplitude `amp`.
function standing(at, yaw, phase = 0, amp = 0) {
  const F = yawVec(yaw);
  const Lv = leftOf(F);
  const swing = Math.sin(phase);
  const lift = (c) => 2.6 + amp * 3.2 * Math.max(0, c);
  const pelvis = [at[0], at[1], STAND_Z - amp * 0.9 * Math.abs(Math.cos(phase))];
  const hand = (side, fwd) => add(add([at[0], at[1], 46.5], mul(Lv, side * 11.6)), mul(F, 1.5 + fwd));
  return {
    pelvis,
    forward: F,
    chestUp: norm(add(Z, mul(F, 0.04 * amp))),
    feet: {
      l: add(add([at[0], at[1], 0], mul(Lv, 5.4)), add(mul(F, amp * 9 * swing), [0, 0, lift(Math.cos(phase))])),
      r: add(add([at[0], at[1], 0], mul(Lv, -5.4)), add(mul(F, -amp * 9 * swing), [0, 0, lift(-Math.cos(phase))])),
    },
    hands: { l: hand(1, -amp * 8 * swing), r: hand(-1, amp * 8 * swing) },
    elbowPole: { l: add(mul(F, -1), mul(Lv, 0.3)), r: add(mul(F, -1), mul(Lv, -0.3)) },
  };
}

// ----- Salsa, on 1, solo: 8 counts of 0.5 s; a right turn every 2nd bar.
const COUNT = 0.5;
const SALSA = [-118, -80];
function salsaPose(t) {
  const bar = Math.floor(t / (COUNT * 8));
  const c = (t / COUNT) % 8;
  const turnBar = bar % 2 === 1;
  const yaw = UP_Y + (turnBar ? ramp(c, 4.2, 7) * Math.PI * 2 : 0);
  const up = turnBar ? Math.min(ramp(c, 3.8, 4.6), 1 - ramp(c, 7, 7.8)) : 0;
  const F = yawVec(yaw);
  const Lv = leftOf(F);
  const at = add([SALSA[0], SALSA[1], 0], mul(yawVec(UP_Y), 2.4 * (bump(c, 0, 3) - bump(c, 4, 7))));
  const pelvis = add(add(at, [0, 0, STAND_Z - 0.6 - 0.8 * Math.abs(Math.sin(c * Math.PI))]), mul(Lv, Math.sin(c * Math.PI) * 1.4));
  const fwd = 8 * bump(c, 0, 3) * (turnBar ? 1 : 1);
  const back = 8 * bump(c, 4, 7) * (turnBar ? 0.25 : 1);
  const lift = (a, b) => 2.6 + 1.6 * bump(c, a, a + 1) + 1.6 * bump(c, b, b + 1);
  const sway = 3 * Math.sin(c * Math.PI * 0.5);
  const frame = (side) => add(pelvis, add(add(mul(F, 9 + sway * side * 0.5), mul(Lv, side * 15)), [0, 0, 14 + side * 1.5]));
  return {
    pelvis,
    forward: F,
    feet: {
      l: add(add(at, mul(Lv, 5.6)), add(mul(F, fwd), [0, 0, lift(0, 2)])),
      r: add(add(at, mul(Lv, -5.6)), add(mul(F, -back), [0, 0, lift(4, 6)])),
    },
    hands: { l: frame(1), r: mix(frame(-1), add(pelvis, add(mul(Lv, -3), [0, 0, 52])), up) },
    elbowPole: { l: add(mul(Lv, 1), [0, 0, -1]), r: add(mul(Lv, -1), [0, 0, -1]) },
  };
}

// ----- Yoga: mountain → arms up → warrior II → mountain → tree → mountain.
const YOGA_C = [-124, 72];
function yogaKey(name) {
  const [cx, cy] = YOGA_C;
  const F = [0, 1, 0];
  const base = { forward: F, up: Z, toes: { l: [-0.25, 1, 0], r: [0.25, 1, 0] }, elbowPole: { l: [-1, 0, -0.6], r: [1, 0, -0.6] }, kneePole: { l: [-0.15, 1, 0], r: [0.15, 1, 0] } };
  const feet = { l: [cx - 4.6, cy, 2.6], r: [cx + 4.6, cy, 2.6] };
  if (name === "mountain") return { ...base, pelvis: [cx, cy, STAND_Z], feet, hands: { l: [cx - 1.2, cy + 7.8, 65], r: [cx + 1.2, cy + 7.8, 65] } };
  if (name === "up") return { ...base, pelvis: [cx, cy, STAND_Z], feet, hands: { l: [cx - 1, cy + 0.6, 100], r: [cx + 1, cy + 0.6, 100] }, elbowPole: { l: [-1, 0, 0], r: [1, 0, 0] } };
  if (name === "warrior")
    return {
      ...base,
      pelvis: [cx - 4, cy, 38],
      feet: { l: [cx - 44, cy, 2.6], r: [cx + 23, cy, 2.6] },
      toes: { l: [0.1, 1, 0], r: [1, 0, 0] },
      kneePole: { l: [0, 1, 0], r: [1, 0.4, 0] },
      hands: { l: [cx - 4 - 9.6 - 28, cy, 61.6], r: [cx - 4 + 9.6 + 28, cy, 61.6] },
      elbowPole: { l: [0, 0, -1], r: [0, 0, -1] },
    };
  return {
    ...base,
    pelvis: [cx - 2.4, cy, 49],
    feet: { l: [cx - 4.4, cy, 2.6], r: [cx - 4.6, cy + 2.6, 29] },
    toes: { l: [-0.2, 1, 0], r: [0.1, 0.3, -1] },
    kneePole: { l: [0, 1, 0], r: [1, 0.25, 0] },
    hands: { l: [cx - 3.4, cy + 0.6, 99.4], r: [cx - 1.4, cy + 0.6, 99.4] },
    elbowPole: { l: [-1, 0, 0], r: [1, 0, 0] },
  };
}
const YOGA_SEQ = [
  ["mountain", 1],
  ["up", 1.1],
  ["warrior", 2.4],
  ["mountain", 0.8],
  ["tree", 2.6],
];
const YOGA_MOVE = 1.4;
const YOGA_CYCLE = YOGA_SEQ.reduce((sum, [, hold]) => sum + hold + YOGA_MOVE, 0);
function yogaPose(t) {
  let u = Math.min(t, YOGA_CYCLE - 1e-6);
  for (let i = 0; i < YOGA_SEQ.length; i++) {
    const [name, hold] = YOGA_SEQ[i];
    const next = YOGA_SEQ[(i + 1) % YOGA_SEQ.length][0];
    if (u < hold) return full(yogaKey(name));
    u -= hold;
    if (u < YOGA_MOVE) {
      const s = ease(u / YOGA_MOVE);
      const a = yogaKey(name);
      const b = yogaKey(next);
      const pose = mixPose(a, b, s);
      for (const side of ["l", "r"]) {
        const moved = Math.hypot(a.feet[side][0] - b.feet[side][0], a.feet[side][1] - b.feet[side][1]);
        if (moved > 2 && Math.abs(a.feet[side][2] - b.feet[side][2]) < 1) pose.feet[side] = add(pose.feet[side], [0, 0, 5 * Math.sin(s * Math.PI)]);
      }
      return pose;
    }
    u -= YOGA_MOVE;
  }
  return full(yogaKey("mountain"));
}

// ----- Pilates footwork: the legs press the carriage away from the footbar
// against three springs, then let it back slowly.
const BAR = { x: REF.x1 - 20, z: 50 };
const ANKLE = { x: REF.x1 - 23.5, z: 47.5 };
const CAR_TOP = 24;
const LEG_A = 23.5 + 22.5;
const REF_Y = (REF.y0 + REF.y1) / 2;
const PRESS = 4.6;
function pressAt(t) {
  const u = t % PRESS;
  const e = u < 1.7 ? ease(u / 1.7) : u < 2.2 ? 1 : u < 4.1 ? 1 - ease((u - 2.2) / 1.9) : 0;
  const dist = lerp(27, LEG_A * 0.975, e);
  const dz = ANKLE.z - (CAR_TOP + 6);
  return ANKLE.x - Math.sqrt(dist * dist - dz * dz) - 2.4;
}
export const CARRIAGE_REST = pressAt(0);
const REF_STAND = [CARRIAGE_REST - 4, REF.y1 + 12];
function supine(pelvisX) {
  const yc = REF_Y;
  return {
    pelvis: [pelvisX, yc, CAR_TOP + 6],
    up: [-1, 0, 0],
    forward: [0, 0, 1],
    chestUp: [-1, 0, 0],
    headUp: [-1, 0, 0.08],
    feet: { l: [ANKLE.x, yc + 5.2, ANKLE.z], r: [ANKLE.x, yc - 5.2, ANKLE.z] },
    toes: { l: [0.55, 0, 0.83], r: [0.55, 0, 0.83] },
    kneePole: { l: [0, 0.15, 1], r: [0, -0.15, 1] },
    hands: { l: [pelvisX + 2, yc + 14.6, CAR_TOP + 2.4], r: [pelvisX + 2, yc - 14.6, CAR_TOP + 2.4] },
    elbowPole: { l: [0, 1, 0.4], r: [0, -1, 0.4] },
  };
}
// Sitting on the side of the carriage, facing +y, feet on the floor.
function seated() {
  const x = CARRIAGE_REST - 4;
  const F = [0, 1, 0];
  return {
    pelvis: [x, REF.y1 - 9, CAR_TOP + 7],
    forward: F,
    chestUp: norm([0, 0.12, 1]),
    feet: { l: [x - 6, REF.y1 + 14, 2.6], r: [x + 6, REF.y1 + 14, 2.6] },
    toes: { l: F, r: F },
    kneePole: { l: [-0.1, 1, 0.3], r: [0.1, 1, 0.3] },
    hands: { l: [x - 13, REF.y1 - 6, CAR_TOP + 1.4], r: [x + 13, REF.y1 - 6, CAR_TOP + 1.4] },
    elbowPole: { l: [-1, -0.4, 0], r: [1, -0.4, 0] },
  };
}

// ----- Weights: a back squat with a barbell that waits on the J-hooks.
const SQ = [110, -86];
const BAR_HOOK = [110, -102.2, 68.1];
function squatPose(s, barOverride) {
  const [cx, cy] = SQ;
  const F = [0, 1, 0];
  const pelvis = [cx, cy - 6 * s, lerp(STAND_Z - 0.4, 31, s)];
  const lean = 0.5 * s + 0.06;
  const chestUp = norm([0, lean, 1]);
  const neck = add(pelvis, mul(chestUp, 27));
  const onBack = add(add(neck, mul(chestUp, -3.6)), [0, -4.4, 0]);
  const bar = barOverride ?? onBack;
  const pose = {
    pelvis,
    forward: F,
    chestUp,
    headUp: norm([0, lean * 0.4, 1]),
    feet: { l: [cx - 10, cy + 1, 3.8], r: [cx + 10, cy + 1, 3.8] },
    toes: { l: [-0.35, 1, 0], r: [0.35, 1, 0] },
    kneePole: { l: [-0.4, 1, 0], r: [0.4, 1, 0] },
    hands: { l: add(bar, [-18, 0.6, 0.3]), r: add(bar, [18, 0.6, 0.3]) },
    elbowPole: { l: [-0.3, -1, -0.8], r: [0.3, -1, -0.8] },
  };
  return { pose, bar, onBack };
}
const SQUAT = 4.4;
const squatDepth = (t) => {
  const u = t % SQUAT;
  return u < 1.5 ? ease(u / 1.5) : u < 1.8 ? 1 : u < 3 ? 1 - ease((u - 1.8) / 1.2) : 0;
};

// ----- Check-in at the kiosk
// Beside the kiosk, not in front of it, so the screen stays in view.
const SCAN_AT = [25, 136];
const SCAN_YAW = Math.atan2(0.42, -1);
const SCAN = 2.8;
const PHONE_AT = [4.2, 147.6, 57.5];
function scanPose(t) {
  const pose = standing(SCAN_AT, SCAN_YAW);
  const raise = Math.min(ramp(t, 0.1, 0.7), 1 - ramp(t, 2.2, 2.75));
  pose.hands.r = mix(pose.hands.r, PHONE_AT, raise);
  pose.elbowPole.r = mix(pose.elbowPole.r, [1, 0.3, -0.6], raise);
  return pose;
}

// ---------- The timeline ----------
const SPEED = 52; // world units a second (about 1 m/s)
const STRIDE = 18;
const angleTo = (from, to) => {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return from + d;
};
const SEGMENTS = [];
let cursor = SCAN_AT;
let facing = SCAN_YAW;
let total = 0;
function push(seg) {
  seg.start = total;
  total += seg.dur;
  SEGMENTS.push(seg);
}
function turnTo(yaw, step) {
  const target = angleTo(facing, yaw);
  if (Math.abs(target - facing) > 0.05) push({ kind: "turn", step, at: cursor, from: facing, to: target, dur: 0.35 + 0.25 * Math.abs(target - facing) });
  facing = target;
}
function walk(points, step) {
  const path = [cursor, ...points];
  const lens = [];
  let length = 0;
  for (let i = 1; i < path.length; i++) {
    const l = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    lens.push(l);
    length += l;
  }
  turnTo(Math.atan2(path[1][1] - path[0][1], path[1][0] - path[0][0]), step);
  push({ kind: "walk", step, path, lens, length, dur: length / SPEED + 0.5 });
  const last = path[path.length - 1];
  const prev = path[path.length - 2];
  facing = Math.atan2(last[1] - prev[1], last[0] - prev[0]);
  cursor = last;
}
const act = (kind, step, dur) => push({ kind, step, dur });

act("scan", "checkin", SCAN);
walk([[25, 112], [-30, 20], [-100, -60], SALSA], "salsa");
turnTo(UP_Y, "salsa");
act("salsa", "salsa", COUNT * 8 * 2);
walk([YOGA_C], "yoga");
turnTo(UP_Y, "yoga");
act("yoga", "yoga", YOGA_CYCLE);
walk([[-50, 72], [24, 118], REF_STAND], "pilates");
turnTo(UP_Y, "pilates");
act("sitDown", "pilates", 1.1);
act("lieBack", "pilates", 1.5);
act("pilates", "pilates", PRESS * 2);
act("sitUp", "pilates", 1.5);
act("standUp", "pilates", 1.1);
walk([[214, REF_STAND[1]], [214, 0], [140, -12], [SQ[0], -62], [SQ[0], SQ[1] + 2]], "weights");
turnTo(UP_Y, "weights");
act("unrack", "weights", 1.4);
act("weights", "weights", SQUAT * 2);
act("rerack", "weights", 1.4);
walk([[SQ[0], -60], [40, -12], [26, 100], SCAN_AT], "checkin");
turnTo(SCAN_YAW, "checkin");
export const LOOP = total;
const facingAtLoopEnd = facing;
// Where each step's own part begins (the activity, after the walk to it).
export const STEP_START = Object.fromEntries(STEPS.map((step) => [step, SEGMENTS.find((seg) => seg.step === step && seg.kind !== "walk" && seg.kind !== "turn").start]));

function walkPose(seg, u) {
  const t = u * seg.dur;
  const v = t / seg.dur;
  // ease in and out of the walk, constant pace between
  const s = seg.length * clamp01(v - (0.62 * Math.sin(2 * Math.PI * v)) / (2 * Math.PI));
  const pointAt = (dist) => {
    let d = Math.max(0, Math.min(seg.length, dist));
    for (let i = 0; i < seg.lens.length; i++) {
      if (d <= seg.lens[i] || i === seg.lens.length - 1) {
        const f = seg.lens[i] ? Math.min(1, d / seg.lens[i]) : 0;
        return [lerp(seg.path[i][0], seg.path[i + 1][0], f), lerp(seg.path[i][1], seg.path[i + 1][1], f)];
      }
      d -= seg.lens[i];
    }
    return seg.path[seg.path.length - 1];
  };
  const at = pointAt(s);
  const ahead = pointAt(s + 7);
  const behind = pointAt(s - 7);
  const yaw = Math.atan2(ahead[1] - behind[1], ahead[0] - behind[0]);
  const amp = clamp01(Math.min(s, seg.length - s) / 10);
  return standing(at, yaw, (s / STRIDE) * Math.PI, amp);
}

// The person's pose and the props' state at time t.
export function stateAt(time) {
  const t = ((time % LOOP) + LOOP) % LOOP;
  let seg = SEGMENTS[SEGMENTS.length - 1];
  for (const candidate of SEGMENTS) {
    if (t < candidate.start + candidate.dur) {
      seg = candidate;
      break;
    }
  }
  const local = t - seg.start;
  const u = clamp01(local / seg.dur);
  const state = { step: seg.step, layer: "free", carriage: CARRIAGE_REST, bar: BAR_HOOK, checkin: false, phone: false };
  const blendIn = (pose, from, d = 0.5) => (local < d ? mixPose(from, pose, ease(local / d)) : pose);
  const blendOut = (pose, to, d = 0.5) => (seg.dur - local < d ? mixPose(pose, to, ease(1 - (seg.dur - local) / d)) : pose);
  switch (seg.kind) {
    case "walk":
      state.pose = walkPose(seg, u);
      state.phone = seg.step === "checkin" && u > 0.7;
      break;
    case "turn": {
      const yaw = lerp(seg.from, seg.to, ease(u));
      const step = Math.abs(seg.to - seg.from) * u * 2.4;
      state.pose = standing(seg.at, yaw, step, 0.25 * Math.sin(u * Math.PI));
      state.phone = seg.step === "checkin" && seg.to === facingAtLoopEnd;
      break;
    }
    case "scan":
      state.pose = scanPose(local);
      state.phone = true;
      state.checkin = local > 1.0 && local < SCAN - 0.15;
      break;
    case "salsa":
      state.layer = "salsa";
      state.pose = blendOut(blendIn(salsaPose(local), standing(SALSA, UP_Y)), standing(SALSA, UP_Y));
      break;
    case "yoga":
      state.layer = "yoga";
      state.pose = blendOut(blendIn(yogaPose(local), standing(YOGA_C, UP_Y)), standing(YOGA_C, UP_Y));
      break;
    case "sitDown":
      state.layer = "pilates";
      state.pose = mixPose(standing(REF_STAND, UP_Y), seated(), ease(u));
      break;
    case "lieBack":
      state.layer = "pilates";
      state.pose = mixPose(seated(), supine(CARRIAGE_REST), ease(u));
      break;
    case "pilates":
      state.layer = "pilates";
      state.carriage = pressAt(local);
      state.pose = supine(state.carriage);
      break;
    case "sitUp":
      state.layer = "pilates";
      state.pose = mixPose(supine(CARRIAGE_REST), seated(), ease(u));
      break;
    case "standUp":
      state.layer = "pilates";
      state.pose = mixPose(seated(), standing(REF_STAND, UP_Y), ease(u));
      break;
    case "unrack": {
      state.layer = "weights";
      const lift = ease(clamp01((u - 0.35) / 0.65));
      const { onBack } = squatPose(0);
      state.bar = mix(BAR_HOOK, onBack, lift);
      state.pose = mixPose(standing([SQ[0], SQ[1] + 2], UP_Y), squatPose(0, state.bar).pose, ease(clamp01(u / 0.45)));
      break;
    }
    case "weights": {
      state.layer = "weights";
      const sq = squatPose(squatDepth(local));
      state.bar = sq.bar;
      state.pose = sq.pose;
      break;
    }
    case "rerack": {
      state.layer = "weights";
      const drop = ease(clamp01(u / 0.65));
      const { onBack } = squatPose(0);
      state.bar = mix(onBack, BAR_HOOK, drop);
      state.pose = mixPose(squatPose(0, state.bar).pose, standing([SQ[0], SQ[1] + 2], UP_Y), ease(clamp01((u - 0.55) / 0.45)));
      break;
    }
    default:
      state.pose = standing(cursor, facing);
  }
  return state;
}

function personItems(state) {
  const sk = skeleton(BUILD, full(state.pose));
  const items = mannequinItems(sk, P, { lit: true });
  if (state.phone) {
    // the phone held in the right hand, screen toward the kiosk
    const w = sk.joints.wR;
    const c = add(w, mul(norm(sub(w, sk.joints.eR)), 3.4));
    const corners = [[-2.8, -5], [2.8, -5], [2.8, 5], [-2.8, 5]].map(([dx, dz]) => at(add(c, [dx, -1.2, dz])));
    items.push({ depth: depth(c) - 1.6, svg: `<path class="rp-phone" d="${k.pathOf(corners, true)}"/>` });
  }
  return items;
}

// ---------- Drawing each layer ----------
function pilatesProps(state, items) {
  const pelvisX = state.carriage;
  const { y0, y1 } = REF;
  const yc = REF_Y;
  const out = [];
  const from = pelvisX + 8;
  const to = REF.x1 - 12;
  for (const y of [yc - 9, yc, yc + 9]) {
    const c = k.coil(from, to, [y, 19], 1.4, Math.max(6, (to - from) / 2.1), "x", P, 12);
    out.push(L(c.back, { tone: "lo" }), L(c.front, { tone: "mid" }));
    out.push(D([at([from, y, 19]), at([to, y, 19])], { size: 0.6, tone: "mid" }));
  }
  out.push(STATIC.reformerRailFront);
  const car = { x: pelvisX - 44, y: y0 + 3, w: 52, d: y1 - y0 - 6, r: 2 };
  out.push(`<path class="iso-halo" d="${k.haloOf(k.insetPlan(car, 3), 20, 0.1, P)}" style="filter:blur(3px)"/>`);
  out.push(S(slab(car, 19.6, 2.4, 3, 0.4), { tone: "mid" }));
  out.push(S(slab(k.insetPlan(car, 1.2), 22, CAR_TOP - 22, 4, 0.6), { tone: "mid", crease: "lo" }));
  out.push(L(k.planOutline(k.insetPlan(car, 3.6), CAR_TOP, P, 4), { tone: "faint" }));
  out.push(S(slab({ x: car.x + 2, y: yc - 7, w: 11, d: 14, r: 2 }, CAR_TOP, 2.2, 3, 0.4), { tone: "mid" }));
  const blocks = [];
  for (const y of [yc - 12.6, yc + 9.4]) blocks.push(S(slab({ x: pelvisX - 28.6, y, w: 3.2, d: 3.2, r: 0.8 }, CAR_TOP, 9, 2, 0.4), { tone: "mid" }));
  items.push({ depth: depth([pelvisX - 27, yc - 11, CAR_TOP + 4]) - 0.5, svg: blocks[0] });
  items.push({ depth: depth([pelvisX - 27, yc + 11, CAR_TOP + 4]) + 0.5, svg: blocks[1] });
  const foot = [];
  for (const y of [y0 + 3, y1 - 3]) foot.push(rodSvg([REF.x1 - 16, y, 20], [BAR.x, y, BAR.z], 1.5, P));
  foot.push(rodSvg([BAR.x, y0 + 1.5, BAR.z], [BAR.x, y1 - 1.5, BAR.z], 2.3, P));
  items.push({ depth: depth([BAR.x, y0 + 3, 35]) - 30, svg: foot[0] });
  items.push({ depth: depth([BAR.x + 1, yc, BAR.z]) + 30, svg: foot[2] + foot[1] });
  return out.join("") + paint(items) + STATIC.reformerRisersFront;
}

function barbellItems(bar, items) {
  const bx = bar[0];
  const piece = (x0, x1) => rodSvg([x0, bar[1], bar[2]], [x1, bar[1], bar[2]], 1.1, P);
  items.push({ depth: depth(bar) - 4, svg: piece(bx - 22, bx + 22) });
  for (const side of [-1, 1]) {
    const x0 = bx + side * 22;
    const x1 = bx + side * 56;
    items.push({ depth: depth([bx + side * 30, bar[1], bar[2]]), svg: piece(Math.min(x0, x1), Math.max(x0, x1)) });
    for (const [x, r, th] of [[bx + side * 40, 12.4, 3.2], [bx + side * 43.6, 10.2, 2.8]]) items.push({ depth: depth([x, bar[1], bar[2]]) + side * 0.1, svg: discSvg([x, bar[1], bar[2]], r, th, "x", P, { hub: 2.2 }) });
    items.push({ depth: depth([bx + side * 47, bar[1], bar[2]]) + side * 0.2, svg: discSvg([bx + side * 46.6, bar[1], bar[2]], 2.6, 2, "x", P) });
  }
  return items;
}

// The markup of each live layer at time t.
export const LIVE = ["salsa", "yoga", "weights", "pilates", "free"];
export function frameAt(time) {
  const state = stateAt(time);
  const person = personItems(state);
  const here = (name) => (state.layer === name ? person : []);
  return {
    state,
    layers: {
      salsa: paint(here("salsa")),
      yoga: paint(here("yoga")),
      weights: paint(barbellItems(state.bar, [...here("weights")])),
      pilates: pilatesProps(state, [...here("pilates")]),
      free: paint(here("free")),
    },
  };
}

// Paint order of all layers: static (string) or live (name).
export const ORDER = [
  ["base", STATIC.base],
  ["salsa"],
  ["yogaUnder", STATIC.yogaUnder],
  ["yoga"],
  ["yogaOver", STATIC.yogaOver],
  ["weightsUnder", STATIC.weightsUnder],
  ["weights"],
  ["weightsOver", STATIC.weightsOver],
  ["reformerUnder", STATIC.reformerUnder],
  ["pilates"],
  ["kiosk", STATIC.kiosk],
  ["free"],
];
