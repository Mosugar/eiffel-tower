// She wanted to see the Eiffel Tower, so I built it, beam by beam.
// Paris from a hazy afternoon to the night: the Seine, the roofs, the gardens,
// golden light through the iron, the lights climbing, the sparkle, and a message.
// Everything is driven by frame(t): the film is the same every time.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { Water } from "three/addons/objects/Water.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

await document.fonts.load('italic 500 210px "Corm"');
const W = 1080, H = 1290, SS = 1.5;               // drawn 1.5x bigger, shrunk on screen: no shimmer
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(Math.max(x, a), b);
const ease = (t, a, b) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;
const rand = (i, s = 0) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
const loader = new THREE.TextureLoader();

// ---------- the stage ----------
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector("#film"), antialias: true,
  preserveDrawingBuffer: true });
renderer.setPixelRatio(SS);
renderer.setSize(W, H, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xd9d4cc, 0.02);
const camera = new THREE.PerspectiveCamera(50, W / H, 0.02, 600);

// ---------- the sky: a dome with sun, clouds and stars ----------
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: {
    uSun: { value: V(0, 1, 0) }, uTop: { value: new THREE.Color() }, uHorizon: { value: new THREE.Color() },
    uSunCol: { value: new THREE.Color() }, uCloud: { value: new THREE.Color() }, uCloudDark: { value: new THREE.Color() },
    uStars: { value: 0 }, uTime: { value: 0 },
  },
  vertexShader: `varying vec3 vDir;
    void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `varying vec3 vDir;
    uniform vec3 uSun, uTop, uHorizon, uSunCol, uCloud, uCloudDark; uniform float uStars, uTime;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }
    void main() {
      vec3 d = normalize(vDir);
      float h = d.y;
      vec3 col = mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.5));
      if (h < 0.0) col = uHorizon * (1.0 + h * 2.0);
      float s = max(dot(d, uSun), 0.0);
      col += uSunCol * (pow(s, 5.0) * 0.22 + pow(s, 60.0) * 0.9);
      col += uSunCol * smoothstep(0.99955, 0.9997, s) * 8.0;
      if (h > 0.0) {                                   // long streaky clouds lit by the sun
        vec2 p = d.xz / (h + 0.06) * vec2(0.32, 1.25) + vec2(uTime * 0.025, 0.0);
        float c = fbm(p * 1.4);
        c = smoothstep(0.46, 0.84, c) * smoothstep(0.0, 0.12, h);
        vec3 cc = mix(uCloudDark, uCloud, 0.3 + 0.7 * pow(s, 3.0)) + uSunCol * pow(s, 8.0) * 0.7;
        col = mix(col, cc, c * 0.88);
        vec3 g = floor(d * 420.0);
        float r = hash(g.xy + g.z * 7.13);
        if (r > 0.9965) col += uStars * (0.5 + 0.5 * sin(uTime * 3.0 + r * 900.0)) * (1.0 - c) * smoothstep(0.05, 0.3, h);
      }
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), skyMat);
scene.add(sky);

// afternoon haze -> golden hour -> sunset -> blue hour -> night
const C = (h) => new THREE.Color(h);
const DAY = [
  // t, sun elevation (deg), sky top, horizon, sun, cloud, cloud shade, sun light, ambient
  [0, 14, C(0x7f9cbf), C(0xc8bba6), C(0xfff0d6), C(0xece6dc), C(0x8a93a0), 2.0, 0.85],
  [4, 8, C(0x8aa0bc), C(0xe6c497), C(0xffd39a), C(0xf2dcc0), C(0x857f88), 2.2, 0.8],
  [8, 2, C(0x6f84a6), C(0xf3a35a), C(0xff9a40), C(0xffc48a), C(0x6c5a66), 2.3, 0.7],
  [10.5, -2, C(0x3e4c78), C(0xe9876a), C(0xff6a3a), C(0xf2906e), C(0x4a3a52), 0.6, 0.45],
  [12.5, -6, C(0x1c2550), C(0x7a6a8e), C(0xa05050), C(0x6b5878), C(0x2a2440), 0.0, 0.25],
  [15, -12, C(0x070b1e), C(0x1d2440), C(0x301820), C(0x1a1d33), C(0x0c0d18), 0.0, 0.13],
  [20, -14, C(0x05081a), C(0x161c36), C(0x200f18), C(0x14172b), C(0x090a14), 0.0, 0.11],
];
function daylight(t) {
  let i = 0;
  while (i < DAY.length - 2 && t > DAY[i + 1][0]) i++;
  const a = DAY[i], b = DAY[i + 1], k = ease(t, a[0], b[0]);
  const mixC = (j) => a[j].clone().lerp(b[j], k);
  return { elev: lerp(a[1], b[1], k), top: mixC(2), horizon: mixC(3), sun: mixC(4), cloud: mixC(5), shade: mixC(6),
    light: lerp(a[7], b[7], k), ambient: lerp(a[8], b[8], k) };
}
const SUN_AZ = Math.atan2(-0.62, -0.78);           // the sun goes down behind the tower

const sun = new THREE.DirectionalLight(0xffffff, 2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -4.5, right: 4.5, top: 4.5, bottom: -4.5, near: 0.5, far: 30 });
sun.shadow.bias = -0.0004;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xbfd0e6, 0x5a4a3a, 1);
scene.add(hemi);
const bounce = new THREE.PointLight(0xffb070, 0, 2.2, 1.2);   // warm light bounced off the ground, under the iron
bounce.position.set(0, 0.15, 0);
scene.add(bounce);

// ---------- the tower ----------
// 324 m of iron: 1 unit = 100 m. The half width follows an exponential curve.
const halfWidth = (h) => (h < 1.15 ? 0.625 * Math.exp(-h / 0.98) : 0.193 * Math.exp(-(h - 1.15) / 1.32));
const legWidth = (h) => lerp(0.24, 0.11, clamp(h / 1.15));
const LEVELS = [];
for (let h = 0; h < 0.57; h += 0.057) LEVELS.push(h);
for (let h = 0.57; h < 1.15; h += 0.048) LEVELS.push(h);
for (let h = 1.15; h <= 2.77; h += 0.054) LEVELS.push(Math.min(h, 2.76));

const beams = [];                                  // [from, to, thickness]
const beam = (a, b, r) => beams.push([a, b, r * 0.75]);
const panels = [];                                 // the fine lattice inside each face: [a, b, c, d]
const SIGNS = [[1, 1], [-1, 1], [-1, -1], [1, -1]];

function legCorners(h, sx, sz) {
  const o = halfWidth(h), i = o - legWidth(h);
  return [V(sx * o, h, sz * o), V(sx * i, h, sz * o), V(sx * i, h, sz * i), V(sx * o, h, sz * i)];
}
for (const [sx, sz] of SIGNS) {                    // four legs, laced with X braces
  for (let l = 0; l + 1 < LEVELS.length && LEVELS[l + 1] <= 1.15; l++) {
    const A = legCorners(LEVELS[l], sx, sz), B = legCorners(LEVELS[l + 1], sx, sz);
    for (let c = 0; c < 4; c++) {
      const n = (c + 1) % 4;
      beam(A[c], B[c], 0.011);
      beam(A[c], B[n], 0.0045); beam(A[n], B[c], 0.0045);
      beam(A[c], A[n], 0.005);
      panels.push([A[c], A[n], B[n], B[c]]);
    }
  }
}
for (let l = 0; l + 1 < LEVELS.length; l++) {     // above the second floor: one shaft
  if (LEVELS[l] < 1.15) continue;
  const a = halfWidth(LEVELS[l]), b = halfWidth(LEVELS[l + 1]);
  const A = SIGNS.map(([sx, sz]) => V(sx * a, LEVELS[l], sz * a)), B = SIGNS.map(([sx, sz]) => V(sx * b, LEVELS[l + 1], sz * b));
  for (let c = 0; c < 4; c++) {
    const n = (c + 1) % 4;
    beam(A[c], B[c], 0.009);
    beam(A[c], B[n], 0.0035); beam(A[n], B[c], 0.0035);
    beam(A[c], A[n], 0.004);
    panels.push([A[c], A[n], B[n], B[c]]);
  }
}
for (let side = 0; side < 4; side++) {             // the big arches between the legs
  const [sx, sz] = SIGNS[side], [nx, nz] = SIGNS[(side + 1) % 4];
  const p0 = V(sx * 0.4, 0, sz * 0.4), p1 = V(nx * 0.4, 0, nz * 0.4);
  let prevI = null, prevO = null;
  for (let k = 0; k <= 24; k++) {
    const u = k / 24, mid = p0.clone().lerp(p1, u);
    const y = 0.39 * Math.sin(Math.PI * u) + 0.03;
    const pi = V(mid.x, y, mid.z), po = V(mid.x, y + 0.05 + 0.08 * (1 - Math.sin(Math.PI * u)), mid.z);
    if (Math.abs(sx - nx) > 0) { pi.z = po.z = sz * (halfWidth(y) - 0.02); } else { pi.x = po.x = sx * (halfWidth(y) - 0.02); }
    if (prevI) { beam(prevI, pi, 0.008); beam(prevO, po, 0.005); beam(prevI, po, 0.003); }
    beam(pi, po, 0.003);
    prevI = pi; prevO = po;
  }
}
function floorBand(h, depth, r) {                  // girder bands around the floors
  const a = halfWidth(h) + 0.02;
  const lo = SIGNS.map(([sx, sz]) => V(sx * a, h, sz * a)), hi = SIGNS.map(([sx, sz]) => V(sx * a, h + depth, sz * a));
  for (let c = 0; c < 4; c++) {
    const n = (c + 1) % 4;
    beam(lo[c], lo[n], r); beam(hi[c], hi[n], r);
    for (let k = 0; k <= 16; k++) {
      const u = k / 16, p = lo[c].clone().lerp(lo[n], u), q = hi[c].clone().lerp(hi[n], u);
      beam(p, q, r * 0.5);
      if (k < 16) beam(p, hi[c].clone().lerp(hi[n], (k + 1) / 16), r * 0.4);
    }
  }
}
floorBand(0.57, 0.1, 0.007);
floorBand(1.15, 0.05, 0.006);
floorBand(2.76, 0.05, 0.004);

// the iron: darker at the feet, and at night lit from the bottom up
const lit = { value: -1 };
function ironShader(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uLit = lit;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vWy;")
      .replace("#include <worldpos_vertex>", `#include <worldpos_vertex>
        vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        vWy = (modelMatrix * wp).y;`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vWy;\nuniform float uLit;")
      .replace("#include <color_fragment>", "#include <color_fragment>\n diffuseColor.rgb *= mix(0.78, 1.12, smoothstep(0.0, 2.5, vWy));")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance *= (1.0 - smoothstep(uLit - 0.25, uLit, vWy)) * (1.15 - 0.25 * smoothstep(0.0, 3.0, vWy))
          * (0.3 + 0.7 * pow(abs(normal.z), 1.5));`);
  };
  return mat;
}
const iron = ironShader(new THREE.MeshStandardMaterial({ color: 0x6a5442, roughness: 0.62, metalness: 0.35,
  emissive: 0xffa340, emissiveIntensity: 0 }));
const towerBeams = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), iron, beams.length);
{
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0);
  beams.forEach(([a, b, r], i) => {
    const d = b.clone().sub(a), l = d.length();
    q.setFromUnitVectors(up, d.normalize());
    m.compose(a.clone().add(b).multiplyScalar(0.5), q, V(r * 2, l + r, r * 2));
    towerBeams.setMatrixAt(i, m);
  });
}
towerBeams.castShadow = towerBeams.receiveShadow = true;
scene.add(towerBeams);
// the fine lattice: thin crossed bars on each face, see-through
const latticeTex = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  g.strokeStyle = "#fff"; g.lineWidth = 5;
  for (let k = -128; k <= 256; k += 32) {
    g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 128, 128); g.stroke();
    g.beginPath(); g.moveTo(k + 128, 0); g.lineTo(k, 128); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
})();
const latticeMat = ironShader(new THREE.MeshStandardMaterial({ color: 0x6a5442, roughness: 0.7, metalness: 0.3,
  alphaMap: latticeTex, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffa340, emissiveIntensity: 0 }));
{
  const pos = [], uv = [];
  for (const [a, b, c, d] of panels) {
    const w = a.distanceTo(b) / 0.03, h = a.distanceTo(d) / 0.03;
    for (const [p, u, v] of [[a, 0, 0], [b, w, 0], [c, w, h], [a, 0, 0], [c, w, h], [d, 0, h]]) { pos.push(p.x, p.y, p.z); uv.push(u, v); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const lattice = new THREE.Mesh(geo, latticeMat);
  lattice.castShadow = lattice.receiveShadow = true;
  lattice.customDepthMaterial = new THREE.MeshDepthMaterial({ alphaMap: latticeTex, alphaTest: 0.5 });
  scene.add(lattice);
}
// the floors (open in the middle), the restaurants, the top, the antenna, the stone feet
const deck = new THREE.MeshStandardMaterial({ color: 0x4e4036, roughness: 0.8, emissive: 0xffa340, emissiveIntensity: 0 });
const add = (geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
function ringDeck(h, outer, inner, thick) {
  const band = outer - inner;
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(outer * 2, thick, band), deck, 0, h, s * (inner + band / 2));
    add(new THREE.BoxGeometry(band, thick, inner * 2), deck, s * (inner + band / 2), h, 0);
  }
}
ringDeck(0.62, halfWidth(0.6) + 0.02, halfWidth(0.6) - 0.09, 0.02);
ringDeck(1.18, halfWidth(1.17) + 0.015, halfWidth(1.17) - 0.05, 0.015);
const glassTex = (() => {
  const c = document.createElement("canvas");
  c.width = 256; c.height = 32;
  const g = c.getContext("2d");
  g.fillStyle = "#3a3026"; g.fillRect(0, 0, 256, 32);
  for (let x = 0; x < 256; x += 16) { g.fillStyle = "#c9a46a"; g.fillRect(x + 2, 6, 12, 22); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; return t;
})();
const restaurant = new THREE.MeshStandardMaterial({ color: 0x8a7a66, map: glassTex, emissiveMap: glassTex, emissive: 0xffc070,
  emissiveIntensity: 0, roughness: 0.4 });
for (const s of [-1, 1]) {                         // glass pavilions on the first floor
  const r = halfWidth(0.62) - 0.05;
  add(new THREE.BoxGeometry(r * 1.4, 0.05, 0.05), restaurant, 0, 0.66, s * r);
  add(new THREE.BoxGeometry(0.05, 0.05, r * 1.4), restaurant, s * r, 0.66, 0);
}
add(new THREE.BoxGeometry(0.14, 0.09, 0.14), restaurant, 0, 2.83, 0);
add(new THREE.CylinderGeometry(0.035, 0.05, 0.08, 12), deck, 0, 2.92, 0);
add(new THREE.CylinderGeometry(0.006, 0.012, 0.32, 8), deck, 0, 3.12, 0);
const stone = new THREE.MeshStandardMaterial({ color: 0xa89f92, roughness: 0.9 });
for (const [sx, sz] of SIGNS) add(new THREE.BoxGeometry(0.3, 0.04, 0.3), stone, sx * 0.505, 0.02, sz * 0.505);

// ---------- the lights: lamps in the iron, 20,000 bulbs, the beacon ----------
const glowFeet = new THREE.PointLight(0xffb060, 0, 5, 1.5);
glowFeet.position.set(0, 0.6, 0);
scene.add(glowFeet);
const inner = [0.3, 1.0, 1.8, 2.5].map((y) => {
  const l = new THREE.PointLight(0xffa850, 0, 1.6, 1.4);
  l.position.set(0, y, 0);
  scene.add(l);
  return l;
});
const SPARKS = 9000, sparkFrom = [], sparkTo = [], sparkPhase = [], sparkDelay = [];
for (let i = 0; i < SPARKS; i++) {
  const [a, b] = beams[Math.floor(rand(i, 1) * beams.length)];
  const p = a.clone().lerp(b, rand(i, 2));
  sparkFrom.push(p.x, p.y, p.z);
  sparkPhase.push(rand(i, 3));
}
// the message: sample the words "for you" and give each bulb a place in the sky
{
  const c = document.createElement("canvas");
  c.width = 900; c.height = 300;
  const g = c.getContext("2d");
  g.font = 'italic 500 210px "Corm"';
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillStyle = "#fff"; g.fillText("for you", 450, 150);
  const data = g.getImageData(0, 0, 900, 300).data, spots = [];
  for (let y = 0; y < 300; y += 3) for (let x = 0; x < 900; x += 3) if (data[(y * 900 + x) * 4 + 3] > 128) spots.push([x, y]);
  const center = V(0.95, 2.45, -0.55), toCam = V(1.9, 0.14, 3.55).sub(center).setY(0).normalize();
  const right = V(0, 1, 0).cross(toCam).normalize();
  for (let i = 0; i < SPARKS; i++) {
    const [x, y] = spots[Math.floor(rand(i, 8) * spots.length)];
    const p = center.clone().addScaledVector(right, (x - 450) / 900 * 1.8).add(V(0, -(y - 150) / 900 * 1.8, 0));
    sparkTo.push(p.x, p.y, p.z);
    sparkDelay.push(rand(i, 9));
  }
}
const sparkGeo = new THREE.BufferGeometry();
sparkGeo.setAttribute("position", new THREE.Float32BufferAttribute(sparkFrom, 3));
sparkGeo.setAttribute("target", new THREE.Float32BufferAttribute(sparkTo, 3));
sparkGeo.setAttribute("phase", new THREE.Float32BufferAttribute(sparkPhase, 1));
sparkGeo.setAttribute("delay", new THREE.Float32BufferAttribute(sparkDelay, 1));
const sparkMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { uT: { value: 0 }, uOn: { value: 0 }, uFly: { value: 0 } },
  vertexShader: `attribute vec3 target; attribute float phase, delay; uniform float uT, uOn, uFly; varying float vA;
    void main() {
      float k = clamp((uFly - delay * 0.45) / 0.55, 0.0, 1.0);
      k = k * k * (3.0 - 2.0 * k);
      vec3 p = mix(position, target, k) + vec3(0.0, sin(k * 3.14159) * 0.5, 0.0);
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      float f = fract(uT * 2.3 + phase * 17.0);
      float flash = smoothstep(0.0, 0.05, f) * (1.0 - smoothstep(0.05, 0.22, f));
      vA = uOn * mix(flash, 0.3 + 0.2 * sin(uT * 6.0 + phase * 40.0), k);
      gl_PointSize = (1.2 + mix(9.0, 2.6, k) * vA) * (6.0 / -mv.z) * ${SS.toFixed(1)};
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `varying float vA;
    void main() { float d = length(gl_PointCoord - 0.5); if (vA < 0.01 || d > 0.5) discard;
      gl_FragColor = vec4(vec3(1.0, 0.95, 0.85) * 2.0, vA * (1.0 - d * 2.0)); }`,
});
scene.add(new THREE.Points(sparkGeo, sparkMat));
const beamTex = (() => {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 64;
  const g = c.getContext("2d");
  const img = g.createImageData(512, 64);
  for (let x = 0; x < 512; x++) for (let y = 0; y < 64; y++) {
    const u = x / 511, w = 0.08 + 0.92 * u, d = Math.abs(y / 63 - 0.5) * 2 / w;
    const a = Math.exp(-d * d * 4) * Math.pow(1 - u, 1.6) * (d < 1 ? 1 : 0);
    img.data.set([255, 240, 205, Math.round(255 * a)], (y * 512 + x) * 4);
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
})();
const beamMat = new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, opacity: 0, depthWrite: false,
  blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
const beacon = new THREE.Group();
beacon.position.set(0, 2.9, 0);
for (const s of [0, Math.PI]) {
  const arm = new THREE.Group();
  arm.rotation.y = s;
  for (const roll of [0, Math.PI / 2]) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(36, 2.0).translate(18, 0, 0), beamMat);
    plane.rotation.x = roll;
    const tilt = new THREE.Group();
    tilt.rotation.z = 0.035;
    tilt.add(plane);
    arm.add(tilt);
  }
  beacon.add(arm);
}
scene.add(beacon);

// ---------- Paris around it ----------
function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const asphalt = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = "#58534e"; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 4000; i++) { const v = rand(i, 1) > 0.5 ? 255 : 0; g.fillStyle = `rgba(${v},${v},${v},0.05)`; g.fillRect(rand(i, 2) * w, rand(i, 3) * h, 2, 2); }
});
asphalt.repeat.set(160, 160);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 240), new THREE.MeshStandardMaterial({ map: asphalt, roughness: 0.95 }));
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// gardens: real grass, gravel paths, low hedges
const grassTex = await loader.loadAsync("textures/grass.jpg");
grassTex.wrapS = grassTex.wrapT = THREE.RepeatWrapping;
grassTex.colorSpace = THREE.SRGBColorSpace;
const lawn = (w, d, x, z) => {
  const t = grassTex.clone(); t.needsUpdate = true; t.repeat.set(w * 3, d * 3);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: t, color: 0x9bb27a, roughness: 1 }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.004, z); m.receiveShadow = true; scene.add(m); return m;
};
const gravel = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = "#c2b294"; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(90,75,55,${0.12 * rand(i, 4)})`; g.fillRect(rand(i, 5) * w, rand(i, 6) * h, 2, 2); }
});
gravel.repeat.set(10, 30);
const path = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 8.2), new THREE.MeshStandardMaterial({ map: gravel, roughness: 1 }));
path.rotation.x = -Math.PI / 2;
path.position.set(0, 0.002, -4.0);
path.receiveShadow = true;
scene.add(path);
const hedge = new THREE.MeshStandardMaterial({ color: 0x2f4a26, roughness: 1 });
for (let k = 0; k < 4; k++) {                      // the Champ de Mars: four long lawns, hedged
  const x = [-0.85, -0.38, 0.38, 0.85][k], w = k % 3 === 0 ? 0.32 : 0.42;
  lawn(w, 5.6, x, -4.3);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.01, 0.018, 5.6), hedge, x + s * w / 2, 0.009, -4.3);
}
lawn(0.9, 0.8, 0, -1.25);
lawn(1.6, 2.6, -1.35, 5.4); lawn(1.6, 2.6, 1.35, 5.4);   // the Trocadéro gardens
// trees: soft canopies built from a few lumpy balls, a trunk underneath
const treeGeo = (() => {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.006, 0.01, 0.12, 6).translate(0, 0.06, 0).toNonIndexed();
  trunk.setAttribute("color", new THREE.Float32BufferAttribute(new Array(trunk.attributes.position.count * 3).fill(0.32), 3));
  parts.push(trunk);
  for (let k = 0; k < 6; k++) {
    const b = new THREE.IcosahedronGeometry(0.045 + 0.02 * rand(k, 1), 2);
    const p = b.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const n = 1 + 0.22 * (rand(Math.round(p.getX(i) * 997 + p.getY(i) * 131 + p.getZ(i) * 71), k) - 0.5);
      p.setXYZ(i, p.getX(i) * n, p.getY(i) * n, p.getZ(i) * n);
    }
    b.translate((rand(k, 2) - 0.5) * 0.07, 0.15 + rand(k, 3) * 0.06, (rand(k, 4) - 0.5) * 0.07);
    b.setAttribute("color", new THREE.Float32BufferAttribute(Array.from({ length: p.count * 3 }, (_, j) => 0.85 + 0.3 * rand(Math.floor(j / 9), k)), 3));
    parts.push(b);
  }
  const g = mergeGeometries(parts);
  g.computeVertexNormals();
  return g;
})();
const treeSpots = [];
for (const sx of [-1.12, -0.98, 0.98, 1.12]) for (let z = -1.0; z > -7.4; z -= 0.12) treeSpots.push([sx, z, 1.1, 0.9]);
for (let x = -26; x <= 26; x += 0.11) for (const z of [2.12, 3.78]) if (Math.abs(x) > (z < 3 ? 3.2 : 0.3)) treeSpots.push([x, z, 1, 1]);   // the quays
for (let i = 0; i < 70; i++) treeSpots.push([(rand(i, 30) - 0.5) * 4.6, 4.3 + rand(i, 31) * 2.8, 0.9, 1]);                  // the Trocadéro
const BOULEVARDS = [];
for (let z = -20; z <= 20; z += 3.6) if (z < 1.6 || z > 8.6) BOULEVARDS.push(z);
for (const z of BOULEVARDS) for (let x = -20; x <= 20; x += 0.13) if (Math.abs(x) > 1.9) { treeSpots.push([x, z - 0.12, 0.95, 1]); treeSpots.push([x, z + 0.12, 0.95, 1]); }
const trees = new THREE.InstancedMesh(treeGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), treeSpots.length);
treeSpots.forEach(([x, z, s, sq], i) => {
  const k = s * (0.85 + 0.3 * rand(i, 4));
  trees.setMatrixAt(i, new THREE.Matrix4().compose(V(x, 0, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rand(i, 7) * 6),
    V(k, k * (0.9 + 0.3 * rand(i, 8)), k * sq)));
  trees.setColorAt(i, new THREE.Color().setHSL(0.2 + 0.07 * rand(i, 5), 0.3 + 0.15 * rand(i, 9), 0.2 + 0.07 * rand(i, 6)));
});
trees.castShadow = trees.receiveShadow = true;
scene.add(trees);

// the Seine: real water, with the sky and the tower in it
const waterNormals = await loader.loadAsync("textures/waternormals.jpg");
waterNormals.wrapS = waterNormals.wrapT = THREE.RepeatWrapping;
const water = new Water(new THREE.PlaneGeometry(240, 1.5), {
  textureWidth: 768, textureHeight: 768, waterNormals, sunDirection: V(0, 1, 0), sunColor: 0xffffff,
  waterColor: 0x1d2f3a, distortionScale: 0.9, fog: true });
water.rotation.x = -Math.PI / 2;
water.position.set(0, 0.008, 2.95);
water.material.uniforms.size.value = 9;
scene.add(water);
const pool = new Water(new THREE.PlaneGeometry(0.7, 2.4), { textureWidth: 256, textureHeight: 256, waterNormals,
  waterColor: 0x1d2f3a, distortionScale: 0.4, fog: true });
pool.rotation.x = -Math.PI / 2;
pool.position.set(0, 0.006, 5.3);
pool.material.uniforms.size.value = 12;
scene.add(pool);
const quay = new THREE.MeshStandardMaterial({ color: 0xb3a792, roughness: 1 });
for (const z of [2.2, 3.7]) add(new THREE.BoxGeometry(240, 0.1, 0.06), quay, 0, 0.0, z);
add(new THREE.BoxGeometry(0.4, 0.03, 1.55), quay, 0, 0.06, 2.95);   // the Pont d'Iéna
for (const z of [2.55, 2.95, 3.35]) add(new THREE.BoxGeometry(0.44, 0.1, 0.05), quay, 0, 0.0, z);
for (const x of [-7.5, 6.5]) {                    // two more bridges up and down the river
  add(new THREE.BoxGeometry(0.3, 0.03, 1.55), quay, x, 0.06, 2.95);
  for (const z of [2.6, 3.3]) add(new THREE.BoxGeometry(0.33, 0.09, 0.05), quay, x, 0.0, z);
}
for (let k = 0; k < 22; k++) {                     // Chaillot: two curved wings of light stone
  const s = k < 11 ? -1 : 1, j = k % 11, a = s * (0.32 + j * 0.095);
  const wing = add(new THREE.BoxGeometry(0.3, 0.22, 0.26), stone, Math.sin(a) * 2.9, 0.11, 8.2 - Math.cos(a) * 2.9);
  wing.rotation.y = a;
}

// boats on the river, lit at night
const boats = [];
for (let k = 0; k < 2; k++) {
  const b = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.07), new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.6 }));
  hull.castShadow = true;
  b.add(hull);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.025, 0.06), restaurant);
  cabin.position.y = 0.027;
  b.add(cabin);
  b.position.set(0, -0.01, k ? 2.65 : 3.25);
  scene.add(b);
  boats.push(b);
}

// Haussmann Paris: blocks of six-storey stone buildings, zinc mansards, dormers and chimneys
const facadeTex = (night) => canvasTex(512, 512, (g, w, h) => {
  g.fillStyle = night ? "#000" : "#d8cbb2"; g.fillRect(0, 0, w, h);
  if (!night) for (let y = 0; y < h; y += 14) { g.fillStyle = "rgba(120,100,70,0.12)"; g.fillRect(0, y, w, 1); }
  const floors = 6, fh = h / floors;
  for (let f = 0; f < floors; f++) {
    const y0 = h - (f + 1) * fh;                    // floor 0 at the bottom
    if (f === 0) {                                  // shops on the ground floor
      if (night) { for (let s = 0; s < 3; s++) if (rand(s, 77) > 0.3) { g.fillStyle = "#ffb060"; g.fillRect(14 + s * 166, y0 + 18, 140, fh - 24); } continue; }
      g.fillStyle = "#b9ab92"; g.fillRect(0, y0, w, fh);
      for (let s = 0; s < 3; s++) { g.fillStyle = "#2c2a2a"; g.fillRect(14 + s * 166, y0 + 18, 140, fh - 24); g.fillStyle = ["#7a1f1f", "#1f3d5a", "#2d4a2d"][s]; g.fillRect(10 + s * 166, y0 + 8, 148, 10); }
      continue;
    }
    const full = f === 1 || f === 4;
    for (let k = 0; k < 4; k++) {
      const x = 30 + k * 122, wy = y0 + fh * 0.16, ww = 52, wh = fh * 0.68;
      if (night) {
        if (rand(f * 13 + k, 7) > 0.45) { g.fillStyle = `hsl(${30 + 12 * rand(f, k)}, 85%, ${42 + 22 * rand(k, f)}%)`; g.fillRect(x, wy, ww, wh); }
        continue;
      }
      g.fillStyle = "#e9e0cf"; g.fillRect(x - 6, wy - 6, ww + 12, wh + 10);   // stone frame
      g.fillStyle = "#3a4250"; g.fillRect(x, wy, ww, wh);                     // glass
      g.fillStyle = "#e9e5dc"; g.fillRect(x + ww / 2 - 2, wy, 4, wh); g.fillRect(x, wy + wh * 0.35, ww, 3);
      if (!full && rand(f, k) > 0.6) {                                       // a small balcony
        g.fillStyle = "#1e1e20"; g.fillRect(x - 8, wy + wh * 0.7, ww + 16, 3);
        for (let b = x - 8; b < x + ww + 8; b += 6) g.fillRect(b, wy + wh * 0.7, 1.5, wh * 0.3);
      }
    }
    if (!night && full) {                                                    // the long wrought-iron balconies
      g.fillStyle = "#1e1e20"; g.fillRect(0, y0 + fh * 0.16 + fh * 0.68 * 0.7, w, 3);
      for (let b = 0; b < w; b += 6) g.fillRect(b, y0 + fh * 0.16 + fh * 0.68 * 0.7, 1.5, fh * 0.68 * 0.3);
    }
    if (!night && (f === 1 || f === 5)) { g.fillStyle = "rgba(90,70,45,0.35)"; g.fillRect(0, y0 + fh - 4, w, 4); }
  }
}, false);
const zincTex = canvasTex(256, 64, (g, w, h) => {
  g.fillStyle = "#79828d"; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 8) { g.fillStyle = "rgba(30,35,45,0.35)"; g.fillRect(x, 0, 1.5, h); }
});
const wallMat = new THREE.MeshStandardMaterial({ map: facadeTex(false), emissiveMap: facadeTex(true), emissive: 0xffffff,
  emissiveIntensity: 0, roughness: 0.92 });
const roofMat = new THREE.MeshStandardMaterial({ map: zincTex, roughness: 0.55, metalness: 0.35 });
const dormerMat = new THREE.MeshStandardMaterial({ color: 0xd9d3c6, roughness: 0.8, emissive: 0xffb060, emissiveIntensity: 0 });
const brick = new THREE.MeshStandardMaterial({ color: 0xa8705a, roughness: 0.9 });
const units = [], dormers = [], chimneys = [];
const STREET = 0.1, BX = 0.95, BZ = 0.75;
for (let gx = -20; gx <= 20; gx++) for (let gz = -24; gz <= 24; gz++) {
  const cx = gx * (BX + STREET), cz = gz * (BZ + STREET);
  if (Math.abs(cx) < 1.85 && cz > -8.2 && cz < 2.4) continue;          // the tower and the Champ de Mars
  if (cz > 1.75 && cz < 4.15) continue;                                 // the Seine and its quays
  if (Math.abs(cx) < 3.2 && cz > 3.5 && cz < 8.6) continue;             // the Trocadéro
  if (BOULEVARDS.some((z) => Math.abs(cz - z) < 0.5)) continue;          // boulevards with trees
  const d = Math.hypot(cx, cz);
  if (d > 21) continue;
  const near = d < 7.5;
  for (let side = 0; side < 4; side++) {           // buildings all round the block, a courtyard inside
    const len = side % 2 === 0 ? BX : BZ;
    let u = -len / 2, n = 0;
    while (u < len / 2 - 0.08) {
      const w = Math.min(0.17 + 0.12 * rand(gx * 31 + gz + n, side + 3 * gz), len / 2 - u);
      const depth = 0.15, h = 0.19 + 0.03 * rand(gx * 7 + n, gz * 7 + side);
      const mid = u + w / 2;
      let x, z, rot;
      if (side === 0) { x = cx + mid; z = cz - BZ / 2 + depth / 2; rot = Math.PI; }
      else if (side === 2) { x = cx + mid; z = cz + BZ / 2 - depth / 2; rot = 0; }
      else if (side === 1) { x = cx + BX / 2 - depth / 2; z = cz + mid; rot = Math.PI / 2; }
      else { x = cx - BX / 2 + depth / 2; z = cz + mid; rot = -Math.PI / 2; }
      units.push({ x, z, rot, w, depth, h, near });
      if (near) {
        const nd = Math.floor(w / 0.055);
        for (let k = 0; k < nd; k++) dormers.push({ x, z, rot, off: (k - (nd - 1) / 2) * 0.055, h, depth });
        if (rand(units.length, 3) > 0.25) chimneys.push({ x, z, rot, off: (rand(units.length, 4) - 0.5) * w * 0.7, h });
      }
      u += w; n++;
    }
  }
}
function instanced(geo, mat, list, place, shadow = true) {
  const mesh = new THREE.InstancedMesh(geo, mat, list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  list.forEach((it, i) => {
    const [p, s, color] = place(it, i);
    q.setFromAxisAngle(V(0, 1, 0), it.rot);
    mesh.setMatrixAt(i, m.compose(p, q, s));
    if (color) mesh.setColorAt(i, color);
  });
  mesh.castShadow = shadow; mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}
const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const mansard = new THREE.CylinderGeometry(0.42, 0.7071, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);
for (const near of [true, false]) {
  const list = units.filter((u) => u.near === near);
  instanced(box, wallMat, list, (u, i) => [V(u.x, 0, u.z), V(u.w, u.h, u.depth),
    new THREE.Color().setHSL(0.1, 0.18 + 0.12 * rand(i, 5), 0.86 + 0.1 * rand(i, 6))], near);
  instanced(mansard, roofMat, list, (u, i) => [V(u.x, u.h, u.z), V(u.w * 1.41, 0.055, u.depth * 1.41),
    new THREE.Color().setHSL(0.58, 0.06, 0.75 + 0.2 * rand(i, 9))], near);
}
const along = (it, off, out) => {                  // a point on a building, `off` along its street face
  const c = Math.cos(it.rot), s = Math.sin(it.rot);
  return V(it.x + off * c + out * s, 0, it.z - off * s + out * c);
};
instanced(box, dormerMat, dormers, (d) => [along(d, d.off, d.depth * 0.42).setY(d.h + 0.006), V(0.022, 0.03, 0.02), null]);
instanced(box, brick, chimneys, (c) => [along(c, c.off, 0).setY(c.h + 0.03), V(0.018, 0.045, 0.05), null]);

// lamps along the quays and the gardens, cars on the boulevards
const lampPts = [];
for (let x = -30; x <= 30; x += 0.18) lampPts.push(x, 0.07, 2.17, x, 0.07, 3.73);
for (let z = -0.8; z > -7.5; z -= 0.18) lampPts.push(-1.32, 0.06, z, 1.32, 0.06, z);
for (const z of BOULEVARDS) for (let x = -20; x <= 20; x += 0.26) if (Math.abs(x) > 1.9) lampPts.push(x, 0.05, z - 0.2, x, 0.05, z + 0.2);
const lampGeo = new THREE.BufferGeometry();
lampGeo.setAttribute("position", new THREE.Float32BufferAttribute(lampPts, 3));
const lampMat = new THREE.PointsMaterial({ color: 0xffb35c, size: 0.03, transparent: true, opacity: 0, depthWrite: false });
scene.add(new THREE.Points(lampGeo, lampMat));
const CARS = 700, carPos = new Float32Array(CARS * 6), carCol = new Float32Array(CARS * 6);
const carGeo = new THREE.BufferGeometry();
carGeo.setAttribute("position", new THREE.BufferAttribute(carPos, 3));
carGeo.setAttribute("color", new THREE.BufferAttribute(carCol, 3));
const carMat = new THREE.PointsMaterial({ size: 0.022, vertexColors: true, transparent: true, opacity: 0, depthWrite: false });
scene.add(new THREE.Points(carGeo, carMat));
function drive(t) {
  for (let i = 0; i < CARS; i++) {
    const z = BOULEVARDS[i % BOULEVARDS.length], lane = rand(i, 1) > 0.5 ? 1 : -1;
    let x = ((rand(i, 2) * 40 + lane * t * 0.18) % 40 + 40) % 40 - 20;
    if (Math.abs(x) < 1.9) x += 3.8;
    const zz = z + lane * 0.05;
    carPos.set([x, 0.02, zz, x - lane * 0.012, 0.02, zz], i * 6);
    carCol.set(lane > 0 ? [1, 0.95, 0.8, 1, 0.15, 0.1] : [1, 0.15, 0.1, 1, 0.95, 0.8], i * 6);
  }
  carGeo.attributes.position.needsUpdate = true;
  carGeo.attributes.color.needsUpdate = true;
}
drive(0);

// ---------- post: light shafts through the iron, glow ----------
const composer = new EffectComposer(renderer);
composer.setPixelRatio(SS);
composer.setSize(W, H);
composer.addPass(new RenderPass(scene, camera));
const shafts = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uStrength: { value: 0 },
    uColor: { value: new THREE.Color(1, 0.8, 0.5) } },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uSun; uniform float uStrength; uniform vec3 uColor; varying vec2 vUv;
    void main() {
      vec3 base = texture2D(tDiffuse, vUv).rgb;
      if (uStrength <= 0.0) { gl_FragColor = vec4(base, 1.0); return; }
      vec2 st = (vUv - uSun) / 72.0;
      vec2 p = vUv; float acc = 0.0, decay = 1.0;
      for (int i = 0; i < 72; i++) {
        p -= st;
        vec3 c = texture2D(tDiffuse, clamp(p, 0.0, 1.0)).rgb;
        acc += max(dot(c, vec3(0.299, 0.587, 0.114)) - 1.0, 0.0) * decay;
        decay *= 0.972;
      }
      gl_FragColor = vec4(base + uColor * acc * uStrength / 72.0, 1.0);
    }`,
});
composer.addPass(shafts);
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.3, 0.55, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());

// ---------- one long take ----------
const KEYS = [
  [0.0, [6.2, 0.42, 3.0], [0.0, 1.45, 0.4], 44],      // low over the Seine
  [3.0, [3.4, 0.95, 4.6], [0.0, 1.45, 0.0], 46],      // over the Trocadéro gardens
  [5.6, [1.7, 0.75, 1.9], [0.0, 1.2, 0.0], 50],       // across the Pont d'Iéna
  [7.6, [1.35, 0.32, 0.45], [0.0, 0.95, -0.2], 56],   // golden light through the legs
  [9.2, [0.75, 0.14, 0.0], [0.0, 0.7, 0.0], 62],
  [10.4, [0.03, 0.12, 0.03], [0.06, 3.0, 0.05], 70],  // underneath, looking up
  [11.6, [0.0, 0.85, 0.0], [0.03, 3.2, 0.03], 72],    // up through the first floor
  [12.6, [0.0, 0.95, 1.25], [0.0, 1.5, 0.0], 62],     // out, as the lights climb
  [14.4, [0.7, 0.75, 2.7], [0.0, 1.6, 0.0], 50],
  [16.5, [1.2, 0.12, 3.5], [0.0, 1.0, 0.0], 58],     // just above the water: the tower and its reflection
  [20.0, [1.9, 0.14, 3.55], [0.15, 1.15, 0.0], 58],
];
const camPos = new THREE.CatmullRomCurve3(KEYS.map((k) => V(...k[1])), false, "centripetal");
const camAim = new THREE.CatmullRomCurve3(KEYS.map((k) => V(...k[2])), false, "centripetal");
function shoot(t) {
  let i = 0;
  while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
  let s = clamp((t - KEYS[i][0]) / (KEYS[i + 1][0] - KEYS[i][0]));
  s = 0.55 * s + 0.45 * s * s * (3 - 2 * s);
  const u = (i + s) / (KEYS.length - 1);
  camera.position.copy(camPos.getPoint(u));
  const aim = camAim.getPoint(u), dir = aim.clone().sub(camera.position).normalize();
  const k = ease(dir.y, 0.75, 0.97);              // looking straight up: roll the up vector over
  camera.up.copy(V(0, 1, 0).lerp(V(0, 0, -1), k)).normalize();
  camera.lookAt(aim);
  camera.fov = lerp(KEYS[i][3], KEYS[i + 1][3], s);
  camera.updateProjectionMatrix();
}

// ---------- the code, typed live under the film ----------
const TYPED = [
  [0.2, `// she wanted to see the Eiffel Tower
// so I built it, beam by beam`],
  [3.0, `// 324 m of iron on an exponential curve
const halfWidth = (h) => h < 1.15
  ? 0.625 * Math.exp(-h / 0.98)
  : 0.193 * Math.exp(-(h - 1.15) / 1.32);`],
  [5.8, `// four legs, laced with X braces
for (const leg of legs)
  for (const level of LEVELS) {
    beam(leg.corner(level), leg.corner(level.next));
    brace(leg.face, level);   // ${beams.length} beams
  }`],
  [8.6, `// the sun goes down behind the iron
shafts.uniforms.uSun.value = project(sun);
// stand under it and look up
camera.lookAt(0, 3.2, 0);`],
  [11.2, `// dusk: the lights climb the iron
iron.uniforms.uLit.value = ease(t) * 3.3;
paris.windows.emissiveIntensity = night;`],
  [14.0, `// the Seine holds it twice
const seine = new Water(plane, { waterNormals });
// 18:00, on the hour, it sparkles
sparkle.on = clock.minutes === 0;`],
  [17.0, `// and every bulb flies up for her
sparkles.flyTo(text("for you"));

// comment PARIS for the full code`],
];
const KEYWORDS = /^(const|let|for|of|if|else|return|new|true|false)$/;
function highlight(line) {
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  let html = "", rest = line;
  const rules = [[/^\/\/.*/, "c"], [/^("[^"]*"|'[^']*'|`[^`]*`)/, "s"], [/^\d+(\.\d+)?/, "n"],
    [/^[A-Za-z_$][\w$]*(?=\()/, "f"], [/^[A-Za-z_$][\w$]*/, "w"], [/^[=+\-*/<>!&|?:]+/, "o"], [/^\s+/, ""], [/^./, ""]];
  while (rest) {
    for (const [re, cls] of rules) {
      const m = rest.match(re);
      if (!m) continue;
      let c = cls;
      if (c === "w") c = KEYWORDS.test(m[0]) ? "k" : "";
      html += c ? `<span class="${c}">${esc(m[0])}</span>` : esc(m[0]);
      rest = rest.slice(m[0].length);
      break;
    }
  }
  return html;
}
const linesEl = document.querySelector("#lines"), lncol = document.querySelector("#lncol");
function typeCode(t) {
  const seg = TYPED.filter(([s]) => t >= s).pop();
  if (!seg) { linesEl.innerHTML = ""; return; }
  const [start, text] = seg;
  const shown = text.slice(0, Math.floor((t - start) * 62));
  const lines = shown.split("\n");
  const blink = Math.floor(t * 2.2) % 2 === 0 || shown.length < text.length;
  linesEl.innerHTML = lines.map((l, i) =>
    `<div><i>${i + 1}</i>${highlight(l)}${i === lines.length - 1 && blink ? '<span class="cursor"></span>' : ""}</div>`).join("");
  lncol.textContent = `Ln ${lines.length}, Col ${lines[lines.length - 1].length + 1}`;
}

// ---------- one frame ----------
const shade = document.querySelector("#shade");
const clock = document.querySelector("#clock"), hook = document.querySelector("#hook");
const sunScreen = V();
window.frame = (t) => {
  const d = daylight(t);
  const el = THREE.MathUtils.degToRad(d.elev);
  const sunDir = V(Math.cos(el) * Math.cos(SUN_AZ), Math.sin(el), Math.cos(el) * Math.sin(SUN_AZ));
  skyMat.uniforms.uSun.value.copy(sunDir);
  skyMat.uniforms.uTop.value.copy(d.top);
  skyMat.uniforms.uHorizon.value.copy(d.horizon);
  skyMat.uniforms.uSunCol.value.copy(d.sun).multiplyScalar(clamp((d.elev + 6) / 8));
  skyMat.uniforms.uCloud.value.copy(d.cloud);
  skyMat.uniforms.uCloudDark.value.copy(d.shade);
  skyMat.uniforms.uStars.value = ease(t, 12, 15) * 0.9;
  skyMat.uniforms.uTime.value = t;
  scene.fog.color.copy(d.horizon).multiplyScalar(0.92);
  scene.fog.density = lerp(0.006, 0.02, ease(t, 5, 14));
  sun.position.copy(sunDir).multiplyScalar(12);
  sun.color.copy(d.sun);
  sun.intensity = d.light * clamp((d.elev + 1) / 4);
  hemi.color.copy(d.top); hemi.groundColor.copy(d.horizon).multiplyScalar(0.75);
  hemi.intensity = d.ambient;
  bounce.intensity = 1.6 * ease(t, 6, 8.5) * (1 - ease(t, 11, 12));
  renderer.toneMappingExposure = lerp(0.9, 1.25, ease(t, 6, 15));
  water.material.uniforms.time.value = t * 0.35;
  water.material.uniforms.sunDirection.value.copy(sunDir);
  water.material.uniforms.sunColor.value.copy(d.sun).multiplyScalar(clamp(d.elev / 6));
  pool.material.uniforms.time.value = t * 0.3;
  boats[0].position.x = 7 - t * 0.55; boats[1].position.x = -9 + t * 0.45;

  // dusk: the lamps climb the iron, Paris lights up
  lit.value = lerp(-0.3, 3.6, ease(t, 10.8, 14.0));
  iron.emissiveIntensity = latticeMat.emissiveIntensity = 0.85 * ease(t, 10.8, 11.6);
  deck.emissiveIntensity = 0.9 * ease(t, 12.5, 14);
  restaurant.emissiveIntensity = 1.6 * ease(t, 11, 13);
  dormerMat.emissiveIntensity = 0.5 * ease(t, 11, 14);
  glowFeet.intensity = 1.0 * ease(t, 12, 13.5);
  inner.forEach((l) => { l.intensity = 2.2 * ease(lit.value, l.position.y - 0.2, l.position.y + 0.2); });
  wallMat.emissiveIntensity = 1.2 * ease(t, 10.5, 14);
  lampMat.opacity = ease(t, 10.5, 13);
  carMat.opacity = ease(t, 11, 13.5);
  drive(t);
  // on the hour: the sparkle, the beacon, then every bulb flies up to write it
  sparkMat.uniforms.uT.value = t;
  sparkMat.uniforms.uOn.value = ease(t, 16.0, 16.4);
  sparkMat.uniforms.uFly.value = clamp((t - 17.0) / 2.2);
  beamMat.opacity = 0.32 * ease(t, 14.0, 15.0) * (1 - 0.85 * ease(t, 16.8, 17.8));
  beacon.rotation.y = t * 0.55;
  bloom.strength = lerp(0.3, 0.6, ease(t, 11, 15));

  shoot(t);
  sky.position.copy(camera.position);
  // light shafts, when the sun is low and in front of us
  sunScreen.copy(camera.position).addScaledVector(sunDir, 100).project(camera);
  const facing = sunDir.dot(camera.getWorldDirection(V())) > 0.2;
  shafts.uniforms.uSun.value.set(sunScreen.x * 0.5 + 0.5, sunScreen.y * 0.5 + 0.5);
  shafts.uniforms.uStrength.value = facing ? 2.6 * ease(t, 2, 4.5) * (1 - ease(t, 9.6, 10.6)) : 0;
  shafts.uniforms.uColor.value.copy(d.sun);
  composer.render();

  // HUD: the clock runs from 16:40 to 18:00 exactly when it sparkles
  const minutes = 16 * 60 + 40 + t * (80 / 16.0);
  clock.textContent = `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(Math.floor(minutes % 60)).padStart(2, "0")}`;
  hook.style.opacity = 1 - ease(t, 3.0, 3.7);
  shade.style.opacity = 1 - ease(t, 3.0, 3.9);
  typeCode(t);
};

await document.fonts.ready;
window.ready = true;
