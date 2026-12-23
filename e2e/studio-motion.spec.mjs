import { test, expect } from "@playwright/test";
import { iso } from "../app/components/landing/studio/iso-kit.mjs";
import { stateAt, LOOP, P, SHIFT, STEP_POSE, PASSES, STEP_START } from "../app/components/landing/studio/scene.mjs";
import { skeleton, sub, mul, len } from "../app/components/landing/studio/mannequin.mjs";

// The landing picture's movement, checked as numbers (no browser): walks the
// whole loop at 120 steps a second. Units: 55 to the metre.
const DT = 1 / 120;

function walk(visit) {
  let before = null;
  for (let t = 0; t < LOOP; t += DT) {
    const state = stateAt(t);
    // a jump is in coordinates shared by both sets: start counting afresh
    if (before && (before.step !== state.step || before.air !== state.air)) before = null;
    const { joints } = skeleton("a", state.pose);
    const speed = before && Object.fromEntries(Object.keys(joints).map((k) => [k, mul(sub(joints[k], before.joints[k]), 1 / DT)]));
    visit({ t, state, joints, speed, lastSpeed: before?.speed });
    before = { joints, speed, step: state.step, air: state.air };
  }
}

test("hands and feet reach what the pose asks for", () => {
  const misses = [];
  walk(({ t, state, joints }) => {
    const pairs = [["feet", "l", "aL"], ["feet", "r", "aR"], ["hands", "l", "wL"], ["hands", "r", "wR"]];
    for (const [part, side, joint] of pairs) {
      const gap = len(sub(state.pose[part][side], joints[joint]));
      if (!(gap < 0.5)) misses.push(`${state.step} ${part}.${side} at ${t.toFixed(2)}s: ${gap.toFixed(1)}`);
    }
  });
  expect(misses).toEqual([]);
});

test("no joint snaps", () => {
  const snaps = [];
  walk(({ t, state, speed, lastSpeed }) => {
    if (!lastSpeed) return;
    for (const joint of Object.keys(speed)) {
      const kick = len(sub(speed[joint], lastSpeed[joint]));
      // a jump is faster than anything done on the floor
      if (!(kick < (state.air ? 90 : 60))) snaps.push(`${state.step} ${joint} at ${t.toFixed(2)}s: ${kick.toFixed(0)}`);
    }
  });
  expect(snaps).toEqual([]);
});

test("feet stay planted while they carry weight", () => {
  const time = {};
  walk(({ state, joints, speed }) => {
    if (!speed || state.step === "pilates" || state.air) return;
    for (const [ankle, toe] of [["aL", "tL"], ["aR", "tR"]]) {
      if (Math.min(joints[ankle][2], joints[toe][2]) - state.floor >= 3) continue;
      const flat = (joint) => Math.hypot(speed[joint][0], speed[joint][1]);
      const step = (time[state.step] ??= { down: 0, sliding: 0 });
      step.down++;
      // a foot may pivot on its heel or its ball
      if (Math.min(flat(ankle), flat(toe)) > 3) step.sliding++;
    }
  });
  expect(Object.keys(time)).toEqual(["checkin", "salsa", "yoga", "weights", "climbing"]);
  for (const [step, { down, sliding }] of Object.entries(time)) expect(sliding / down, step).toBeLessThan(0.06);
});

test("every jump lands exactly where the next set begins", () => {
  // the same instant, drawn from both sides of a landing
  const on = (t) => {
    const { step, air, pose } = stateAt(t);
    const [x, y] = iso(pose.pelvis, P);
    const [dx, dy] = air ? [0, 0] : SHIFT[step];
    return [x + dx, y + dy];
  };
  for (const start of Object.values(STEP_START)) {
    const [x0, y0] = on(start - 1e-5);
    const [x1, y1] = on(start + 1e-5);
    expect(Math.hypot(x1 - x0, y1 - y0)).toBeLessThan(1);
  }
});

test("a step picked out of order takes over from the set on show", () => {
  for (const [step, start] of Object.entries(STEP_START)) {
    for (const from of Object.keys(STEP_START)) {
      const state = stateAt(start, from);
      expect([state.step, state.from]).toEqual([step, from === step ? null : from]);
    }
  }
});

test("each studio takes one class off its own pass", () => {
  for (const [step, start] of Object.entries(STEP_START)) {
    const { size, left } = PASSES[step];
    expect(left, step).toBeLessThan(size);
    expect([stateAt(start).left, stateAt(STEP_POSE[step]).left, step]).toEqual([left + 1, step === "checkin" ? left + 1 : left, step]);
  }
  // reception is the next section's example: 7 on the phone, 6 at the desk
  expect(stateAt(STEP_START.salsa - 0.5).left).toBe(6);
});

test("the climb ends standing on top of the wall", () => {
  let last;
  walk(({ state }) => {
    if (state.step === "climbing" && !state.air) last = state.pose;
  });
  const { feet, hands, pelvis } = last;
  // both feet level, higher than the hips ever get on the floor, arms up
  expect(Math.abs(feet.l[2] - feet.r[2])).toBeLessThan(0.5);
  expect(Math.min(feet.l[2], feet.r[2])).toBeGreaterThan(110);
  expect(Math.min(hands.l[2], hands.r[2])).toBeGreaterThan(pelvis[2] + 30);
});
