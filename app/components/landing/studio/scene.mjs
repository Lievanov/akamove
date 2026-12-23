// Six little sets that share one plinth: reception, a salsa room, a yoga
// room, a pilates room, a gym and a bouldering wall. One jointed mannequin goes through them;
// each jump lands in the next set, which spreads out from their feet.
// Static parts are built once; `frameAt(t)` draws the moving layers for
// time t (seconds).
import * as k from "./iso-kit.mjs";
import { FOOT, add, sub, mul, mix, norm, len, lerp, frameOf, skeleton, mannequinItems, paint, rodSvg, discSvg } from "./mannequin.mjs";

export const WIDTH = 680;
export const HEIGHT = 620;

const PLINTH_H = 14;
const FOOT_H = 6;
const WALL_T = 10;
const WALL_H = 116;
const ROOM_W = 236;
const ROOM_D = 176;

export const STEPS = ["checkin", "salsa", "yoga", "pilates", "weights", "climbing"]; // in the order they happen
// Each set is laid out around its own centre, then moved onto the same spot.
const CENTRE = { checkin: [2, 114], salsa: [-118, -78], yoga: [-118, 82], pilates: [122, 76], weights: [118, -78], climbing: [0, 0] };
const roomOf = (step) => {
  const [cx, cy] = CENTRE[step];
  const x = cx - ROOM_W / 2;
  const y = cy - ROOM_D / 2;
  // inX, inY: the inner faces of the left and back walls
  return { x, y, w: ROOM_W, d: ROOM_D, r: 8, inX: x + WALL_T, inY: y + WALL_T, endX: x + ROOM_W, endY: y + ROOM_D };
};
const ORIGIN = { x: -ROOM_W / 2, y: -ROOM_D / 2, w: ROOM_W, d: ROOM_D, r: 8 };

export const P = k.fitProjection(k.boxCorners(ORIGIN, -PLINTH_H - FOOT_H, WALL_H), WIDTH, HEIGHT, { pad: 22, azimuth: 45 });

const at = (p) => k.iso(p, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const CAM = k.cameraOf(P);
const depth = (p) => k.depthOf(p, P);
const byDepth = (points) => [...points].sort((a, b) => depth([a[0], a[1], 0]) - depth([b[0], b[1], 0]));
// How far each set's drawing moves on screen to sit on the shared spot.
export const SHIFT = Object.fromEntries(
  STEPS.map((step) => {
    const from = at([...CENTRE[step], 0]);
    const to = at([0, 0, 0]);
    return [step, [+(to[0] - from[0]).toFixed(2), +(to[1] - from[1]).toFixed(2)]];
  }),
);
const slab = (plan, z, h, steps = 3, bevel = 0) => k.slabOf(plan, z, h, P, steps, bevel);

// ---------- The room every set starts from ----------
export const HALO = `<path class="iso-halo" d="${k.haloOf(ORIGIN, -PLINTH_H - FOOT_H, PLINTH_H, P)}"/>`;

function room(R) {
  const out = [];
  for (const [x, y] of byDepth(k.corners(R, 26))) {
    out.push(S(k.cylinder(x, y, 9, -PLINTH_H - FOOT_H, 1.8, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 7, -PLINTH_H - FOOT_H + 1.8, FOOT_H - 1.8, P, 28), { tone: "mid" }));
  }
  // the plinth in two layers: a plywood core and a hardwood cap
  out.push(S(slab(k.insetPlan(R, 1.5), -PLINTH_H, PLINTH_H - 4, 8), { tone: "mid", crease: "none" }));
  out.push(S(slab(R, -4, 4, 8, 1.2), { tone: "mid" }));
  // floor boards, with staggered ends
  const lines = [];
  let row = 0;
  for (let y = R.inY; y < R.endY - 4; y += 14, row++) {
    if (row) lines.push(k.lineOnTop([R.inX, y], [R.endX - 1.2, y], 0, P));
    if (y < R.endY - 18) for (let x = R.inX + 40 + (row % 3) * 46; x < R.endX - 20; x += 138) lines.push(k.lineOnTop([x, y], [x, y + 14], 0, P));
  }
  out.push(L(lines.join(""), { tone: "faint" }));
  // back and left walls, the post that joins them, and skirting boards
  out.push(S(slab({ x: R.x, y: R.y, w: R.w, d: WALL_T, r: 0 }, 0, WALL_H, 1, 0.8), { tone: "mid" }));
  out.push(S(slab({ x: R.x, y: R.y, w: WALL_T, d: R.d, r: 0 }, 0, WALL_H, 1, 0.8), { tone: "mid" }));
  out.push(S(slab({ x: R.x, y: R.y, w: WALL_T, d: WALL_T, r: 0 }, 0, WALL_H + 1.2, 1), { tone: "mid" }));
  out.push(S(slab({ x: R.inX, y: R.inY, w: R.endX - R.inX, d: 1.6, r: 0 }, 0, 6, 1), { tone: "mid", crease: "lo" }));
  out.push(S(slab({ x: R.inX, y: R.inY, w: 1.6, d: R.endY - R.inY, r: 0 }, 0, 6, 1), { tone: "mid", crease: "lo" }));
  return out.join("");
}

// Rectangles on the inner faces of the back wall (x0..x1) and left wall (y0..y1).
const onBack = (R, x0, x1, z0, z1, off = 0.2) => k.pathOf([at([x0, R.inY + off, z0]), at([x1, R.inY + off, z0]), at([x1, R.inY + off, z1]), at([x0, R.inY + off, z1])], true);

// Glass over a frame on the back wall, with slanted sheen lines.
function mirror(R, x0, x1, z0, z1) {
  const out = [S(slab({ x: x0, y: R.inY, w: x1 - x0, d: 2.2, r: 0 }, z0, z1 - z0, 1), { tone: "mid" })];
  const glass = onBack(R, x0 + 3, x1 - 3, z0 + 3, z1 - 3, 2.3);
  out.push(`<path class="rp-glass" d="${glass}"/>`);
  const y = R.inY + 2.3;
  const slant = (z1 - z0) * 0.4;
  const sheen = [];
  for (const [f, w] of [[0.1, 22], [0.26, 7], [0.54, 26], [0.73, 8]]) {
    const x = x0 + (x1 - x0) * f;
    const top = Math.min(x + slant, x1 - 3 - w);
    sheen.push(k.pathOf([at([x, y, z0 + 3]), at([x + w, y, z0 + 3]), at([top + w, y, z1 - 3]), at([top, y, z1 - 3])], true));
  }
  out.push(`<path class="rp-sheen" d="${sheen.join("")}"/>`, L(glass, { tone: "lo" }));
  return out.join("");
}

// A window on the back wall; `hills` puts the volcano line of El Salvador in it.
function windowOn(R, x0, x1, z0, z1, { panes = 3, hills = false } = {}) {
  const y = R.inY + 0.2;
  const out = [S(slab({ x: x0 - 3, y: R.inY, w: x1 - x0 + 6, d: 4, r: 0 }, z0 - 3, 3, 1), { tone: "mid" })];
  out.push(`<path class="rp-window" d="${onBack(R, x0, x1, z0, z1)}"/>`);
  if (hills) {
    const w = x1 - x0;
    const line = [];
    const z = (x) => z0 + 8 + 20 * Math.exp(-(((x - x0 - w * 0.36) / (w * 0.15)) ** 2)) + 9 * Math.exp(-(((x - x0 - w * 0.78) / (w * 0.17)) ** 2));
    for (let i = 0; i <= 40; i++) line.push(at([x0 + (w * i) / 40, y, z(x0 + (w * i) / 40)]));
    out.push(`<path class="rp-hill" d="${k.pathOf([at([x0, y, z0]), ...line, at([x1, y, z0])], true)}"/>`);
  }
  const bars = [];
  for (let i = 1; i < panes; i++) bars.push(k.segment([x0 + ((x1 - x0) * i) / panes, y, z0], [x0 + ((x1 - x0) * i) / panes, y, z1], P));
  bars.push(k.segment([x0, y, z0 + (z1 - z0) * 0.68], [x1, y, z0 + (z1 - z0) * 0.68], P));
  out.push(L(bars.join("") + onBack(R, x0, x1, z0, z1), { tone: "mid" }));
  return out.join("");
}

function plant(x, y, size = 1) {
  const out = [S(k.cylinder(x, y, 7 * size, 0, 12 * size, P, 28, 0.6), { tone: "mid" })];
  out.push(L(k.sideArc(x, y, 7 * size, 9 * size, P, 20), { tone: "faint" }));
  for (const [dx, dy, h, r] of [[0, 0, 28, 5], [-4, 3, 22, 4], [4, -2, 25, 4.4]].map((leaf) => leaf.map((v) => v * size))) {
    const z = 12 * size + h;
    out.push(rodSvg([x + dx * 0.3, y + dy * 0.3, 12 * size], [x + dx, y + dy, z], 0.6, P));
    out.push(rodSvg([x + dx, y + dy, z - r * 1.2], [x + dx * 1.8, y + dy * 1.8, z + r * 0.6], r, P, { r1: r * 0.3, cls: "pr lf" }));
  }
  return out.join("");
}

// ---------- Reception: the check-in kiosk ----------
const DESK = roomOf("checkin");
function reception() {
  const R = DESK;
  const out = [];
  // cubbies on the left wall, some with a rolled mat
  const shelf = { x: R.inX, y: R.inY + 34, w: 15, d: 84 };
  out.push(S(slab({ ...shelf, r: 0.5 }, 0, 3, 1), { tone: "mid" }));
  for (const [z, mats] of [[3, [0, 1, 3]], [27, [1, 2]], [51, [0, 2, 3]]]) {
    for (let i = 0; i <= 4; i++) out.push(S(slab({ x: shelf.x, y: shelf.y + i * 20.4, w: shelf.w, d: 2.4, r: 0.2 }, z, 21, 1), { tone: "mid" }));
    for (const i of mats) out.push(rodSvg([shelf.x + 2, shelf.y + 12.2 + i * 20.4, z + 6], [shelf.x + 15, shelf.y + 12.2 + i * 20.4, z + 6], 5.6, P), discSvg([shelf.x + 16, shelf.y + 12.2 + i * 20.4, z + 6], 5.6, 0.4, "x", P, { hub: 1.6 }));
    out.push(S(slab({ ...shelf, r: 0.5 }, z + 21, 3, 1), { tone: "mid" }));
  }
  // a waiting bench along the back wall
  const bench = { x: R.inX + 62, y: R.inY + 8, w: 104, d: 20, r: 2 };
  for (const x of [bench.x + 6, bench.x + bench.w - 12]) out.push(S(slab({ x, y: bench.y + 3, w: 6, d: 14, r: 0.8 }, 0, 17, 2), { tone: "mid" }));
  out.push(S(slab(bench, 17, 5, 3, 0.8), { tone: "mid" }), L(k.planOutline(k.insetPlan(bench, 2.5), 22, P, 3), { tone: "faint" }));
  out.push(plant(R.endX - 24, R.inY + 20, 1.5));
  // the doormat in front of the kiosk
  const mat = { x: -30, y: 112, w: 88, d: 52, r: 3 };
  out.push(S(slab(mat, 0, 0.6, 3), { tone: "lo", crease: "none" }), L(k.planOutline(k.insetPlan(mat, 3), 0.6, P, 3), { tone: "faint" }));
  return out.join("");
}

// A little QR: three finder squares and a fixed scatter of cells.
const QR_CELLS = 15;
function qrCell(i, j) {
  for (const [a, b] of [[0, 0], [QR_CELLS - 5, 0], [0, QR_CELLS - 5]]) {
    const u = i - a;
    const v = j - b;
    if (u >= 0 && u < 5 && v >= 0 && v < 5) return u === 0 || u === 4 || v === 0 || v === 4 || (u === 2 && v === 2);
    if (u >= -1 && u <= 5 && v >= -1 && v <= 5) return false;
  }
  return (i * 7 + j * 13 + i * j * 5) % 11 < 5;
}
function kiosk() {
  const out = [];
  const base = { x: -31, y: 126, w: 32, d: 19, r: 2.4 };
  out.push(`<path class="iso-halo" d="${k.haloOf(base, 0, 2, P)}" style="filter:blur(4px)"/>`);
  out.push(S(slab(base, 0, 2.4, 3, 0.5), { tone: "lo" }));
  out.push(S(slab({ x: -19, y: 131, w: 8, d: 7, r: 1 }, 2.4, 36, 2, 0.4), { tone: "mid" }));
  const head = { x: -34, y: 130, w: 38, d: 9, r: 1.6 };
  out.push(S(slab(head, 38, 52, 2, 0.6), { tone: "mid" }));
  // the screen on the front (+y) face: a QR code (a check mark
  // once it is read), the name under it and a status light
  const y = head.y + head.d + 0.1;
  const face = (x0, x1, z0, z1) => k.pathOf([at([x0, y, z0]), at([x1, y, z0]), at([x1, y, z1]), at([x0, y, z1])], true);
  out.push(`<path class="rp-screen" d="${face(-32, 2, 40, 88)}"/>`);
  const cell = 1.96;
  const qr = [];
  for (let i = 0; i < QR_CELLS; i++) {
    for (let j = 0; j < QR_CELLS; j++) if (qrCell(i, j)) qr.push(face(-29.7 + i * cell, -29.7 + (i + 1) * cell, 85.4 - (j + 1) * cell, 85.4 - j * cell));
  }
  out.push(`<path class="rp-qr" d="${qr.join("")}"/>`);
  out.push(`<path class="rp-ok" d="${k.pathOf([at([-26, y, 71]), at([-18.5, y, 62.5]), at([-5, y, 80])])}"/>`);
  out.push(k.faceTextSvg(k.sideMatrix([-15, y], 49.5, P, "left"), "RITMOPASS", { size: 4.8, tone: "hi", anchor: "middle" }));
  const [lx, ly] = at([-15, y, 44]);
  out.push(`<circle class="rp-led" cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="2.6"/>`);
  return out.join("");
}

// ---------- Salsa ----------
const DANCE = roomOf("salsa");
function salsaRoom() {
  const R = DANCE;
  const out = [];
  // a sprung floor with a pool of light on it
  const floor = { x: -206, y: -138, w: 176, d: 128, r: 2 };
  out.push(S(slab(floor, 0, 0.8, 2), { tone: "lo", crease: "none" }), L(k.planOutline(k.insetPlan(floor, 4), 0.8, P, 2), { tone: "faint" }));
  const [cx, cy] = at([-118, -76, 0.8]);
  out.push(`<ellipse class="rp-pool" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${(62 * CAM.k).toFixed(1)}" ry="${(62 * CAM.k * CAM.sinE).toFixed(1)}"/>`);
  out.push(mirror(R, -196, -14, 12, 100));
  // ballet barre on three brackets in front of the mirror
  const y = R.inY + 9;
  for (const x of [-188, -105, -22]) {
    out.push(S(slab({ x: x - 1.6, y: R.inY + 2.2, w: 3.2, d: 7.4, r: 0.6 }, 56.2, 2.6, 2), { tone: "mid" }));
    out.push(S(slab({ x: x - 3, y: R.inY + 2.2, w: 6, d: 1.2, r: 0.3 }, 52, 10, 2), { tone: "mid" }));
  }
  out.push(rodSvg([-194, y, 60], [-16, y, 60], 1.8, P));
  // a speaker in the corner and one along the wall
  for (const spk of [{ x: R.inX + 2, y: R.inY + 2 }, { x: R.inX + 2, y: -26 }]) {
    out.push(S(slab({ ...spk, w: 20, d: 18, r: 1.2 }, 0, 46, 2, 0.5), { tone: "mid" }));
    for (const [z, rad] of [[33, 5.2], [14, 7]]) {
      out.push(L(k.sideRing([spk.x + 10, spk.y + 18, z], rad, "y", P, 28), { tone: "mid" }));
      out.push(L(k.sideRing([spk.x + 10, spk.y + 18, z], rad * 0.45, "y", P, 20), { tone: "lo" }));
    }
  }
  // a string of bulbs along the left wall
  const wire = [];
  const bulbs = [];
  for (let i = 0; i <= 24; i++) {
    const p = [R.inX + 1, R.inY + 6 + i * 6.4, 98 - 9 * Math.abs(Math.sin((i / 8) * Math.PI))];
    wire.push(at(p));
    if (i % 4 === 2) bulbs.push(at([p[0], p[1], p[2] - 3]));
  }
  out.push(L(k.pathOf(wire), { tone: "mid" }));
  out.push(bulbs.map(([x, by]) => `<circle class="rp-bulb" cx="${x.toFixed(1)}" cy="${by.toFixed(1)}" r="3.4"/>`).join(""));
  return out.join("");
}

// ---------- Yoga ----------
const YOGA_ROOM = roomOf("yoga");
function yogaUnder() {
  const out = [windowOn(YOGA_ROOM, -196, -34, 34, 104, { panes: 3, hills: true })];
  // wall bars (espaldera) on the left wall, behind the mats
  const { inX } = YOGA_ROOM;
  const wb = { y0: 34, y1: 122, z1: 100 };
  for (const y of [wb.y0, wb.y1]) out.push(S(slab({ x: inX, y: y - 2, w: 6, d: 4, r: 0.6 }, 0, wb.z1, 2, 0.4), { tone: "mid" }));
  for (let z = 10; z < wb.z1 - 2; z += 9.4) out.push(rodSvg([inX + 3, wb.y0 + 2, z], [inX + 3, wb.y1 - 2, z], 1.15, P));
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
  out.push(plant(-208, 146));
  return out.join("");
}

// ---------- Weights ----------
const GYM = roomOf("weights");
function weightsUnder() {
  const out = [mirror(GYM, 46, 226, 44, 104)];
  // rubber tiles
  const tiles = { x: 26, y: -140, w: 196, d: 134, r: 1.5 };
  out.push(S(slab(tiles, 0, 1.4, 2), { tone: "lo", crease: "none" }));
  const grid = [];
  for (let x = tiles.x + 39.2; x < tiles.x + tiles.w - 1; x += 39.2) grid.push(k.lineOnTop([x, tiles.y], [x, tiles.y + tiles.d], 1.4, P));
  for (let y = tiles.y + 33.5; y < tiles.y + tiles.d - 1; y += 33.5) grid.push(k.lineOnTop([tiles.x, y], [tiles.x + tiles.w, y], 1.4, P));
  out.push(L(grid.join(""), { tone: "faint" }));
  // spare plates on pegs along the left wall
  for (const [y, z, rad] of [[-122, 74, 13], [-90, 74, 13], [-58, 74, 11], [-122, 40, 11], [-90, 40, 9], [-58, 40, 9]]) out.push(discSvg([GYM.inX + 3, y, z], rad, 4, "x", P, { hub: 2.2 }));
  // dumbbell rack against the back wall
  const rack = { x: 70, y: GYM.inY + 1.6, w: 140, d: 20, r: 1 };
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

// ---------- Pilates ----------
const PILATES_ROOM = roomOf("pilates");
function pilatesRoom() {
  const R = PILATES_ROOM;
  const out = [];
  for (const x of [38, 104, 170]) out.push(windowOn(R, x, x + 48, 22, 102, { panes: 2 }));
  // a long shelf on the left wall with small balls
  out.push(S(slab({ x: R.inX, y: R.inY + 30, w: 14, d: 96, r: 0.6 }, 56, 3, 1), { tone: "mid" }));
  for (const [y, rad] of [[44, 6], [62, 7.5], [82, 6], [104, 7.5]]) out.push(rodSvg([R.inX + 7, R.inY + y, 59 + rad], [R.inX + 7, R.inY + y + 0.01, 59 + rad], rad, P));
  return out.join("");
}
// an exercise ball in the front corner
const pilatesFront = () => rodSvg([48, 134, 17], [48, 134.01, 17], 17, P);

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

// ---------- Bouldering ----------
const CRAG = roomOf("climbing");
const PANEL_Y = CRAG.inY + 5; // the climbing face
const MAT_H = 8;
// Holds on the route, [across, up], in the order they come up.
const HOLD = {
  footL: [-10, 14], footR: [-46, 18], startL: [-14, 86], startR: [-38, 79],
  highR: [-30, 103], footL2: [4, 34], footR2: [-32, 36], highL: [8, 103],
  footR3: [-12, 50], footL3: [21, 58],
};
// A hold: a rounded lump standing out from the face.
const hold = ([x, z], r, cls) => rodSvg([x, PANEL_Y, z], [x, PANEL_Y + 4.5, z], r, P, { r1: r * 0.72, cls: `pr ${cls}` });
// A plywood volume: a three-sided pyramid on the face.
function volume(points, [ax, az], out = 13) {
  const base = points.map(([x, z]) => at([x, PANEL_Y, z]));
  const tip = at([ax, PANEL_Y + out, az]);
  return base.map((p, i) => `<path class="rp-ply rp-ply-${i + 1}" d="${k.pathOf([p, base[(i + 1) % 3], tip], true)}"/>`).join("");
}
function climbingRoom() {
  const R = CRAG;
  const out = [];
  // plywood over both walls, with its seams and bolt holes
  out.push(S(slab({ x: R.inX, y: R.inY, w: R.endX - R.inX, d: 5, r: 0 }, 0, WALL_H, 1), { tone: "mid" }));
  out.push(S(slab({ x: R.inX, y: R.inY, w: 5, d: R.endY - R.inY, r: 0 }, 0, WALL_H, 1), { tone: "mid" }));
  const seams = [];
  const bolts = [];
  const y = PANEL_Y + 0.1;
  const x = R.inX + 5.1;
  for (const f of [1, 2, 3]) {
    seams.push(k.segment([R.inX + 5 + f * 55, y, 0], [R.inX + 5 + f * 55, y, WALL_H], P));
    if (f < 3) seams.push(k.segment([x, R.inY + 5 + f * 54, 0], [x, R.inY + 5 + f * 54, WALL_H], P));
  }
  seams.push(k.segment([R.inX + 5, y, 60], [R.endX, y, 60], P), k.segment([x, R.inY + 5, 60], [x, R.endY, 60], P));
  for (let z = 14; z < WALL_H; z += 16) {
    for (let i = 0; i < 12; i++) bolts.push(at([R.inX + 16 + i * 18, y, z]));
    for (let i = 0; i < 8; i++) bolts.push(at([x, R.inY + 18 + i * 18, z]));
  }
  out.push(L(seams.join(""), { tone: "lo" }), D(bolts, { size: 0.5, tone: "mid" }));
  out.push(volume([[-92, 34], [-58, 52], [-86, 84]], [-80, 58]), volume([[48, 58], [92, 46], [82, 96]], [74, 68], 15));
  // other routes, then the one they climb
  for (const [px, pz, r] of [[-96, 98, 4], [-66, 100, 5], [-72, 24, 3.6], [-52, 70, 4], [34, 70, 4.4], [40, 28, 5], [62, 24, 3.6], [96, 28, 4.4], [104, 84, 4], [56, 106, 4.6], [30, 52, 3.2]]) out.push(hold([px, pz], r, "rp-hold"));
  for (const point of Object.values(HOLD)) out.push(hold(point, 4.6, "rp-hold-on"));
  // holds on the left wall
  for (const [py, pz, r] of [[-44, 88, 5], [-22, 70, 4], [-30, 40, 4.6], [4, 96, 4], [12, 54, 5], [34, 78, 4.4], [50, 36, 4], [64, 92, 4.6], [-52, 22, 4]]) out.push(rodSvg([R.inX + 5, py, pz], [R.inX + 9.5, py, pz], r, P, { r1: r * 0.72, cls: "pr rp-hold" }));
  // the crash mats
  for (const mx of [R.inX + 6, R.inX + 80, R.inX + 154]) {
    const mat = { x: mx, y: PANEL_Y + 1, w: 73, d: 74, r: 2.5 };
    out.push(S(slab(mat, 0, MAT_H, 3, 1), { tone: "mid" }), L(k.planOutline(k.insetPlan(mat, 5), MAT_H, P, 3), { tone: "faint" }));
  }
  return out.join("");
}
// a chalk bucket and a bench at the front
function climbingFront() {
  const out = [S(k.cylinder(-74, 52, 9, 0, 13, P, 28, 0.6), { tone: "mid" })];
  const [cx, cy] = at([-74, 52, 13]);
  out.push(`<ellipse class="rp-chalk" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${(6.6 * CAM.k).toFixed(1)}" ry="${(6.6 * CAM.k * CAM.sinE).toFixed(1)}"/>`);
  const bench = { x: 14, y: 50, w: 72, d: 18, r: 2 };
  for (const bx of [20, 74]) out.push(S(slab({ x: bx, y: 53, w: 6, d: 12, r: 0.8 }, 0, 14, 2), { tone: "mid" }));
  out.push(S(slab(bench, 14, 4, 3, 0.8), { tone: "mid" }));
  return out.join("");
}

// Contact shadow: one soft gradient, stretched under each foot and the body.
const SHADOW_DEFS = '<defs><radialGradient id="rp-shadow"><stop offset="0" stop-color="#04140F" stop-opacity=".8"/><stop offset=".45" stop-color="#04140F" stop-opacity=".45"/><stop offset="1" stop-color="#04140F" stop-opacity="0"/></radialGradient></defs>';

// What each set shows behind and in front of the person.
export const SETS = {
  checkin: { under: SHADOW_DEFS + room(DESK) + reception() + kiosk(), over: "" },
  salsa: { under: room(DANCE) + salsaRoom(), over: "" },
  yoga: { under: room(YOGA_ROOM) + yogaUnder(), over: yogaOver() },
  pilates: { under: room(PILATES_ROOM) + pilatesRoom() + reformerUnder(), over: pilatesFront() },
  weights: { under: room(GYM) + weightsUnder(), over: weightsOver() },
  climbing: { under: room(CRAG) + climbingRoom(), over: climbingFront() },
};
const RAIL_FRONT = reformerRailFront();
const RISERS_FRONT = reformerRisersFront();

// ---------- Motion ----------
// One person, all day: they scan their pass at the kiosk, then
// take each class in turn (salsa, yoga, pilates, weights), and start over.
const TAU = Math.PI * 2;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
// Minimum-jerk ease: starts and stops without a visible kick.
const ease = (t) => t * t * t * (10 - 15 * t + 6 * t * t);
const ramp = (t, a, b) => ease(clamp01((t - a) / (b - a)));
// 0 → 1 → 0: up over [a, b], down over [c, d]
const swell = (t, a, b, c, d) => ramp(t, a, b) - ramp(t, c, d);
// Height of a step at progress s: up early, so the foot clears before it travels.
const hop = (s) => Math.sin(s ** 0.6 * Math.PI);
const yawVec = (yaw) => [Math.cos(yaw), Math.sin(yaw), 0];
const leftOf = (F) => [-F[1], F[0], 0];
const Z = [0, 0, 1];
const BUILD = "a";
const STAND_Z = 49.9;
const ANKLE_Z = 2.6;
const UP_Y = Math.PI / 2; // facing +y, toward the viewer's left
// Height of the surface the person stands on, per station.
const FLOOR = { checkin: 0, salsa: 0.8, yoga: 0.9, pilates: 0, weights: 1.4, climbing: MAT_H };

// Fill a pose's optional fields so any two poses can be blended.
function full(p) {
  const chestUp = p.chestUp ?? p.up ?? Z;
  return {
    pelvis: p.pelvis,
    up: p.up ?? Z,
    forward: p.forward,
    chestUp,
    headUp: p.headUp ?? chestUp,
    hipTurn: p.hipTurn ?? 0,
    hipTilt: p.hipTilt ?? 0,
    chestTurn: p.chestTurn ?? 0,
    chestTilt: p.chestTilt ?? 0,
    breath: p.breath ?? 0,
    feet: p.feet,
    hands: p.hands,
    toes: p.toes ?? { l: p.forward, r: p.forward },
    elbowPole: p.elbowPole ?? { l: mul(p.forward, -1), r: mul(p.forward, -1) },
    kneePole: p.kneePole ?? { l: p.forward, r: p.forward },
  };
}

// From direction a to b at an even pace, however far apart they are.
function swing(a, b, s) {
  const angle = Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
  if (angle < 1e-3) return norm(mix(a, b, s));
  return norm(add(mul(a, Math.sin((1 - s) * angle)), mul(b, Math.sin(s * angle))));
}

// Blend two poses at progress u (0..1, not eased). The parts overlap instead
// of moving as one: hips lead, then chest, hands and head; feet that travel
// step one after the other (`first` goes first) and lift off the floor.
// With first = "air" (a jump) both feet travel together, free of the floor;
// with "climb" hands and feet hold their marks and swing out to the next one,
// and "mount" is the step up from the mat, before the hands have a hold.
function mixPose(a0, b0, u, first = "l") {
  const a = full(a0);
  const b = full(b0);
  const hips = ramp(u, 0, 0.86);
  const chest = ramp(u, 0.05, 0.93);
  const arms = ramp(u, 0.06, 1);
  const neck = ramp(u, 0.12, 1);
  const n = (x, y, s) => norm(mix(x, y, s));
  const out = {
    pelvis: mix(a.pelvis, b.pelvis, hips),
    up: n(a.up, b.up, hips),
    forward: n(a.forward, b.forward, hips),
    hipTurn: lerp(a.hipTurn, b.hipTurn, hips),
    hipTilt: lerp(a.hipTilt, b.hipTilt, hips),
    chestUp: n(a.chestUp, b.chestUp, chest),
    chestTurn: lerp(a.chestTurn, b.chestTurn, chest),
    chestTilt: lerp(a.chestTilt, b.chestTilt, chest),
    headUp: n(a.headUp, b.headUp, neck),
    breath: lerp(a.breath, b.breath, chest),
    feet: {},
    toes: {},
    kneePole: {},
    hands: {},
    elbowPole: {},
  };
  const fa = frameOf(BUILD, a);
  const fb = frameOf(BUILD, b);
  for (const side of ["l", "r"]) {
    const move = sub(b.feet[side], a.feet[side]);
    const travel = Math.hypot(move[0], move[1]);
    const steps = travel > 1 && !["air", "climb", "mount"].includes(first);
    const s = !steps ? ramp(u, 0.05, 0.95) : side === first ? ramp(u, 0, 0.52) : ramp(u, 0.42, 0.94);
    const lift = first === "mount" && travel > 1 ? 5 * hop(s) : steps && Math.abs(move[2]) < 8 ? Math.min(5, 1.5 + travel * 0.2) * hop(s) : 0;
    out.feet[side] = add(mix(a.feet[side], b.feet[side], s), [0, 0, lift]);
    out.toes[side] = n(a.toes[side], b.toes[side], s);
    out.kneePole[side] = n(a.kneePole[side], b.kneePole[side], s);
  }
  // the hips settle before the arms are placed, so the hands stay in reach
  if (first !== "air") out.pelvis = grounded(out).pelvis;
  const fo = frameOf(BUILD, out);
  for (const side of ["l", "r"]) {
    // hands swing around the shoulder, so they travel on arcs, not through the body
    const key = side === "l" ? "sL" : "sR";
    const va = sub(a.hands[side], fa[key]);
    const vb = sub(b.hands[side], fb[key]);
    out.hands[side] = add(fo[key], mul(swing(norm(va), norm(vb), arms), lerp(len(va), len(vb), arms)));
    out.elbowPole[side] = n(a.elbowPole[side], b.elbowPole[side], arms);
    if (first === "climb") {
      const reach = (p, q, s) => (len(sub(q, p)) < 1 ? q : add(mix(p, q, s), [0, 6 * Math.sin(s * Math.PI), 0]));
      out.hands[side] = reach(a.hands[side], b.hands[side], ramp(u, 0.1, 1));
    }
    if (first === "air") {
      // off the floor, legs swing around the hip in the same way
      const hip = side === "l" ? "hL" : "hR";
      const s = ramp(u, 0, 0.95);
      const la = sub(a.feet[side], fa[hip]);
      const lb = sub(b.feet[side], fb[hip]);
      out.feet[side] = add(fo[hip], mul(swing(norm(la), norm(lb), s), lerp(len(la), len(lb), s)));
    }
  }
  return out;
}

// Play a list of [pose, hold, move, first foot]: hold each pose, then move to the next.
const lengthOf = (keys) => keys.reduce((sum, [, hold, move = 0]) => sum + hold + move, 0);
function play(keys, t) {
  let u = Math.max(0, t);
  for (let i = 0; i < keys.length - 1; i++) {
    const [pose, hold, move, first] = keys[i];
    if (u < hold) return full(pose);
    u -= hold;
    if (u < move) return mixPose(pose, keys[i + 1][0], u / move, first);
    u -= move;
  }
  return full(keys[keys.length - 1][0]);
}

// Lower the hips just enough for both feet to stay on their marks.
const REACH = 45.7;
function grounded(pose) {
  const { hL, hR } = frameOf(BUILD, pose);
  let drop = 0;
  for (const [hip, foot] of [[hL, pose.feet.l], [hR, pose.feet.r]]) {
    const flat = Math.min(REACH - 1, Math.hypot(hip[0] - foot[0], hip[1] - foot[1]));
    const over = hip[2] - foot[2] - Math.sqrt(REACH * REACH - flat * flat);
    const soft = 1.6;
    drop = Math.max(drop, over > soft ? over : over < -soft ? 0 : (over + soft) ** 2 / (4 * soft));
  }
  return drop ? { ...pose, pelvis: sub(pose.pelvis, [0, 0, drop]) } : pose;
}

// A foot from the ball it rests on: heel raised by `pitch`, turned to `yaw`.
function footOn(ball, yaw, pitch = 0) {
  const dir = add(mul(yawVec(yaw), Math.cos(pitch)), [0, 0, -Math.sin(pitch)]);
  return { ankle: sub(ball, mul(dir, FOOT)), toe: dir };
}

const HOME_SIDE = 5.4;
const HOME_BALL = 3.8; // the ball of the foot is ahead of the hips
function standing(at, yaw, floor = 0) {
  const F = yawVec(yaw);
  const Lv = leftOf(F);
  const place = (fw, sd, up) => add([at[0], at[1], floor + up], add(mul(F, fw), mul(Lv, sd)));
  const l = footOn(place(HOME_BALL, HOME_SIDE, ANKLE_Z), yaw);
  const r = footOn(place(HOME_BALL, -HOME_SIDE, ANKLE_Z), yaw);
  return {
    pelvis: place(0, 0, STAND_Z),
    forward: F,
    feet: { l: l.ankle, r: r.ankle },
    toes: { l: l.toe, r: r.toe },
    hands: { l: place(3, 12.5, 46.5), r: place(3, -12.5, 46.5) },
    elbowPole: { l: add(mul(F, -1), mul(Lv, 0.4)), r: add(mul(F, -1), mul(Lv, -0.4)) },
  };
}

// ----- Salsa, on 1, solo: two bars of 8 counts. A forward and back basic,
// then a side step and a right turn; the timeline plays from the back basic on. Feet land on the count and stay put
// until their next step; the hips ride over whichever leg has the weight.
const COUNT = 0.5;
const SALSA = [-118, -80];
const SALSA_YAW = 1.08;
const SALSA_COUNTS = 16;
// From the rest between the two basics (both feet home) to the last one.
const SALSA_FROM = 2.6;
const SALSA_DUR = COUNT * (SALSA_COUNTS - 1 - SALSA_FROM);
const TRAVEL = 0.62; // counts a foot spends in the air
const spun = (fw, sd, turn) => [fw * Math.cos(turn) - sd * Math.sin(turn), fw * Math.sin(turn) + sd * Math.cos(turn)];
// [count it lands, forward, left], from the spot's centre
const SALSA_FEET = {
  l: [
    [0, HOME_BALL + 14, 4.4],
    [2, HOME_BALL, HOME_SIDE],
    [5, HOME_BALL, HOME_SIDE],
    [8, HOME_BALL + 1, HOME_SIDE + 14],
    [10, HOME_BALL, HOME_SIDE],
    [13, ...spun(HOME_BALL, HOME_SIDE, -3.8)],
    [14.9, HOME_BALL, HOME_SIDE],
  ],
  r: [
    [1, HOME_BALL, -HOME_SIDE],
    [4, HOME_BALL - 14, -4.4],
    [6, HOME_BALL, -HOME_SIDE],
    [9, HOME_BALL, -HOME_SIDE],
    [12, ...spun(HOME_BALL, -HOME_SIDE, -1.1)],
    [14, HOME_BALL, -HOME_SIDE],
  ],
};
// Which leg has the weight from each count: 1 left, -1 right.
const SALSA_WEIGHT = [[0, 1], [1, -1], [2, 1], [4, -1], [5, 1], [6, -1], [8, 1], [9, -1], [10, 1], [12, -1], [13, 1], [14, -1]];
function salsaFoot(side, c) {
  const list = SALSA_FEET[side];
  let i = list.length - 1;
  while (i >= 0 && list[i][0] > c) i--;
  const from = list[(i + list.length) % list.length];
  const to = list[(i + 1) % list.length];
  const lands = to[0] + (i + 1 >= list.length ? SALSA_COUNTS : 0);
  const s = ramp(c, lands - TRAVEL, lands);
  return { fw: lerp(from[1], to[1], s), sd: lerp(from[2], to[2], s), lift: 3.4 * hop(s) };
}
function salsaWeight(c) {
  const at = ((c % SALSA_COUNTS) + SALSA_COUNTS) % SALSA_COUNTS;
  let w = SALSA_WEIGHT[SALSA_WEIGHT.length - 1][1];
  for (const [land, value] of SALSA_WEIGHT) w = lerp(w, value, ramp(at, land - 0.45, land + 0.4));
  return at > SALSA_COUNTS - 0.45 ? lerp(w, SALSA_WEIGHT[0][1], ramp(at, SALSA_COUNTS - 0.45, SALSA_COUNTS + 0.4)) : at < 0.4 ? lerp(-1, 1, ramp(at, -0.45, 0.4)) : w;
}
function salsaPose(t) {
  const c = SALSA_FROM + t / COUNT;
  const floor = FLOOR.salsa;
  const turn = -TAU * ramp(c, 11.3, 14.4);
  const yaw = SALSA_YAW + turn;
  const F = yawVec(yaw);
  const Lv = leftOf(F);
  const F0 = yawVec(SALSA_YAW);
  const L0 = leftOf(F0);
  const w = salsaWeight(c);
  const settle = salsaWeight(c - 0.3); // the hip drops in just after the step
  const l = salsaFoot("l", c);
  const r = salsaFoot("r", c);
  const ball = (foot) => add([SALSA[0], SALSA[1], floor + ANKLE_Z + foot.lift], add(mul(F0, foot.fw), mul(L0, foot.sd)));
  // the leg without the weight rests on its ball, heel up, knee bent
  const heel = (side) => 0.62 * (0.5 - 0.5 * side * w);
  const lf = footOn(ball(l), yaw, heel(1));
  const rf = footOn(ball(r), yaw, heel(-1));
  const over = mix(ball(r), ball(l), 0.5 + 0.24 * w);
  const pelvis = add([over[0], over[1], floor + STAND_Z - 3 + 0.7 * Math.abs(settle)], add(mul(F, -HOME_BALL), mul(Lv, 2.4 * settle)));
  const place = (fw, sd, up) => add(pelvis, add(add(mul(F, fw), mul(Lv, sd)), [0, 0, up]));
  // arms: bent and swinging against the feet; the left one opens with the
  // side step; both come in for the turn
  const open = swell(c, 7.2, 8.3, 9.2, 10.6);
  const tuck = swell(c, 10.8, 11.9, 13.8, 15);
  const swing = settle * (1 - tuck);
  let hl = mix([12 - 5.5 * swing, 11, 13 - 4 * swing], [5, 36, 27], open);
  let hr = mix([12 + 5.5 * swing, -11, 13 + 4 * swing], [11, -5, 17], open);
  hl = mix(hl, [10.5, 2.5, 18], tuck);
  hr = mix(hr, [10.5, -2.5, 16], tuck);
  return {
    pelvis,
    forward: F,
    chestUp: norm(add(Z, add(mul(F, 0.05), mul(Lv, -0.07 * settle)))),
    headUp: norm(add(Z, mul(Lv, 0.03 * settle))),
    hipTilt: 0.3 * settle,
    hipTurn: -0.28 * settle,
    chestTilt: -0.13 * settle,
    chestTurn: 0.24 * settle,
    feet: { l: lf.ankle, r: rf.ankle },
    toes: { l: lf.toe, r: rf.toe },
    kneePole: { l: add(F, mul(Lv, -0.12)), r: add(F, mul(Lv, 0.12)) },
    hands: { l: place(...hl), r: place(...hr) },
    elbowPole: { l: add(add(mul(F, -0.7), mul(Lv, 0.5)), [0, 0, -0.8]), r: add(add(mul(F, -0.7), mul(Lv, -0.5)), [0, 0, -0.8]) },
  };
}


// ----- Yoga: mountain → arms up → warrior II.
const YOGA_C = [-124, 72];
function yogaKey(name) {
  const [cx, cy] = YOGA_C;
  const f = FLOOR.yoga;
  const foot = f + ANKLE_Z;
  const base = {
    forward: [0, 1, 0],
    up: Z,
    toes: { l: [-0.2, 1, 0], r: [0.2, 1, 0] },
    kneePole: { l: [-0.15, 1, 0], r: [0.15, 1, 0] },
    elbowPole: { l: [-1, -0.2, -0.5], r: [1, -0.2, -0.5] },
  };
  const feet = { l: [cx - 5.4, cy - 2.7, foot], r: [cx + 5.4, cy - 2.7, foot] };
  const pelvis = [cx, cy, f + STAND_Z];
  if (name === "mountain") return { ...base, pelvis, feet, hands: { l: [cx - 1.4, cy + 10.5, f + 66], r: [cx + 1.4, cy + 10.5, f + 66] } };
  if (name === "up")
    return {
      ...base,
      pelvis,
      feet,
      chestUp: norm([0, -0.05, 1]),
      hands: { l: [cx - 13, cy - 1, f + 100.5], r: [cx + 13, cy - 1, f + 100.5] },
      elbowPole: { l: [-0.7, -0.7, -0.1], r: [0.7, -0.7, -0.1] },
    };
  // warrior: front knee stacked over its ankle, back leg long, arms level
  return {
    ...base,
    pelvis: [cx - 1, cy, f + 33.5],
    feet: { l: [cx - 41, cy - 2.7, foot], r: [cx + 26, cy, foot] },
    toes: { l: [0.2, 1, 0], r: [1, 0.05, 0] },
    kneePole: { l: [-0.3, 1, 0.3], r: [1, 0.15, 0.7] },
    hands: { l: [cx - 1 - 38.4, cy, f + 58.2], r: [cx - 1 + 38.4, cy, f + 58.2] },
    elbowPole: { l: [0, -1, -0.5], r: [0, -1, -0.5] },
  };
}
const YOGA_STAND = standing(YOGA_C, UP_Y, FLOOR.yoga);
const YOGA = [
  [YOGA_STAND, 0, 0.6],
  [yogaKey("mountain"), 0.05, 0.95],
  [yogaKey("up"), 0.05, 1.45, "l"],
  [yogaKey("warrior"), 1.7, 1.3, "r"],
  [YOGA_STAND, 0.05],
];

// ----- Pilates footwork: the legs press the carriage away from the footbar
// against three springs, then let it back slowly.
const BAR = { x: REF.x1 - 20, z: 50 };
const ANKLE = { x: REF.x1 - 23.5, z: 47.5 };
const CAR_TOP = 24;
const LEG_A = 23.5 + 22.5;
const REF_Y = (REF.y0 + REF.y1) / 2;
const PRESS = 2.6;
function pressAt(t) {
  const u = t % PRESS;
  const e = ramp(u, 0, 1.1) - ramp(u, 1.2, PRESS - 0.05); // out strong, back slow
  const dist = lerp(27, LEG_A * 0.975, e);
  const dz = ANKLE.z - (CAR_TOP + 6);
  return ANKLE.x - Math.sqrt(dist * dist - dz * dz) - 2.4;
}
export const CARRIAGE_REST = pressAt(0);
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
// Sitting on the carriage, feet up on the footbar, propped on the hands.
function propped() {
  const x = CARRIAGE_REST;
  const lying = supine(x);
  return {
    ...lying,
    pelvis: [x, REF_Y, CAR_TOP + 6.5],
    up: norm([-0.35, 0, 1]),
    forward: [1, 0, 0],
    chestUp: norm([-0.4, 0, 1]),
    headUp: norm([-0.15, 0, 1]),
    hands: { l: [x - 14, REF_Y + 13, CAR_TOP + 3], r: [x - 14, REF_Y - 13, CAR_TOP + 3] },
    elbowPole: { l: [-1, 0.5, 0], r: [-1, -0.5, 0] },
  };
}
const SIT_UP = [
  [supine(CARRIAGE_REST), 0, 0.8],
  [propped(), 0],
];
const LIE_DOWN = [
  [propped(), 0.1, 0.9],
  [supine(CARRIAGE_REST), 0],
];

// ----- Weights: a back squat. The person backs under the barbell on its
// hooks, stands it up, walks out, squats and puts it back.
const SQ = [110, -86];
const BAR_HOOK = [110, -102.2, 68.1];
function squatPose(s, cy = SQ[1]) {
  const cx = SQ[0];
  const f = FLOOR.weights;
  const lean = 0.52 * s + 0.06;
  return {
    pelvis: [cx, cy - 7.5 * s, f + lerp(STAND_Z - 0.6, 27, s)],
    forward: [0, 1, 0],
    chestUp: norm([0, lean, 1]),
    headUp: norm([0, lean * 0.3, 1]),
    feet: { l: [cx - 10, cy - 1, f + ANKLE_Z], r: [cx + 10, cy - 1, f + ANKLE_Z] },
    toes: { l: [-0.35, 1, 0], r: [0.35, 1, 0] },
    kneePole: { l: [-0.45, 1, 0], r: [0.45, 1, 0] },
  };
}
// Where the bar sits on a pose's upper back, and the hands that hold it.
function barOn(pose) {
  const { neck, chestUp } = frameOf(BUILD, full({ ...pose, hands: {} }));
  return add(add(neck, mul(chestUp, -3.6)), [0, -4.4, 0]);
}
const gripping = (pose, bar) => ({
  ...pose,
  hands: { l: add(bar, [-18, 0.6, 0.3]), r: add(bar, [18, 0.6, 0.3]) },
  elbowPole: { l: [-0.3, -1, -0.8], r: [0.3, -1, -0.8] },
});
const loaded = (s, cy) => {
  const pose = squatPose(s, cy);
  return gripping(pose, barOn(pose));
};
// The crouch and spot that put the upper back exactly on the hooked bar.
const [HOOK_DIP, HOOK_Y] = (() => {
  let lo = 0;
  let hi = 0.6;
  for (let i = 0; i < 30; i++) {
    const s = (lo + hi) / 2;
    if (barOn(squatPose(s))[2] > BAR_HOOK[2]) lo = s;
    else hi = s;
  }
  return [lo, SQ[1] + BAR_HOOK[1] - barOn(squatPose(lo))[1]];
})();
const UNDER_BAR = loaded(HOOK_DIP, HOOK_Y);
const RACK_STAND = [SQ[0], HOOK_Y + 9];
const RACK_UP = standing(RACK_STAND, UP_Y, FLOOR.weights);
const GRIP = [
  [RACK_UP, 0, 0.95],
  [UNDER_BAR, 0.05],
];
const LET_GO = [
  [UNDER_BAR, 0, 0.8],
  [RACK_UP, 0],
];
const WALK_OUT = [
  [UNDER_BAR, 0, 0.55],
  [loaded(0, HOOK_Y), 0, 0.8],
  [loaded(0), 0.1],
];
const WALK_BACK = [
  [loaded(0), 0, 0.8, "r"],
  [loaded(0, HOOK_Y), 0, 0.5],
  [UNDER_BAR, 0.05],
];
const SQUAT = 3;
const squatDepth = (t) => {
  const u = t % SQUAT;
  return ramp(u, 0, 1.4) - ramp(u, 1.55, 2.6); // down under control, up with drive
};

// ----- Bouldering: off the mat, up the route in long reaches, over the top
// edge, and up on the wall with both arms in the air.
const CLIMB_STAND = standing([-26, PANEL_Y + 32], -Math.PI / 2, MAT_H);
function onWall([px, pz], { handL, handR, footL, footR }, { away = 14, lean = 0.1 } = {}) {
  const grip = ([x, z]) => [x, PANEL_Y + 6, z];
  const smear = ([x, z]) => [x, PANEL_Y + 10, z + 2.5];
  return {
    pelvis: [px, PANEL_Y + away, pz],
    forward: [0, -1, 0],
    chestUp: norm([0, -lean, 1]),
    headUp: norm([0, 0.1, 1]),
    // hips follow the higher foot, shoulders the higher hand
    hipTilt: 0.012 * (footL[1] - footR[1]),
    chestTilt: 0.014 * (handL[1] - handR[1]),
    hands: { l: grip(handL), r: grip(handR) },
    feet: { l: smear(footL), r: smear(footR) },
    toes: { l: [0.45, -1, -0.1], r: [-0.45, -1, -0.1] },
    kneePole: { l: [1, -0.2, 0.9], r: [-1, -0.2, 0.9] },
    elbowPole: { l: [0.8, 0.6, -0.8], r: [-0.8, 0.6, -0.8] },
  };
}
const EDGE_L = [18, WALL_H + 2];
const EDGE_R = [-7, WALL_H + 2];
const TOP_SPOT = [2, CRAG.inY - 2];
// On top of the wall, facing `yaw`, with both hands `up` above the hips.
function onTop(yaw, up, wide, dip = 0) {
  const pose = standing(TOP_SPOT, yaw, WALL_H);
  const F = pose.forward;
  const Lv = leftOf(F);
  const pelvis = sub(pose.pelvis, [0, 0, dip]);
  const hand = (side) => add(pelvis, add(add(mul(F, 4), mul(Lv, side * wide)), [0, 0, up]));
  return {
    ...pose,
    pelvis,
    hands: { l: hand(1), r: hand(-1) },
    elbowPole: { l: add(mul(F, -1), mul(Lv, 0.3)), r: add(mul(F, -1), mul(Lv, -0.3)) },
  };
}
const CHEER = onTop(1, 50, 19);
const CLIMB = (() => {
  const start = { handL: HOLD.startL, handR: HOLD.startR, footL: HOLD.footL, footR: HOLD.footR };
  const reachR = { ...start, handR: HOLD.highR };
  const stepUp = { ...reachR, footL: HOLD.footL2, footR: HOLD.footR2 };
  const reachL = { ...stepUp, handL: HOLD.highL };
  const edgeR = { ...reachL, handR: EDGE_R, footR: HOLD.footR3 };
  const edgeL = { ...edgeR, handL: EDGE_L, footL: HOLD.footL3 };
  // arms straight over the edge, feet walking up the bare wall
  const press = {
    ...onWall([6, 112], { ...edgeL, footL: [18, 78], footR: [-8, 72] }, { away: 13, lean: 0.25 }),
    elbowPole: { l: [1, 0.6, 0], r: [-1, 0.6, 0] },
  };
  const kneeUp = {
    ...press,
    pelvis: [3, CRAG.inY + 5, 121],
    chestUp: norm([0, -0.3, 1]),
    feet: { l: [13, PANEL_Y + 8, 101], r: [-6, CRAG.inY - 1, WALL_H + ANKLE_Z] },
    toes: { l: [0.2, -1, -0.5], r: [-0.3, -1, 0] },
    kneePole: { l: [0.7, -0.8, 0.5], r: [-0.5, -1, 0.5] },
  };
  return [
    [CLIMB_STAND, 0, 0.95, "mount"],
    [onWall([-26, 39], start), 0.05, 0.7, "climb"],
    [onWall([-24, 52], reachR), 0.05, 0.65, "climb"],
    [onWall([-18, 56], stepUp), 0, 0.85, "climb"],
    [onWall([-13, 63], reachL), 0.05, 0.75, "climb"],
    [onWall([0, 73], edgeR), 0, 0.65, "climb"],
    [onWall([5, 85], edgeL), 0.05, 0.7, "climb"],
    [press, 0, 0.6, "climb"],
    [kneeUp, 0, 0.75, "l"], // hands let go of the edge,
    // up facing the wall, then around to the room
    [onTop(-1.45, 2, 17), 0, 0.55, "l"],
    [onTop(-0.2, 8, 26), 0, 0.55, "l"],
    [CHEER, 0.1, 0.22],
    [onTop(1, 36, 21, 4), 0, 0.22],
    [CHEER, 0.3],
  ];
})();

// ----- Check-in at the kiosk
// Beside the kiosk, not in front of it, so the screen stays in view.
const SCAN_AT = [25, 136];
const SCAN_YAW = Math.atan2(0.42, -1);
const SCAN = 2.7;
const SCANNED = 1.15; // when the kiosk says yes
const PHONE_AT = [11, 144, 58];
function scanPose(t) {
  const rest = standing(SCAN_AT, SCAN_YAW);
  const F = rest.forward;
  const reach = {
    ...rest,
    pelvis: add(rest.pelvis, add(mul(F, 1.6), [0, 0, -0.5])),
    chestUp: norm(add(Z, mul(F, 0.1))),
    headUp: norm(add(Z, mul(F, 0.22))),
    chestTurn: 0.25,
    hands: { l: rest.hands.l, r: PHONE_AT },
    elbowPole: { l: rest.elbowPole.l, r: [0.6, 0.5, -0.9] },
  };
  return play([[rest, 0.05, 0.75], [reach, 1.15, 0.8], [rest, 1]], t);
}

// ---------- The timeline ----------
// The way from one set to the next is a jump: they crouch, tuck in the air,
// and land on the next set, which spreads out from where they touch down.
const shift = ([x, y, z], [cx, cy], sign) => [x + sign * cx, y + sign * cy, z];
// A pose moved from a set's own coordinates to the shared spot.
function shared(pose, step) {
  const f = full(pose);
  const go = (p) => shift(p, CENTRE[step], -1);
  return { ...f, pelvis: go(f.pelvis), feet: { l: go(f.feet.l), r: go(f.feet.r) }, hands: { l: go(f.hands.l), r: go(f.hands.r) } };
}
function crouched(pose) {
  const f = full(pose);
  const F = f.forward;
  const Lv = leftOf(F);
  const pelvis = add(f.pelvis, add(mul(F, -5), [0, 0, -15]));
  const hand = (side) => add(pelvis, add(add(mul(F, 2), mul(Lv, side * 21)), [0, 0, 4]));
  return { ...f, pelvis, chestUp: norm(add(Z, mul(F, 0.42))), headUp: norm(add(Z, mul(F, 0.2))), hands: { l: hand(1), r: hand(-1) } };
}
// Top of the jump, between two shared poses: knees up, arms thrown open.
function tucked(a, b) {
  const F = norm(mix(a.forward, b.forward, 0.5));
  const Lv = leftOf(F);
  const middle = mix(a.pelvis, b.pelvis, 0.5);
  // well above a standing jump's hips, or just off the top of the climbing wall
  const high = Math.max(a.pelvis[2], b.pelvis[2]);
  const apex = high > WALL_H ? high + 8 : 84;
  const from = (fw, sd, up) => add([middle[0], middle[1], apex + up], add(mul(F, fw), mul(Lv, sd)));
  return {
    pelvis: from(0, 0, 0),
    forward: F,
    chestUp: norm(add(Z, mul(F, 0.1))),
    feet: { l: from(2, 7, -24), r: from(-9, -7, -29) },
    toes: { l: norm(add(F, [0, 0, -0.7])), r: norm(add(F, [0, 0, -1.2])) },
    kneePole: { l: add(add(F, mul(Lv, 0.3)), [0, 0, 1.4]), r: add(add(F, mul(Lv, -0.3)), [0, 0, 1.4]) },
    hands: { l: from(3, 27, 38), r: from(3, -27, 38) },
    elbowPole: { l: add(mul(F, -1), mul(Lv, 0.3)), r: add(mul(F, -1), mul(Lv, -0.3)) },
  };
}

// Every set: the pose they land in, the one they leave in if it's another, and
// what they do there.
const VISIT = {
  checkin: { rest: standing(SCAN_AT, SCAN_YAW), acts: [["scan", SCAN]] },
  salsa: { rest: standing(SALSA, SALSA_YAW, FLOOR.salsa), acts: [["salsa", SALSA_DUR]] },
  yoga: { rest: YOGA_STAND, acts: [["yoga", lengthOf(YOGA)]] },
  pilates: { rest: propped(), acts: [["lieDown", lengthOf(LIE_DOWN)], ["pilates", PRESS * 2], ["sitUp", lengthOf(SIT_UP)]] },
  weights: {
    rest: RACK_UP,
    acts: [["grip", lengthOf(GRIP)], ["walkOut", lengthOf(WALK_OUT)], ["squat", SQUAT], ["walkBack", lengthOf(WALK_BACK)], ["letGo", lengthOf(LET_GO)]],
  },
  climbing: { rest: CLIMB_STAND, last: CHEER, acts: [["climb", lengthOf(CLIMB)]] },
};
const nextOf = (step) => STEPS[(STEPS.indexOf(step) + 1) % STEPS.length];
const beforeOf = (step) => STEPS[(STEPS.indexOf(step) + STEPS.length - 1) % STEPS.length];
const seatedOn = (step) => step === "pilates"; // lands sitting, so no crouch
// How fast each activity plays: 1 is the pace its moves are written in.
const TEMPO = { checkin: 1.3, salsa: 1.45, yoga: 1.5, pilates: 1.5, weights: 1.5, climbing: 1.4 };
const LAND = 0.42;
export const WAVE = 0.85; // seconds the new set takes to spread
const SEGMENTS = [];
let total = 0;
function push(seg) {
  seg.start = total;
  total += seg.dur;
  SEGMENTS.push(seg);
}
for (const step of STEPS) {
  const { rest, last = rest, acts } = VISIT[step];
  const next = nextOf(step);
  push({ kind: "land", step, dur: LAND });
  for (const [kind, dur] of acts) push({ kind, step, tempo: TEMPO[step], dur: dur / TEMPO[step] });
  const from = shared(last, step);
  const to = shared(VISIT[next].rest, next);
  const keys = [
    ...(seatedOn(step) ? [[from, 0.05, 0.4, "air"]] : [[from, 0, 0.3], [crouched(from), 0, 0.32, "air"]]),
    [tucked(from, to), 0.02, step === "climbing" ? 0.5 : 0.32, "air"], // a longer way down
    [seatedOn(next) ? to : crouched(to), 0],
  ];
  push({ kind: "jump", step, next, keys, lift: seatedOn(step) ? 0.05 : 0.3, dur: lengthOf(keys) });
}
export const LOOP = total;
const startOf = (kind, step) => SEGMENTS.find((seg) => seg.kind === kind && (!step || seg.step === step)).start;
// Where each step begins: the landing.
export const STEP_START = Object.fromEntries(STEPS.map((step) => [step, startOf("land", step)]));
// The moment that best shows each step, for when the picture stands still.
const during = (kind, step, seconds) => startOf(kind) + seconds / TEMPO[step];
export const STEP_POSE = {
  checkin: during("scan", "checkin", SCANNED - 0.25), // the QR, with the phone held up to it
  salsa: during("salsa", "salsa", (8.2 - SALSA_FROM) * COUNT),
  yoga: during("yoga", "yoga", lengthOf(YOGA.slice(0, 3)) + 0.8),
  pilates: during("pilates", "pilates", 1.15),
  weights: during("squat", "weights", 1.47),
  climbing: during("climb", "climbing", lengthOf(CLIMB.slice(0, 5)) - 0.75),
};

// Every set is a different studio, and a pass is only good at the studio that
// sold it: its size, and the classes left once this check-in is taken off.
// Reception is the example the next section goes on with (7 on the phone, 6
// at the desk).
export const PASSES = {
  checkin: { size: 10, left: 6 },
  salsa: { size: 8, left: 3 },
  yoga: { size: 10, left: 8 },
  pilates: { size: 5, left: 2 },
  weights: { size: 12, left: 9 },
  climbing: { size: 10, left: 4 },
};
const STAMP = 0.5; // seconds after landing that the next class is stamped
function classesLeft(step, since) {
  const taken = step === "checkin" ? LAND + SCANNED / TEMPO.checkin : STAMP;
  return PASSES[step].left + (since > taken ? 0 : 1);
}

// Nobody holds perfectly still: the chest breathes and the weight drifts.
// `free` (0..1) is how much the hands and hips may follow; it's 0 wherever
// they touch a prop and at the ends of a class, so nothing jumps.
function alive(pose, time, free) {
  const breath = Math.sin((time / 3.6) * TAU);
  const out = { ...pose, breath };
  if (!free) return out;
  const rise = [0, 0, 0.7 * breath * free];
  out.hands = { l: add(pose.hands.l, rise), r: add(pose.hands.r, rise) };
  out.pelvis = add(pose.pelvis, mul([0.45 * Math.sin((time / 4.7) * TAU), 0.3 * Math.sin((time / 3.1) * TAU), 0], free));
  return out;
}

// The person's pose and the props' state at time t. `step` is the set they
// are in; while the wave spreads, `from` is the set it covers.
export function stateAt(time, from) {
  // wrapped only when needed: the rounding would put a landing just before itself
  const t = time >= 0 && time < LOOP ? time : ((time % LOOP) + LOOP) % LOOP;
  const seg = SEGMENTS.find((one) => t < one.start + one.dur) ?? SEGMENTS[SEGMENTS.length - 1];
  // time inside the segment, at the pace its moves are written in
  const local = (t - seg.start) * (seg.tempo ?? 1);
  const span = seg.dur * (seg.tempo ?? 1);
  const since = t - STEP_START[seg.step];
  const state = {
    step: seg.step,
    from: null,
    wave: 1,
    air: seg.kind === "jump",
    flying: seg.kind === "jump" && local > seg.lift + 0.08,
    floor: FLOOR[seg.step],
    left: classesLeft(seg.step, since),
    cast: seatedOn(seg.step) ? 0 : 1,
    carriage: CARRIAGE_REST,
    bar: BAR_HOOK,
    checkin: false,
    phone: seg.step === "checkin" && seg.kind !== "jump",
  };
  const covered = from ?? beforeOf(seg.step);
  if (since < WAVE && covered !== seg.step) {
    state.from = covered;
    state.wave = since / WAVE;
  }
  const { rest } = VISIT[seg.step];
  switch (seg.kind) {
    case "land":
      state.pose = seatedOn(seg.step) ? rest : mixPose(crouched(rest), rest, local / span);
      break;
    case "jump": {
      // in shared coordinates: they belong to neither set
      state.pose = play(seg.keys, local);
      state.floor = 0;
      state.cast = lerp(state.cast, seatedOn(seg.next) ? 0 : 1, ramp(local, seg.lift, span));
      return { ...state, pose: alive(state.pose, t, 0) };
    }
    case "scan":
      state.pose = scanPose(local);
      state.checkin = local > SCANNED;
      break;
    case "salsa": {
      const dance = salsaPose(local);
      const still = 1 - ramp(local, 0, 0.45) + ramp(local, span - 0.45, span);
      state.pose = still > 0 ? mixPose(dance, rest, still) : dance;
      if (still > 0) for (const part of ["feet", "toes"]) state.pose[part] = { l: mix(dance[part].l, rest[part].l, still), r: mix(dance[part].r, rest[part].r, still) };
      break;
    }
    case "yoga":
      state.pose = play(YOGA, local);
      break;
    case "lieDown":
      state.pose = play(LIE_DOWN, local);
      break;
    case "sitUp":
      state.pose = play(SIT_UP, local);
      break;
    case "climb":
      state.pose = play(CLIMB, local);
      break;
    case "grip":
      state.pose = play(GRIP, local);
      break;
    case "letGo":
      state.pose = play(LET_GO, local);
      break;
    case "pilates":
      state.carriage = pressAt(local);
      state.pose = supine(state.carriage);
      break;
    default: {
      // the bar is on their back
      const body = seg.kind === "squat" ? loaded(squatDepth(local)) : play(seg.kind === "walkOut" ? WALK_OUT : WALK_BACK, local);
      const feet = grounded(full(body));
      state.bar = barOn(feet);
      state.pose = gripping(feet, state.bar);
    }
  }
  const free = seg.kind === "yoga" ? ramp(local, 0, 1) - ramp(local, span - 1, span) : 0;
  state.pose = alive(full(state.pose), t, free);
  if (seg.step !== "pilates") state.pose = grounded(state.pose);
  return state;
}

// A soft round shadow on the floor, darker the closer the body part is.
function shadow([x, y, z], floor, r, reach, strength = 1) {
  const near = clamp01(1 - (z - floor) / reach) * strength;
  if (near <= 0.02) return "";
  const [cx, cy] = at([x, y, floor]);
  const rx = r * CAM.k;
  return `<ellipse class="rp-shadow" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${(rx * CAM.sinE).toFixed(1)}" opacity="${near.toFixed(2)}"/>`;
}

// The person as drawable items, and what they cast on the floor.
function person(state) {
  const sk = skeleton(BUILD, state.pose);
  const { aL, aR, tL, tR, wR, eR, P: pelvis } = sk.joints;
  // on the reformer the body rests on the carriage and casts nothing on the floor
  const ground = [];
  if (state.cast) {
    ground.push(shadow(pelvis, state.floor, 19, 130, state.cast));
    for (const [ankle, toe] of [[aL, tL], [aR, tR]]) {
      const middle = mix(ankle, toe, 0.5);
      const sole = Math.min(ankle[2], toe[2]) - ANKLE_Z;
      // up on the climbing wall, the shadow falls on its top
      ground.push(shadow([middle[0], middle[1], sole], sole > WALL_H - 1 ? WALL_H : state.floor, 8, 12, state.cast));
    }
  }
  const items = mannequinItems(sk, P, { lit: true });
  if (state.phone) {
    // held in the right hand, screen toward the kiosk
    const c = add(add(wR, mul(norm(sub(wR, eR)), 3.6)), [0, 0, 2.5]);
    const corners = [[-3.4, -6], [3.4, -6], [3.4, 6], [-3.4, 6]].map(([dx, dz]) => at(add(c, [dx, -1.2, dz])));
    items.push({ depth: depth(c) - 1.6, svg: `<path class="rp-phone" d="${k.pathOf(corners, true)}"/>` });
  }
  return { items, ground: ground.join("") };
}

// ---------- Drawing each layer ----------
function pilatesProps(state, items, ground) {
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
  out.push(RAIL_FRONT);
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
  return out.join("") + ground + paint(items) + RISERS_FRONT;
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

// The person drawn among a set's own moving props.
function live(step, state, items, ground) {
  if (step === "pilates") return pilatesProps(state, items, ground);
  if (step === "weights") return ground + paint(barbellItems(state.bar, items));
  return ground + paint(items);
}
const AT_REST = { carriage: CARRIAGE_REST, bar: BAR_HOOK };
// Each set's moving layer with nobody in it.
export const EMPTY = Object.fromEntries(STEPS.map((step) => [step, live(step, AT_REST, [], "")]));

// Where the wave starts (the landing spot) and how far it must reach.
const LANDING = Object.fromEntries(
  STEPS.map((step) => {
    const [x, y] = VISIT[step].rest.pelvis;
    const [cx, cy] = at(shift([x, y, seatedOn(step) ? 30 : 0], CENTRE[step], -1));
    return [step, { cx: +cx.toFixed(1), cy: +cy.toFixed(1), reach: Math.max(...[[0, 0], [WIDTH, 0], [0, HEIGHT], [WIDTH, HEIGHT]].map(([x1, y1]) => Math.hypot(cx - x1, cy - y1))) }];
  }),
);

// What to draw at time t: which sets show (`from` is under `step` while the
// wave spreads), their moving layers, and the person on top of everything
// (`free`) while they fly and until the wave has passed them.
export function frameAt(time, from) {
  const state = stateAt(time, from);
  const { items, ground } = person(state);
  const layers = { [state.step]: EMPTY[state.step] };
  if (state.from) layers[state.from] = EMPTY[state.from];
  let free = "";
  let wave = null;
  if (state.from) {
    const { cx, cy, reach } = LANDING[state.step];
    wave = { cx, cy, r: +(reach * state.wave ** 1.7).toFixed(1), fade: +Math.max(0, 1 - state.wave * 1.35).toFixed(2) };
  }
  if (state.flying) free = ground + paint(items);
  else if (state.air) {
    // still on the set, in shared coordinates
    const [dx, dy] = SHIFT[state.step];
    layers[state.step] = EMPTY[state.step] + `<g transform="translate(${-dx} ${-dy})">${ground}${paint(items)}</g>`;
  } else if (state.from && wave.r < 330) {
    const [dx, dy] = SHIFT[state.step];
    free = `<g transform="translate(${dx} ${dy})">${ground}${paint(items)}</g>`;
  } else layers[state.step] = live(state.step, state, items, ground);
  return { state, wave, layers, free };
}
