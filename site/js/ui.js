/* OpenBengal museum: labels, controls, pins, the turntable panel, free walking and the source list. */
(async function () {
'use strict';
const OB = window.OB, clamp = (x, a, b) => Math.min(b, Math.max(a, x)); OB.state = OB.state || { mode: 'tour', s: 0, run: false }; OB.ins = OB.ins || { on: false }; OB.stops = OB.stops || []; OB.walkPos = OB.walkPos || { keys: {}, joy: [0, 0] }; OB.pickAt = OB.pickAt || (() => null);
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], S = OB.state, B = document.body, cv = $('#view'), test = window.OB_TEST || {};
const store = { get(k) { try { return JSON.parse(localStorage.getItem('ob.' + k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('ob.' + k, JSON.stringify(v)); } catch (e) { } } };
const mq = window.matchMedia && matchMedia('(prefers-reduced-motion:reduce)'); OB.calm = !!(mq && mq.matches); mq && mq.addEventListener && mq.addEventListener('change', e => { OB.calm = e.matches; });
let flat = false, voice = false, sound = false, room = -1, toastT; const say = (h, ms = 2600) => { const t = $('#toast'); t.innerHTML = h; t.classList.toggle('ask', /<button/.test(h)); t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); };
const prog = (v, m) => { $('#l-p').value = v; if (m) $('#l-m').textContent = m; }, wait = ms => new Promise(r => setTimeout(r, ms));

/* ---------- the source list ---------- */
const items = $$('#src li'), find = () => { const q = $('#q').value.trim().toLowerCase(), e = $('#era').value; let n = 0; items.forEach(li => { const ok = (!e || li.dataset.e === e) && (!q || li.textContent.toLowerCase().includes(q)); li.hidden = !ok; if (ok) n++; }); $('#cnt').textContent = n + (n === 1 ? ' source' : ' sources'); };
$('#q').addEventListener('input', find); $('#era').addEventListener('change', find);
OB.openSource = n => { $('#q').value = ''; $('#era').value = ''; find(); const li = $('#s' + n); if (!li) return; $$('#src .hit').forEach(x => x.classList.remove('hit')); li.classList.add('hit'); li.scrollIntoView({ block: 'center', behavior: OB.calm ? 'auto' : 'smooth' }); $('a', li).focus({ preventScroll: true }); };

/* ---------- exhibits worked from the labels ---------- */
const rid = el => (el.closest('[data-rid]') || {}).dataset?.rid || (el.closest('.room') || {}).id;
const act = (id, k, v) => { if (flat) return; const i = OB.defs.findIndex(d => d.id === id); if (i < 0) return; const R = OB.build(i); if (R.acts[k]) R.acts[k](v); };
const showFor = (box, v) => { const t = box.parentElement && (box.classList.contains('dial') ? box : box.nextElementSibling); if (t) $$('.segt>[data-for],:scope>[data-for]', t.classList.contains('segt') ? t.parentElement : t).forEach(p => { if (p.closest('.dial') === box || !box.classList.contains('dial')) p.hidden = p.dataset.for !== String(v); }); };
const setSeg = (g, v) => { $$('button', g).forEach(b => b.setAttribute('aria-pressed', b.value === String(v))); if (g.nextElementSibling && g.nextElementSibling.classList.contains('segt')) $$('[data-for]', g.nextElementSibling).forEach(p => { p.hidden = p.dataset.for !== String(v); }); };
OB.syncAct = (k, v) => $$(`.seg[data-act="${k}"]`).forEach(g => setSeg(g, v)); OB.onDug = () => say('The canal is open.');
const turn = (d, by) => { const n = +d.dataset.n, i = clamp(+d.dataset.on + by, 0, n - 1); d.dataset.on = i; $$('.segt>[data-for]', d).forEach(p => { p.hidden = +p.dataset.for !== i; }); $$('.dots i', d).forEach((e, k) => e.classList.toggle('on', k === i)); const b = $$('.dbtn button', d); b[0].disabled = i === 0; b[1].disabled = i === n - 1; if (by) { act(rid(d), d.dataset.act, i); OB.sfx('click'); } }; $$('.dial').forEach(d => turn(d, 0));
document.addEventListener('input', e => { const r = e.target.closest('input[type=range][data-act]'); if (!r) return; if (r.dataset.off) { const y = +r.value, o = +r.dataset.off, v = r.dataset.vals.split(','); $('.out', r.parentElement).textContent = y < o ? 'all' : `${y}: ${v[y - o]} people`; act(rid(r), r.dataset.act, y < o ? -1 : y - o); } else act(rid(r), r.dataset.act, r.value); });

/* ---------- moving between stops ---------- */
const mid = s => S.narrow ? Math.max(0, s.a + (s.z - s.a) * .12) : Math.max(0, (s.a + s.z) / 2);
const jump = async (i, k = 0) => { const d = OB.defs[i]; if (flat) { $('#' + OB.roomList[i].id).scrollIntoView(); return; } $('#fade').classList.add('on'); await wait(OB.calm ? 0 : 390); OB.build(i); if (OB.defs[i + 1]) OB.build(i + 1); const s = OB.stops[d.first + k]; scrollTo(0, mid(s)); S.snap = true; if (S.mode === 'walk') enter(s); await wait(90); $('#fade').classList.remove('on'); };
const step = by => { const q = OB.stops, n = clamp(Math.round(S.s) + by, 0, q.length - 1); scrollTo({ top: mid(q[n]), behavior: OB.calm ? 'auto' : 'smooth' }); };

/* ---------- photographs ---------- */
const keys = Object.keys(OB.photos); let pk = 0; const light = $('#light');
OB.lightbox = k => { pk = keys.indexOf(k); const p = OB.photos[k]; $('#l-i').src = 'img/' + k + '.jpg'; $('#l-i').alt = p.c; $('#l-c').textContent = p.c; $('#l-u').textContent = p.b; $('#l-u').href = p.u; if (!light.open) light.showModal(); };

// Only free walking and the turntable take over the wheel and the finger, so ordinary scrolling stays light.
const still = e => { if (e.type === 'wheel') { if (OB.ins.on) OB.ins.z = clamp(OB.ins.z * Math.exp(-e.deltaY * .0012), .6, 2.6); else if ($('dialog[open]')) return; } e.preventDefault(); };
const hold = on => { const f = on ? 'addEventListener' : 'removeEventListener'; window[f]('wheel', still, { passive: false }); cv[f]('touchmove', still, { passive: false }); };

/* ---------- objects on the turntable ---------- */
const okeys = Object.keys(OB.objText), seen = new Set(store.get('seen') || []); let ok = 0, back;
OB.inspect = k => { if (flat || !OB.objects[k]) return; if (!OB.ins.on) back = document.activeElement; ok = okeys.indexOf(k); seen.add(k); store.set('seen', [...seen]); const o = OB.objText[k]; $('#i-d').textContent = o.d; $('#i-t').textContent = o.t; $('#i-h').innerHTML = `<p>${o.h}</p>`; $('#i-n').textContent = `Drag to turn it. A model drawn for this museum. You have picked up ${seen.size} of ${okeys.length} objects.`; $('#ins').hidden = false; B.classList.add('looking'); OB.showObject(k); hold(true); $('[data-ins="1"]').focus({ preventScroll: true }); };
const putBack = () => { OB.ins.on = false; hold(S.mode === 'walk'); S.gl = 0; $('#ins').hidden = true; B.classList.remove('looking'); if (back && back.focus) back.focus({ preventScroll: true }); };

/* ---------- read aloud ---------- */
const syn = window.speechSynthesis; if (!syn) $$('[data-tog=voice]').forEach(b => b.hidden = true);
const read = el => { if (!voice || !syn) return; syn.cancel(); const c = el.cloneNode(true); $$('sup,button,[hidden],.pics,.dots,input,[lang=bn],.key', c).forEach(x => x.remove()); const t = $$('h1,h2,h3,h4,p,li', c).map(x => x.textContent.trim().replace(/[.:]?$/, '.')).join(' '); if (t) { const u = new SpeechSynthesisUtterance(t); u.lang = 'en-GB'; u.rate = .96; syn.speak(u); } };
const ROM = { অ: 'ô', আ: 'a', ই: 'i', ঈ: 'i, long', উ: 'u', ঊ: 'u, long', ঋ: 'ri', এ: 'e', ঐ: 'oi', ও: 'o', ঔ: 'ou', ক: 'kô', খ: 'khô', গ: 'gô', ঘ: 'ghô', ঙ: 'ngô', চ: 'chô', ছ: 'chhô', জ: 'jô', ঝ: 'jhô', ঞ: 'nô', ট: 'ţô', ঠ: 'ţhô', ড: 'đô', ঢ: 'đhô', ণ: 'nô', ত: 'tô', থ: 'thô', দ: 'dô', ধ: 'dhô', ন: 'nô', প: 'pô', ফ: 'phô', ব: 'bô', ভ: 'bhô', ম: 'mô', য: 'jô', র: 'rô', ল: 'lô', শ: 'shô', ষ: 'shô', স: 'sô', হ: 'hô', 'ড়': 'ŗô', 'ঢ়': 'ŗhô', 'য়': 'yô', ৎ: 't' };
OB.sayLetter = k => { say(`<big lang="bn">${k}</big>${ROM[k] || ''}`, 1500); OB.sfx('letter', true); const v = syn && syn.getVoices().find(x => /^bn/i.test(x.lang)); if (v) { syn.cancel(); const u = new SpeechSynthesisUtterance(k); u.voice = v; u.lang = v.lang; syn.speak(u); } };

/* ---------- free walking ---------- */
const w = OB.walkPos, coarse = window.matchMedia && matchMedia('(pointer:coarse)').matches;
const enter = s => { w.x = s ? s.p.x : OB.cam.position.x; w.z = s ? s.p.z : OB.cam.position.z; const d = s ? s.dir : OB.cam.getWorldDirection(OB.V(0, 0, 0)); w.yaw = Math.atan2(-d.x, -d.z); w.pitch = 0; w.vx = w.vz = 0; };
const walk = v => { if (flat) return; hold(v); if (v) { enter(); S.mode = 'walk'; B.classList.add('walking'); $('#walkui').hidden = false; $('#w-h').textContent = coarse ? 'Push the circle to walk. Drag to look.' : 'Walk with W A S D or the arrow keys. Drag to look. Shift to hurry.'; } else { const n = OB.nearStop(); S.mode = 'tour'; B.classList.remove('walking'); $('#walkui').hidden = true; w.keys = {}; w.joy = [0, 0]; if (n) scrollTo(0, mid(n)); S.snap = false; } $$('[data-tog=walk]').forEach(b => b.setAttribute('aria-pressed', v)); };
const joy = $('#joy'), knob = $('i', joy); joy.addEventListener('pointerdown', e => { joy.setPointerCapture(e.pointerId); joy.on = 1; e.preventDefault(); }); joy.addEventListener('pointermove', e => { if (!joy.on) return; const r = joy.getBoundingClientRect(); let x = (e.clientX - r.left - 62) / 46, y = (e.clientY - r.top - 62) / 46; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } w.joy = [x, y]; knob.style.transform = `translate(${x * 40}px,${y * 40}px)`; }); ['pointerup', 'pointercancel'].forEach(k => joy.addEventListener(k, () => { joy.on = 0; w.joy = [0, 0]; knob.style.transform = ''; }));
const near = $('#near'); $('#w-r').addEventListener('click', () => { const s = OB.nearStop(); if (!s) return; $('#n-b').innerHTML = ''; const c = s.card.cloneNode(true); $$('[id]', c).forEach(x => x.removeAttribute('id')); c.classList.remove('card'); $('#n-b').append(c); $('#n-b').dataset.rid = OB.defs[s.ri].id; near.toggleAttribute('data-dark', s.el.closest('.room').classList.contains('dark')); near.showModal(); });

/* ---------- clicks ---------- */
const plan = $('#plan');
const toggles = { walk: () => walk(S.mode !== 'walk'), sound: () => { sound = !sound; if (!OB.sound(sound)) { sound = false; say('This browser has no sound engine.'); } $$('[data-tog=sound]').forEach(b => { b.setAttribute('aria-pressed', sound); if (b.classList.contains('b')) b.textContent = sound ? 'Turn sound off' : 'Turn sound on'; }); }, voice: () => { voice = !voice; $$('[data-tog=voice]').forEach(b => { b.setAttribute('aria-pressed', voice); if (b.classList.contains('b')) b.textContent = voice ? 'Stop reading aloud' : 'Read labels aloud'; }); if (voice) { if (S.stop) read(S.stop.card); } else syn && syn.cancel(); } };
document.addEventListener('click', e => {
  const t = e.target.closest('button,[data-close]'); if (!t) { if (e.target === light || e.target === plan || e.target === near) e.target.close(); return; } const d = t.dataset;
  if (d.tog) toggles[d.tog](); else if (d.open === 'plan') { $$('#plan [data-room]').forEach((b, i) => i === S.room ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')); plan.showModal(); } else if (d.room) { plan.close(); jump(+d.room); } else if ('close' in d) t.closest('dialog').close();
  else if (d.go === 'plain') { const i = Math.max(0, S.room); $('#toast').classList.remove('on'); S.run = false; OB.goFlat(); $('#' + OB.roomList[i].id).scrollIntoView(); } else if (d.go === 'next') flat ? $('#mughal').scrollIntoView() : step(1); else if (d.photo) OB.lightbox(d.photo); else if (d.ph) OB.lightbox(keys[(pk + +d.ph + keys.length) % keys.length]); else if (d.obj) { near.open && near.close(); OB.inspect(d.obj); } else if (d.ins) { d.ins === '0' ? putBack() : OB.inspect(okeys[(ok + +d.ins + okeys.length) % okeys.length]); } else if (d.zoom) OB.ins.z = clamp(OB.ins.z * +d.zoom, .6, 2.6); else if (d.sfx) OB.sfx(d.sfx, true);
  else if (d.d) turn(t.closest('.dial'), +d.d); else if (d.act === 'dig') act(rid(t), 'dig', t.value); else if (t.closest('.seg')) { const g = t.closest('.seg'); setSeg(g, t.value); act(rid(g), g.dataset.act, t.value); OB.sfx('click'); }
});

/* ---------- pointer: look around, pick things, turn objects ---------- */
let pd = null, moved = 0; const pts = new Map(), tip = $('#tip'), ins = $('#ins'); let pinch = 0, lastPick = 0;
const down = e => { pts.set(e.pointerId, [e.clientX, e.clientY]); pd = { x: e.clientX, y: e.clientY, yaw: S.mode === 'walk' ? w.yaw : S.yaw, pitch: S.mode === 'walk' ? w.pitch : S.pitch, rx: OB.ins.rx, ry: OB.ins.ry }; moved = 0; if (OB.ins.on) OB.ins.drag = true; else S.drag = true; };
const move = e => {
  S.px = e.clientX / innerWidth * 2 - 1; S.py = e.clientY / innerHeight * 2 - 1; if (pts.has(e.pointerId)) pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (pts.size === 2 && OB.ins.on) { const [a, b] = [...pts.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) OB.ins.z = clamp(OB.ins.z * l / pinch, .6, 2.6); pinch = l; return; }
  if (pd) { const dx = e.clientX - pd.x, dy = e.clientY - pd.y; moved = Math.max(moved, Math.hypot(dx, dy)); if (OB.ins.on) { OB.ins.ry = pd.ry + dx * .009; OB.ins.rx = clamp(pd.rx + dy * .007, -1.3, 1.3); } else if (S.mode === 'walk') { w.yaw = pd.yaw + dx * .0042; w.pitch = clamp(pd.pitch + dy * .003, -.9, .9); } else { S.yaw = clamp(pd.yaw + dx * .0032, -1.5, 1.5); if (e.pointerType === 'mouse') S.pitch = clamp(pd.pitch + dy * .0024, -.6, .6); } }
  else if (e.pointerType === 'mouse' && !OB.ins.on && performance.now() - lastPick > 90) { lastPick = performance.now(); const h = OB.pickAt(e.clientX, e.clientY); cv.style.cursor = h ? 'pointer' : 'grab'; if (h && h.o.userData.tip) { tip.textContent = h.o.userData.tip; tip.style.transform = `translate(${Math.min(e.clientX + 16, innerWidth - 190)}px,${e.clientY + 18}px)`; tip.style.opacity = 1; } else tip.style.opacity = 0; }
};
const up = e => { pts.delete(e.pointerId); pinch = 0; if (pd && moved < 7 && !OB.ins.on && e.type === 'pointerup') { const h = OB.pickAt(e.clientX, e.clientY); if (h) h.o.userData.on(h.hit); } pd = null; S.drag = false; OB.ins.drag = false; };
cv.addEventListener('pointerdown', down); cv.addEventListener('pointerleave', () => tip.style.opacity = 0); addEventListener('pointermove', move, { passive: true }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
addEventListener('keydown', e => { if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || $('dialog[open]')) return; const k = e.key.toLowerCase(); if (OB.ins.on) { if (k === 'escape') putBack(); else if (k === 'arrowleft') OB.ins.ry -= .2; else if (k === 'arrowright') OB.ins.ry += .2; else if (k === 'arrowup') { OB.ins.rx -= .15; e.preventDefault(); } else if (k === 'arrowdown') { OB.ins.rx += .15; e.preventDefault(); } return; } if (S.mode === 'walk') { if (k === 'escape') { walk(false); return; } w.keys[k] = true; if (k.startsWith('arrow') || k === ' ') e.preventDefault(); } else if (!flat && (k === 'arrowright' || k === 'arrowleft') && !e.altKey && !e.ctrlKey && !e.metaKey) step(k === 'arrowright' ? 1 : -1); });
addEventListener('keyup', e => { delete w.keys[e.key.toLowerCase()]; if (e.key === 'Shift') delete w.keys.shift; }); addEventListener('blur', () => { w.keys = {}; });

/* ---------- pins over objects ---------- */
const pinBox = $('#pins'); let pins = []; const setPins = i => { pinBox.innerHTML = ''; const R = OB.rooms[i]; pins = (R ? R.spots : []).map(s => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pin'; b.dataset.obj = s.key; b.setAttribute('aria-label', 'Pick up: ' + OB.objText[s.key].t); b.innerHTML = `<span>${OB.objText[s.key].t}</span>`; b.hidden = true; pinBox.append(b); return { b, s, z: R.def.z0 }; }); };
const v3 = OB.V && OB.V(0, 0, 0);
OB.onFrame = () => { const k = OB.stops.length > 1 ? S.s / (OB.stops.length - 1) : 0; $('#line i').style.width = (k * 100).toFixed(2) + '%'; if (!pins.length) return; const st = S.stop, r = S.mode === 'tour' && st ? st.card.getBoundingClientRect() : null, calmMove = S.mode === 'walk' || Math.abs(S.s - Math.round(S.s)) < .3; pins.forEach(p => { v3.copy(p.s.p); v3.z += p.z; const d = v3.distanceTo(OB.cam.position), [x, y, f] = OB.project(v3); let show = calmMove && f && d < 15 && x > 24 && x < innerWidth - 24 && y > 60 && y < innerHeight - 84; if (show && r && x > r.left - 30 && x < r.right + 30 && y > r.top - 30 && y < r.bottom + 30) show = false; if (p.b.hidden === show) p.b.hidden = !show; if (show) p.b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }); };
OB.onRoom = i => { room = i; const r = OB.roomList[i]; $('#here').textContent = i ? r.n + (r.y && /\d/.test(r.y) && r.n !== r.y ? ', ' + r.y : '') : ''; B.classList.toggle('at-top', i === 0); setPins(i); OB.bed && OB.bed(r.id); if (S.mode === 'walk') say(`<big lang="bn">${r.bn}</big>${r.n}`, 2200); };
OB.onStop = s => { if (S.mode !== 'walk') read(s.card); $('#w-r').textContent = 'Read: ' + ($('h1,h2,h3', s.card) || {}).textContent; };
setInterval(() => { if (S.mode === 'walk') { const s = OB.nearStop(); if (s && s !== S.ns) { S.ns = s; $('#w-r').textContent = 'Read: ' + $('h1,h2,h3', s.card).textContent; } } }, 400);

/* ---------- opening ---------- */
OB.goFlat = () => { flat = true; if (OB.ins && OB.ins.on) putBack(); if (S && S.mode === 'walk') walk(false); B.classList.remove('loading', 'walking', 'looking'); B.classList.add('flat', 'ready'); $('#here').textContent = ''; const l = $('#river .card p'); if (l) l.textContent = 'This is the museum without its 3D rooms: labels, photographs and sources. Reload the page to try the rooms again.'; };
OB.onSlow = () => say('The 3D rooms are slow on this device.<br><button type="button" class="b" data-go="plain">Read without 3D</button>', 14000);
if (!window.THREE || !OB.boot) { if (S) S.run = false; OB.goFlat(); return; }
try {
  prog(12); await Promise.race([Promise.all([document.fonts.load('40px "Tiro Bangla"', 'বাংলা Aa1'), document.fonts.load('500 40px "Anek Bangla"', 'বাংলা Aa1'), document.fonts.load('600 40px "Anek Bangla"', 'বাংলা Aa1')]), wait(4500)]).catch(() => { });
  prog(30, 'Lighting the lamps'); await wait(20); OB.placeRooms(); OB.boot(cv); prog(45, 'Hanging the pictures'); await wait(20);
  const hash = OB.defs.findIndex(d => '#' + d.id === location.hash), i0 = Math.max(0, hash); OB.build(i0); prog(70); await wait(20); OB.build(Math.min(i0 + 1, OB.defs.length - 1)); prog(88, 'Opening the doors'); await wait(20);
  if (hash > 0) scrollTo(0, mid(OB.stops[OB.defs[hash].first])); OB.layout(); S.snap = true; if (!test.still) OB.frame(.016); prog(100); B.classList.remove('loading'); B.classList.add('ready'); OB.go(); if (!test.still) OB.idle(); OB.ready = true;
} catch (e) { console.warn(e); S.run = false; OB.goFlat(); OB.ready = true; return; }
let rw = innerWidth, rh = innerHeight, rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (innerWidth === rw && Math.abs(innerHeight - rh) < 140) return; rw = innerWidth; rh = innerHeight; const k = Math.round(S.s); OB.resize(); if (OB.stops[k] && S.mode !== 'walk') scrollTo(0, mid(OB.stops[k])); S.snap = true; }, 160); });
document.fonts.ready.then(() => { OB.layout(); }); addEventListener('load', () => OB.layout());
// Nothing to draw once the paper list covers the hall
new IntersectionObserver(es => { const v = es[es.length - 1].isIntersecting; S.run = !v; B.classList.toggle('on-paper', v); }, { rootMargin: '0px 0px -100% 0px' }).observe($('#list'));
})();
