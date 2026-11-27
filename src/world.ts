// 3D world for "Paus Meledak di Oregon (1970)": sky, ocean, wet sand beach, dunes, parking lot, Florence houses,
// 14 m sperm whale, 20 dynamite crates, TV camera & plunger, 1970s cars, golden-hour ketchup packet & boot analogy,
// bulldozer, and Exploding Whale Memorial Park sign.
import * as THREE from "three";
import { Batch, boxGeo, V, lam, house } from "./build";
import { ctex, grassHD, waterNear, waterFar, cloudHD } from "./paint";
import { Pen, fxParkSign } from "./toon";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, LFB, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage } from "./cast";
import {
  FPS, BEACH_Y, WHALE_POS, LOT_POS, ANALOGY_POS, PARK_SIGN, SHOTS,
  camAt, blastState, ketchupState, FOREGROUND, ShotDef, V3,
} from "./story";

const SUN_SHOT: Record<number, { az?: number; el?: number }> = {
  2: { az: 110 }, 11: { az: -55, el: 10 }, 12: { az: -40, el: 14 }, 13: { az: -65, el: 8 },
};

const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const haloTex = () => ctex("sunHalo", 256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4;
    im.data[i] = im.data[i + 1] = im.data[i + 2] = 255;
    im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight;
  private sun: THREE.DirectionalLight;
  private sky: THREE.Mesh;
  private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#b8d0ec", 25, 300);
  private WU: Record<string, THREE.IUniform>;
  private sunDisc: THREE.Sprite;
  private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];

  // Dynamic story props
  private whaleGroup = new THREE.Group();
  private whaleBackHalf = new THREE.Group();
  private cratesGroup = new THREE.Group();
  private carRoof: THREE.Mesh;
  private targetCar = new THREE.Group();
  private bootGroup = new THREE.Group();
  private ketchupPacket: THREE.Mesh;
  private ketchupJet: THREE.Mesh;
  private arrowsGroup = new THREE.Group();
  private dozerGroup = new THREE.Group();
  private parkSignGroup = new THREE.Group();
  private ruleSignGroup = new THREE.Group();
  private plungerHandle: THREE.Mesh;
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4();
  private v = new THREE.Vector3();
  private sph = new THREE.Sphere();

  constructor() {
    const R = this.root;
    // ---- Sky + Lights ----
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() },
      },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);

    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false,
      depthTest: true, transparent: true, blending: THREE.AdditiveBlending,
    }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }

    this.hemi = new THREE.HemisphereLight("#dcecff", "#b49a78", 0.55);
    this.sun = new THREE.DirectionalLight("#fff3e0", 2.8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    R.add(this.hemi, this.sun, this.sun.target);

    this.cloudMaps = {
      day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)),
      golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)),
    };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false })
      );
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d);
      m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK);
      this.clouds.push(m);
      R.add(m);
    }

    // ---- Static Terrain: Beach, Dune Ridge, Asphalt Lot, Coastal Town ----
    const b = new Batch();
    const sandTex = ctex("sandHD", 512, 512, (g, r) => {
      g.fillStyle = "#e5cf9c"; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 600; i++) { g.fillStyle = r() > 0.5 ? "rgba(255,248,225,0.22)" : "rgba(175,145,95,0.18)"; g.fillRect(r() * 512, r() * 512, 6 + r() * 14, 3); }
    });
    const sandM = lam("sandHD", () => ({ map: sandTex }));
    const wetSandM = lam("wetSand", () => ({ color: "#c4ab7a" }));
    const grassM = lam("grassHD", () => ({ map: grassHD() }));
    const aspTex = ctex("asphaltHD", 512, 512, (g, r) => {
      g.fillStyle = "#4d525c"; g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 900; i++) { g.fillStyle = r() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.08)"; g.fillRect(r() * 512, r() * 512, 3, 3); }
      g.fillStyle = "#e8e4d8"; g.fillRect(248, 0, 16, 512);
    });
    const asphaltM = lam("asphalt", () => ({ map: aspTex }));
    const woodM = lam("woodProp", () => ({ color: "#9c6b42" }));
    const redM = lam("redProp", () => ({ color: "#cc3b32" }));
    const darkM = lam("darkProp", () => ({ color: "#2d3038" }));

    // Beach sand (-200..200 x, -25..15 z)
    b.add(boxGeo(V(-260, -1, -26), V(260, BEACH_Y, 16), 8), sandM);
    b.add(boxGeo(V(-260, -0.95, 6), V(260, BEACH_Y + 0.03, 18), 8), wetSandM);
    // Dune ridge & parking lot behind beach
    b.add(boxGeo(V(-260, -1, -26), V(260, BEACH_Y + 2.1, -18), 8), sandM);
    b.add(boxGeo(V(-260, -1, -220), V(260, BEACH_Y + 2.2, -26), 8), grassM);
    b.add(boxGeo(V(-26, BEACH_Y + 2.15, -52), V(26, BEACH_Y + 2.24, -30), 4), asphaltM);

    // Coastal Oregon houses in background (clear of camera rays)
    for (let i = 0; i < 6; i++) {
      house(b, -42 - i * 14, -56, 0, 8, 7, 7, i, BEACH_Y + 2.2);
      house(b, 38 + i * 14, -56, 0, 8, 7, 7, i + 2, BEACH_Y + 2.2);
    }
    // Distant coastal hills
    const hill = new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2);
    const hm = lam("hillCoast", () => ({ color: "#6aa24e" }));
    for (const [x, z, sx, sy, sz] of [[-180, -160, 140, 38, 90], [160, -170, 150, 42, 100], [0, -240, 220, 48, 100]] as const) {
      b.add(hill, hm, new THREE.Matrix4().compose(V(x, BEACH_Y, z), new THREE.Quaternion(), V(sx, sy, sz)));
    }
    // TV camera on tripod on dune (-21.5 z)
    b.add(boxGeo(V(0.7, BEACH_Y + 2.1, -22.2), V(1.0, BEACH_Y + 3.4, -21.9)), darkM);
    b.add(boxGeo(V(0.55, BEACH_Y + 3.4, -22.3), V(1.15, BEACH_Y + 3.9, -21.7)), darkM);
    // Detonator box on dune
    b.add(boxGeo(V(-1.45, BEACH_Y + 2.1, -22.3), V(-0.95, BEACH_Y + 2.55, -21.9)), redM);
    // Analogy stage floor
    b.add(boxGeo(V(ANALOGY_POS[0] - 12, -0.2, ANALOGY_POS[2] - 12), V(ANALOGY_POS[0] + 12, 0.0, ANALOGY_POS[2] + 12), 4), lam("stageFloor", () => ({ color: "#d6cab5" })));

    // Parked decoy cars in parking lot
    for (const [cx, cz, col] of [[-11, -40, "#c87a4a"], [12, -41, "#6b8fb5"]] as const) {
      const cm = lam("car_" + col, () => ({ color: col }));
      b.add(boxGeo(V(cx - 2.1, LOT_POS[1] + 0.3, cz - 1.0), V(cx + 2.1, LOT_POS[1] + 1.0, cz + 1.0)), cm);
      b.add(boxGeo(V(cx - 1.0, LOT_POS[1] + 1.0, cz - 0.9), V(cx + 1.1, LOT_POS[1] + 1.6, cz + 0.9)), cm);
      for (const wx of [-1.2, 1.2]) for (const wz of [-0.95, 0.95]) {
        b.add(new THREE.CylinderGeometry(0.35, 0.35, 0.25, 12).rotateX(Math.PI / 2), darkM, new THREE.Matrix4().makeTranslation(cx + wx, LOT_POS[1] + 0.35, cz + wz));
      }
    }
    b.build(R);

    // ---- Ocean Water ----
    const wNear = waterNear(), wFar = waterFar();
    for (const t of [wNear, wFar]) { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 16; t.needsUpdate = true; }
    this.WU = {
      wNearC: { value: new THREE.Color() }, wMidC: { value: new THREE.Color() }, wFarC: { value: new THREE.Color() },
      wCrest: { value: new THREE.Color() }, wTrough: { value: new THREE.Color() }, wGlint: { value: new THREE.Color() },
      wShade: { value: new THREE.Vector3(0.5, 0.56, 0.72) }, wNearTex: { value: wNear }, wFarTex: { value: wFar }, wTime: { value: 0 },
    };
    const waterM = new THREE.MeshLambertMaterial({ color: 0xffffff });
    waterM.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.WU);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWP;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", WATER_DECL)
        .replace("#include <map_fragment>", WATER_COL)
        .replace("#include <lights_fragment_begin>", "float sunVis = 1.0;\n" + LFB)
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n  reflectedLight.directDiffuse = diffuseColor.rgb * mix(wShade, vec3(1.0), sunVis);\n  reflectedLight.indirectDiffuse = vec3(0.0);");
    };
    waterM.customProgramCacheKey = () => "ocean1";
    const oceanG = new THREE.PlaneGeometry(1600, 900);
    oceanG.rotateX(-Math.PI / 2);
    const ocean = new THREE.Mesh(oceanG, waterM);
    ocean.position.set(0, BEACH_Y - 0.15, 464);
    ocean.receiveShadow = true;
    R.add(ocean);

    // ---- 3D Sperm Whale (14 m) ----
    const whaleM = lam("whaleSkin", () => ({ color: "#586678" }));
    const bellyM = lam("whaleBelly", () => ({ color: "#8d99a8" }));
    const head = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), whaleM);
    head.scale.set(3.2, 1.32, 1.38);
    head.position.set(-3.0, 1.28, 0);
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), whaleM);
    body.scale.set(4.5, 1.35, 1.45);
    body.position.set(0.2, 1.2, 0);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), darkM);
    eye.position.set(-4.2, 1.4, -1.35);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.2, 1.1), bellyM);
    fin.position.set(-1.2, 0.3, -1.5); fin.rotation.y = 0.4;
    this.whaleGroup.add(head, body, eye, fin);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(1.3, 4.8, 14), whaleM);
    tail.rotation.z = -Math.PI / 2;
    tail.position.set(4.5, 1.1, 0);
    const fluke = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.25, 3.6), whaleM);
    fluke.position.set(6.8, 1.1, 0);
    this.whaleBackHalf.add(tail, fluke);
    this.whaleGroup.add(this.whaleBackHalf);
    this.whaleGroup.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
    R.add(this.whaleGroup);

    // ---- 20 Dynamite Crates ----
    for (let i = 0; i < 20; i++) {
      const crate = new THREE.Group();
      const bx = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.48), woodM);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.14, 0.50), redM);
      crate.add(bx, band);
      const row = Math.floor(i / 7), col = i % 7;
      crate.position.set(-3.2 + col * 0.95, BEACH_Y + 0.22 + (row === 2 ? 0.44 : 0), -2.2 - (row === 1 ? 0.6 : 0));
      crate.castShadow = true; crate.receiveShadow = true;
      this.cratesGroup.add(crate);
    }
    R.add(this.cratesGroup);

    // ---- Plunger Handle ----
    this.plungerHandle = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.35, 0.08), darkM);
    this.plungerHandle.position.set(-1.2, BEACH_Y + 2.7, -22.1);
    R.add(this.plungerHandle);

    // ---- Target Car (Oldsmobile) in Parking Lot ----
    const carM = lam("targetCar", () => ({ color: "#4e9689" }));
    const carBody = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.72, 2.0), carM);
    carBody.position.set(0, 0.65, 0);
    this.carRoof = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.62, 1.75), carM);
    this.carRoof.position.set(0.1, 1.32, 0);
    const glassM = lam("carGlass", () => ({ color: "#6d88b5" }));
    const win = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.36, 1.62), glassM);
    win.position.set(0.1, 1.28, 0);
    const bumperF = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 2.06), lam("chrome", () => ({ color: "#cfd4dc" })));
    bumperF.position.set(-2.22, 0.45, 0);
    const bumperR = bumperF.clone(); bumperR.position.x = 2.22;
    this.targetCar.add(carBody, this.carRoof, win, bumperF, bumperR);
    for (const wx of [-1.3, 1.3]) for (const wz of [-0.95, 0.95]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 12).rotateX(Math.PI / 2), darkM);
      w.position.set(wx, 0.36, wz);
      this.targetCar.add(w);
    }
    this.targetCar.position.set(LOT_POS[0], LOT_POS[1], LOT_POS[2]);
    this.targetCar.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
    R.add(this.targetCar);

    // ---- Golden-Hour Analogy: Ketchup Packet + Giant Boot + Pressure Arrows ----
    const ketTex = ctex("ketchupLbl", 256, 128, (g) => {
      g.fillStyle = "#cc3b32"; g.fillRect(0, 0, 256, 128);
      g.fillStyle = "#f7f3ea"; g.fillRect(28, 22, 200, 84);
      g.fillStyle = "#b82820"; g.font = "bold 34px sans-serif"; g.textAlign = "center"; g.fillText("SAUS", 128, 76);
    });
    this.ketchupPacket = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 0.7), lam("ketMat", () => ({ map: ketTex })));
    this.ketchupPacket.position.set(ANALOGY_POS[0], 0.14, ANALOGY_POS[2]);
    this.ketchupJet = new THREE.Mesh(new THREE.ConeGeometry(0.32, 3.8, 12), redM);
    this.ketchupJet.rotation.z = Math.PI / 2;
    this.ketchupJet.position.set(ANALOGY_POS[0] + 2.5, 0.18, ANALOGY_POS[2]);
    const bootSole = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.32, 0.75), darkM);
    const bootShaft = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.4, 0.7), lam("bootLeather", () => ({ color: "#5c3b24" })));
    bootShaft.position.set(-0.25, 0.85, 0);
    this.bootGroup.add(bootSole, bootShaft);
    this.bootGroup.position.set(ANALOGY_POS[0], 1.2, ANALOGY_POS[2]);
    R.add(this.ketchupPacket, this.ketchupJet, this.bootGroup);

    const arrowM = lam("arrowYel", () => ({ color: "#f5c23b" }));
    for (const [ax, ay, az, rz] of [[0, 3.5, -2.5, 0], [0, 3.8, -5.5, 0.35], [0, 4.2, -9.0, 0.55]] as const) {
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 2.2, 8), arrowM);
      const hd = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.9, 8), arrowM);
      hd.position.y = 1.4;
      const ag = new THREE.Group();
      ag.add(sh, hd);
      ag.position.set(ax, ay, az);
      ag.rotation.x = -rz;
      this.arrowsGroup.add(ag);
    }
    R.add(this.arrowsGroup);

    // ---- Shot 14: Bulldozer + Rule Sign ----
    const dozM = lam("dozerYel", () => ({ color: "#e8a828" }));
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 1.9), dozM);
    cab.position.set(0, 1.3, 0);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.2, 2.6), darkM);
    blade.position.set(1.6, 0.65, 0);
    this.dozerGroup.add(cab, blade);
    this.dozerGroup.position.set(-6.0, BEACH_Y, -1.5);
    R.add(this.dozerGroup);

    const rBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 1.0),
      new THREE.MeshBasicMaterial({ map: ctex("ruleSign", 700, 400, (g) => fxParkSign(new Pen(g), "OREGON RULE", "BURY WHALES ONLY")), alphaTest: 0.5 })
    );
    rBoard.layers.set(NOINK);
    rBoard.position.set(-1.0, BEACH_Y + 1.5, -2.06);
    rBoard.rotation.y = Math.PI;
    const rPost = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.9, 0.14), woodM);
    rPost.position.set(-1.0, BEACH_Y + 0.95, -1.94);
    this.ruleSignGroup.add(rBoard, rPost);
    R.add(this.ruleSignGroup);

    // ---- Shot 15: Exploding Whale Memorial Park Sign ----
    const pBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 1.45),
      new THREE.MeshBasicMaterial({ map: ctex("parkSign", 700, 400, (g) => fxParkSign(new Pen(g))), alphaTest: 0.5 })
    );
    pBoard.layers.set(NOINK);
    pBoard.position.set(PARK_SIGN[0], PARK_SIGN[1] + 1.65, PARK_SIGN[2] - 0.09);
    pBoard.rotation.y = Math.PI;
    const pBack = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.55, 0.1), woodM);
    pBack.position.set(PARK_SIGN[0], PARK_SIGN[1] + 1.65, PARK_SIGN[2]);
    this.parkSignGroup.add(pBoard, pBack);
    for (const sx of [-1.0, 1.0]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.3, 0.16), woodM);
      post.position.set(PARK_SIGN[0] + sx, PARK_SIGN[1] + 1.15, PARK_SIGN[2] + 0.06);
      this.parkSignGroup.add(post);
    }
    R.add(this.parkSignGroup);
  }

  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    const c = camAt(id, Math.floor((s.a + s.b) / 2));
    let fx = c.look[0] - c.pos[0], fz = c.look[2] - c.pos[2];
    const n = Math.hypot(fx, fz) || 1;
    fx /= n; fz /= n;
    const az = THREE.MathUtils.degToRad(SUN_SHOT[id]?.az ?? L.az);
    const el = THREE.MathUtils.degToRad(SUN_SHOT[id]?.el ?? L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az);
    const hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }

  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos);
    cam.up.set(0, 1, 0);
    cam.lookAt(...c.look);
    cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500;
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    cam.layers.enable(NOINK);

    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    const Rr = THREE.MathUtils.clamp(dist * 1.15 + 8, 12, 95);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220);
    this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480;
    sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);

    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term;
    TONE.uBounce.value.set(...K.bounce); TONE.uSat.value = K.sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);

    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color);
    this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;

    const showSun = s.light === "golden";
    this.sunDisc.visible = this.sunHalo.visible = showSun;
    if (showSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position);
      this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i];
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      (m.material as THREE.MeshBasicMaterial).map = this.cloudMaps[s.light][i % 4];
    }

    const W = this.WU, wc = K.water;
    untone(wc.near, W.wNearC.value); untone(wc.mid, W.wMidC.value); untone(wc.far, W.wFarC.value);
    untone(wc.crest, W.wCrest.value); untone(wc.trough, W.wTrough.value); untone(wc.glint, W.wGlint.value);
    W.wShade.value.set(...wc.shade); W.wTime.value = t;

    // ---- Pose Dynamic Story Props ----
    const bs = blastState(id, t);
    this.whaleGroup.visible = id !== 12 && id !== 15;
    this.whaleGroup.position.set(WHALE_POS[0], BEACH_Y - (id === 14 ? 0.65 * Math.min(1, (t - 81.8) / 3.5) : 0), WHALE_POS[2]);
    this.whaleBackHalf.visible = bs.whaleRemain > 0.75;
    this.cratesGroup.visible = id <= 6 && bs.crater < 0.1;
    this.plungerHandle.position.y = BEACH_Y + (t > 40.3 && id === 6 ? 2.55 : 2.72);
    this.carRoof.scale.y = 1 - 0.78 * bs.carDent;
    this.carRoof.position.y = 1.32 - 0.24 * bs.carDent;

    const ks = ketchupState(t);
    this.bootGroup.visible = this.ketchupPacket.visible = this.ketchupJet.visible = id === 12;
    this.bootGroup.position.y = 1.2 - 0.92 * ks.bootDown;
    this.ketchupPacket.scale.y = 1 - 0.65 * ks.bootDown;
    this.ketchupJet.visible = id === 12 && ks.squirt > 0.02;
    this.ketchupJet.scale.set(1, Math.max(0.05, ks.squirt), 1);

    this.arrowsGroup.visible = id === 11 || id === 13;
    this.dozerGroup.visible = id === 14;
    if (id === 14) this.dozerGroup.position.x = -6.5 + Math.min(1, (t - 81.8) / 3.2) * 3.8;
    this.ruleSignGroup.visible = id === 14 && t > 84.8;
    this.parkSignGroup.visible = id === 15;

    // ---- Cast & 2D Effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, { pos: cam.position, right });
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));

    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [480, 800, 0.8];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      a.mesh.castShadow = s.light === "golden";
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;

    let fi = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      if (!this.frustum.intersectsSphere(this.sph.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const fx = this.fx(fi++);
      fx.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      fx.use(!!p.soft);
      fx.mesh.visible = true;
      fx.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) fx.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { fx.mesh.quaternion.copy(cam.quaternion); fx.mesh.rotateZ(p.rot ?? 0); }
      fx.mesh.scale.set(p.w, p.h, 1);
      fused.push(fx);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;

    this.pool.flush();
    for (const a of used) a.bind();
    for (const fx of fused) fx.bind();
    return focus;
  }
}

const WATER_DECL = `#include <common>
varying vec3 vWP;
uniform vec3 wNearC, wMidC, wFarC, wCrest, wTrough, wGlint, wShade;
uniform sampler2D wNearTex, wFarTex;
uniform float wTime;`;
const WATER_COL = `
  vec3 wV = vWP - cameraPosition;
  float wd = length(wV);
  float wDep = asin(clamp(-wV.y / wd, 0.0, 1.0));
  float wf = 1.0 - smoothstep(0.0, 0.42, wDep);
  vec3 wc = mix(mix(wNearC, wMidC, smoothstep(0.0, 0.55, wf)), wFarC, smoothstep(0.55, 1.0, wf));
  vec2 wp = vWP.xz + vec2(0.35 * wTime, 0.0);
  vec4 mk = mix(texture2D(wNearTex, wp / 8.0), texture2D(wFarTex, wp / 40.0 + 0.37), smoothstep(25.0, 90.0, wd));
  wc = mix(wc, wTrough, mk.g * 0.6);
  wc = mix(wc, wCrest, mk.r * 0.7);
  wc = mix(wc, wGlint, mk.b * (0.3 + 0.5 * wf));
  diffuseColor.rgb = wc;`;
