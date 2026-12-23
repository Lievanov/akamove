// A jointed artist's mannequin, posed with two-bone IK and drawn as
// depth-sorted wooden capsules and ball joints in the kit's camera.
import { iso, depthOf, cameraOf } from "./iso-kit.mjs";

// Vector helpers (world units, z up).
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => mul(a, 1 / (len(a) || 1));
export const lerp = (a, b, t) => a + (b - a) * t;
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const ease = (t) => t * t * (3 - 2 * t);
// Rotate v about unit axis k by angle (Rodrigues).
export function rotate(v, k, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c)));
}

// Proportions: about 55 units to the metre (a 1.7 m adult is ~94 tall).
export const BUILDS = {
  a: { hipW: 5.2, shoulderW: 9.6, thigh: 23.5, shin: 22.5, torso: 27, neck: 4, head: 6.2, upper: 15.5, fore: 14, limb: 2.9, chest: 7.6, waist: 6, pelvis: 6.4 },
  b: { hipW: 6, shoulderW: 8.4, thigh: 22.5, shin: 21.5, torso: 25.5, neck: 4.2, head: 5.9, upper: 14.5, fore: 13, limb: 2.6, chest: 6.8, waist: 5.2, pelvis: 6.8 },
};

// Ankle to the ball of the foot.
export const FOOT = 6.5;

// Two-bone IK: the middle joint for a root, a target and a pole direction.
export function solve(root, target, l1, l2, pole) {
  let d = sub(target, root);
  const dist = Math.min(len(d), (l1 + l2) * 0.999);
  const dir = norm(d);
  const a = (l1 * l1 + dist * dist - l2 * l2) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const perp = norm(sub(pole, mul(dir, dot(pole, dir))));
  const mid = add(add(root, mul(dir, a)), mul(perp, h));
  const end = add(mid, mul(norm(sub(target, mid)), l2));
  return [mid, end];
}

// The body's frame for a pose: hips and ribcage turn and tilt on their own
// (hipTurn, hipTilt, chestTurn, chestTilt, in radians; a positive tilt lifts
// the figure's left side), joined by a waist. `breath` lifts the shoulders.
export function frameOf(build, pose) {
  const B = BUILDS[build];
  const U = norm(pose.up);
  const F = norm(sub(pose.forward, mul(U, dot(pose.forward, U))));
  const L = cross(U, F);
  const chestUp = pose.chestUp ? norm(pose.chestUp) : U;
  const chestSide = norm(sub(L, mul(chestUp, dot(L, chestUp))));
  const hipL = rotate(rotate(L, F, pose.hipTilt ?? 0), U, pose.hipTurn ?? 0);
  const chestL = rotate(rotate(chestSide, F, pose.chestTilt ?? 0), chestUp, pose.chestTurn ?? 0);
  const P = pose.pelvis;
  const waist = add(P, mul(norm(add(U, chestUp)), B.torso * 0.42));
  const neck = add(waist, mul(chestUp, B.torso * 0.58));
  const shoulder = add(neck, mul(chestUp, -3.2 + 0.7 * (pose.breath ?? 0)));
  const hip = add(P, mul(U, -2.4));
  return {
    U, F, L, P, chestUp, waist, neck,
    sL: add(shoulder, mul(chestL, B.shoulderW)),
    sR: add(shoulder, mul(chestL, -B.shoulderW)),
    hL: add(hip, mul(hipL, B.hipW)),
    hR: add(hip, mul(hipL, -B.hipW)),
  };
}

// A pose: pelvis centre, body axes (up U, forward F; L = U × F is the
// figure's left), a chest tilt, and hand/foot targets with poles.
// Returns the joints and the bones to draw.
export function skeleton(build, pose) {
  const B = BUILDS[build];
  const { U, F, P, chestUp, waist, neck, sL, sR, hL, hR } = frameOf(build, pose);
  const breath = pose.breath ?? 0;
  const headUp = pose.headUp ? norm(pose.headUp) : chestUp;
  const head = add(neck, mul(headUp, B.neck + B.head * 0.9));
  const elbowPole = (side) => pose.elbowPole?.[side] ?? add(mul(F, -0.4), mul(U, -1));
  const kneePole = (side) => pose.kneePole?.[side] ?? F;
  const [eL, wL] = solve(sL, pose.hands.l, B.upper, B.fore, elbowPole("l"));
  const [eR, wR] = solve(sR, pose.hands.r, B.upper, B.fore, elbowPole("r"));
  const [kL, aL] = solve(hL, pose.feet.l, B.thigh, B.shin, kneePole("l"));
  const [kR, aR] = solve(hR, pose.feet.r, B.thigh, B.shin, kneePole("r"));
  const toe = (ankle, side) => add(ankle, mul(norm(pose.toes?.[side] ?? F), FOOT));
  const tL = toe(aL, "l");
  const tR = toe(aR, "r");
  const handTip = (wrist, elbow) => add(wrist, mul(norm(sub(wrist, elbow)), 3.6));
  const r = B.limb;
  const bones = [
    ["belly", P, waist, B.waist * 0.86, B.waist * 0.84],
    ["ribs", add(waist, mul(chestUp, 3)), add(neck, mul(chestUp, -5)), B.waist * 0.95, B.chest + 0.3 * breath],
    ["pelvis", hL, hR, B.pelvis * 0.78, B.pelvis * 0.78],
    ["shoulders", sL, sR, r * 1.2, r * 1.2],
    ["neck", neck, add(neck, mul(headUp, B.neck)), r * 0.8, r * 0.8],
    ["head", add(neck, mul(headUp, B.neck + B.head * 0.55)), add(neck, mul(headUp, B.neck + B.head * 1.45)), B.head * 0.8, B.head * 0.95],
    ["upperL", sL, eL, r * 1.05, r * 0.85],
    ["upperR", sR, eR, r * 1.05, r * 0.85],
    ["foreL", eL, wL, r * 0.85, r * 0.62],
    ["foreR", eR, wR, r * 0.85, r * 0.62],
    ["handL", wL, handTip(wL, eL), r * 0.78, r * 0.7],
    ["handR", wR, handTip(wR, eR), r * 0.78, r * 0.7],
    ["thighL", hL, kL, r * 1.45, r * 1.05],
    ["thighR", hR, kR, r * 1.45, r * 1.05],
    ["shinL", kL, aL, r * 1.05, r * 0.72],
    ["shinR", kR, aR, r * 1.05, r * 0.72],
    ["footL", aL, tL, r * 0.85, r * 0.7],
    ["footR", aR, tR, r * 0.85, r * 0.7],
  ];
  const balls = [
    [sL, r * 1.25], [sR, r * 1.25], [eL, r * 0.95], [eR, r * 0.95], [wL, r * 0.7], [wR, r * 0.7],
    [hL, r * 1.4], [hR, r * 1.4], [kL, r * 1.15], [kR, r * 1.15], [aL, r * 0.8], [aR, r * 0.8],
  ];
  return { bones, balls, head, neck, joints: { sL, sR, eL, eR, wL, wR, hL, hR, kL, kR, aL, aR, tL, tR, neck, head, P } };
}

const f1 = (v) => Math.round(v * 10) / 10;

// The screen outline of a capsule (hull of two end circles), and the half
// that faces away from the light (screen right) as a shade.
function hull(points) {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const q of p) { while (lower.length > 1 && turn(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  const upper = [];
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length > 1 && turn(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}
const pathOfPoints = (pts) => "M" + pts.map((q) => `${f1(q[0])} ${f1(q[1])}`).join("L") + "Z";
const STEPS = 22;
function capsule(a, b, ra, rb, P) {
  const { k } = cameraOf(P);
  const A = iso(a, P);
  const Bp = iso(b, P);
  const R0 = ra * k;
  const R1 = rb * k;
  const pts = [];
  for (let i = 0; i < STEPS; i++) {
    const t = (i / STEPS) * Math.PI * 2;
    pts.push([A[0] + Math.cos(t) * R0, A[1] + Math.sin(t) * R0], [Bp[0] + Math.cos(t) * R1, Bp[1] + Math.sin(t) * R1]);
  }
  const fill = pathOfPoints(hull(pts));
  // shade direction: the normal of the axis that points most to screen right/down
  let dx = Bp[0] - A[0];
  let dy = Bp[1] - A[1];
  const d = Math.hypot(dx, dy) || 1;
  dx /= d; dy /= d;
  let n = [-dy, dx];
  if (n[0] + n[1] * 0.4 < 0) n = [dy, -dx];
  if (d < 0.5) n = [Math.SQRT1_2, Math.SQRT1_2];
  const na = Math.atan2(n[1], n[0]);
  const half = [];
  for (let i = 0; i <= 10; i++) {
    const t = na - Math.PI / 2 + (Math.PI * i) / 10;
    const w = Math.cos(t - na) > 0.02 ? 1 : 1;
    half.push([A[0] + Math.cos(t) * R0 * w, A[1] + Math.sin(t) * R0 * w], [Bp[0] + Math.cos(t) * R1 * w, Bp[1] + Math.sin(t) * R1 * w]);
  }
  const o = 0.38;
  half.push([A[0] + n[0] * R0 * o, A[1] + n[1] * R0 * o], [Bp[0] + n[0] * R1 * o, Bp[1] + n[1] * R1 * o]);
  // keep only the part beyond the inset line: build from the arc points on the far side
  const far = half.filter((q, i) => i >= half.length - 2 || (q[0] - A[0]) * n[0] + (q[1] - A[1]) * n[1] >= Math.min(R0, R1) * o - 0.01);
  const shade = pathOfPoints(hull(far));
  return { fill, shade };
}

function circle(C, R) {
  return `M${f1(C[0] - R)} ${f1(C[1])}a${f1(R)} ${f1(R)} 0 1 0 ${f1(R * 2)} 0a${f1(R)} ${f1(R)} 0 1 0 ${f1(-R * 2)} 0Z`;
}
function halfDisc(C, R) {
  // the lower-right crescent of a ball
  const pts = [];
  for (let i = 0; i <= 12; i++) {
    const t = -Math.PI * 0.25 + (Math.PI * i) / 12;
    pts.push([C[0] + Math.cos(t) * R, C[1] + Math.sin(t) * R]);
  }
  for (let i = 12; i >= 0; i--) {
    const t = -Math.PI * 0.25 + (Math.PI * i) / 12;
    pts.push([C[0] + Math.cos(t) * R * 0.45 + R * 0.25 * Math.cos(Math.PI * 0.25), C[1] + Math.sin(t) * R * 0.45 + R * 0.25 * Math.sin(Math.PI * 0.25)]);
  }
  return "M" + pts.map((p) => `${f1(p[0])} ${f1(p[1])}`).join("L") + "Z";
}

// Drawable items for a skeleton: [{ depth, svg }]. `lit` paints it vermilion.
export function mannequinItems(sk, P, { lit = false, bias = 0 } = {}) {
  const cls = lit ? "mq mq-lit" : "mq";
  const items = [];
  for (const [name, a, b, ra, rb] of sk.bones) {
    const { fill, shade } = capsule(a, b, ra, rb, P);
    const extra = name === "head" ? 0.6 : name === "ribs" ? -1.5 : name === "belly" ? -2 : name === "pelvis" ? -1 : 0;
    items.push({
      depth: depthOf(mix(a, b, 0.5), P) + extra + bias,
      svg: `<g class="${cls}"><path class="mq-fill" d="${fill}"/><path class="mq-shade" d="${shade}"/><path class="mq-edge" d="${fill}"/></g>`,
    });
  }
  for (const [c, r] of sk.balls) {
    const C = iso(c, P);
    const R = r * cameraOf(P).k;
    items.push({
      depth: depthOf(c, P) + 0.8 + bias,
      svg: `<g class="${cls}"><path class="mq-fill" d="${circle(C, R)}"/><path class="mq-shade" d="${halfDisc(C, R)}"/><path class="mq-edge" d="${circle(C, R)}"/></g>`,
    });
  }
  return items;
}

export const paint = (items) => items.sort((a, b) => a.depth - b.depth).map((item) => item.svg).join("");

// A round bar between two world points (barre, rungs, footbar, barbell).
export function rodSvg(a, b, r, P, { r1 = r, cls = "pr" } = {}) {
  const { fill, shade } = capsule(a, b, r, r1, P);
  return `<g class="${cls}"><path class="pr-fill" d="${fill}"/><path class="pr-shade" d="${shade}"/><path class="pr-edge" d="${fill}"/></g>`;
}

// A disc whose axis lies along world x or y (barbell plates, dumbbell heads).
export function discSvg(center, r, thick, axis, P, { hub = 0, cls = "pr" } = {}) {
  const a = axis === "x" ? [1, 0, 0] : [0, 1, 0];
  const u = axis === "x" ? [0, 1, 0] : [1, 0, 0];
  const v = [0, 0, 1];
  const facing = depthOf(a, P) > 0 ? 1 : -1;
  const rim = (s, rr = r, n = 32) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      out.push(iso(add(add(center, mul(a, s)), add(mul(u, Math.cos(t) * rr), mul(v, Math.sin(t) * rr))), P));
    }
    return out;
  };
  const back = rim(-facing * thick / 2);
  const front = rim(facing * thick / 2);
  const fill = pathOfPoints(hull([...back, ...front]));
  const face = pathOfPoints(front);
  const inner = pathOfPoints(rim(facing * thick / 2, r * 0.72));
  const hubPath = hub ? pathOfPoints(rim(facing * thick / 2 + facing * 0.01, hub, 16)) : "";
  return `<g class="${cls}"><path class="pr-fill pr-side" d="${fill}"/><path class="pr-face" d="${face}"/><path class="pr-ring" d="${inner}"/>${hubPath ? `<path class="pr-ring" d="${hubPath}"/>` : ""}<path class="pr-edge" d="${fill}"/></g>`;
}
