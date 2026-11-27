// Timeline of "The Exploding Whale of Oregon (1970)" — timed to whale-short/voice/words.json
// Architecture matches cartoon-3d-short (three.js + Remotion, 1080x1920 @ 30 fps, 95.5 s = 2865 f):
// continuous slow push-ins; symmetric smootherstep glides (18-40 f); hard cuts on big reframes;
// 7-frame sign-flipping impact kicks on blasts/slams; zero hand-held float; no static holds >= 4 f.
export const FPS = 30;
export const TOTAL = 2865; // 95.5 s (voice ends at 95.007 s / frame 2850 + 0.5 s tail)
export const BEACH_Y = 0.0;
export const WHALE_POS: V3 = [0, BEACH_Y + 1.1, 0]; // 14 m sperm whale lying along X axis on wet sand
export const LOT_POS: V3 = [0, BEACH_Y + 2.2, -38]; // parking lot behind dune ridge (scaled for visual readability)
export const DUNE_TOP: V3 = [0, BEACH_Y + 3.0, -22];
export const ANALOGY_POS: V3 = [85, 0.0, -60]; // tabletop / sidewalk stage for ketchup-packet analogy
export const PARK_SIGN: V3 = [-45, BEACH_Y + 2.4, -34]; // Exploding Whale Memorial Park sign
export type V3 = [number, number, number];

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
export const easeOut = (u: number) => 1 - (1 - clamp01(u)) ** 4;
const lin = (pts: [number, number][], x: number) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return pts[pts.length - 1][1];
};

// ---------------- story physics (tau = story time in seconds) ----------------
// Key event times aligned 0-3 frames before their trigger words in words.json:
export const BLAST_T = 41.20; // frame 1236: "tombol peledak pun ditekan"
export const RAIN_T = 45.20; // frame 1356: "turun jadi hujan"
export const CAR_SLAM_T = 53.00; // frame 1590: "menghantam atap mobil parkir hingga penyok rata"
export const STOMP_T = 72.70; // frame 2181: "tapi menyembur kencang"
export const SIGN_PLANT_T = 85.40; // frame 2562: "cukup dikubur saja"

export type BlastState = {
  plume: number; // 0..1 explosion column height
  crater: number; // 0..1 sand crater depth under whale
  rain: number; // 0..1 falling blubber chunks intensity
  carDent: number; // 0..1 Oldsmobile roof crush
  whaleRemain: number; // 1 intact -> 0.5 half remaining on beach
  seagullFlee: number; // 0..1 seagulls scattering inland
};

export const blastState = (id: number, t: number): BlastState => {
  if (id === 1) {
    // Hook flash-forward right at detonation peak
    const u = clamp01((t + 0.3) / 4.0);
    return { plume: easeOut(u), crater: 1, rain: smooth((t - 2.0) / 2.5), carDent: 0, whaleRemain: 0.5, seagullFlee: u };
  }
  if (id <= 6) {
    return { plume: 0, crater: 0, rain: 0, carDent: 0, whaleRemain: 1, seagullFlee: 0 };
  }
  const dt = t - BLAST_T;
  const plume = dt < 0 ? 0 : dt < 1.8 ? easeOut(dt / 0.55) : Math.max(0, 1 - (dt - 1.8) / 3.5);
  const crater = dt < 0 ? 0 : easeOut(dt / 0.35);
  const rain = t < RAIN_T ? 0 : t < 56.5 ? smooth((t - RAIN_T) / 1.4) : Math.max(0, 1 - (t - 56.5) / 1.5);
  const carDent = t < CAR_SLAM_T ? 0 : easeOut((t - CAR_SLAM_T) / 0.14);
  const whaleRemain = dt < 0 ? 1 : 1 - 0.5 * easeOut(dt / 0.3);
  const seagullFlee = t < 58.6 ? (dt > 0 ? 0.3 : 0) : smooth((t - 58.6) / 2.4);
  return { plume, crater, rain, carDent, whaleRemain, seagullFlee };
};

export const ketchupState = (t: number) => ({
  bootDown: t < STOMP_T - 0.35 ? 0 : easeOut((t - (STOMP_T - 0.35)) / 0.25),
  squirt: t < STOMP_T ? 0 : easeOut((t - STOMP_T) / 0.35),
  splatLen: lin([[STOMP_T, 0], [STOMP_T + 0.45, 3.8], [STOMP_T + 2.0, 4.4]], t),
});

// ---------------- shots (15 shots covering 0..2865 f) ----------------
export type Light = "day" | "golden";
export type Crowd = "hook" | "beach" | "plan" | "warn" | "retreat" | "blast" | "parking" | "survivors" | "seagulls" | "analogy" | "diagram" | "bury" | "park";
export type ShotDef = { id: number; a: number; b: number; light: Light; crowd: Crowd; tau: (t: number) => number; town?: boolean };

export const SHOTS: ShotDef[] = [
  // 1. Hook (0.00-7.50s): Flash-forward — dead whale packed with dynamite crates, sudden detonation freeze-tease
  { id: 1, a: 0, b: 225, light: "day", crowd: "hook", tau: (t) => 40.5 + t },
  // 2. Setting (7.50-15.20s): Florence beach establishing — 14 m, 8-ton whale & green stink waves rising
  { id: 2, a: 225, b: 456, light: "day", crowd: "beach", tau: (t) => t, town: true },
  // 3. Plan (15.20-26.50s): Highway engineers sketching plan — 20 dynamite crates, tiny crumbs, happy seagulls
  { id: 3, a: 456, b: 795, light: "day", crowd: "plan", tau: (t) => t },
  // 4. Warning (26.50-32.00s): Explosives veteran waving hands ("terlalu banyak!"), clipboard headshake
  { id: 4, a: 795, b: 960, light: "day", crowd: "warn", tau: (t) => t },
  // 5. Escalation (32.00-35.00s): Deadpan smash-cut — engineers stacking all 20 crates anyway
  { id: 5, a: 960, b: 1050, light: "day", crowd: "plan", tau: (t) => t },
  // 6. Countdown (35.00-41.20s): Crowd retreating 400 m behind dunes, TV camera rolling, hand pushing plunger
  { id: 6, a: 1050, b: 1236, light: "day", crowd: "retreat", tau: (t) => t },
  // 7. The Snap (41.20-46.60s): Detonation! Sand plume shoots skyward; beat pause -> blubber rain starts
  { id: 7, a: 1236, b: 1398, light: "day", crowd: "blast", tau: (t) => t },
  // 8. Blubber Rain & Car Slam (46.60-55.00s): Giant chunks arc across sky -> coffee-table slab crushes parked car
  { id: 8, a: 1398, b: 1650, light: "day", crowd: "parking", tau: (t) => t },
  // 9. Luckily (55.00-58.10s): Dazed spectators & car owner staring at flattened roof, everyone unharmed
  { id: 9, a: 1650, b: 1743, light: "day", crowd: "survivors", tau: (t) => t },
  // 10. Unluckily (58.10-65.50s): Sigh beat -> terrified seagulls fleeing inland, half the whale still on beach
  { id: 10, a: 1743, b: 1965, light: "day", crowd: "seagulls", tau: (t) => t },
  // 11. Physics Setup (65.50-69.50s): Golden-hour cross-section — pressure vectors seeking path of least resistance
  { id: 11, a: 1965, b: 2085, light: "golden", crowd: "diagram", tau: (t) => t },
  // 12. Everyday Analogy (69.50-75.30s): Golden-hour boot stomping a ketchup packet -> sideways red jet
  { id: 12, a: 2085, b: 2259, light: "golden", crowd: "analogy", tau: (t) => t },
  // 13. Sand Cannon (75.30-81.80s): Golden-hour beach replay — sand acts like cannon barrel aimed at parking lot
  { id: 13, a: 2259, b: 2454, light: "golden", crowd: "diagram", tau: (t) => t },
  // 14. Consequence (81.80-87.00s): Back to crisp day — bulldozer calmly burying whale under sand + rule sign
  { id: 14, a: 2454, b: 2610, light: "day", crowd: "bury", tau: (t) => t },
  // 15. Callback Twist (87.00-95.50s): Proud townsfolk & tourists cheering as "Exploding Whale Memorial Park" sign unveils
  { id: 15, a: 2610, b: TOTAL, light: "day", crowd: "park", tau: (t) => t, town: true },
];

/** Crossfades (frames) at place/time changes; 4-frame white flash right after the hook */
export const XFADE: Record<number, number> = { 9: 6, 11: 8, 12: 8, 13: 8, 14: 8, 15: 8 };
export const FLASH_AT = 225;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) {
      return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
    }
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- camera grammar ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
type Shot = Partial<Cam> & { pos: V3; look: V3 };
type Key = { f: number; dur?: number; cut?: boolean; s: (f: number) => Shot };

export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
const mix = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => v + (b.pos[i] - v) * k) as V3,
  look: a.look.map((v, i) => v + (b.look[i] - v) * k) as V3,
  fov: a.fov + (b.fov - a.fov) * k,
  roll: a.roll + (b.roll - a.roll) * k,
});
const full = (c: Shot): Cam => ({ fov: 40, roll: 0, ...c });
const run = (keys: Key[], f: number) => {
  let cur = full(keys[0].s(f));
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    cur = k.cut ? full(k.s(f)) : mix(cur, full(k.s(f)), glide((f - k.f) / (k.dur ?? 24)));
  }
  return cur;
};
const T = (f: number) => f / FPS;

const pushK = (f: number, f0: number, rate: number, punch = 0, n = 35) => {
  const x = Math.max(0, f - f0);
  let s = rate * x;
  if (punch > rate) {
    for (let i = 0; i < Math.min(x, n); i++) {
      s += (punch - rate) * Math.max(0, Math.min(1, (i + 0.5) / 8, (n - i - 0.5) / 8));
    }
  }
  return Math.exp(-s);
};
const dolly = (pos: V3, look: V3, k: number, rest: Partial<Cam> = {}): Shot => ({
  pos: [look[0] + (pos[0] - look[0]) * k, look[1] + (pos[1] - look[1]) * k, look[2] + (pos[2] - look[2]) * k],
  look,
  ...rest,
});
const zoom = (pos: V3, look: V3, fov: number, k: number, rest: Partial<Cam> = {}): Shot => ({
  pos,
  look,
  fov: (360 / Math.PI) * Math.atan(Math.tan((fov * Math.PI) / 360) * k),
  ...rest,
});
const rolled = (s: (f: number) => Shot, roll: number) => (f: number): Shot => ({ ...s(f), roll });

// ---- Shot framings (continuous creeping push-in on every hold) ----
const S1a = (f: number) => dolly([11, 4.2, -16], [0, 2.0, 0], pushK(f, 0, 0.0022), { fov: 44 });
const S1b = (f: number) => dolly([4.2, 2.1, -8.5], [0, 1.4, 0], pushK(f, 115, 0.0025, 0.006, 35), { fov: 38, roll: -0.04 });

const S2a = (f: number) => zoom([22, 11, -30], [0, 1.5, 0], 44, pushK(f, 225, 0.0018));
const S2b = (f: number) => dolly([8.5, 2.3, -10], [0, 1.6, 0], pushK(f, 385, 0.0022, 0.005, 30), { fov: 38, roll: 0.035 });

const S3a = (f: number) => dolly([-6.5, 2.1, -11], [-2.5, 1.6, -4], pushK(f, 456, 0.002), { fov: 40 });
const S3b = (f: number) => dolly([-1.5, 1.4, -7.2], [0, 1.1, -1.2], pushK(f, 575, 0.0025), { fov: 36, roll: -0.03 });
const S3c = (f: number) => dolly([3.2, 4.8, -11], [0, 4.2, 2], pushK(f, 705, 0.002), { fov: 42, roll: 0.03 });

const S4a = (f: number) => dolly([-4.8, 1.75, -8.2], [-3.5, 1.65, -4.5], pushK(f, 795, 0.0024), { fov: 36 });
const S4b = (f: number) => dolly([-3.2, 1.65, -7.0], [-3.5, 1.65, -4.5], pushK(f, 890, 0.0025, 0.005, 28), { fov: 34, roll: 0.04 });

const S5a = (f: number) => dolly([2.2, 1.6, -7.5], [0, 1.3, -1.0], pushK(f, 960, 0.003, 0.006, 30), { fov: 36 });

const S6a = (f: number) => dolly([12, 4.5, -28], [0, 2.2, -18], pushK(f, 1050, 0.002), { fov: 44 });
const S6b = (f: number) => dolly([3.8, 2.5, -25.5], [1.2, 2.3, -21.5], pushK(f, 1128, 0.0024), { fov: 36 });
const S6c = (f: number) => dolly([-2.1, 2.8, -24.0], [-1.2, 2.3, -22.2], pushK(f, 1180, 0.003, 0.006, 25), { fov: 34, roll: -0.04 });

const S7a = (f: number) => zoom([16, 7.5, -28], [0, 8.5, 0], 46, pushK(f, 1236, 0.0018));
const S7b = (f: number) => dolly([1.8, 2.6, -26], [0, 6.2, -14], pushK(f, 1320, 0.0025), { fov: 42, roll: 0.045 });

const S8a = (f: number) => dolly([-10, 5.2, -32], [0, 7.5, -18], pushK(f, 1398, 0.002), { fov: 44 });
const S8b = (f: number) => dolly([6.8, 2.8, -44.5], [LOT_POS[0], LOT_POS[1] + 0.9, LOT_POS[2]], pushK(f, 1500, 0.0024, 0.006, 35), { fov: 38, roll: -0.04 });

const S9a = (f: number) => dolly([4.2, 2.7, -43.0], [LOT_POS[0] + 0.8, LOT_POS[1] + 1.1, LOT_POS[2]], pushK(f, 1650, 0.0018), { fov: 38 });

const S10a = (f: number) => dolly([-5.5, 3.8, -16], [0, 4.5, -2], pushK(f, 1743, 0.002), { fov: 42, roll: 0.03 });
const S10b = (f: number) => dolly([8.0, 2.4, -12], [0, 1.1, 0], pushK(f, 1868, 0.0022), { fov: 40 });

const S11a = (f: number) => zoom([14, 5.5, -18], [0, 2.2, 0], 40, pushK(f, 1965, 0.0016));

const S12a = (f: number) => dolly([ANALOGY_POS[0] + 3.2, 2.1, ANALOGY_POS[2] - 6.8], [ANALOGY_POS[0] + 0.8, 0.6, ANALOGY_POS[2]], pushK(f, 2085, 0.0018), { fov: 42 });
const S12b = (f: number) => dolly([ANALOGY_POS[0] + 2.4, 1.6, ANALOGY_POS[2] - 5.6], [ANALOGY_POS[0] + 1.6, 0.4, ANALOGY_POS[2]], pushK(f, 2178, 0.0025, 0.006, 30), { fov: 40, roll: -0.03 });

const S13a = (f: number) => dolly([18, 8.2, -26], [0, 3.0, -14], pushK(f, 2259, 0.002), { fov: 44 });
const S13b = (f: number) => dolly([11, 5.5, -33], [0, 2.6, -24], pushK(f, 2350, 0.0022), { fov: 40, roll: 0.03 });

const S14a = (f: number) => dolly([-9.5, 3.0, -14], [0, 1.3, 0], pushK(f, 2454, 0.002), { fov: 42 });
const S14b = (f: number) => dolly([-4.2, 2.1, -9.5], [-1.0, 1.4, -2.0], pushK(f, 2538, 0.0024), { fov: 38 });

const S15a = (f: number) => dolly([PARK_SIGN[0] + 5.2, PARK_SIGN[1] + 1.5, PARK_SIGN[2] - 7.5], [PARK_SIGN[0], PARK_SIGN[1] + 1.2, PARK_SIGN[2]], pushK(f, 2610, 0.0022), { fov: 40 });
const S15b = (f: number) => dolly([PARK_SIGN[0] + 2.6, PARK_SIGN[1] + 1.4, PARK_SIGN[2] - 5.2], [PARK_SIGN[0], PARK_SIGN[1] + 1.3, PARK_SIGN[2]], pushK(f, 2722, 0.0018, 0.005, 32), { fov: 38 });
const S15c = (f: number): Shot => {
  const a = S15b(2775), s = glide((f - 2775) / 90);
  const bPos: V3 = [PARK_SIGN[0] + 14, PARK_SIGN[1] + 9.5, PARK_SIGN[2] - 20];
  const bLook: V3 = [PARK_SIGN[0] + 2, PARK_SIGN[1] + 1.6, PARK_SIGN[2] + 4];
  return {
    pos: [0, 1, 2].map((i) => a.pos[i] + (bPos[i] - a.pos[i]) * s) as V3,
    look: [0, 1, 2].map((i) => a.look[i] + (bLook[i] - a.look[i]) * s) as V3,
    fov: (a.fov ?? 38) + (44 - (a.fov ?? 38)) * s,
    roll: 0,
  };
};

const CAMS: Record<number, Key[]> = {
  1: [{ f: 0, s: S1a }, { f: 115, dur: 30, s: S1b }],
  2: [{ f: 225, s: S2a }, { f: 385, dur: 28, s: S2b }],
  3: [{ f: 456, s: S3a }, { f: 575, cut: true, s: S3b }, { f: 705, cut: true, s: S3c }],
  4: [{ f: 795, s: S4a }, { f: 890, dur: 22, s: S4b }],
  5: [{ f: 960, s: S5a }, { f: 1005, dur: 18, s: rolled(S5a, 0.035) }],
  6: [{ f: 1050, s: S6a }, { f: 1128, cut: true, s: S6b }, { f: 1180, cut: true, s: S6c }],
  7: [{ f: 1236, s: S7a }, { f: 1320, cut: true, s: S7b }],
  8: [{ f: 1398, s: S8a }, { f: 1500, cut: true, s: S8b }],
  9: [{ f: 1650, s: S9a }],
  10: [{ f: 1743, s: S10a }, { f: 1868, cut: true, s: S10b }],
  11: [{ f: 1965, s: S11a }],
  12: [{ f: 2085, s: S12a }, { f: 2178, dur: 22, s: S12b }],
  13: [{ f: 2259, s: S13a }, { f: 2350, dur: 28, s: S13b }],
  14: [{ f: 2454, s: S14a }, { f: 2538, dur: 24, s: S14b }],
  15: [{ f: 2610, s: S15a }, { f: 2722, dur: 28, s: S15b }, { f: 2775, cut: true, s: S15c }],
};

// Impact kicks (7-frame alternating sign, no handheld float)
const KICKS: [number, number][] = [
  [BLAST_T, 1.8], // Main dynamite detonation
  [CAR_SLAM_T, 1.6], // Coffee-table blubber slab flattening parked car roof
  [STOMP_T, 0.9], // Boot stomping ketchup packet
  [SIGN_PLANT_T, 0.5], // Rule sign planted into beach sand
];

export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};

export const camAt = (id: number, f: number): Cam => {
  const c = run(CAMS[id], f), a = kickAt(T(f));
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};

// ---------------- lens: depth of field + foreground framing ----------------
export type Dof = { f: number; dur?: number; cInf: number; focus?: (f: number) => V3 };
export const DOF: Dof[] = [
  { f: 0, cInf: 14, focus: () => WHALE_POS },
  { f: 225, cInf: 0 }, // Beach establishing sharp
  { f: 385, dur: 28, cInf: 12, focus: () => WHALE_POS },
  { f: 456, cInf: 10 }, // Engineers MS
  { f: 705, cInf: 0 }, // Seagulls sky wide sharp
  { f: 795, cInf: 13 }, // Veteran warning CU
  { f: 960, cInf: 12 }, // 20 crates deadpan MS
  { f: 1050, cInf: 0 }, // Crowd retreat wide sharp
  { f: 1180, cInf: 14 }, // Plunger CU
  { f: 1236, cInf: 0 }, // Detonation wide sharp
  { f: 1500, cInf: 10, focus: () => [LOT_POS[0], LOT_POS[1] + 0.9, LOT_POS[2]] }, // Car slam MS
  { f: 1650, cInf: 14 }, // Survivors reaction CU
  { f: 1743, cInf: 0 }, // Seagulls fleeing wide sharp
  { f: 1965, cInf: 6 }, // Golden diagram mild DOF
  { f: 2085, cInf: 11, focus: () => [ANALOGY_POS[0], 0.4, ANALOGY_POS[2]] }, // Ketchup packet analogy
  { f: 2259, cInf: 5 }, // Golden sand-cannon wide
  { f: 2454, cInf: 0 }, // Bulldozer burial sharp
  { f: 2610, cInf: 10, focus: () => [PARK_SIGN[0], PARK_SIGN[1] + 1.3, PARK_SIGN[2]] }, // Memorial Park sign
  { f: 2775, dur: 40, cInf: 0 }, // Final crane pull-out sharp
];

export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? Math.min(1, (f - d.f) / d.dur) : 1;
  return { cInf: p.cInf + (d.cInf - p.cInf) * k, focus: d.focus };
};

export const focusAt = (id: number, f: number): V3 => {
  const d = dofAt(f);
  return d.focus ? d.focus(f) : camAt(id, f).look;
};

export type Fg = { a: number; b: number; kit: string; pos: V3; s?: number; yaw?: number };
export const FOREGROUND: Fg[] = [
  // Driftwood post in lower-left during engineer plan MS
  { a: 456, b: 575, kit: "log_stack", pos: [-5.1, BEACH_Y, -8.2], s: 0.75, yaw: 0.5 },
  // Dune grass clump framing the parking-lot reaction shot
  { a: 1650, b: 1743, kit: "plant_bushDetailed", pos: [2.9, LOT_POS[1], -40.8], s: 0.9, yaw: 0.3 },
  // Coastal bush at lower-right under the Memorial Park sign
  { a: 2610, b: 2775, kit: "plant_bushDetailed", pos: [PARK_SIGN[0] + 1.6, PARK_SIGN[1], PARK_SIGN[2] - 2.6], s: 1.0, yaw: 0.4 },
];
