/* OpenBengal museum: the building blocks every gallery uses. */
(function () {
'use strict';
const OB = window.OB, T = window.THREE;
if (!T) return;

/* ---------- small maths ---------- */
const tau = OB.tau = Math.PI * 2;
const clamp = OB.clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = OB.lerp = (a, b, t) => a + (b - a) * t;
const ss = OB.ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
OB.damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const V = OB.V = (x, y, z) => new T.Vector3(x, y, z);
// Seeded random numbers, so every visit finds the rooms laid out the same way.
OB.rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* ---------- values shared by every shader ---------- */
OB.uT = { value: 0 }; OB.uRef = { value: null }; OB.uRefOn = { value: 0 };
OB.uRes = { value: new T.Vector2(1, 1) }; OB.uFog = { value: .02 }; OB.uPx = { value: 800 };

/* ---------- materials ---------- */
const std = o => new T.MeshStandardMaterial(Object.assign({ vertexColors: true }, o));
const M = OB.mat = {
  matte: std({ roughness: .88 }), satin: std({ roughness: .42 }), two: std({ roughness: .8, side: T.DoubleSide }),
  metal: std({ roughness: .34, metalness: .85 }),
  glow: new T.MeshBasicMaterial({ vertexColors: true }),
  glass: new T.MeshStandardMaterial({ color: 0xcfe9e2, roughness: .06, transparent: true, opacity: .15, depthWrite: false, side: T.DoubleSide })
};
OB.glow = (c, i = 1) => { const m = new T.MeshBasicMaterial({ color: c }); m.color.multiplyScalar(i); return m; };

/* ---------- Make: many coloured parts merged into one mesh ---------- */
const prim = {}, cached = (k, f) => prim[k] || (prim[k] = f());
const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p = V(0, 0, 0), _s = V(1, 1, 1), _c = new T.Color(), _n = new T.Matrix3(), _v = V(0, 0, 0);
let jit = OB.rng(7);
class Make {
  constructor() { this.a = []; this.base = null; this.tinted = false; }
  at(x = 0, y = 0, z = 0, ry = 0, s = 1) { this.base = new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0)), V(s, s, s)); return this; }
  geo(g, x, y, z, c, o = {}) {
    _e.set(o.rx || 0, o.ry || 0, o.rz || 0, o.order || 'XYZ');
    const m = new T.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(o.sx || 1, o.sy || 1, o.sz || 1));
    if (this.base) m.premultiply(this.base);
    const tint = c === null ? 1 : 0; if (tint) this.tinted = true;
    this.a.push({ g, m, c: tint ? new T.Color(1, 1, 1) : new T.Color(c), j: tint || o.flat ? 1 : .94 + jit() * .12, k: o.k || 1, tint, sh: o.flat ? 0 : .22 });
    return this;
  }
  box(w, h, d, x, y, z, c, o = {}) { return this.geo(cached('b', () => new T.BoxGeometry(1, 1, 1)), x, y, z, c, Object.assign({}, o, { sx: w, sy: h, sz: d })); }
  cyl(rt, rb, h, x, y, z, c, o = {}) { const k = rt / (rb || 1e-3), s = o.seg || 14, a = o.arc || tau; return this.geo(cached('c' + k.toFixed(3) + s + a + !!o.open, () => new T.CylinderGeometry(k, 1, 1, s, 1, !!o.open, 0, a)), x, y, z, c, Object.assign({}, o, { sx: rb || 1e-3, sy: h, sz: rb || 1e-3 })); }
  sph(r, x, y, z, c, o = {}) { const s = o.seg || 14, th = o.th || Math.PI; return this.geo(cached('s' + s + th, () => new T.SphereGeometry(1, s, Math.max(5, s * .6 | 0), 0, tau, 0, th)), x, y, z, c, Object.assign({}, o, { sx: r * (o.sx || 1), sy: r * (o.sy || 1), sz: r * (o.sz || 1) })); }
  tor(R, r, x, y, z, c, o = {}) { return this.geo(new T.TorusGeometry(R, r, o.rs || 7, o.seg || 28, o.arc || tau), x, y, z, c, o); }
  lathe(pts, x, y, z, c, o = {}) { return this.geo(new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), o.seg || 22), x, y, z, c, o); }
  tube(pts, r, c, o = {}) { return this.geo(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : V(...p)), !!o.closed), o.seg || pts.length * 5, r, o.rs || 6, !!o.closed), 0, 0, 0, c, o); }
  rod(a, b, r, c, o = {}) { const A = V(...a), B = V(...b), d = B.clone().sub(A), L = d.length(); _q.setFromUnitVectors(V(0, 1, 0), d.normalize()); const e = new T.Euler().setFromQuaternion(_q); return this.cyl(o.r2 || r, r, L, (A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2, c, Object.assign({ seg: 7 }, o, { rx: e.x, ry: e.y, rz: e.z })); }
  geometry() {
    let nv = 0, ni = 0;
    for (const p of this.a) { nv += p.g.attributes.position.count; ni += p.g.index ? p.g.index.count : p.g.attributes.position.count; }
    const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), C = new Float32Array(nv * 3), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), A = this.tinted ? new Float32Array(nv) : null;
    let v = 0, i = 0;
    for (const p of this.a) {
      const gp = p.g.attributes.position, gn = p.g.attributes.normal, gc = p.g.attributes.color, flip = p.m.determinant() < 0; _n.getNormalMatrix(p.m);
      for (let k = 0; k < gp.count; k++) {
        _v.fromBufferAttribute(gp, k).applyMatrix4(p.m); P[(v + k) * 3] = _v.x; P[(v + k) * 3 + 1] = _v.y; P[(v + k) * 3 + 2] = _v.z;
        _v.fromBufferAttribute(gn, k).applyMatrix3(_n).normalize(); N[(v + k) * 3] = _v.x; N[(v + k) * 3 + 1] = _v.y; N[(v + k) * 3 + 2] = _v.z;
        const s = p.j * p.k * (1 - p.sh + p.sh * (_v.y * .5 + .5)), o = (v + k) * 3;
        C[o] = p.c.r * s * (gc ? gc.getX(k) : 1); C[o + 1] = p.c.g * s * (gc ? gc.getY(k) : 1); C[o + 2] = p.c.b * s * (gc ? gc.getZ(k) : 1);
        if (A) A[v + k] = p.tint;
      }
      const idx = p.g.index, n = idx ? idx.count : gp.count;
      for (let k = 0; k < n; k += 3) { const a = idx ? idx.getX(k) : k, b = idx ? idx.getX(k + 1) : k + 1, c = idx ? idx.getX(k + 2) : k + 2; I[i++] = v + a; I[i++] = v + (flip ? c : b); I[i++] = v + (flip ? b : c); }
      v += gp.count;
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('color', new T.BufferAttribute(C, 3));
    if (A) g.setAttribute('aT', new T.BufferAttribute(A, 1)); g.setIndex(new T.BufferAttribute(I, 1)); return g;
  }
  mesh(mat) { return new T.Mesh(this.geometry(), mat || M.matte); }
}
OB.make = () => new Make();

/* ---------- instances ---------- */
const D = new T.Object3D();
OB.inst = (geo, mat, n, f) => {
  const m = new T.InstancedMesh(geo, mat, n); m.frustumCulled = false; let col = false;
  for (let i = 0; i < n; i++) { D.position.set(0, 0, 0); D.rotation.set(0, 0, 0); D.scale.set(1, 1, 1); const c = f(D, i); D.updateMatrix(); m.setMatrixAt(i, D.matrix); if (c !== undefined) { m.setColorAt(i, _c.set(c)); col = true; } }
  if (col) m.instanceColor.needsUpdate = true; return m;
};
OB.move = (m, f, n = m.count) => { for (let i = 0; i < n; i++) { D.position.set(0, 0, 0); D.rotation.set(0, 0, 0); D.scale.set(1, 1, 1); f(D, i); D.updateMatrix(); m.setMatrixAt(i, D.matrix); } m.instanceMatrix.needsUpdate = true; };
OB.tint = (m, f) => { for (let i = 0; i < m.count; i++) m.setColorAt(i, f(_c, i)); m.instanceColor.needsUpdate = true; };

/* ---------- canvases, textures, lettering ---------- */
const canvas = OB.canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
OB.tex = (w, h, draw, o = {}) => { const t = new T.CanvasTexture(canvas(w, h, draw)); t.colorSpace = o.data ? T.NoColorSpace : T.SRGBColorSpace; t.anisotropy = 4; if (o.rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...o.rep); } return t; };
OB.font = (px, w = 500) => `${w} ${px}px "Anek Bangla","Noto Sans Bengali",sans-serif`;
OB.serif = px => `${px}px "Tiro Bangla","Noto Serif Bengali",Georgia,serif`;
// A line or a short block of text as a flat sign. w is its width in metres.
OB.sign = (str, o = {}) => {
  const px = o.px || 64, pad = o.pad ?? px * .3, f = o.serif ? OB.serif(px) : OB.font(px, o.weight || 500), lines = str.split('\n');
  const g = canvas(8, 8, () => { }).getContext('2d'); g.font = f;
  const W = Math.ceil(Math.max(...lines.map(l => g.measureText(l).width)) + pad * 2), H = Math.ceil(lines.length * px * 1.3 + pad * 2);
  const t = OB.tex(W, H, c => { if (o.bg) { c.fillStyle = o.bg; c.fillRect(0, 0, W, H); } c.font = f; c.textBaseline = 'middle'; c.fillStyle = o.c || '#fff'; c.textAlign = o.left ? 'left' : 'center'; lines.forEach((l, i) => c.fillText(l, o.left ? pad : W / 2, pad + px * .68 + i * px * 1.3)); });
  const mat = new T.MeshBasicMaterial({ map: t, transparent: !o.bg, depthWrite: !!o.bg, side: T.DoubleSide, fog: o.fog !== false, depthTest: !o.top }); mat.color.setScalar(o.i || 1);
  const h = o.h || (o.w ? o.w * H / W : .4), m = new T.Mesh(new T.PlaneGeometry(h * W / H, h), mat); m.userData.ratio = W / H; if (o.top) m.renderOrder = 9; return m;
};
// Extruded letters, from real outlines of the typeface.
const ring = (r, k, dx, dy) => { const a = []; for (let i = 0; i < r.length; i += 2) a.push(new T.Vector2(r[i] * k + dx, r[i + 1] * k + dy)); return a; };
OB.shapes = (polys, k, dx = 0, dy = 0) => polys.map(p => { const s = new T.Shape(ring(p[0], k, dx, dy)); s.holes = p.slice(1).map(h => new T.Path(ring(h, k, dx, dy))); return s; });
const gl = {};
OB.glyph = (set, key, size = 1, depth = .2, o = {}) => cached('g' + set + key + size + depth + !!o.bevel, () => {
  const g = OB.glyphs[set][key], k = size / 1000, e = new T.ExtrudeGeometry(OB.shapes(g.p, k, -g.w * k / 2, -.33 * size), { depth, curveSegments: 1, bevelEnabled: !!o.bevel, bevelSize: size * .008, bevelThickness: size * .012, bevelSegments: 1 });
  e.translate(0, 0, -depth / 2); return e;
});
OB.word = (set, key, size, depth, mat, o) => new T.Mesh(OB.glyph(set, key, size, depth, o), mat);

/* ---------- surfaces drawn once on a canvas ---------- */
const noise = (g, w, h, a, r = OB.rng(3)) => { const d = g.getImageData(0, 0, w, h), p = d.data; for (let i = 0; i < p.length; i += 4) { const n = (r() - .5) * a; p[i] += n; p[i + 1] += n; p[i + 2] += n; } g.putImageData(d, 0, 0); };
const motif = (g, x, y, s, k) => {
  g.save(); g.translate(x, y); g.beginPath();
  if (k === 0) for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * tau / 8); g.moveTo(0, -s * .1); g.quadraticCurveTo(s * .17, -s * .26, 0, -s * .4); g.quadraticCurveTo(-s * .17, -s * .26, 0, -s * .1); g.restore(); }
  else if (k === 1) for (let i = 0; i < 4; i++) { const q = s * (.4 - i * .1); g.moveTo(0, -q); g.lineTo(q, 0); g.lineTo(0, q); g.lineTo(-q, 0); g.closePath(); }
  else if (k === 2) { g.moveTo(-s * .4, s * .3); g.bezierCurveTo(-s * .1, s * .3, -s * .3, -s * .3, s * .02, -s * .3); g.bezierCurveTo(s * .35, -s * .3, s * .3, s * .1, s * .08, s * .06); for (let i = 0; i < 4; i++) { const a = -.6 + i * .5; g.moveTo(-s * .12 + i * s * .1, s * .1 - i * s * .09); g.quadraticCurveTo(s * .25 * Math.cos(a), s * .4 * Math.sin(a), s * .4 * Math.cos(a), s * .3 * Math.sin(a) + s * .1); } }
  else { for (let i = 0; i < 3; i++) { const q = s * (.36 - i * .1); g.moveTo(-q, s * .36); g.lineTo(-q, 0); g.quadraticCurveTo(-q, -q * .8, 0, -q * 1.1); g.quadraticCurveTo(q, -q * .8, q, 0); g.lineTo(q, s * .36); } }
  g.restore();
};
const S = OB.surf = {};
const once = (k, f) => S[k] || (S[k] = f());
// Carved terracotta plaques, the wall of the delta's old temples and mosques.
OB.terracotta = () => once('terra', () => {
  const N = 512, c = N / 4, r = OB.rng(11);
  const draw = bump => (g) => {
    g.fillStyle = bump ? '#808080' : '#b98062'; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      const x = i * c, y = j * c; if (!bump) { g.fillStyle = `rgba(${r() < .5 ? '70,38,24' : '236,180,140'},${r() * .22})`; g.fillRect(x, y, c, c); }
      g.strokeStyle = bump ? '#111' : 'rgba(66,32,20,.75)'; g.lineWidth = 5; g.strokeRect(x, y, c, c);
      g.lineWidth = 3; g.strokeStyle = bump ? '#eee' : 'rgba(244,200,166,.6)'; g.strokeRect(x + 9, y + 9, c - 18, c - 18);
      const k = (i * 2 + j * 3) % 4; g.lineWidth = 4; g.strokeStyle = bump ? '#333' : 'rgba(70,34,20,.7)'; motif(g, x + c / 2 + 1.5, y + c / 2 + 2, c * .98, k); g.stroke(); g.lineWidth = 3; g.strokeStyle = bump ? '#fff' : 'rgba(250,214,184,.8)'; motif(g, x + c / 2, y + c / 2, c * .98, k); g.stroke();
    }
    if (!bump) noise(g, N, N, 26);
  };
  return { map: OB.tex(N, N, draw(false), { rep: [1, 1] }), bump: OB.tex(N, N, draw(true), { rep: [1, 1], data: 1 }) };
});
// Polished red-oxide floor with a black border, as in old houses across Bengal.
OB.oxide = () => once('oxide', () => OB.tex(512, 512, (g, w) => { g.fillStyle = '#8a3a28'; g.fillRect(0, 0, w, w); const r = OB.rng(5); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(${r() < .5 ? '50,16,10' : '205,104,76'},${r() * .06})`; g.beginPath(); g.arc(r() * w, r() * w, 20 + r() * 90, 0, tau); g.fill(); } g.strokeStyle = '#170c09'; g.lineWidth = 16; g.strokeRect(26, 26, w - 52, w - 52); g.lineWidth = 3; g.strokeRect(46, 46, w - 92, w - 92); noise(g, w, w, 12); }, { rep: [1, 1] }));
OB.planks = () => once('planks', () => OB.tex(512, 512, (g, w) => { const r = OB.rng(9); for (let i = 0; i < 8; i++) { g.fillStyle = `hsl(${22 + r() * 8},${34 + r() * 12}%,${20 + r() * 9}%)`; g.fillRect(0, i * 64, w, 64); for (let k = 0; k < 26; k++) { g.strokeStyle = `rgba(0,0,0,${r() * .22})`; g.beginPath(); const y = i * 64 + r() * 64; g.moveTo(0, y); g.bezierCurveTo(150, y + r() * 8 - 4, 340, y + r() * 8 - 4, w, y); g.stroke(); } g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, i * 64, w, 3); g.fillRect(r() * w, i * 64, 3, 64); } }, { rep: [1, 1] }));
OB.plaster = (c = '#d8dccb', a = 16) => once('pl' + c, () => OB.tex(256, 256, (g, w) => { g.fillStyle = c; g.fillRect(0, 0, w, w); const r = OB.rng(4); for (let i = 0; i < 46; i++) { const x = r() * w, y = r() * w, q = 20 + r() * 60, c2 = r() < .6 ? '0,0,0' : '255,255,255', a2 = r() * .07; [-w, 0, w].forEach(ox => [-w, 0, w].forEach(oy => { const d = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, q); d.addColorStop(0, `rgba(${c2},${a2})`); d.addColorStop(1, `rgba(${c2},0)`); g.fillStyle = d; g.fillRect(x + ox - q, y + oy - q, q * 2, q * 2); })); } noise(g, w, w, a); }, { rep: [1, 1] }));
OB.earth = (c = '#4a3a26') => once('ea' + c, () => OB.tex(256, 256, (g, w) => { g.fillStyle = c; g.fillRect(0, 0, w, w); const r = OB.rng(8); for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(${r() < .6 ? '0,0,0' : '255,230,180'},${r() * .14})`; g.beginPath(); g.ellipse(r() * w, r() * w, 1 + r() * 7, 1 + r() * 4, r() * 3, 0, tau); g.fill(); } noise(g, w, w, 22); }, { rep: [1, 1] }));
// Jamdani cloth: rows of small woven flowers and a heavy border.
OB.jamdani = (bg = '#f3f5ee', fg = '#1f3f8f', bd = '#c98a1b') => once('ja' + bg + fg, () => OB.tex(512, 512, (g, w) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, w); g.strokeStyle = 'rgba(0,0,0,.05)'; for (let i = 0; i < w; i += 3) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, w); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); }
  g.fillStyle = fg; for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) { const x = 32 + i * 64 + (j % 2) * 32, y = 34 + j * 64; for (let k = -3; k <= 3; k++) { const n = 4 - Math.abs(k); for (let q = -n; q <= n; q += 2) g.fillRect(x + q * 3.4 - 2, y + k * 4 - 1, 5, 3); } g.fillRect(x - 1, y + 14, 2, 10); }
  g.fillStyle = bd; g.fillRect(0, 404, w, 108); g.fillStyle = bg; for (let i = 0; i < 16; i++) { const x = 16 + i * 32; g.beginPath(); g.moveTo(x, 414); g.lineTo(x + 13, 440); g.lineTo(x, 466); g.lineTo(x - 13, 440); g.fill(); g.fillRect(x - 15, 476, 30, 4); g.fillRect(x - 15, 486, 12, 12); }
}, { rep: [1, 1] }));
// Alpona: the white rice-paste drawing made on floors for a welcome.
OB.alpona = (c = '#eef5ea') => once('al' + c, () => OB.tex(1024, 1024, (g, w) => {
  g.translate(w / 2, w / 2); g.strokeStyle = g.fillStyle = c; g.lineWidth = 5; g.lineCap = 'round';
  [70, 150, 330, 470].forEach((r, i) => { g.lineWidth = i > 1 ? 7 : 4; g.beginPath(); g.arc(0, 0, r, 0, tau); g.stroke(); });
  const petals = (n, a, b, wd, fill) => { for (let i = 0; i < n; i++) { g.save(); g.rotate(i * tau / n); g.beginPath(); g.moveTo(0, -a); g.bezierCurveTo(wd, -a - (b - a) * .35, wd * .8, -b + 10, 0, -b); g.bezierCurveTo(-wd * .8, -b + 10, -wd, -a - (b - a) * .35, 0, -a); fill ? g.fill() : g.stroke(); g.restore(); } };
  petals(8, 14, 64, 20, true); petals(12, 78, 144, 24); petals(16, 160, 318, 44); petals(16, 200, 280, 16, true);
  for (let i = 0; i < 32; i++) { g.save(); g.rotate(i * tau / 32); g.beginPath(); g.arc(0, -400, 26, .3, 5.4); g.stroke(); g.beginPath(); g.arc(0, -400, 7, 0, tau); g.fill(); g.beginPath(); g.arc(0, -500, 6, 0, tau); g.fill(); g.restore(); }
}));

/* ---------- floors and water that reflect the room ---------- */
OB.drops = Array.from({ length: 6 }, () => new T.Vector3(0, 0, -99));
OB.floorMat = (o = {}) => {
  const m = new T.MeshStandardMaterial({ color: o.c ?? 0xffffff, map: o.map || null, roughness: o.rough ?? .5, envMapIntensity: .25 });
  const U = m.userData.U = { uMir: { value: o.mirror ?? .6 }, uRip: { value: o.ripple || 0 }, uLod: { value: o.lod ?? 1.6 }, uF0: { value: o.f0 ?? .12 }, uDrop: { value: OB.drops } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { tRef: OB.uRef, uRes: OB.uRes, uT: OB.uT, uRefOn: OB.uRefOn });
    s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n vW=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = `varying vec3 vW;uniform sampler2D tRef;uniform vec2 uRes;uniform float uMir,uRip,uLod,uF0,uT,uRefOn;uniform vec3 uDrop[6];
vec2 rip(vec2 q){vec2 d=vec2(0.);d+=vec2(.8,.6)*cos(dot(q,vec2(.8,.6))*2.1+uT*1.3)*.5;d+=vec2(-.5,.86)*cos(dot(q,vec2(-.5,.86))*3.7-uT*1.7)*.35;d+=vec2(.2,-.98)*cos(dot(q,vec2(.2,-.98))*6.3+uT*2.3)*.28;d+=vec2(-.95,-.3)*cos(dot(q,vec2(-.95,-.3))*11.+uT*3.1)*.2;
for(int i=0;i<6;i++){vec2 e=q-uDrop[i].xy;float a=uT-uDrop[i].z,l=length(e);if(a<6.)d+=e/(l+.01)*cos(l*7.-a*9.)*exp(-pow(l-a*1.4,2.)*1.2)*exp(-a*.6)*3.;}return d;}
` + s.fragmentShader.replace('#include <opaque_fragment>', `{vec3 Q=cameraPosition-vW;float ds=length(Q);float fr=uF0+(1.-uF0)*pow(1.-clamp(Q.y/ds,0.,1.),4.);vec2 dd=uRip>0.?rip(vW.xz)*uRip*vec2(.5,1.)/(1.+ds*.12):vec2(0.);
vec3 rf=textureLod(tRef,clamp(gl_FragCoord.xy/uRes+dd,.001,.999),uLod).rgb;outgoingLight=mix(outgoingLight,rf,clamp(fr*uMir*uRefOn,0.,1.));}
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'floor'; return m;
};
OB.floor = (R, o = {}) => {
  const w = o.w || R.w, l = o.len || R.len; if (o.map && o.rep) { o.map = o.map.clone(); o.map.repeat.set(...o.rep); o.map.needsUpdate = true; }
  const m = new T.Mesh(new T.PlaneGeometry(w, l), OB.floorMat(o)); m.rotation.x = -Math.PI / 2; m.position.set(0, o.y || 0, o.z ?? -R.len / 2); m.userData.floor = true; R.add(m); R.floorMesh = m; return m;
};

/* ---------- cloth, flags and veils that move in the air ---------- */
OB.clothMat = (o = {}) => {
  const m = new T.MeshStandardMaterial(Object.assign({ side: T.DoubleSide, roughness: .85 }, o.mat)); const U = m.userData.U = { uA: { value: o.amp ?? .25 }, uF: { value: o.f ?? 2 }, uS: { value: o.speed ?? 1.6 }, uPin: { value: o.pin ?? 0 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { uT: OB.uT });
    s.vertexShader = 'uniform float uT,uA,uF,uS,uPin;\n' + s.vertexShader.replace('#include <beginnormal_vertex>', `vec2 cu=uv;float fre=uPin<.5?cu.x:1.-cu.y;float w0=(modelMatrix[3].x+modelMatrix[3].z)*.7;float a1=(uPin<.5?cu.x*1.:cu.x)*uF*6.283-uT*uS+w0+cu.y*1.3,a2=cu.y*uF*3.7+uT*uS*.7+cu.x*2.+w0;
float wz=(sin(a1)+.5*sin(a2))*uA*fre;float dx=cos(a1)*uF*6.283*uA*fre;vec3 objectNormal=normalize(vec3(-dx*.35,-cos(a2)*uA*fre,1.));`).replace('#include <begin_vertex>', 'vec3 transformed=position+vec3(0.,0.,wz);');
  };
  m.customProgramCacheKey = () => 'cloth'; return m;
};
// Cloth that hangs still in deep folds
OB.drape = (w, h, c, folds = 7, amp = .13) => { const g = new T.PlaneGeometry(w, h, 90, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / w, y = p.getY(i) / h; p.setZ(i, Math.sin(x * folds * tau + y * 1.2) * amp * (.55 + .45 * (.5 - y)) + Math.sin(x * folds * 2.3 * tau) * amp * .25); p.setX(i, p.getX(i) * (1 - .1 * (.5 - y) * Math.cos(x * 3))); } g.computeVertexNormals(); return new T.Mesh(g, new T.MeshStandardMaterial({ color: c, side: T.DoubleSide, roughness: .9 })); };
OB.cloth = (w, h, o) => new T.Mesh(new T.PlaneGeometry(w, h, 26, 16), OB.clothMat(o));
OB.flagTex = y71 => once('flag' + y71, () => OB.tex(500, 300, (g, w, h) => {
  g.fillStyle = '#00594a'; g.fillRect(0, 0, w, h); g.fillStyle = '#e8263c'; g.beginPath(); g.arc(225, 150, 100, 0, tau); g.fill();
  if (y71) { g.fillStyle = '#f2b51d'; OB.geo.BD.forEach(p => { g.beginPath(); for (let i = 0; i < p[0].length; i += 2) g.lineTo(225 + (p[0][i] - 330) * .029, 150 - (p[0][i + 1] + 100) * .029); g.fill(); }); }
}));
OB.flag = (w, y71, o = {}) => { const g = new T.Group(), h = w * .6, H = o.pole || h * 3, c = OB.cloth(w, h, { amp: w * .07, f: 1.1, speed: 4, mat: { map: OB.flagTex(!!y71) } }); c.position.set(w / 2, H - h / 2 - .05, 0); g.add(c, OB.make().cyl(.03 * w, .04 * w, H, 0, H / 2, 0, 0xb9a06a, { seg: 8 }).sph(.06 * w, 0, H, 0, 0xe0c070).mesh(M.metal)); g.cloth = c; return g; };

/* ---------- points of light, dust, rain, embers ---------- */
OB.points = (n, f, o = {}) => {
  const P = new Float32Array(n * 3), C = new Float32Array(n * 3), Z = new Float32Array(n), H = new Float32Array(n), r = OB.rng(o.seed || 21);
  for (let i = 0; i < n; i++) { const a = f(i, r); P.set([a[0], a[1], a[2]], i * 3); _c.set(a[3] ?? o.c ?? 0xffe0a0); C.set([_c.r, _c.g, _c.b], i * 3); Z[i] = a[4] ?? o.size ?? .12; H[i] = r(); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('aC', new T.BufferAttribute(C, 3)); g.setAttribute('aS', new T.BufferAttribute(Z, 1)); g.setAttribute('aP', new T.BufferAttribute(H, 1));
  const m = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: o.solid ? T.NormalBlending : T.AdditiveBlending,
    uniforms: { uT: OB.uT, uPx: OB.uPx, uFog: OB.uFog, uAmp: { value: o.amp ?? .1 }, uV: { value: V(...(o.vel || [0, 0, 0])) }, uB: { value: V(...(o.box || [0, 0, 0])) }, uI: { value: o.i ?? 1.6 }, uN: { value: 1 }, uHard: { value: o.hard ? 1 : 0 } },
    vertexShader: `attribute vec3 aC;attribute float aS,aP;uniform float uT,uPx,uFog,uAmp,uN;uniform vec3 uV,uB;varying vec3 vC;varying float vA;
void main(){vec3 p=position;if(uB.y>0.){vec3 h=uB*.5;p=mod(p+h+uV*uT*(.6+.8*fract(aP*7.31)),uB)-h;}p+=uAmp*vec3(sin(uT*.7+aP*40.),cos(uT*.53+aP*61.),sin(uT*.61+aP*25.));vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(aS*uPx/max(.1,-mv.z),0.,90.);float f=uFog*mv.z*.7;vA=exp(-f*f)*step(aP,uN)*smoothstep(.3,1.4,-mv.z);vC=aC*(.78+.22*sin(uT*2.1+aP*50.));}`,
    fragmentShader: `varying vec3 vC;varying float vA;uniform float uI,uHard;void main(){float d=length(gl_PointCoord-.5)*2.;float a=uHard>.5?smoothstep(1.,.7,d):pow(max(0.,1.-d),2.2);if(a*vA<.003)discard;gl_FragColor=vec4(vC*uI,a*vA);}`
  });
  const p = new T.Points(g, m); p.frustumCulled = false; p.U = m.uniforms; return p;
};

/* ---------- people ---------- */
const SK = 0x8d5b3c, HR = 0x15100d;
OB.crowdMat = () => {
  const m = std({ roughness: .86 }), U = m.userData.U = { uWalk: { value: 0 } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, { uT: OB.uT });
    s.vertexShader = 'attribute float aT,aP;uniform float uT,uWalk;\n' + s.vertexShader.replace('#include <color_vertex>', `vColor=color;
#ifdef USE_INSTANCING_COLOR
vColor*=mix(vec3(1.),instanceColor,aT);
#endif`).replace('#include <begin_vertex>', `vec3 transformed=position;float ph=uT*5.6+aP*6.283;float lg=smoothstep(.8,.05,position.y)*uWalk;transformed.z+=sin(ph)*(position.x>0.?1.:-1.)*lg*.3;transformed.y+=abs(cos(ph))*.045*uWalk+max(0.,position.y-1.5)*sin(uT*4.+aP*30.)*.16*uWalk;transformed.x+=sin(uT*1.1+aP*20.)*.02*position.y;`);
  };
  m.customProgramCacheKey = () => 'crowd'; return m;
};
// One stylised figure about 1.65 m tall. Clothes take the colour given to each person.
OB.figure = (k = 'm') => cached('fig' + k, () => {
  const b = OB.make(), leg = k === 's' ? null : k === 'f' ? null : 0xe6e0d0;
  if (k === 'f') b.lathe([[.2, 0], [.21, .05], [.17, .5], [.15, .82], [.13, 1.0]], 0, 0, 0, null, { seg: 9, sz: .8 }).box(.1, .62, .05, .06, 1.02, .1, null, { rz: .55 });
  else b.cyl(.075, .06, .8, .085, .4, 0, leg, { seg: 6 }).cyl(.075, .06, .8, -.085, .4, 0, leg, { seg: 6 });
  if (k !== 'f' && k !== 's') b.lathe([[.2, .5], [.17, .9], [.18, 1.25], [.1, 1.4]], 0, 0, 0, null, { seg: 9, sz: .72 }); else b.lathe([[.13, .8], [.15, 1.05], [.19, 1.28], [.09, 1.4]], 0, 0, 0, null, { seg: 9, sz: .7 });
  b.cyl(.045, .05, .1, 0, 1.42, 0, SK, { seg: 7 }).sph(.11, 0, 1.55, .01, SK, { seg: 9, sy: 1.18 });
  if (k === 's') b.sph(.135, 0, 1.6, 0, null, { seg: 9, th: 1.7, sy: .9 }).box(.24, .3, .12, 0, 1.12, -.17, null); else b.sph(.12, 0, 1.585, -.015, HR, { seg: 9, th: 1.75 }); if (k === 'f') b.sph(.07, 0, 1.52, -.13, HR, { seg: 7 });
  const arm = (s, up) => up ? b.rod([.19 * s, 1.3, 0], [.27 * s, 1.55, .05], .045, null).rod([.27 * s, 1.55, .05], [.22 * s, 1.9, .06], .036, SK).sph(.052, .22 * s, 1.94, .06, SK, { seg: 7 }) : b.rod([.19 * s, 1.3, 0], [.25 * s, 1.02, .03], .045, null).rod([.25 * s, 1.02, .03], [.22 * s, .78, .1], .036, SK);
  if (k === 'open') b.rod([.18, 1.3, 0], [.52, 1.24, 0], .045, null).rod([.52, 1.24, 0], [.84, 1.3, 0], .034, SK).rod([-.18, 1.3, 0], [-.52, 1.24, 0], .045, null).rod([-.52, 1.24, 0], [-.84, 1.3, 0], .034, SK);
  else { arm(1, k === 'up'); arm(-1, k === 'load'); }
  if (k === 'load') b.sph(.23, 0, 1.86, 0, 0xc9b58c, { seg: 9, sy: .75 });
  const g = b.geometry(); return g;
});
// Lighter stand-in for very large crowds.
OB.figureLo = () => cached('figlo', () => OB.make().cyl(.09, .19, 1.32, 0, .68, 0, null, { seg: 5 }).sph(.12, 0, 1.5, 0, SK, { seg: 6 }).sph(.125, 0, 1.54, -.02, HR, { seg: 6, th: 1.6 }).geometry());
OB.crowd = (geo, n, f, walk = 0) => {
  const g = geo.clone(), r = OB.rng(n + 5), a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = r(); g.setAttribute('aP', new T.InstancedBufferAttribute(a, 1));
  const mat = OB.crowdMat(); mat.userData.U.uWalk.value = walk; const m = OB.inst(g, mat, n, (d, i) => f(d, i, r)); m.walk = mat.userData.U.uWalk; return m;
};
OB.wear = [0xb8322b, 0xe0a030, 0xf0ede0, 0x2f6f5e, 0x33509a, 0xd8d4c4, 0x7a2f55, 0x3d3d46, 0xc96a2a, 0x8fb2a4, 0xefe9d8, 0x51331f];

/* ---------- boats ---------- */
OB.hull = (L, W, H, sheer = 1) => cached('h' + [L, W, H, sheer], () => {
  const nu = 30, nv = 12, P = [], C = [], I = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu * 2 - 1, a = Math.abs(u), half = W / 2 * Math.pow(Math.max(0, 1 - Math.pow(a, 2.3)), .72) + .015, top = H * .5 + sheer * H * 1.5 * Math.pow(a, 2.7), keel = -H * .5 + sheer * H * 1.85 * Math.pow(a, 3), t = Math.PI * j / nv;
    P.push(-Math.cos(t) * half, keel + (top - keel) * Math.pow(Math.abs(Math.cos(t)), 1.7), u * L / 2); const s = j % 2 ? .82 : 1; C.push(s, s, s);
    if (i < nu && j < nv) { const q = i * (nv + 1) + j; I.push(q, q + 1, q + nv + 1, q + 1, q + nv + 2, q + nv + 1); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
});
// A country boat: hull, planked deck, arched bamboo shelter, steering oar, and a boatman or a sail when asked.
OB.boat = (o = {}) => {
  const L = o.L || 6, W = o.W || 1.3, H = o.H || .7, b = OB.make(), c = o.c || 0x3a2416, z0 = o.hoodZ ?? 0;
  b.geo(OB.hull(L, W, H, o.sheer || 1), 0, H * .35, 0, c); for (let i = -4; i <= 4; i++) b.box(W * .8 * (1 - Math.abs(i) * .1), .04, L * .07, 0, H * .42, i * L * .08, 0x6b4a2c);
  if (o.hood !== 0) { const R = W * .47, hl = L * (o.hood || .34); b.cyl(R, R, hl, 0, H * .6, z0, 0xa98a55, { open: 1, arc: Math.PI, seg: 14, rx: Math.PI / 2, ry: Math.PI / 2 }); for (let i = 0; i <= 5; i++) b.tor(R + .02, .025, 0, H * .6, z0 - hl / 2 + hl * i / 5, 0x5a3f22, { arc: Math.PI, rs: 5, seg: 12 }); }
  b.rod([W * .3, H * 1.2, -L * .36], [W * .9, -H * .2, -L * .62], .04, 0x7a5a36).box(.05, .5, .24, W * .92, -H * .3, -L * .63, 0x7a5a36);
  if (o.mast) { b.cyl(.04, .06, L * .62, 0, H * .5 + L * .31, L * .14, 0x6a4a2a).rod([-W * .95, H * .5 + L * .56, L * .14], [W * .95, H * .5 + L * .56, L * .14], .03, 0x6a4a2a); }
  const g = new T.Group(); g.add(b.mesh(M.two));
  if (o.man !== 0) { const p = new T.Mesh(OB.figure('m').clone(), M.matte); p.position.set(0, H * .45, -L * .3); p.scale.setScalar(.92); g.add(p); }
  if (o.mast) { const s = OB.cloth(W * 1.8, L * .44, { amp: .12, f: .6, pin: 1, speed: 1.2, mat: { color: o.sail || 0xb5532e } }); s.position.set(0, H * .5 + L * .34, L * .14); g.add(s); }
  if (o.lamp) { const l = new T.Mesh(new T.SphereGeometry(.09, 8, 6), OB.glow(0xffb347, 5)); l.position.set(0, H * 1.35, L * .24); g.add(l); }
  return g;
};

/* ---------- walls, arches, doorways ---------- */
// A cusped, pointed arch, as on the brick mosques and gateways of Bengal.
OB.arch = (a, s, p, cusp = .14) => { const o = [], n = 40; for (let i = 0; i <= n; i++) { const t = i / n, x = -a * Math.cos(t * Math.PI / 2), y = s + (p - s) * Math.pow(Math.sin(t * Math.PI / 2), .86), c = Math.abs(Math.sin(t * Math.PI * 5)) * cusp * Math.sin(Math.PI * Math.min(1, t * 1.15)); o.push([x + c * .5, y - cusp * .4 + c]); } return o.concat(o.slice(0, -1).reverse().map(q => [-q[0], q[1]])); };
const wallMat = (kind, c) => { if (kind === 'terra') { const t = OB.terracotta(); const m = new T.MeshStandardMaterial({ map: t.map.clone(), bumpMap: t.bump.clone(), bumpScale: 2.2, roughness: .9, color: c || 0xffffff }); [m.map, m.bumpMap].forEach(x => { x.repeat.set(.42, .42); x.needsUpdate = true; }); return m; } const t = kind === 'planks' ? OB.planks().clone() : OB.plaster().clone(); t.repeat.set(.25, .25); t.needsUpdate = true; return new T.MeshStandardMaterial({ map: t, color: c || 0xffffff, roughness: .92 }); };
OB.wallMat = wallMat;
OB.doorWall = (R, o = {}) => {
  const w = (o.w || R.w) / 2, h = o.h || R.h, a = o.a || 2.1, sh = new T.Shape(); sh.moveTo(-w, 0); sh.lineTo(-w, h); if (o.curve) for (let i = 0; i <= 24; i++) { const x = -w + 2 * w * i / 24; sh.lineTo(x, h + o.curve * (1 - Math.pow(x / w, 2))); } else sh.lineTo(w, h); sh.lineTo(w, 0);
  const pts = OB.arch(a, o.s || 2.7, o.p || 4.6); sh.lineTo(a, 0); for (let i = pts.length - 1; i >= 0; i--) sh.lineTo(pts[i][0], pts[i][1]); sh.lineTo(-a, 0); sh.lineTo(-w, 0);
  const m = new T.Mesh(new T.ExtrudeGeometry(sh, { depth: .7, bevelEnabled: false, curveSegments: 4 }), wallMat(o.kind || 'plaster', o.c)); m.position.z = (o.z ?? -R.len) - .35; R.add(m);
  const b = OB.make(), tc = o.trim || 0x6d2f1c; [.42, -.42].forEach(dz => { b.tube(pts.map(p => [p[0] * 1.06, p[1] + .1, dz]), .1, tc, { seg: 60 }); [-1, 1].forEach(s => { b.cyl(.2, .24, 2.7, s * (a + .12), 1.35, dz, tc, { seg: 10 }).cyl(.34, .24, .22, s * (a + .12), 2.78, dz, tc, { seg: 10 }).cyl(.28, .36, .2, s * (a + .12), .1, dz, tc, { seg: 10 }); }); b.tube(Array.from({ length: 13 }, (_, i) => { const x = -3.4 + i * 6.8 / 12; return [x, (o.p || 4.6) + .75 - Math.pow(x / 3.4, 2) * .55, dz]; }), .09, tc); });
  const t = b.mesh(); t.position.z = o.z ?? -R.len; R.add(t); return m;
};
// Side walls with pilasters and beams, a ceiling when the room is indoors, and the way out.
OB.hall = (R, o = {}) => {
  const w = R.w / 2, h = R.h, L = R.len, k = o.kind || 'plaster';
  if (o.walls !== 0) { const mat = wallMat(k, o.c); if (k !== 'terra') { mat.map.repeat.set(L * .16, h * .16); } else[mat.map, mat.bumpMap].forEach(x => x.repeat.set(L * .42, h * .42)); [-1, 1].forEach(s => { const m = new T.Mesh(new T.PlaneGeometry(L, h), mat); m.rotation.y = -s * Math.PI / 2; m.position.set(s * w, h / 2, -L / 2); R.add(m); }); }
  const b = OB.make(), tc = o.trim || 0x6d2f1c, n = Math.round(L / (o.gap || 6)); for (let i = 0; i <= n; i++) { const z = -L * i / n; if (o.pil !== 0) [-1, 1].forEach(s => b.box(.35, h, .7, s * (w - .15), h / 2, z, tc).box(.5, .5, .95, s * (w - .2), .25, z, tc).box(.5, .35, .95, s * (w - .2), h - .6, z, tc)); if (o.beams !== 0 && o.ceil !== 0) b.box(R.w, .32, .26, 0, h - .16, z + (L / n) * .5, o.beam || 0x2a1a10); }
  if (o.walls !== 0)[-1, 1].forEach(s => b.box(.12, .5, L, s * (w - .06), .25, -L / 2, tc).box(.16, .14, L, s * (w - .08), h * .62, -L / 2, tc));
  if (b.a.length) R.add(b.mesh());
  if (o.ceil !== 0) { const c = new T.Mesh(new T.PlaneGeometry(R.w, L), new T.MeshStandardMaterial({ color: o.ceilC || 0x1a1410, roughness: 1 })); c.rotation.x = Math.PI / 2; c.position.set(0, h, -L / 2); R.add(c); }
  if (o.door !== 0) OB.doorWall(R, Object.assign({ kind: k, c: o.c, trim: tc }, o.door));
};
// Soft dark patches that sit things on the floor.
OB.shade = (R, list, y = .012, a = .55) => { const t = once('blob', () => OB.tex(128, 128, (g) => { const d = g.createRadialGradient(64, 64, 4, 64, 64, 64); d.addColorStop(0, 'rgba(0,0,0,1)'); d.addColorStop(.5, 'rgba(0,0,0,.55)'); d.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = d; g.fillRect(0, 0, 128, 128); })); const g = new T.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); const m = OB.inst(g, new T.MeshBasicMaterial({ map: t, transparent: true, opacity: a, depthWrite: false, color: 0 }), list.length, (d, i) => { const q = list[i]; d.position.set(q[0], y, q[1]); d.scale.set(q[2], 1, q[3] || q[2]); }); m.renderOrder = 1; R.add(m); return m; };
OB.plinth = (R, x, z, w, h, d, c = 0xdfe5d6) => { const m = OB.make().box(w, h, d, x, h / 2, z, c).box(w + .1, .06, d + .1, x, h, z, c).box(w + .14, .12, d + .14, x, .06, z, 0x1a201c).mesh(M.satin); R.add(m); (R.sh || (R.sh = [])).push([x, z, w * 2, d * 2]); return m; };
OB.caseGlass = (R, x, y, z, w, h, d) => { const g = new T.Mesh(new T.BoxGeometry(w, h, d), M.glass); g.position.set(x, y + h / 2, z); g.renderOrder = 3; R.add(g); const e = OB.make(), t = .025, br = 0xb08a4a; [-1, 1].forEach(a => [-1, 1].forEach(b => { e.box(t, h, t, x + a * w / 2, y + h / 2, z + b * d / 2, br); e.box(w, t, t, x, y + (a > 0 ? h : 0), z + b * d / 2, br); e.box(t, t, d, x + a * w / 2, y + (b > 0 ? h : 0), z, br); })); R.add(e.mesh(M.metal)); return g; };

/* ---------- framed photographs ---------- */
OB.photo = (R, key, x, y, z, ry, w, o = {}) => {
  if (Math.abs(Math.abs(ry) - Math.PI / 2) < .01) x -= Math.sign(x) * .26; // clear of the pilasters
  const p = OB.photos[key], h = w / p.r, g = new T.Group(), f = o.f ?? .1, c = o.c || 0x1a1411, d = .07;
  const b = OB.make(); if (o.mount !== 0) b.box(w + f * 2.4, h + f * 2.4, .03, 0, 0, -.02, 0xe9ede0); const W = w + f * 4.2, H = h + f * 4.2; b.box(W, f, d, 0, H / 2, 0, c).box(W, f, d, 0, -H / 2, 0, c).box(f, H + f, d, W / 2, 0, 0, c).box(f, H + f, d, -W / 2, 0, 0, c).box(W, H, .02, 0, 0, -.045, c);
  if (o.lamp !== 0) b.box(w * .4, .05, .05, 0, H / 2 + .22, .3, 0xb08a4a).rod([0, H / 2, 0], [0, H / 2 + .22, .3], .012, 0xb08a4a); g.add(b.mesh(M.satin));
  const mat = new T.MeshBasicMaterial({ color: 0x223028 }), m = new T.Mesh(new T.PlaneGeometry(w, h), mat); m.position.z = .005; g.add(m); g.position.set(x, y, z); g.rotation.y = ry; R.add(g);
  m.userData.on = () => OB.lightbox && OB.lightbox(key); m.userData.tip = 'Open photograph'; R.pick.push(m); R.photos.push({ key, mat, i: o.i || .92 }); return g;
};
OB.fitTo = (g, s) => { const b = new T.Box3().setFromObject(g), c = b.getCenter(V(0, 0, 0)), z = b.getSize(V(0, 0, 0)), k = s / Math.max(z.x, z.y, z.z); const w = new T.Group(); g.position.sub(c); w.add(g); w.scale.setScalar(k); return w; };
OB.fire = (n = 60, s = 1) => OB.points(n, (i, r) => { const a = r() * tau, q = r() * .16 * s; return [Math.cos(a) * q, r() * 1.1 * s - .5 * s, Math.sin(a) * q, r() < .4 ? 0xffd27a : 0xff6a1e, (.16 + r() * .22) * s]; }, { vel: [0, 1.1 * s, 0], box: [2 * s, 1.15 * s, 2 * s], amp: .04 * s, i: 2.4 });
})();
