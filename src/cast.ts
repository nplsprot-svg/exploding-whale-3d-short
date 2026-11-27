import * as THREE from "three";
import {
  Pen, bodyFront, bodySide, townsfolk, KID, ENGINEER, VETERAN, CAMERAMAN,
  fxBurst, fxStars, fxSeagull, fxStink, fxExplosion, fxBlubber, fxContact, fxShadow,
  Outfit, Expr, FrontOpts, SideOpts,
} from "./toon";
import { FPS, BEACH_Y, WHALE_POS, LOT_POS, PARK_SIGN, BLAST_T, blastState, SHOTS, V3, clamp01 } from "./story";
import { NOINK } from "./ink";
import { cardShade, blobMaterial, CARD_K } from "./cardshade";

type Entry = { cv: HTMLCanvasElement; tex: THREE.CanvasTexture; w: number; h: number };
export type Req = { key: string; w: number; h: number; k: number; draw: (p: Pen) => void; tex?: THREE.CanvasTexture };

const makeEntry = (w: number, h: number): Entry => {
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return { cv, tex, w, h };
};

export class Pool {
  private live = new Map<string, Entry>();
  private free: Entry[] = [];
  private reqs: Req[] = [];
  req(key: string, w: number, h: number, k: number, draw: (p: Pen) => void) {
    const r: Req = { key: `${w}x${h}|${key}`, w, h, k, draw };
    this.reqs.push(r);
    return r;
  }
  flush() {
    const want = new Map<string, Req[]>();
    for (const r of this.reqs) {
      const l = want.get(r.key);
      if (l) l.push(r);
      else want.set(r.key, [r]);
    }
    for (const [key, e] of this.live) if (!want.has(key)) { this.live.delete(key); this.free.push(e); }
    for (const [key, rs] of want) {
      let e = this.live.get(key);
      if (!e) {
        const r = rs[0], i = this.free.findIndex((x) => x.w === r.w && x.h === r.h);
        e = i >= 0 ? this.free.splice(i, 1)[0] : makeEntry(r.w, r.h);
        const g = e.cv.getContext("2d")!;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, e.w, e.h);
        g.setTransform(r.k, 0, 0, r.k, 0, 0);
        r.draw(new Pen(g));
        e.tex.needsUpdate = true;
        this.live.set(key, e);
      }
      for (const r of rs) r.tex = e.tex;
    }
    this.reqs = [];
  }
}

const blank = (() => { const c = document.createElement("canvas"); c.width = c.height = 2; return new THREE.CanvasTexture(c); })();
export const SU = 0.00216;
const BODY = (() => { const g = new THREE.PlaneGeometry(600 * SU, 1000 * SU); g.translate(0, (975 - 500) * SU, 0); return g; })();
const CARD = new THREE.PlaneGeometry(1, 1);

export class Actor {
  mesh: THREE.Mesh; mat: THREE.MeshLambertMaterial; dmat: THREE.MeshDepthMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = cardShade(new THREE.MeshLambertMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.mat.alphaToCoverage = false;
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(BODY, this.mat);
    this.mesh.customDepthMaterial = this.dmat;
    this.mesh.onBeforeRender = (r) => {
      const rt = r.getRenderTarget();
      CARD_K.uPx.value = (rt ? rt.height : r.domElement.height) / 1920;
    };
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    this.mesh.rotation.order = "YXZ";
    this.mesh.renderOrder = 1;
    this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  bind() { const t = this.r?.tex; if (t) { this.mat.map = t; this.dmat.map = t; } }
}

export class Fx {
  mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; soft: THREE.MeshBasicMaterial; blob: THREE.MeshBasicMaterial; r: Req | null = null;
  constructor(parent: THREE.Object3D) {
    this.mat = new THREE.MeshBasicMaterial({ map: blank, alphaTest: 0.5, side: THREE.DoubleSide });
    this.mat.alphaToCoverage = false;
    this.soft = new THREE.MeshBasicMaterial({ map: blank, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.blob = blobMaterial(blank);
    this.mesh = new THREE.Mesh(CARD, this.mat);
    this.mesh.visible = false;
    this.mesh.layers.set(NOINK);
    parent.add(this.mesh);
  }
  use(soft: boolean) { this.mesh.material = soft ? this.soft : this.mat; }
  bind() {
    const t = this.r?.tex;
    if (!t) return;
    if (this.r!.key.includes("|blob|")) {
      if (t.generateMipmaps) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; }
      this.blob.map = t; this.mesh.material = this.blob; this.mesh.renderOrder = 0.5;
    } else {
      this.mat.map = t; this.soft.map = t; this.mesh.renderOrder = 0;
    }
  }
}

export type Place = {
  key: string; draw: (p: Pen) => void; x: number; y: number; z: number;
  scale?: number; mirror?: boolean; yaw?: number; roll?: number; size?: [number, number, number];
};
export type FxPlace = {
  key: string; cw: number; ch: number; draw: (p: Pen) => void;
  x: number; y: number; z: number; w: number; h: number; flat?: boolean; rot?: number; soft?: boolean;
};
export type CamInfo = { pos: THREE.Vector3; right: THREE.Vector3; sun?: THREE.Vector3 };
export type Stage = { places: Place[]; fx: FxPlace[] };

const hh = (i: number, s = 0) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
const q = (v: number, n = 60) => Math.round(v * n) / n;
const FOLK = [0, 1, 2, 3, 4, 5].map((v) => townsfolk(v));
const tmp = new THREE.Vector3();

const tier = (d: number): [number, number, number] =>
  d < 4 ? [1080, 1800, 1.8] : d < 14 ? [480, 800, 0.8] : [240, 400, 0.4];

const lidAt = (t: number, i: number) => {
  const f = Math.round(t * FPS);
  let s = Math.round(-60 * hh(i, 9));
  for (let n = 0; s <= f && n < 500; n++) {
    const k = f - s;
    if (k >= 0 && k < 4) return [0.5, 1, 1, 0.5][k];
    s += Math.round(18 + 52 * hh(i * 31 + n, 13));
  }
  return 0;
};

const person = (cam: CamInfo, okey: string, o: Outfit, i: number, x: number, y: number, z: number,
  side: boolean, mirror: boolean, fo: FrontOpts, so: SideOpts, scale = 1): Place => {
  const d = cam.pos.distanceTo(tmp.set(x, y + 1.2, z)) / scale;
  const [w, h, k] = tier(d);
  const f2: FrontOpts = { ...fo, seed: (i % 7) + 1 };
  const s2: SideOpts = { ...so, seed: (i % 7) + 1 };
  const key = side ? `S|${okey}|${JSON.stringify(s2)}` : `F|${okey}|${JSON.stringify(f2)}`;
  return {
    key, x, y, z, scale, mirror: side && mirror,
    draw: (p) => (side ? bodySide(p, o, s2) : bodyFront(p, o, f2)),
    size: [w, h, k],
  };
};

const blob = (out: Stage, x: number, y: number, z: number, sc = 1) => {
  out.fx.push({
    key: `blob|contact`, cw: 128, ch: 128, draw: (p) => fxContact(p, "#3a3e5e"),
    x, y: y + 0.02, z, w: 0.58 * sc, h: 0.44 * sc, flat: true,
  });
  out.fx.push({
    key: `blob|shadow`, cw: 128, ch: 256, draw: (p) => fxShadow(p, "#6f749c"),
    x: x - 0.35 * sc, y: y + 0.015, z: z + 0.35 * sc, w: 0.72 * sc, h: 1.5 * sc, flat: true, rot: -0.78,
  });
};

export const stage = (id: number, t: number, cam: CamInfo): Stage => {
  const out: Stage = { places: [], fx: [] };
  const s = SHOTS[id - 1];
  const bs = blastState(id, t);

  // Stink lines over whale before detonation
  if (id === 2 || id === 3 || id === 5) {
    for (let i = 0; i < 3; i++) {
      out.fx.push({
        key: `stink|${q(t % 2, 24)}`, cw: 300, ch: 300, draw: (p) => fxStink(p, t),
        x: WHALE_POS[0] - 2.5 + i * 2.5, y: BEACH_Y + 3.2, z: WHALE_POS[2], w: 1.8, h: 1.8, soft: true,
      });
    }
  }

  // Engineers in shots 3, 5
  if (id === 3 || id === 5) {
    const spots: [number, number][] = [[-2.5, -4.5], [-0.8, -4.8], [1.2, -4.4]];
    spots.forEach(([x, z], i) => {
      const expr: Expr = id === 3 ? (i === 0 ? "grin" : "smile") : "neutral";
      const wave = id === 3 && i === 0 ? q(Math.sin(t * 6), 24) : undefined;
      out.places.push(person(cam, "eng", ENGINEER, i + 10, x, BEACH_Y, z, false, false,
        { mode: "stand", expr, wave, blink: lidAt(t, i + 10) }, {}));
      blob(out, x, BEACH_Y, z);
    });
  }

  // Veteran warning in shot 4
  if (id === 4) {
    out.places.push(person(cam, "vet", VETERAN, 20, -3.5, BEACH_Y, -4.5, false, false,
      { mode: "stand", expr: "nervous", wave: q(Math.sin(t * 10), 24), blink: lidAt(t, 20) }, {}));
    blob(out, -3.5, BEACH_Y, -4.5, 1.1);
  }

  // Seagulls in shot 3 (circling happily) & shot 10 (fleeing in panic)
  if (id === 3 || id === 10) {
    const count = id === 3 ? 6 : 9;
    for (let i = 0; i < count; i++) {
      const u = (t * (id === 10 ? 1.8 : 0.7) + hh(i, 3)) % 1;
      const sx = id === 3 ? Math.sin(t * 0.6 + i) * 7 : -8 + bs.seagullFlee * 26 + hh(i, 1) * 4;
      const sy = id === 3 ? 5.2 + Math.cos(t + i) * 0.6 : 4.2 + bs.seagullFlee * 6 + hh(i, 2) * 2;
      const sz = id === 3 ? 1.5 + Math.cos(t * 0.6 + i) * 4 : -4 - bs.seagullFlee * 18;
      out.fx.push({
        key: `gull|${q(u, 24)}`, cw: 300, ch: 220, draw: (p) => fxSeagull(p, u),
        x: sx, y: sy, z: sz, w: 1.1, h: 0.8,
      });
    }
  }

  // Retreating crowd & TV cameraman in shot 6
  if (id === 6) {
    out.places.push(person(cam, "cam", CAMERAMAN, 30, 1.2, BEACH_Y + 2.1, -21.5, false, false,
      { mode: "stand", expr: "grin", blink: lidAt(t, 30) }, {}));
    out.places.push(person(cam, "eng", ENGINEER, 31, -1.2, BEACH_Y + 2.1, -22.2, false, false,
      { mode: "stand", expr: t > 40.2 ? "shock" : "grin", blink: lidAt(t, 31) }, {}));
    for (let i = 0; i < 10; i++) {
      const x = -5.5 + (i % 5) * 2.4 + (hh(i) - 0.5) * 0.6;
      const z = -23.5 - Math.floor(i / 5) * 1.8;
      out.places.push(person(cam, `f${i % 6}`, FOLK[i % 6], i + 40, x, BEACH_Y + 2.1, z, false, false,
        { mode: "stand", expr: t > 40.5 ? "shock" : "smile", blink: lidAt(t, i + 40) }, {}));
    }
  }

  // Explosion & Blubber Rain cards in shots 1, 7, 8
  if (bs.plume > 0.02) {
    const sc = 7.5 + bs.plume * 9.0;
    out.fx.push({
      key: `exp|${q(bs.plume, 24)}`, cw: 500, ch: 500, draw: (p) => fxExplosion(p, bs.plume),
      x: WHALE_POS[0], y: BEACH_Y + sc * 0.45, z: WHALE_POS[2], w: sc, h: sc, soft: true,
    });
  }
  if (bs.rain > 0.02) {
    for (let i = 0; i < 16; i++) {
      const cycle = ((t * 0.55 + hh(i, 7)) % 1);
      const bx = (hh(i, 1) - 0.5) * 18;
      const bz = -4 - cycle * 38;
      const by = 14.0 * Math.sin(cycle * Math.PI) + 0.6;
      out.fx.push({
        key: `blub|${i % 4}`, cw: 300, ch: 300, draw: (p) => fxBlubber(p, i),
        x: bx, y: by, z: bz, w: 1.2 + (i % 3) * 0.35, h: 1.2 + (i % 3) * 0.35, rot: t * 3 + i,
      });
    }
  }

  // Survivors in shot 9
  if (id === 9) {
    const spots: [number, number][] = [[LOT_POS[0] + 1.6, LOT_POS[2] - 1.2], [LOT_POS[0] + 2.6, LOT_POS[2] - 1.5], [LOT_POS[0] - 1.8, LOT_POS[2] - 1.4]];
    spots.forEach(([x, z], i) => {
      const expr: Expr = i === 0 ? "shock" : "relief";
      out.places.push(person(cam, `f${i}`, FOLK[i], i + 60, x, LOT_POS[1], z, false, false,
        { mode: "stand", expr, blink: lidAt(t, i + 60) }, {}));
      blob(out, x, LOT_POS[1], z);
      if (i === 0) {
        const u = (t * 0.9) % 1;
        out.fx.push({ key: `stars|${q(u, 24)}`, cw: 420, ch: 210, draw: (p) => fxStars(p, u), x, y: LOT_POS[1] + 2.35, z, w: 0.75, h: 0.375 });
      }
    });
  }

  // Memorial Park crowd in shot 15
  if (id === 15) {
    for (let i = 0; i < 12; i++) {
      const kid = i % 4 === 2;
      const side = i % 2 === 0 ? -1 : 1;
      const x = PARK_SIGN[0] + side * (2.0 + Math.floor(i / 2) * 0.85);
      const z = PARK_SIGN[2] - 1.2 - (i % 3) * 1.1;
      const hop = kid ? Math.max(0, Math.sin(t * 7 + i)) * 0.16 : 0;
      const o = kid ? KID : FOLK[i % 6];
      out.places.push(person(cam, kid ? "kid" : `f${i % 6}`, o, i + 90, x, PARK_SIGN[1] + hop, z, false, false,
        { mode: "stand", expr: i % 2 ? "grin" : "laugh", wave: q(Math.sin(t * 8 + i), 24), blink: lidAt(t, i + 90) }, {}, kid ? 0.72 : 1));
      blob(out, x, PARK_SIGN[1], z, kid ? 0.72 : 1);
    }
    if (t > 89.0) {
      const u = ((t - 89.0) * 1.4) % 1;
      out.fx.push({ key: `burst|${q(u, 24)}`, cw: 500, ch: 500, draw: (p) => fxBurst(p, u), x: PARK_SIGN[0] + 1.5, y: PARK_SIGN[1] + 2.4, z: PARK_SIGN[2], w: 1.0, h: 1.0 });
    }
  }

  return out;
};
