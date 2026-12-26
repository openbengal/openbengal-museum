/* OpenBengal museum: camera, light, reflections, glow and the path from room to room. */
(function () {
'use strict';
const OB = window.OB, T = window.THREE;
OB.defs = []; OB.rooms = []; OB.tweens = [];
OB.room = (id, d) => OB.defs.push(Object.assign({ id }, d));
if (!T) return;
const { V, clamp, lerp, ss, damp } = OB, test = window.OB_TEST || {};
const TIERS = [{ d: 1.5, ref: 1, aa: 4 }, { d: 1.2, ref: 1, aa: 4 }, { d: 1, ref: 1, aa: 4 }, { d: 1, ref: 0, aa: 2 }, { d: .75, ref: 0, aa: 0 }, { d: .55, ref: 0, aa: 0 }];
const S = OB.state = { tier: 1, s: 0, room: 0, mode: 'tour', yaw: 0, pitch: 0, px: 0, py: 0, run: true, t: 0, narrow: false, snap: true, gl: 0, fade: 0 };
let r, scene, world, cam, sky, hemi, sun, pool = [], rtM, rtR, rtB = [], W = 1, H = 1, quad, qs, qc, mats = {}, cv;

/* ---------- running small animations ---------- */
OB.to = (a, b, dur, f, done) => { const k = { t: 0, a, b, dur: OB.calm ? .01 : dur, f, done }; OB.tweens.push(k); return k; };
const tweens = dt => { for (let i = OB.tweens.length - 1; i >= 0; i--) { const k = OB.tweens[i]; if (k.dead) { OB.tweens.splice(i, 1); continue; } k.t += dt; const u = clamp(k.t / k.dur), e = u * u * (3 - 2 * u); k.f(lerp(k.a, k.b, e), u); if (u >= 1) { OB.tweens.splice(OB.tweens.indexOf(k), 1); k.done && k.done(); } } };

/* ---------- set up ---------- */
OB.boot = canvas => {
  cv = canvas; r = OB.r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', depth: false, stencil: false });
  if (!r.capabilities.isWebGL2) throw new Error('WebGL2 is not available');
  r.outputColorSpace = T.LinearSRGBColorSpace; r.toneMapping = T.NoToneMapping; r.autoClear = true; r.info.autoReset = false;
  scene = OB.scene = new T.Scene(); world = OB.world = new T.Group(); scene.add(world); scene.fog = new T.FogExp2(0x000000, .02);
  cam = OB.cam = new T.PerspectiveCamera(55, 1, .08, 600); cam.position.set(0, 1.7, 0);
  sky = new T.Mesh(new T.SphereGeometry(300, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new T.Color() }, b: { value: new T.Color() }, c: { value: new T.Color() }, h: { value: .3 } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;uniform vec3 a,b,c;uniform float h;void main(){float y=normalize(p).y;gl_FragColor=vec4(y>0.?mix(b,a,pow(clamp(y/h,0.,1.),.6)):mix(b,c,clamp(-y*3.,0.,1.)),1.);}' })); sky.frustumCulled = false; sky.renderOrder = -10; world.add(sky);
  hemi = new T.HemisphereLight(0xffffff, 0x222222, 1); sun = new T.DirectionalLight(0xffffff, 1); world.add(hemi, sun, sun.target);
  for (let i = 0; i < 6; i++) { const l = new T.PointLight(0xffffff, 0, 30, 1.7); pool.push(l); world.add(l); }
  // A dim painted room for metal and varnish to mirror.
  const es = new T.Scene(), eb = (c, i, w, h, d, x, y, z) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial({ color: c, side: T.DoubleSide })); m.material.color.multiplyScalar(i); m.position.set(x, y, z); es.add(m); };
  eb(0x1a2a24, .5, 20, 12, 20, 0, 0, 0); eb(0xffe2b0, 5, 5, .1, 2, 0, 5, 0); eb(0xffc890, 2.4, .1, 4, 3, -8, 1, 2); eb(0x9fd0ff, 1.6, .1, 5, 4, 8, 1, -3); eb(0xffd9a8, 2, 4, 3, .1, 2, 1, -9); eb(0x3a1a10, 1, 20, .1, 20, 0, -5, 0);
  const pm = new T.PMREMGenerator(r); scene.environment = pm.fromScene(es, .04).texture; pm.dispose();
  // Full-screen passes
  qs = new T.Scene(); qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; qs.add(quad);
  const vs = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', mk = (u, f) => new T.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: 'varying vec2 v;' + f, depthTest: false, depthWrite: false });
  const U = v => ({ value: v }), px = () => new T.Vector2();
  mats.pre = mk({ t: U(null), p: U(px()), th: U(1) }, 'uniform sampler2D t;uniform vec2 p;uniform float th;vec4 s(vec2 o){vec3 c=min(texture2D(t,v+o*p).rgb,vec3(40.));float l=max(c.r,max(c.g,c.b));c*=max(l-th,0.)/max(l,1e-4);return vec4(c,1.)/(1.+l*.5);}void main(){vec4 a=s(vec2(-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.));gl_FragColor=vec4(a.rgb/a.a,1.);}');
  mats.down = mk({ t: U(null), p: U(px()) }, 'uniform sampler2D t;uniform vec2 p;void main(){vec3 c=texture2D(t,v).rgb*4.;c+=texture2D(t,v-p).rgb+texture2D(t,v+p).rgb+texture2D(t,v+vec2(p.x,-p.y)).rgb+texture2D(t,v+vec2(-p.x,p.y)).rgb;gl_FragColor=vec4(c/8.,1.);}');
  mats.up = mk({ t: U(null), p: U(px()) }, 'uniform sampler2D t;uniform vec2 p;void main(){vec3 c=texture2D(t,v+vec2(-p.x*2.,0.)).rgb+texture2D(t,v+vec2(p.x*2.,0.)).rgb+texture2D(t,v+vec2(0.,p.y*2.)).rgb+texture2D(t,v+vec2(0.,-p.y*2.)).rgb;c+=2.*(texture2D(t,v+p).rgb+texture2D(t,v-p).rgb+texture2D(t,v+vec2(p.x,-p.y)).rgb+texture2D(t,v+vec2(-p.x,p.y)).rgb);gl_FragColor=vec4(c/12.,1.);}');
  mats.up.blending = T.AdditiveBlending; mats.up.transparent = true;
  mats.out = mk({ t: U(null), b: U(null), uB: U(.8), uE: U(1), uSat: U(1.08), uCon: U(1), uVig: U(.7), uT: OB.uT, uGl: U(0), uF: U(1), uTint: U(new T.Color(1, 1, 1)) }, `uniform sampler2D t,b;uniform float uB,uE,uSat,uCon,uVig,uT,uGl,uF;uniform vec3 uTint;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 film(vec3 x){x=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*x;vec3 a=x*(x+.0245786)-.000090537,d=x*(.983729*x+.4329510)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/d),0.,1.);}
void main(){vec2 u=v;float k=0.;if(uGl>.001){float q=h(vec2(floor(u.y*34.),floor(uT*13.)));u.x+=(q-.5)*step(.7,q)*.16*uGl;k=.007*uGl;}
vec3 c=vec3(texture2D(t,u+vec2(k,0.)).r,texture2D(t,u).g,texture2D(t,u-vec2(k,0.)).b)+texture2D(b,u).rgb*uB;c=film(c*uE*1.55*uTint);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,uSat);c=pow(max(c,0.),vec3(.4545));c=(c-.5)*uCon+.5;vec2 q=v-.5;c*=1.-uVig*dot(q,q)*1.5;if(uGl>.001)c*=.8+.2*sin(v.y*900.);c+=(h(v*vec2(1231.,977.)+fract(uT))-.5)*.035;gl_FragColor=vec4(c*uF,1.);}`);
  if (test.tier !== undefined) S.tier = test.tier;
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); S.run = false; OB.goFlat && OB.goFlat(); });
  OB.resize();
};
const target = (w, h, o) => new T.WebGLRenderTarget(w, h, Object.assign({ type: T.HalfFloatType, depthBuffer: false }, o));
OB.resize = () => {
  if (!r) return; const q = TIERS[S.tier]; W = cv.clientWidth || innerWidth; H = cv.clientHeight || innerHeight; S.narrow = W < 900; r.setPixelRatio(Math.min(devicePixelRatio || 1, q.d)); r.setSize(W, H, false);
  const w = cv.width, h = cv.height;[rtM, rtR, ...rtB].forEach(t => t && t.dispose());
  rtM = target(w, h, { depthBuffer: true, samples: q.aa }); rtR = target(Math.max(2, w >> 1), Math.max(2, h >> 1), { depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
  rtB = []; let a = w >> 1, b = h >> 1; for (let i = 0; i < 5; i++) { rtB.push(target(Math.max(2, a), Math.max(2, b))); a >>= 1; b >>= 1; }
  OB.uRes.value.set(w, h); OB.uRef.value = rtR.texture; OB.uRefOn.value = q.ref;
  cam.aspect = W / H; const f = clamp(2 * Math.atan(Math.tan(.47) / cam.aspect) * 180 / Math.PI, 52, 78); cam.fov = f; OB.uPx.value = h / (2 * Math.tan(f * Math.PI / 360)); OB.layout();
};

/* ---------- rooms ---------- */
OB.build = i => {
  if (OB.rooms[i]) return OB.rooms[i]; const d = OB.defs[i], R = new T.Group(); Object.assign(R, { id2: d.id, w: d.w || 18, h: d.h || 8, len: d.len, def: d, pick: [], photos: [], spots: [], acts: {}, ix: i, sh: null });
  R.position.z = d.z0; d.build && d.build(R); if (R.sh) OB.shade(R, R.sh);
  if (d.curtain !== 0 && OB.defs[i + 1]) {
    const n = OB.defs[i + 1].air || {}, pts = OB.arch(2.1, 2.7, 4.6), s = new T.Shape(); s.moveTo(-2.1, 0); pts.forEach(p => s.lineTo(p[0], p[1])); s.lineTo(2.1, 0);
    const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new T.Color(d.veil ?? n.bg ?? 0x224433) }, o: { value: 1 }, uT: OB.uT }, vertexShader: 'varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 q;uniform vec3 c;uniform float o,uT;void main(){float g=exp(-q.y*.34)*(.8+.2*sin(q.x*3.+uT)*sin(q.y*2.-uT*.7));gl_FragColor=vec4(c*(1.+g*1.1)+g*.05,o);}' });
    const c = new T.Mesh(new T.ShapeGeometry(s), m); c.position.z = -R.len + .32; c.renderOrder = 5; R.add(c); R.curtain = m.uniforms.o;
  }
  R.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.geometry && o.material.transparent !== true) o.castShadow = false; });
  R.visible = false; world.add(R); OB.rooms[i] = R; return R;
};
const loader = new T.TextureLoader();
const photosOn = R => { if (R.pOn) return; R.pOn = true; R.photos.forEach(p => { loader.load('img/' + p.key + '.jpg', t => { if (!R.pOn) { t.dispose(); return; } t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; p.t = t; try { r.initTexture(t); } catch (e) { } p.mat.map = t; p.mat.color.setScalar(p.i); p.mat.needsUpdate = true; if (test.still) OB.dirty = true; }); }); };
const photosOff = R => { if (!R.pOn) return; R.pOn = false; R.photos.forEach(p => { if (p.t) { p.t.dispose(); p.t = null; p.mat.map = null; p.mat.color.set(0x223028); p.mat.needsUpdate = true; } }); };
OB.photosOn = photosOn;

/* ---------- the path: every label on the page is a stop for the camera ---------- */
OB.stops = [];
OB.layout = () => {
  const vh = H, y0 = scrollY; OB.stops = [];
  OB.defs.forEach((d, ri) => {
    const sec = document.getElementById(d.id); if (!sec) return; d.first = OB.stops.length;
    sec.querySelectorAll('.step').forEach((el, k) => {
      const c = d.cam[Math.min(k, d.cam.length - 1)], card = el.querySelector('.card,.title') || el, b = card.getBoundingClientRect(), top = b.top + y0, mid = top + b.height / 2, o = c[6] || {};
      let a, z; if (S.narrow) { a = top - vh * .82; z = Math.max(a + vh * .3, top + b.height - vh * .5); } else { const hold = vh * .2 + Math.max(0, b.height - vh * .8) / 2, at = el.dataset.side === 'c' ? Math.min(.72, (vh - 84 - b.height / 2) / vh) : .5; a = mid - vh * at - hold; z = mid - vh * at + hold; }
      if (ri === 0 && k === 0) a = -vh;
      const p = V(c[0], c[1], c[2] + d.z0), t = S.narrow && o.n ? V(o.n[0], o.n[1], o.n[2] + d.z0) : V(c[3], c[4], c[5] + d.z0); if (S.narrow && !o.fix) { const q = p.clone().sub(t); p.copy(t).add(q.multiplyScalar(o.back || 1.16)); p.x = clamp(p.x, -(d.w || 18) / 2 + 1, (d.w || 18) / 2 - 1); p.z = Math.min(p.z, d.z0 - 2.3); p.y = clamp(p.y, 1.5, (d.h || 8) - .8 > c[1] ? (d.h || 8) - .8 : c[1]); }
      OB.stops.push({ ri, k, el, card, a, z, p, dir: t.clone().sub(p).normalize(), dist: p.distanceTo(t), side: el.dataset.side || 'l', title: card.classList.contains('title') });
    });
    d.n = OB.stops.length - d.first;
  });
  const q = OB.stops; for (let i = 1; i < q.length; i++) { const g = q[i].a - q[i - 1].z, min = H * .32; if (g < min) { const m = (q[i].a + q[i - 1].z) / 2; q[i - 1].z = m - min / 2; q[i].a = m + min / 2; if (q[i - 1].a > q[i - 1].z) q[i - 1].a = q[i - 1].z; } }
  // Curves that leave one room and enter the next through its doorway.
  for (let i = 0; i < q.length - 1; i++) { const A = q[i], B = q[i + 1]; if (A.ri !== B.ri) { const z = OB.defs[B.ri].z0; A.door = new T.CatmullRomCurve3([A.p, V(0, 1.75, z + 3.4), V(0, 1.75, z - 1.6), B.p], false, 'centripetal'); } else { A.door = null; const v = OB.defs[A.ri].cam[A.k][6]; if (v && v.via) A.via = new T.CatmullRomCurve3([A.p, V(v.via[0], v.via[1], v.via[2] + OB.defs[A.ri].z0), B.p], false, 'centripetal'); } }
};
OB.sOf = y => { const q = OB.stops; if (!q.length) return 0; for (let i = 0; i < q.length; i++) { if (y <= q[i].z) { if (y >= q[i].a || i === 0) return i; const u = (y - q[i - 1].z) / Math.max(1, q[i].a - q[i - 1].z); return i - 1 + ss(0, 1, u); } } return q.length - 1; };
const P = V(0, 1.7, 0), Dv = V(0, 0, -1), Dq = V(0, 0, -1), tmp = V(0, 0, 0), fw = V(0, 0, -1);
const along = (s, p, d) => {
  const q = OB.stops, i = Math.floor(s), f = s - i, A = q[i], B = q[Math.min(q.length - 1, i + 1)]; if (!A) return;
  if (f < 1e-4) { p.copy(A.p); d.copy(A.dir); } else if (A.door) { A.door.getPoint(f, p); d.copy(A.dir).lerp(fw, ss(0, .3, f)).lerp(B.dir, ss(.66, 1, f)).normalize(); } else { if (A.via) A.via.getPoint(f, p); else p.lerpVectors(A.p, B.p, f); d.copy(A.dir).lerp(B.dir, f); if (d.lengthSq() < .04) d.x += .3; d.normalize(); }
  return f;
};

/* ---------- one frame ---------- */
const col = (a, b, m, out) => out.set(a).lerp(_c2.set(b), m), _c2 = new T.Color(), AIR = { bg: 0x0b1f19, top: 0x0b1f19, bot: 0x050d0a, h: .4, fog: .022, hs: 0xffffff, hg: 0x443322, hi: 1, sc: 0xffffff, si: 1, sd: [4, 9, 6], exp: 1, sat: 1.08, con: 1.02, bloom: .75, vig: .55, tint: 0xffffff, th: 1.05 };
const air = i => { const d = OB.defs[i]; return d._a || (d._a = Object.assign({}, AIR, d.air)); };
let last = 0, shift = [0, 0], sr = 0, slow = 0, cnt = 0, lookY = 0, lookP = 0;
OB.walkPos = { x: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, keys: {}, joy: [0, 0] };
const walkTick = dt => {
  const w = OB.walkPos, k = w.keys, f = (k.w || k.arrowup ? 1 : 0) - (k.s || k.arrowdown ? 1 : 0) - w.joy[1], s = (k.d ? 1 : 0) - (k.a ? 1 : 0) + w.joy[0]; w.yaw -= ((k.arrowright ? 1 : 0) - (k.arrowleft ? 1 : 0)) * dt * 1.7;
  const sp = k.shift ? 8 : 4.4, tx = (-Math.sin(w.yaw) * f + Math.cos(w.yaw) * s) * sp, tz = (-Math.cos(w.yaw) * f - Math.sin(w.yaw) * s) * sp; w.vx = damp(w.vx, tx, 9, dt); w.vz = damp(w.vz, tz, 9, dt);
  let nx = w.x + w.vx * dt, nz = w.z + w.vz * dt; const at = OB.defs.findIndex(d => nz <= d.z0 && nz > d.z0 - d.len), i = at < 0 ? (nz > 0 ? 0 : OB.defs.length - 1) : at, d = OB.defs[i], lz = nz - d.z0, near = Math.min(-lz, lz + d.len);
  const half = near < 1.1 && !(i === 0 && -lz < 2) ? 1.5 : (d.walk || (d.w || 18) / 2 - .9); if (near < 1.1 && Math.abs(nx) > half) { if (Math.abs(w.x) > half) nz = w.z; else nx = clamp(nx, -half, half); } nx = clamp(nx, -Math.max(half, 1.5), Math.max(half, 1.5));
  nz = clamp(nz, OB.defs[OB.defs.length - 1].z0 - OB.defs[OB.defs.length - 1].len + 2.5, -2); const R = OB.rooms[i]; if (R && R.solid) for (const q of R.solid) { const dx = nx - q[0], dz = nz - d.z0 - q[1], l = Math.hypot(dx, dz); if (l < q[2] && l > .001) { nx = q[0] + dx / l * q[2]; nz = d.z0 + q[1] + dz / l * q[2]; } }
  w.x = nx; w.z = nz; P.set(nx, 1.68 + Math.sin(S.t * 8) * .022 * Math.min(1, Math.hypot(w.vx, w.vz) / 4), nz); Dv.set(-Math.sin(w.yaw) * Math.cos(w.pitch), Math.sin(w.pitch), -Math.cos(w.yaw) * Math.cos(w.pitch));
};
const step = (dt) => {
  const q = OB.stops; if (!q.length) return; S.t += dt; OB.uT.value += dt * (OB.calm ? .25 : 1); tweens(dt); shift.t = 0;
  let st = q[clamp(Math.round(S.s), 0, q.length - 1)];
  if (S.mode === 'walk') { walkTick(dt); cam.position.copy(P); tmp.copy(P).add(Dv); cam.up.set(0, 1, 0); cam.lookAt(tmp); shift[0] = damp(shift[0], 0, 5, dt); shift[1] = damp(shift[1], 0, 5, dt); }
  else {
    const y = OB.fakeScroll ?? scrollY, want = OB.sOf(y); if (S.snap || OB.calm) S.s = OB.calm ? Math.round(want) : want; else S.s = Math.abs(want - S.s) > 3 ? want : damp(S.s, want, 7, dt); if (Math.abs(S.s - want) < 1e-4) S.s = want;
    st = q[clamp(Math.round(S.s), 0, q.length - 1)]; const u = clamp((y - st.a) / Math.max(1, st.z - st.a)) - .5, hold = 1 - Math.min(1, Math.abs(S.s - Math.round(S.s)) * 6);
    along(clamp(S.s, 0, q.length - 1), P, Dv); if (!OB.calm) { P.addScaledVector(Dv, u * .7 * hold); P.x += Dv.z * u * -.5 * hold; P.y += Math.sin(S.t * .5) * .025; }
    lookY = damp(lookY, S.yaw + (OB.calm ? 0 : -S.px * .07), 5, dt); lookP = damp(lookP, S.pitch + (OB.calm ? 0 : -S.py * .04), 5, dt); if (!S.drag) { S.yaw = damp(S.yaw, 0, 1.2, dt); S.pitch = damp(S.pitch, 0, 1.2, dt); }
    Dq.copy(Dv).applyAxisAngle(tmp.set(0, 1, 0), lookY); Dq.y += lookP; Dq.normalize(); cam.position.copy(P); cam.lookAt(tmp.copy(P).add(Dq));
    const sx = S.narrow ? 0 : (st.side === 'l' ? -.15 : st.side === 'r' ? .15 : 0) * (st.title ? .55 : 1), sy = S.narrow ? .17 : st.side === 'c' ? .08 : 0; const k = S.snap ? 1 : 1 - Math.exp(-3 * dt); shift[0] = lerp(shift[0], sx, k); shift[1] = lerp(shift[1], sy, k);
  }
  cam.setViewOffset(W, H, shift[0] * W, shift[1] * H, W, H); S.jump = S.snap; S.snap = false;
  // Which room, and how far through its doorway
  let i = OB.defs.findIndex(d => cam.position.z <= d.z0 + .001 && cam.position.z > d.z0 - d.len); if (i < 0) i = cam.position.z > 0 ? 0 : OB.defs.length - 1; if (i !== S.room) { S.room = i; } if (OB.onRoom && S.shown !== i) { S.shown = i; OB.onRoom(i); } if (S.stop !== st) { S.stop = st; OB.onStop && OB.onStop(st); }
  const d = OB.defs[i], out = cam.position.z - (d.z0 - d.len), into = d.z0 - cam.position.z; let a = air(i), b = a, m = 0; if (out < 7 && OB.defs[i + 1]) { b = air(i + 1); m = ss(7, -3, out); } else if (into < 3 && i > 0) { b = air(i - 1); m = 1 - ss(7, -3, -into); }
  col(a.bg, b.bg, m, scene.fog.color); scene.fog.density = lerp(a.fog, b.fog, m); OB.uFog.value = scene.fog.density; const su = sky.material.uniforms; col(a.top, b.top, m, su.a.value); su.b.value.copy(scene.fog.color); col(a.bot, b.bot, m, su.c.value); su.h.value = lerp(a.h, b.h, m); sky.position.set(cam.position.x, 0, cam.position.z);
  col(a.hs, b.hs, m, hemi.color); col(a.hg, b.hg, m, hemi.groundColor); hemi.intensity = lerp(a.hi, b.hi, m); col(a.sc, b.sc, m, sun.color); sun.intensity = lerp(a.si, b.si, m); sun.position.set(lerp(a.sd[0], b.sd[0], m), lerp(a.sd[1], b.sd[1], m), lerp(a.sd[2], b.sd[2], m)).add(tmp.set(0, 0, cam.position.z)); sun.target.position.set(0, 0, cam.position.z);
  const o = mats.out.uniforms, R = OB.build(i); o.uE.value = lerp(a.exp, b.exp, m) * (R.exp ?? 1); o.uSat.value = lerp(a.sat, b.sat, m); o.uCon.value = lerp(a.con, b.con, m); o.uB.value = lerp(a.bloom, b.bloom, m); o.uVig.value = lerp(a.vig, b.vig, m); col(a.tint, b.tint, m, o.uTint.value); mats.pre.uniforms.th.value = lerp(a.th, b.th, m); o.uGl.value = S.gl;
  const src = m > .5 ? OB.rooms[OB.defs.indexOf(b === a ? d : OB.defs[out < 7 ? i + 1 : i - 1])] || R : R, L = src.lights || src.def.lights || [], dim = b === a ? 1 : Math.max(.12, Math.abs(1 - 2 * m)); pool.forEach((l, k) => { const e = L[k]; if (!e) { l.intensity = 0; return; } l.position.set(e[0], e[1], e[2] + src.def.z0); l.color.set(e[3]); l.intensity = e[4] * dim * .55; l.distance = e[5] || 26; });
  if (R.mood) R.mood(scene.fog, su, hemi, sun, clamp(S.s - d.first, -1, d.n), o);
  // Show only rooms that can be seen, and wake their exhibits
  OB.rooms.forEach((q2, k) => { if (!q2) return; const v = k === i || (k === i + 1 && out < 15) || (k === i - 1 && into < 2.2); q2.visible = v; if (v && q2.tick) { const df = OB.defs[k], loc = S.mode === 'walk' ? nearStep(k) : clamp(S.s - df.first, -1, df.n); q2.tick(OB.uT.value, dt, loc, k === i); } if (v && q2.every) q2.every.forEach(f => f(OB.uT.value, dt)); if (q2.curtain) q2.curtain.value = k === i ? ss(1.5, 11, out) * .97 : 0; if (Math.abs(k - i) <= 1) photosOn(q2); else if (Math.abs(k - i) > 2) photosOff(q2); });
  if (out < 22 && OB.defs[i + 1] && !OB.rooms[i + 1]) OB.build(i + 1);
};
const nearStep = k => { const d = OB.defs[k]; let b = 0, bd = 1e9; for (let i = 0; i < d.n; i++) { const s = OB.stops[d.first + i], q = Math.abs(s.p.z + s.dir.z * 3 - P.z) + Math.abs(s.p.x - P.x) * .3; if (q < bd) { bd = q; b = i; } } const R = OB.rooms[k]; R._ns = R._ns === undefined ? b : damp(R._ns, b, 2.5, .016); return R._ns; };
OB.nearStop = () => { let b = null, bd = 1e9; OB.stops.forEach(s => { const q = s.p.distanceTo(cam.position); if (q < bd) { bd = q; b = s; } }); return b; };
const pass = (m, t) => { quad.material = m; r.setRenderTarget(t); r.render(qs, qc); };
const paint = (sc, cm, refl) => {
  r.info.reset(); const floors = [];
  if (refl && TIERS[S.tier].ref) { let y = 0; OB.rooms.forEach(R => { if (R && R.visible && R.floorMesh) { floors.push(R.floorMesh); if (R.ix === S.room) y = R.floorMesh.position.y; } }); if (floors.length) { floors.forEach(f => f.visible = false); world.scale.y = -1; world.position.y = 2 * y; r.setRenderTarget(rtR); r.render(sc, cm); world.scale.y = 1; world.position.y = 0; floors.forEach(f => f.visible = true); } }
  r.setRenderTarget(rtM); r.render(sc, cm);
  const p = mats.pre.uniforms; p.t.value = rtM.texture; p.p.value.set(1 / rtM.width, 1 / rtM.height); pass(mats.pre, rtB[0]); for (let i = 1; i < 5; i++) { const u = mats.down.uniforms; u.t.value = rtB[i - 1].texture; u.p.value.set(.5 / rtB[i].width, .5 / rtB[i].height); pass(mats.down, rtB[i]); }
  r.autoClear = false; for (let i = 4; i > 0; i--) { const u = mats.up.uniforms; u.t.value = rtB[i].texture; u.p.value.set(.5 / rtB[i].width, .5 / rtB[i].height); pass(mats.up, rtB[i - 1]); } r.autoClear = true;
  const o = mats.out.uniforms; o.t.value = rtM.texture; o.b.value = rtB[0].texture; pass(mats.out, null);
};
const project = V(0, 0, 0);
OB.project = v => { project.copy(v).project(cam); return [(project.x * .5 + .5) * W, (-project.y * .5 + .5) * H, project.z < 1 && project.z > -1]; };

/* ---------- objects on the turntable ---------- */
const ins = OB.ins = { on: false, rx: .25, ry: .5, z: 1, spin: true };
OB.showObject = key => {
  if (!ins.scene) { ins.scene = new T.Scene(); ins.scene.environment = scene.environment; ins.cam = new T.PerspectiveCamera(34, 1, .1, 60); ins.turn = new T.Group(); ins.scene.add(ins.turn, new T.HemisphereLight(0xeaf5ee, 0x33291c, 1.5)); const k = new T.DirectionalLight(0xffeed6, 2.3); k.position.set(3, 5, 4); const f = new T.DirectionalLight(0x8fc6ff, 1.2); f.position.set(-5, 2, -3); ins.scene.add(k, f); ins.dust = OB.points(70, (i, q) => [(q() - .5) * 7, (q() - .5) * 5, (q() - .5) * 4, 0xffd890, .05], { amp: .35, i: .8 }); ins.scene.add(ins.dust); const bg = new T.Mesh(new T.SphereGeometry(30, 20, 12), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 p;void main(){float d=length(normalize(p)-vec3(0.,0.,-1.));gl_FragColor=vec4(mix(vec3(.03,.085,.066),vec3(.004,.011,.009),clamp(d*1.2,0.,1.)),1.);}' })); ins.scene.add(bg); }
  ins.turn.clear(); const g = OB.objects[key].make(); ins.turn.add(OB.fitTo(g, 2)); ins.obj = g; ins.on = true; ins.rx = .22; ins.ry = OB.objects[key].turn ?? .6; ins.z = 1; ins.spin = !OB.calm;
};
const insFrame = dt => { OB.uT.value += dt; if (ins.spin && !ins.drag) ins.ry += dt * .28; ins.turn.rotation.set(ins.rx, ins.ry, 0); const c = ins.cam; c.aspect = W / H; const n = S.narrow; c.fov = n ? 44 : 34; c.position.set(0, 0, 5.4 / ins.z); c.setViewOffset(W, H, n ? 0 : -W * .18, n ? H * .2 : 0, W, H); if (ins.obj.userData.tick) ins.obj.userData.tick(OB.uT.value); const o = mats.out.uniforms; o.uE.value = 1; o.uSat.value = 1.05; o.uCon.value = 1; o.uB.value = .5; o.uVig.value = .6; o.uTint.value.set(0xffffff); o.uGl.value = 0; mats.pre.uniforms.th.value = 2.1; OB.uFog.value = 0; paint(ins.scene, c, false); };

/* ---------- the loop ---------- */
// Watch the usual frame time, whatever the machine, and give up detail before smoothness.
let times = [];
const tune = dt => {
  if (test.tier !== undefined) return; times.push(dt); slow += dt; if (times.length < 6 || times.length < 48 && slow < 1.6) return;
  const m = times.sort((a, b) => a - b)[times.length >> 1], low = TIERS.length - 1; times = []; slow = 0;
  if (m > .0265 && S.tier < low) { S.tier = m > .14 ? low : Math.min(low, S.tier + (m > .055 ? 2 : 1)); OB.resize(); } else if (m > .22 && S.tier === low && ++cnt === 2) OB.onSlow && OB.onSlow();
};
OB.frame = dt => { if (ins.on) insFrame(dt); else { step(dt); paint(scene, cam, true); OB.onFrame && OB.onFrame(dt); } };
const loop = now => { requestAnimationFrame(loop); const dt = Math.min(.05, (now - last) / 1000 || .016), raw = (now - last) / 1000; last = now; if (!S.run || document.hidden) { times = []; slow = 0; return; } OB.frame(dt); tune(raw); };
OB.go = () => { S.snap = true; if (!test.still) requestAnimationFrame(loop); };
// Prepare the rest of the building while the visitor looks at the first room.
OB.idle = done => { let i = 0; const next = () => { while (i < OB.defs.length && OB.rooms[i]) i++; if (i >= OB.defs.length) { done && done(); return; } const R = OB.build(i); R.visible = true; try { const v = OB.rooms.map(q => q && q.visible); OB.rooms.forEach(q => { if (q && q !== R) q.visible = false; }); r.compile(scene, cam); OB.rooms.forEach((q, k) => { if (q) q.visible = !!v[k] && q !== R; }); } catch (e) { } R.visible = false; (window.requestIdleCallback || (f => setTimeout(f, 120)))(next, { timeout: 1500 }); }; setTimeout(next, 1200); };
let z = 0; OB.placeRooms = () => { z = 0; OB.defs.forEach(d => { d.z0 = z; z -= d.len; }); };

/* ---------- picking ---------- */
const ray = new T.Raycaster(), pt = new T.Vector2();
OB.pickAt = (x, y) => { const R = OB.rooms[S.room]; if (!R || ins.on) return null; pt.set(x / W * 2 - 1, -(y / H) * 2 + 1); ray.setFromCamera(pt, cam); ray.far = 60; const h = ray.intersectObjects(R.pick.filter(o => o.visible), true); for (const k of h) { let o = k.object; while (o && !o.userData.on) o = o.parent; if (o) return { o, hit: k }; } return null; };
OB.debug = { shot(ri, st, t = 0, n = 1) { const d = OB.defs[ri], s = OB.stops[d.first + st]; OB.build(ri); OB.fakeScroll = (s.a + s.z) / 2; S.snap = true; if (t) OB.uT.value = t; for (let k = 0; k < n; k++) step(.05); step(.0001); paint(scene, cam, true); OB.onFrame && OB.onFrame(0); return [r.info.render.calls, r.info.render.triangles, S.room]; }, S };
})();
