// Simple DyD Mapper — mapa en tiempo real para una única partida.
// Vista de jugador en "/", vista del DM en "/#dm". Sincronización con Firebase Realtime Database.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, signInAnonymously, onAuthStateChanged, connectAuthEmulator } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getDatabase, connectDatabaseEmulator, ref, get, onValue, set, update, remove, push, onDisconnect, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';
import { HEROES, CREATURES, ICONS, SIZES, MARKERS, MARKER, svg } from './icons.js';
import { WALL_DEFAULTS, detectWalls, applyEdits, encodeMask, decodeMask, visibility } from './walls.js';

const firebaseConfig = {
  apiKey: 'AIzaSyD-KRaVCDexr0-uGxSMoReu827qeEwPyPs',
  authDomain: 'simple-dyd-mapper.firebaseapp.com',
  databaseURL: 'https://simple-dyd-mapper-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'simple-dyd-mapper',
  storageBucket: 'simple-dyd-mapper.firebasestorage.app',
  messagingSenderId: '204536529074',
  appId: '1:204536529074:web:73cf10982237b9c124c9ab'
};
const fb = initializeApp(firebaseConfig);
const auth = getAuth(fb);
const db = getDatabase(fb);
// Pruebas en local con los emuladores de Firebase: http://localhost:PUERTO/?emu (no toca la partida real).
const EMU = location.hostname === 'localhost' && new URLSearchParams(location.search).has('emu');
if (EMU){
  connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
  connectDatabaseEmulator(db, 'localhost', 9000);
}

/* ---------- Constantes ---------- */
const ROLE = location.hash === '#dm' ? 'dm' : 'player';
const PLAYER_URL = location.origin + '/' + location.search;
const COLORS = ['#3b82f6','#22c55e','#d946ef','#f59e0b','#ef4444','#14b8a6','#a78bfa','#f97316'];
const ENEMY_NAMES = { humanoide:'Bandido', goblin:'Goblin', orco:'Orco', esqueleto:'Esqueleto', espectro:'Espectro', bestia:'Lobo', arana:'Araña', limo:'Limo', cultista:'Cultista', demonio:'Demonio', dragon:'Dragón', jefe:'Jefe', trampa:'Trampa' };
const DEFAULT_W = 1000, DEFAULT_H = 700, DG = 35;
const DEFAULT_SETTINGS = {
  grid: true, gridSize: DG, gridOpacity: 0.5, playerScale: 0.85, enemyScale: 0.7,
  pingSecs: 10, toastSecs: 3, msgAlertSecs: 0,
  fov: false, fovAlpha: 0.15, fovRange: 0, fovWho: 'all'
};
const NPC_COLOR = '#ffb547', ENEMY_COLOR = '#ff5d5d';
const pingMs = () => clampN(+S.settings.pingSecs || 10, 2, 120) * 1000;
const localGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch { return d; } };
const localSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

const UI = {
  lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  unlock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.8"/>',
  skull: ICONS.esqueleto,
  heart:'<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff:'<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  qr:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
  sliders:'<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  map:'<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
  target:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  door:'<path d="M14 4h5v16h-5"/><path d="M10 8l-4 4 4 4M6 12h9"/>',
  edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
  flag:'<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
  x:'<path d="M6 6l12 12M18 6L6 18"/>',
  chat:'<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
  mail:'<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M3.5 6l8.5 7 8.5-7"/>',
  image:'<rect x="3" y="4" width="18" height="16" rx="1.5"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  upload:'<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/>',
  wall:'<rect x="3" y="4" width="18" height="16"/><path d="M3 9.3h18M3 14.6h18M9 4v5.3M15 9.3v5.3M9 14.6V20"/>',
  back:'<path d="M15 5l-7 7 7 7"/>',
  send:'<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>'
};
const ico = n => svg(UI[n], 'ic');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ---------- Estado local (espejo de la base de datos) ---------- */
const S = {
  players: {}, enemies: {}, online: {}, pings: {}, map: null, imgs: {}, walls: null, threads: {}, chatErr: false,
  settings: { ...DEFAULT_SETTINGS },
  loaded: { players: false },
  connected: true, timeOffset: 0
};
let uid = null, view = null, dragId = null, joined = false, lastPanelSig = '', arming = null;
const mapW = () => S.map?.w || DEFAULT_W;
const mapH = () => S.map?.h || DEFAULT_H;
const gridSize = () => clampN(+S.settings.gridSize || DG, 8, 400);
const serverNow = () => Date.now() + S.timeOffset;
const rowLetters = r => { let L = '', n = r; do { L = String.fromCharCode(65 + (n % 26)) + L; n = Math.floor(n / 26) - 1; } while (n >= 0); return L; };
const cellOf = (x, y) => { const g = gridSize(); return `${rowLetters(Math.max(0, Math.floor(y / g)))}-${Math.floor(x / g) + 1}`; };
const isNpc = e => !!e?.npc;
const imgOf = it => (it?.img && S.imgs[it.img]?.src) || null;
const findItem = id => S.players[id] ? ['player', S.players[id]] : S.enemies[id] ? ['enemy', S.enemies[id]] : [null, null];
const diameter = (kind, it) => gridSize() * (+it.size || 1) * (kind === 'player' ? (+S.settings.playerScale || .85) : (+S.settings.enemyScale || .7));
function tokenGlyph(kind, it){
  const im = kind === 'enemy' && imgOf(it);
  if (im) return `<img class="timg" src="${esc(im)}" alt="" draggable="false">`;
  if (it.icon && ICONS[it.icon]) return svg(ICONS[it.icon]);
  if (kind === 'player') return `<svg viewBox="0 0 24 24" class="ti"><text x="12" y="16.6" text-anchor="middle">${esc(String(it.name || '?').trim().charAt(0).toUpperCase())}</text></svg>`;
  return '';
}

/* ---------- Escrituras ---------- */
const path = (kind, id) => `game/${kind === 'player' ? 'players' : 'enemies'}/${id}`;
const fail = e => { console.error(e); toast('No se ha podido guardar el cambio. Revisa la conexión.'); };
const patch = (kind, id, data) => update(ref(db, path(kind, id)), data).catch(fail);
let pend = null, lastW = 0, wT = null;
function queueMove(kind, id, x, y){
  pend = { kind, id, x, y };
  const now = performance.now();
  if (now - lastW > 45) flushMove(); else if (!wT) wT = setTimeout(flushMove, 45 - (now - lastW));
}
function flushMove(){
  clearTimeout(wT); wT = null; if (!pend) return;
  const p = pend; pend = null; lastW = performance.now();
  patch(p.kind, p.id, { x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
}

/* ---------- Mapa de ejemplo y rejilla ---------- */
const ROOMS = [[2,2,6,4,'Entrada'],[11,1,7,5,'Cripta'],[21,2,6,7,'Salón del trono'],[2,10,7,7,'Pozo'],[12,9,5,4,'Armería'],[11,15,9,3,'Galería'],[22,12,5,6,'Escalera']];
const CORR = [[8,3,3,1],[18,3,3,1],[4,6,1,4],[14,6,1,3],[14,13,1,2],[9,16,2,1],[24,9,1,3],[20,16,2,1],[17,10,5,1],[22,10,1,2]];
const RECTS = [...ROOMS, ...CORR].map(([x,y,w,h]) => [x*DG, y*DG, w*DG, h*DG]);
function drawDefaultMap(cv){
  const W = DEFAULT_W, H = DEFAULT_H, r = 2, G = DG;
  cv.width = W*r; cv.height = H*r; cv.style.width = W+'px'; cv.style.height = H+'px';
  const c = cv.getContext('2d'); c.setTransform(r,0,0,r,0,0);
  c.fillStyle = '#06121e'; c.fillRect(0,0,W,H);
  c.save(); c.shadowColor = '#5fd4ff'; c.shadowBlur = 10; c.strokeStyle = '#5fd4ff'; c.lineWidth = 3.2;
  RECTS.forEach(rc => c.strokeRect(...rc)); c.restore();
  c.fillStyle = '#0d2638'; RECTS.forEach(rc => c.fillRect(...rc));
  c.save(); c.beginPath(); RECTS.forEach(rc => c.rect(...rc)); c.clip();
  c.strokeStyle = '#5fd4ff'; c.lineWidth = 1.5;
  [[13,2.2],[16,2.2],[13,4.8],[16,4.8]].forEach(([gx,gy]) => { c.beginPath(); c.arc(gx*G+G/2, gy*G, 9, 0, Math.PI*2); c.stroke(); });
  c.fillStyle = '#0f3c56'; c.beginPath(); c.ellipse(5.5*G, 13.6*G, 70, 52, 0, 0, Math.PI*2); c.fill(); c.stroke();
  for (let i=0;i<9;i++){ const y = 13*G + i*14; c.beginPath(); c.moveTo(23*G, y); c.lineTo(26*G, y); c.stroke(); }
  c.strokeRect(23.5*G, 2.4*G, 2*G, 1.2*G);
  [[12.3,9.3],[12.3,10.3],[12.3,11.3]].forEach(([gx,gy]) => c.strokeRect(gx*G, gy*G, 18, 26));
  c.restore();
  c.fillStyle = '#0d2638'; c.strokeStyle = '#5fd4ff'; c.lineWidth = 2;
  [[8*G,3*G,'v'],[11*G,3*G,'v'],[4*G,6*G,'h'],[14*G,9*G,'h'],[22*G,12*G,'h'],[11*G,16*G,'v'],[24*G,9*G,'h']].forEach(([x,y,o]) => {
    if (o === 'v'){ c.fillRect(x-4,y+6,8,G-12); c.strokeRect(x-4,y+6,8,G-12); } else { c.fillRect(x+6,y-4,G-12,8); c.strokeRect(x+6,y-4,G-12,8); }
  });
  c.fillStyle = '#5fd4ff'; c.font = '600 10px "JetBrains Mono", monospace'; c.textBaseline = 'top';
  ROOMS.forEach(([x,y,,,name], i) => c.fillText(`${String(i+1).padStart(2,'0')} ${name.toUpperCase()}`, x*G+8, y*G+7));
}
function drawGrid(cv, w, h, g){
  const r = 2; cv.width = w*r; cv.height = h*r; cv.style.width = w+'px'; cv.style.height = h+'px';
  const c = cv.getContext('2d'); c.setTransform(r,0,0,r,0,0); c.clearRect(0,0,w,h);
  c.lineWidth = 1;
  for (const [col, off] of [['rgba(0,0,0,.45)', .5], ['rgba(95,212,255,.9)', 0]]){
    c.strokeStyle = col; c.beginPath();
    for (let x=0;x<=w;x+=g){ c.moveTo(x+.5+off,0); c.lineTo(x+.5+off,h); }
    for (let y=0;y<=h;y+=g){ c.moveTo(0,y+.5+off); c.lineTo(w,y+.5+off); }
    c.stroke();
  }
  // Coordenadas en el borde superior (números) e izquierdo (letras)
  const fs = clampN(g * 0.3, 7, 12);
  c.font = `600 ${fs}px "JetBrains Mono", monospace`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const step = g < 22 ? 2 : 1;
  for (let i = 0, x = 0; x < w; i++, x += g){
    if (i % step) continue;
    c.fillStyle = 'rgba(6,18,30,.75)'; c.fillRect(x + g/2 - fs, 1, fs*2, fs + 4);
    c.fillStyle = '#9fe3ff'; c.fillText(String(i + 1), x + g/2, fs/2 + 3);
  }
  for (let j = 0, y = 0; y < h; j++, y += g){
    if (j % step || j === 0) continue;
    c.fillStyle = 'rgba(6,18,30,.75)'; c.fillRect(1, y + g/2 - fs/2 - 2, fs*2.2, fs + 4);
    c.fillStyle = '#9fe3ff'; c.fillText(rowLetters(j), fs*1.1 + 1, y + g/2);
  }
}

/* ---------- Vista de mapa: pan, zoom, pellizco, arrastre y toques ---------- */
class MapView {
  constructor(host, role, hooks = {}){
    this.role = role; this.h = hooks; this.s = 1; this.tx = 0; this.ty = 0; this.fitted = false;
    this.els = new Map(); this.pingEls = new Map(); this.edgeEls = new Map(); this.pts = new Map();
    this.mapKey = null; this.gridKey = null;
    host.innerHTML = '<div class="vp"><div class="world"><canvas class="mapcv"></canvas><img class="mapimg" alt="Mapa de la partida" hidden><canvas class="gridcv" hidden></canvas><canvas class="fovcv" hidden></canvas><canvas class="wallcv" hidden></canvas><div class="tokens"></div><div class="pings"></div></div><div class="edges"></div></div>';
    this.vp = $('.vp', host); this.world = $('.world', host); this.cv = $('.mapcv', host);
    this.img = $('.mapimg', host); this.gcv = $('.gridcv', host); this.tk = $('.tokens', host);
    this.pg = $('.pings', host); this.edges = $('.edges', host);
    this.fcv = $('.fovcv', host); this.wcv = $('.wallcv', host); this.fovCache = new Map(); this.fovSig = ''; this.wallSig = '';
    this.img.addEventListener('load', () => { if (this.fitted) this.fit(); });
    this.bind(); this.render();
    this.ro = new ResizeObserver(() => { if (this.vp.clientWidth) this.fit(); }); this.ro.observe(this.vp);
  }
  get W(){ return mapW() } get H(){ return mapH() }
  syncMap(){
    const key = S.map ? `img:${S.map.v}:${S.map.w}x${S.map.h}` : 'default';
    if (key !== this.mapKey){
      this.mapKey = key; this.gridKey = null;
      this.world.style.width = this.W+'px'; this.world.style.height = this.H+'px';
      if (S.map){ this.img.src = S.map.src; this.img.style.width = this.W+'px'; this.img.style.height = this.H+'px'; this.img.hidden = false; this.cv.hidden = true; }
      else { this.img.hidden = true; this.img.removeAttribute('src'); this.cv.hidden = false; drawDefaultMap(this.cv); }
      if (this.fitted) this.fit();
    }
    const gk = S.settings.grid ? `${this.W}x${this.H}@${gridSize()}` : 'none';
    if (gk !== this.gridKey){
      this.gridKey = gk;
      if (gk === 'none') this.gcv.hidden = true; else { drawGrid(this.gcv, this.W, this.H, gridSize()); this.gcv.hidden = false; }
    }
    this.gcv.style.opacity = clampN(+S.settings.gridOpacity, 0, 1);
  }
  redraw(){ this.mapKey = null; this.syncMap(); }
  baseScale(){ const a = this.vp.clientWidth/this.W, b = this.vp.clientHeight/this.H; return this.role === 'dm' ? Math.min(a,b)*0.96 : Math.max(a,b); }
  minScale(){ return Math.min(this.vp.clientWidth/this.W, this.vp.clientHeight/this.H)*0.8; }
  fit(){
    this.s = this.baseScale(); this.tx = (this.vp.clientWidth - this.W*this.s)/2; this.ty = (this.vp.clientHeight - this.H*this.s)/2; this.fitted = true;
    if (this.role === 'player' && S.players[uid]) this.centerOn(uid, false); else this.apply();
  }
  showAll(){ this.s = this.minScale() / 0.8 * (this.role === 'dm' ? 0.96 : 1); this.tx = this.ty = 0; this.apply(); }
  clamp(){
    const vw = this.vp.clientWidth, vh = this.vp.clientHeight, w = this.W*this.s, h = this.H*this.s, m = 60;
    this.tx = w <= vw ? (vw-w)/2 : clampN(this.tx, vw-w-m, m);
    this.ty = h <= vh ? (vh-h)/2 : clampN(this.ty, vh-h-m, m);
  }
  apply(){
    this.clamp();
    this.world.style.transform = `translate(${this.tx}px,${this.ty}px) scale(${this.s})`;
    this.world.style.setProperty('--inv', (1/this.s).toFixed(4));
    this.placeEdges();
  }
  toWorld(cx, cy){ const r = this.vp.getBoundingClientRect(); return { x:(cx-r.left-this.tx)/this.s, y:(cy-r.top-this.ty)/this.s }; }
  zoomAt(cx, cy, ns){
    ns = clampN(ns, this.minScale(), 5); const r = this.vp.getBoundingClientRect();
    const px = cx-r.left, py = cy-r.top, wx = (px-this.tx)/this.s, wy = (py-this.ty)/this.s;
    this.s = ns; this.tx = px - wx*ns; this.ty = py - wy*ns; this.apply();
  }
  zoomBy(f){ const r = this.vp.getBoundingClientRect(); this.zoomAt(r.left + r.width/2, r.top + r.height/2, this.s*f); }
  center(){ const r = this.vp.getBoundingClientRect(); return this.toWorld(r.left + r.width/2, r.top + r.height/2); }
  centerOn(id, anim = true){
    const [, it] = findItem(id); if (it) this.centerAt(it.x, it.y, anim);
  }
  centerAt(x, y, anim = true){
    this.tx = this.vp.clientWidth/2 - x*this.s; this.ty = this.vp.clientHeight/2 - y*this.s;
    if (anim){ this.world.classList.add('anim'); clearTimeout(this._at); this._at = setTimeout(() => this.world.classList.remove('anim'), 380); }
    this.apply();
  }
  canDrag(id){
    if (this.role === 'dm') return true;
    const p = S.players[id]; return !!p && id === uid && !p.locked && !p.dead;
  }
  bind(){
    const vp = this.vp;
    vp.addEventListener('pointerdown', e => {
      if (e.button > 0) return;
      try { vp.setPointerCapture(e.pointerId); } catch {}
      this.pts.set(e.pointerId, { x:e.clientX, y:e.clientY });
      if (this.pts.size === 2){
        const [a,b] = [...this.pts.values()]; this.cancelDrag(); this.pan = null; this.down = null;
        if (this.painting){ this.painting = false; this.h.paint('end'); }
        this.pinch = { d:Math.hypot(a.x-b.x, a.y-b.y) || 1, s:this.s }; return;
      }
      if (this.h.tool && this.h.tool()){
        this.cancelDrag(); this.pan = null; this.down = null;
        this.painting = true; this.h.paint('start', this.toWorld(e.clientX, e.clientY)); return;
      }
      const t = e.target.closest('[data-tid]');
      this.down = { x:e.clientX, y:e.clientY, t:performance.now(), tid:t?.dataset.tid || null, alt:e.altKey };
      if (t && !arming && this.canDrag(t.dataset.tid)){
        const id = t.dataset.tid, [kind, it] = findItem(id), w = this.toWorld(e.clientX, e.clientY);
        this.drag = { id, kind, el:t, dx:it.x-w.x, dy:it.y-w.y, started:false }; return;
      }
      this.pan = { x:e.clientX, y:e.clientY, tx:this.tx, ty:this.ty };
    });
    vp.addEventListener('pointermove', e => {
      if (this.h.onHover) this.h.onHover(this.toWorld(e.clientX, e.clientY));
      if (!this.pts.has(e.pointerId)) return;
      this.pts.set(e.pointerId, { x:e.clientX, y:e.clientY });
      if (this.painting && this.pts.size === 1){ this.h.paint('move', this.toWorld(e.clientX, e.clientY)); return; }
      if (this.pinch && this.pts.size >= 2){
        const [a,b] = [...this.pts.values()];
        this.zoomAt((a.x+b.x)/2, (a.y+b.y)/2, this.pinch.s * Math.hypot(a.x-b.x, a.y-b.y) / this.pinch.d); return;
      }
      if (this.drag){
        if (!this.drag.started){
          if (Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) < 5) return;
          this.drag.started = true; this.drag.el.classList.add('dragging'); dragId = this.drag.id;
        }
        const [, it] = findItem(this.drag.id); if (!it){ this.cancelDrag(); return; }
        const w = this.toWorld(e.clientX, e.clientY);
        it.x = clampN(w.x + this.drag.dx, 4, this.W-4); it.y = clampN(w.y + this.drag.dy, 4, this.H-4);
        this.render(); updateLive(); queueMove(this.drag.kind, this.drag.id, it.x, it.y); return;
      }
      if (this.pan){ this.tx = this.pan.tx + e.clientX - this.pan.x; this.ty = this.pan.ty + e.clientY - this.pan.y; this.apply(); }
    });
    const up = e => {
      const wasSingle = this.pts.size === 1 && !this.pinch;
      this.pts.delete(e.pointerId);
      if (this.painting && this.pts.size === 0){ this.painting = false; this.h.paint('end'); return; }
      if (this.pts.size < 2) this.pinch = null;
      const d = this.down;
      const tap = wasSingle && d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6 && performance.now() - d.t < 600;
      if (this.drag){
        if (this.drag.started){ const [, it] = findItem(this.drag.id); if (it) queueMove(this.drag.kind, this.drag.id, it.x, it.y); flushMove(); }
        this.cancelDrag();
      }
      if (this.pts.size === 0) this.pan = null;
      if (tap && e.type === 'pointerup') this.onTap(e, d);
      if (this.pts.size === 0) this.down = null;
    };
    vp.addEventListener('pointerup', up); vp.addEventListener('pointercancel', up);
    vp.addEventListener('wheel', e => { e.preventDefault(); this.zoomAt(e.clientX, e.clientY, this.s*Math.exp(-e.deltaY*0.0015)); }, { passive:false });
  }
  onTap(e, d){
    const w = this.toWorld(e.clientX, e.clientY);
    if (arming || d.alt){
      if (w.x < 0 || w.y < 0 || w.x > this.W || w.y > this.H) return;
      placePing(arming || 'peligro', w.x, w.y); if (arming) disarm(); return;
    }
    if (!d.tid) return;
    if (this.role === 'dm') openTokenEditor(d.tid);
    else if (d.tid !== uid && S.players[d.tid]) openChatWith(d.tid);
    else if (d.tid === uid){
      const me = S.players[uid];
      if (me && (me.locked || me.dead)){
        const el = this.els.get(uid); if (el){ el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
        toast(me.dead ? 'Has caído. Solo el DM puede revivirte.' : 'El DM ha bloqueado tu ficha.');
      } else openTokenEditor(uid);
    }
  }
  cancelDrag(){ if (!this.drag) return; this.drag.el.classList.remove('dragging'); this.drag = null; dragId = null; }
  render(){
    this.syncMap();
    const dm = this.role === 'dm', seen = new Set();
    const list = [
      ...Object.entries(S.players).map(([id, p]) => ['player', id, p]),
      ...Object.entries(S.enemies).filter(([, e]) => dm || e.visible).map(([id, e]) => ['enemy', id, e])
    ];
    for (const [kind, id, it] of list){
      if (typeof it.x !== 'number' || typeof it.y !== 'number') continue;
      seen.add(id);
      let el = this.els.get(id);
      if (!el){
        el = document.createElement('div'); el.dataset.tid = id; el.className = 'tok ' + kind;
        el.innerHTML = `<div class="disc"><span class="gl"></span><i class="bdg b-lock">${ico('lock')}</i><i class="bdg b-dead">${ico('x')}</i></div><span class="lbl"></span>`;
        this.tk.appendChild(el); this.els.set(id, el);
        el.classList.add('enter'); setTimeout(() => el.classList.remove('enter'), 460);
      }
      el.style.left = it.x + 'px'; el.style.top = it.y + 'px';
      el.style.setProperty('--d', diameter(kind, it).toFixed(1));
      el.style.zIndex = kind === 'enemy' ? Math.round(20 - (+it.size || 1) * 2) : 30;
      if (kind === 'enemy') el.style.setProperty('--c', isNpc(it) ? NPC_COLOR : ENEMY_COLOR);
      else if (it.color) el.style.setProperty('--c', it.color);
      const hasImg = kind === 'enemy' && !!imgOf(it);
      const isMe = !dm && kind === 'player' && id === uid;
      el.classList.toggle('dead', !!it.dead);
      el.classList.toggle('locked', !!it.locked && !it.dead);
      el.classList.toggle('hiddenE', kind === 'enemy' && !it.visible);
      el.classList.toggle('noicon', kind === 'enemy' && !hasImg && !(it.icon && ICONS[it.icon]));
      el.classList.toggle('hasimg', hasImg);
      el.classList.toggle('npc', kind === 'enemy' && isNpc(it));
      el.classList.toggle('showname', kind === 'enemy' && !!it.showName);
      el.classList.toggle('offline', kind === 'player' && dm && !S.online[id]);
      el.classList.toggle('me', isMe);
      el.classList.toggle('grab', this.canDrag(id));
      const gkey = `${it.icon || ''}|${hasImg ? it.img : ''}|${kind === 'player' ? it.name : ''}`;
      if (el.dataset.g !== gkey){ el.dataset.g = gkey; $('.gl', el).innerHTML = tokenGlyph(kind, it); }
      const lbl = String(it.name || '?') + (isMe ? ' (tú)' : '');
      const l = $('.lbl', el); if (l.textContent !== lbl) l.textContent = lbl;
    }
    for (const [id, el] of this.els) if (!seen.has(id)){ el.remove(); this.els.delete(id); }
    this.renderPings();
    this.renderFov();
    this.renderWalls();
  }
  // Campo de visión: zona algo más clara alrededor de jugadores y NPC. Solo decorativo.
  renderFov(){
    const wm = currentWalls(), on = fovEnabledHere() && wm;
    if (!on){ if (!this.fcv.hidden){ this.fcv.hidden = true; this.fovSig = ''; } return; }
    const { gw, gh, mask, key } = wm, cw = this.W / gw;
    const rangeSq = +S.settings.fovRange || 0;
    const maxR = rangeSq > 0 ? rangeSq * gridSize() / cw : Math.hypot(gw, gh);
    const viewers = fovViewers(this.role);
    const polys = [];
    const used = new Set();
    for (const [id, kind, it] of viewers){
      const cx = Math.round(it.x / cw * 2) / 2, cy = Math.round(it.y / cw * 2) / 2;
      const skip = diameter(kind, it) / 2 / cw + 1;
      const ck = `${id}|${key}|${cx}|${cy}|${maxR.toFixed(1)}|${skip.toFixed(1)}`;
      used.add(ck);
      let pts = this.fovCache.get(ck);
      if (!pts){ pts = visibility(mask, gw, gh, cx, cy, maxR, skip); this.fovCache.set(ck, pts); }
      polys.push(pts);
    }
    for (const k of this.fovCache.keys()) if (!used.has(k)) this.fovCache.delete(k);
    const alpha = clampN(+S.settings.fovAlpha || 0.15, 0.02, 0.6);
    const sig = [...used].join(';') + '|' + this.W + 'x' + this.H + '|' + alpha;
    if (sig === this.fovSig) return;
    this.fovSig = sig;
    const k = 1.5, cv = this.fcv, W = Math.round(this.W * k), H = Math.round(this.H * k);
    if (cv.width !== W || cv.height !== H){ cv.width = W; cv.height = H; cv.style.width = this.W + 'px'; cv.style.height = this.H + 'px'; }
    const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    if (!polys.length){ cv.hidden = true; return; }
    const off = this._off || (this._off = document.createElement('canvas'));
    off.width = W; off.height = H;
    const o = off.getContext('2d'), sc = cw * k;
    o.fillStyle = '#fff';
    for (const pts of polys){
      o.beginPath(); o.moveTo(pts[0] * sc, pts[1] * sc);
      for (let i = 2; i < pts.length; i += 2) o.lineTo(pts[i] * sc, pts[i + 1] * sc);
      o.closePath(); o.fill();
    }
    c.filter = `blur(${Math.max(1, sc * 0.8).toFixed(1)}px)`; c.drawImage(off, 0, 0); c.filter = 'none';
    cv.style.opacity = alpha; cv.hidden = false;
  }
  // Vista previa de paredes para el DM mientras las edita.
  renderWalls(){
    const show = this.role === 'dm' && wallEd && wallEd.show && wallEd.mask;
    if (!show){ this.wcv.hidden = true; this.wallSig = ''; return; }
    const { gw, gh, mask, rev } = wallEd, sig = `${gw}x${gh}#${rev}|${this.W}x${this.H}`;
    this.wcv.hidden = false;
    if (sig === this.wallSig) return;
    this.wallSig = sig;
    const cv = this.wcv; cv.width = gw; cv.height = gh; cv.style.width = this.W + 'px'; cv.style.height = this.H + 'px';
    const c = cv.getContext('2d'), id = c.createImageData(gw, gh), d = id.data, ed = wallEd.edits;
    for (let i = 0, k = 0; i < mask.length; i++, k += 4){
      if (mask[i]){ d[k] = 255; d[k + 1] = ed && ed[i] === 1 ? 180 : 30; d[k + 2] = 90; d[k + 3] = 150; }
      else if (ed && ed[i] === 2){ d[k] = 60; d[k + 1] = 255; d[k + 2] = 140; d[k + 3] = 70; }
    }
    c.putImageData(id, 0, 0);
  }
  activePings(){
    const now = serverNow();
    return Object.entries(S.pings).filter(([, p]) => p && MARKER[p.type] && typeof p.at === 'number' && now - p.at < pingMs() && now - p.at > -5000);
  }
  renderPings(){
    const seen = new Set(), now = serverNow();
    for (const [id, p] of this.activePings()){
      seen.add(id);
      if (this.pingEls.has(id)) continue;
      const m = MARKER[p.type], el = document.createElement('div');
      el.className = 'ping'; el.style.left = p.x + 'px'; el.style.top = p.y + 'px';
      el.style.setProperty('--pc', m.color);
      el.style.setProperty('--delay', `${-Math.max(0, now - p.at) / 1000}s`);
      el.style.setProperty('--life', `${pingMs() / 1000}s`);
      el.innerHTML = `<div class="pin"><i class="ring"></i><i class="ring r2"></i><span class="pi">${svg(m.icon, 'ic')}</span><span class="pl">${esc(p.by || '?')} · ${m.label}</span></div>`;
      this.pg.appendChild(el); this.pingEls.set(id, { el, p });
    }
    for (const [id, o] of this.pingEls) if (!seen.has(id)){ o.el.remove(); this.pingEls.delete(id); }
    this.placeEdges();
  }
  placeEdges(){
    if (!this.pingEls) return;
    const vw = this.vp.clientWidth, vh = this.vp.clientHeight, m = 22, seen = new Set();
    for (const [id, { p }] of this.pingEls){
      const sx = this.tx + p.x * this.s, sy = this.ty + p.y * this.s;
      const out = sx < 0 || sy < 0 || sx > vw || sy > vh;
      let el = this.edgeEls.get(id);
      if (!out){ if (el){ el.remove(); this.edgeEls.delete(id); } continue; }
      seen.add(id);
      if (!el){
        const mk = MARKER[p.type]; el = document.createElement('button');
        el.type = 'button'; el.className = 'edgei'; el.style.setProperty('--pc', mk.color);
        el.setAttribute('aria-label', `Ir al marcador ${mk.label}`); el.innerHTML = svg(mk.icon, 'ic');
        el.addEventListener('click', () => this.centerAt(p.x, p.y));
        this.edges.appendChild(el); this.edgeEls.set(id, el);
      }
      el.style.left = clampN(sx, m, vw - m) + 'px'; el.style.top = clampN(sy, m, vh - m) + 'px';
    }
    for (const [id, el] of this.edgeEls) if (!seen.has(id) && !this.pingEls.has(id)){ el.remove(); this.edgeEls.delete(id); }
  }
  destroy(){ this.ro.disconnect(); }
}

/* ---------- Marcadores ---------- */
let lastPing = 0, pingTimer = null;
function placePing(type, x, y){
  const now = Date.now();
  if (now - lastPing < 700){ toast('Espera un momento antes de marcar otra vez'); return; }
  lastPing = now;
  const me = ROLE === 'dm' ? { name: 'DM', color: '#e2e8f0' } : S.players[uid];
  if (!me) return;
  const r = push(ref(db, 'game/pings'));
  set(r, { type, x: Math.round(x), y: Math.round(y), by: String(me.name).slice(0, 24), at: serverTimestamp(), uid }).catch(fail);
  onDisconnect(r).remove().catch(() => {});
  setTimeout(() => remove(r).catch(() => {}), pingMs() + 1500);
}
function schedulePingSweep(){
  clearTimeout(pingTimer);
  const now = serverNow();
  const next = Object.values(S.pings).filter(p => typeof p?.at === 'number').map(p => p.at + pingMs() - now).filter(t => t > 0);
  if (next.length) pingTimer = setTimeout(() => { view && view.renderPings(); schedulePingSweep(); }, Math.min(...next) + 50);
}
function markersHTML(){
  return `<div class="markers">
    <div class="mbar" data-mbar hidden>${MARKERS.map(m => `<button type="button" data-act="arm" data-m="${m.id}" style="--pc:${m.color}"><i>${svg(m.icon, 'ic')}</i>${m.label}</button>`).join('')}</div>
    <button type="button" class="mbtn" data-act="markers" aria-label="Marcadores" title="Marcadores (Alt + clic marca Peligro)">${ico('flag')}</button>
  </div>
  <div class="armhint" data-armhint hidden><span data-armtext></span><button type="button" class="hbtn" data-act="disarm">Cancelar</button></div>`;
}
function arm(type){
  arming = type; const m = MARKER[type];
  $$('[data-mbar]').forEach(b => b.hidden = true);
  $$('.mbtn').forEach(b => b.classList.add('on'));
  $$('[data-armhint]').forEach(h => { h.hidden = false; h.style.setProperty('--pc', m.color); });
  $$('[data-armtext]').forEach(t => t.textContent = `Toca el mapa: ${m.label}`);
  document.body.classList.add('arming');
}
function disarm(){
  arming = null;
  $$('.mbtn').forEach(b => b.classList.remove('on'));
  $$('[data-armhint]').forEach(h => h.hidden = true);
  document.body.classList.remove('arming');
}

/* ---------- Toast y modal ---------- */
let toastT;
function toast(msg){
  const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('on'), clampN(+S.settings.toastSecs || 3, 1, 15) * 1000);
}
const modal = $('#modal'), mcard = $('#mcard');
function openModal(html, wide = false){ mcard.innerHTML = html; mcard.classList.toggle('wide', wide); modal.hidden = false; const f = $('input[type=text], button', mcard); if (f) f.focus(); }
function closeModal(){ const wasChat = !!$('[data-pchat]', mcard); modal.hidden = true; mcard.innerHTML = ''; ed = null; if (wasChat){ openPeer = null; updateChatBadges(); } }
const modalOpen = () => !modal.hidden;
modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!modal.hidden) closeModal(); else if (arming) disarm(); else $$('[data-mbar]').forEach(b => b.hidden = true);
});

function openQR(){
  let code = '';
  try { const q = qrcode(0, 'M'); q.addData(PLAYER_URL); q.make(); code = q.createSvgTag({ cellSize:6, margin:2, scalable:true }); }
  catch { code = '<span style="color:#06121e">No se ha podido generar el QR.</span>'; }
  openModal(`<h3 id="mt">Invita a la mesa</h3>
    <p>Que escaneen el código con la cámara del móvil. Pondrán su nombre, elegirán color e icono y aparecerán en tu mapa.</p>
    <div class="qrbox">${code}</div>
    <div class="qurl"><code id="qrUrl">${esc(PLAYER_URL)}</code><button type="button" class="hbtn" data-act="copy-url">Copiar</button></div>
    <button type="button" class="hbtn solid" data-act="close-modal">Cerrar</button>`);
}

/* ---------- Ajustes del DM ---------- */
const SLIDERS = {
  gridSize: ['Tamaño de casilla', 12, 160, 1, v => `${v} px`],
  gridOpacity: ['Opacidad de la rejilla', 0, 1, 0.05, v => `${Math.round(v * 100)}%`],
  playerScale: ['Tamaño de los jugadores', 0.4, 2, 0.05, v => `${Math.round(v * 100)}% de casilla`],
  enemyScale: ['Tamaño de enemigos y NPC', 0.3, 2, 0.05, v => `${Math.round(v * 100)}% de casilla`],
  pingSecs: ['Duración de los marcadores', 2, 60, 1, v => `${v} s`],
  toastSecs: ['Duración de los avisos breves', 1, 12, 0.5, v => `${v} s`],
  msgAlertSecs: ['Aviso de mensaje secreto', 0, 120, 5, v => +v === 0 ? 'Hasta leerlo' : `${v} s`],
  fovAlpha: ['Intensidad de la zona visible', 0.04, 0.4, 0.01, v => `${Math.round(v * 100)}%`],
  fovRange: ['Alcance de la vista', 0, 40, 1, v => +v === 0 ? 'Sin límite' : `${v} casillas`]
};
let setT = null, setPend = {};
function writeSetting(k, v, now = false){
  setPend[k] = v; clearTimeout(setT);
  const go = () => { const p = setPend; setPend = {}; update(ref(db, 'game/settings'), p).catch(fail); };
  if (now) go(); else setT = setTimeout(go, 160);
}
function openSettings(){
  const st = S.settings, wk = currentWalls();
  const fovMine = localGet('sdm-fov-dm', '1') !== '0';
  const nImgs = Object.keys(S.imgs).length;
  openModal(`<h3 id="mt">Ajustes de la mesa</h3>
    <div class="mgrid">
      <span class="sec">Mapa</span>
      <button type="button" class="hbtn solid" data-act="upload">${ico('map')} Subir imagen o PDF</button>
      <small>Acepta JPG, PNG, WEBP o PDF. Del PDF se usa la página que elijas.</small>
      ${S.map ? `<button type="button" class="hbtn" data-act="default-map">Volver al mapa de ejemplo</button>` : ''}
      <span class="sec">Rejilla</span>
      <label class="tgl" for="set-grid"><input type="checkbox" id="set-grid" ${st.grid ? 'checked' : ''}> Mostrar rejilla y coordenadas</label>
      ${sliderHTML('gridSize')}${sliderHTML('gridOpacity')}
      <small>Ajusta la casilla hasta que coincida con la cuadrícula de tu mapa. Una casilla son 5 pies.</small>
      <span class="sec">Fichas</span>
      ${sliderHTML('playerScale')}${sliderHTML('enemyScale')}
      <small>Cada ficha puede tener además su propio tamaño (Grande, Enorme…). Tócala en el mapa para editarla.</small>
      <button type="button" class="hbtn" data-act="reset-sizes">Restablecer tamaños</button>
      ${nImgs ? `<button type="button" class="hbtn" data-act="clean-imgs">${ico('image')} Borrar imágenes propias sin usar</button>` : ''}
      <span class="sec">Alertas</span>
      ${sliderHTML('pingSecs')}${sliderHTML('toastSecs')}${sliderHTML('msgAlertSecs')}
      <label class="tgl" for="set-sound"><input type="checkbox" id="set-sound" ${localGet('sdm-sound', '1') !== '0' ? 'checked' : ''}> Sonido al recibir un mensaje secreto</label>
      <small>Marcadores y avisos breves duran lo mismo para toda la mesa. El aviso de mensaje secreto solo lo ves tú: con «Hasta leerlo» no se va hasta que lo abras o lo cierres.</small>
      <span class="sec">Visión <em class="exp">Experimental</em></span>
      <label class="tgl" for="set-fov"><input type="checkbox" id="set-fov" ${st.fov ? 'checked' : ''}> Aclarar lo que ve cada jugador y NPC</label>
      <small>${wk ? 'Paredes listas para este mapa.' : 'Aún no hay paredes para este mapa: pulsa «Editar paredes» y después «Detectar».'} Solo aclara un poco la zona a la vista; no tapa ni oculta nada. Los enemigos no tienen visión.</small>
      ${sliderHTML('fovAlpha')}${sliderHTML('fovRange')}
      <div class="chips" role="radiogroup" aria-label="Qué ve cada jugador">
        <button type="button" class="chip${st.fovWho !== 'own' ? ' on' : ''}" data-act="fov-who" data-v="all">Cada jugador ve la del grupo</button>
        <button type="button" class="chip${st.fovWho === 'own' ? ' on' : ''}" data-act="fov-who" data-v="own">Solo la suya</button>
      </div>
      <label class="tgl" for="set-fovmine"><input type="checkbox" id="set-fovmine" ${fovMine ? 'checked' : ''}> Verlo también en mi pantalla</label>
      <button type="button" class="hbtn" data-act="walls">${ico('wall')} Editar paredes</button>
      <span class="sec">Partida</span>
      <button type="button" class="hbtn danger" data-act="reset">${ico('trash')} Reiniciar partida</button>
      <small>Saca a todos los jugadores y borra enemigos, NPC, marcadores y chats. El mapa, las paredes y los ajustes se quedan.</small>
      <button type="button" class="hbtn" data-act="close-modal">Cerrar</button>
    </div>`);
  $('#set-grid', mcard).addEventListener('change', e => { S.settings.grid = e.target.checked; view && view.render(); writeSetting('grid', e.target.checked, true); });
  $('#set-fov', mcard).addEventListener('change', e => {
    S.settings.fov = e.target.checked; view && view.render(); writeSetting('fov', e.target.checked, true);
    if (e.target.checked && !currentWalls()) toast('Detectando las paredes del mapa…');
  });
  $('#set-fovmine', mcard).addEventListener('change', e => { localSet('sdm-fov-dm', e.target.checked ? '1' : '0'); view && view.render(); });
  $('#set-sound', mcard).addEventListener('change', e => { localSet('sdm-sound', e.target.checked ? '1' : '0'); if (e.target.checked) beep(); });
  bindSliders(mcard, (k, v) => { S.settings[k] = v; view && view.render(); renderPanel(); writeSetting(k, v); }, (k, v) => writeSetting(k, v, true));
}
function sliderHTML(k, val, defs = SLIDERS, pre = 'set'){
  const [label, min, max, step, fmt] = defs[k];
  const v = val ?? S.settings[k] ?? DEFAULT_SETTINGS[k];
  return `<label class="rng" for="${pre}-${k}"><span>${label} <b id="${pre}out-${k}">${fmt(v)}</b></span><input type="range" id="${pre}-${k}" data-k="${k}" data-pre="${pre}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
}
function bindSliders(root, onInput, onChange, defs = SLIDERS){
  for (const inp of $$('input[type=range][data-k]', root)){
    const k = inp.dataset.k, fmt = defs[k]?.[4]; if (!fmt) continue;
    const out = $(`#${inp.dataset.pre}out-${k}`, root);
    inp.addEventListener('input', () => { out.textContent = fmt(+inp.value); onInput(k, +inp.value); });
    if (onChange) inp.addEventListener('change', () => onChange(k, +inp.value));
  }
}

/* ---------- Editor de fichas ---------- */
let ed = null;
function iconGrid(list, current, allowNone, noneLabel, withImgs = false, curImg = ''){
  const imgs = withImgs ? Object.entries(S.imgs).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)) : [];
  return `<div class="icgrid" role="radiogroup" data-icgrid>
    ${withImgs ? `<button type="button" class="icb up" data-act="upload-img"><span class="none">${ico('upload')}</span>Subir imagen</button>` : ''}
    ${imgs.map(([iid, im]) => `<button type="button" class="icb img${curImg === iid ? ' on' : ''}" data-act="pick-img" data-img="${esc(iid)}" role="radio" aria-checked="${curImg === iid}" title="${esc(im.name || 'Imagen propia')}"><img src="${esc(im.src)}" alt="">${esc(im.name || 'Imagen')}</button>`).join('')}
    ${allowNone ? `<button type="button" class="icb${!current && !curImg ? ' on' : ''}" data-act="pick-icon" data-icon="" role="radio" aria-checked="${!current && !curImg}"><span class="none">${noneLabel === 'Inicial' ? 'A' : '•'}</span>${noneLabel}</button>` : ''}
    ${list.map(([id, label, p]) => `<button type="button" class="icb${!curImg && current === id ? ' on' : ''}" data-act="pick-icon" data-icon="${id}" role="radio" aria-checked="${!curImg && current === id}">${svg(p)}${label}</button>`).join('')}
  </div>`;
}
function refreshIconGrid(){
  const g = $('[data-icgrid]', mcard); if (!g || !ed) return;
  g.outerHTML = iconGrid(CREATURES, ed.icon, true, 'Punto', true, ed.img);
}
function sizeChips(current){
  return `<div class="chips">${SIZES.map(([v, l]) => `<button type="button" class="chip${(+current || 1) === v ? ' on' : ''}" data-act="pick-size" data-size="${v}">${l}</button>`).join('')}</div>`;
}
function openTokenEditor(id, kindForNew){
  const isNew = !id;
  const [kind, it] = isNew ? [kindForNew, { name: '', icon: 'goblin', size: 1, visible: false, npc: false }] : findItem(id);
  if (!kind || !it) return;
  const dm = ROLE === 'dm';
  ed = { id, kind, icon: it.icon || '', img: (it.img && S.imgs[it.img]) ? it.img : '', size: +it.size || 1, color: it.color, npc: !!it.npc };
  const other = kind === 'enemy';
  const title = isNew ? 'Nuevo enemigo o NPC' : kind === 'player' ? (dm ? 'Ficha de jugador' : 'Tu ficha') : (ed.npc ? 'NPC' : 'Enemigo');
  openModal(`<h3 id="mt">${title}</h3>
    <form class="mgrid" data-edform>
      ${other ? `<div class="chips seg" role="radiogroup" aria-label="Tipo de ficha">
        <button type="button" class="chip${!ed.npc ? ' on' : ''}" data-act="pick-type" data-npc="0" style="--tc:${ENEMY_COLOR}">Enemigo</button>
        <button type="button" class="chip${ed.npc ? ' on' : ''}" data-act="pick-type" data-npc="1" style="--tc:${NPC_COLOR}">NPC</button>
      </div>` : ''}
      <label class="fld" for="ed-name"><span>Nombre</span><input type="text" id="ed-name" maxlength="${kind === 'player' ? 20 : 32}" value="${esc(it.name)}" placeholder="${other ? 'Si lo dejas vacío se pone uno solo' : ''}" autocomplete="off"></label>
      ${other ? `<label class="tgl" for="ed-shown"><input type="checkbox" id="ed-shown" ${(isNew ? false : !!it.showName) ? 'checked' : ''} data-shown> Los jugadores ven su nombre</label>` : ''}
      <span class="sec">Icono</span>
      ${kind === 'player' ? iconGrid(HEROES, ed.icon, true, 'Inicial') : iconGrid(CREATURES, ed.icon, true, 'Punto', true, ed.img)}
      ${kind === 'player' ? `<span class="sec">Color</span><div class="sws">${COLORS.map(c => `<button type="button" class="swb${c === ed.color ? ' on' : ''}" data-act="pick-color" data-c="${c}" style="--c:${c}" aria-label="Color ${c}"></button>`).join('')}</div>` : ''}
      ${dm ? `<span class="sec">Tamaño de criatura</span>${sizeChips(ed.size)}` : ''}
      ${dm && other ? `<label class="tgl" for="ed-vis"><input type="checkbox" id="ed-vis" ${it.visible ? 'checked' : ''}> Visible para los jugadores</label>` : ''}
      <button type="submit" class="hbtn solid">${isNew ? `${ico('plus')} Añadir al mapa` : 'Guardar'}</button>
      ${!isNew && dm && kind === 'player' ? `<button type="button" class="hbtn" data-act="chat-with" data-id="${esc(id)}">${ico('chat')} Mensaje secreto</button>` : ''}
      ${!isNew && dm && other ? `<button type="button" class="hbtn danger" data-act="del" data-id="${esc(id)}">${ico('trash')} Eliminar</button>` : ''}
      <button type="button" class="hbtn" data-act="close-modal">Cancelar</button>
    </form>`, true);
}
function saveEditor(form){
  if (!ed) return;
  const { id, kind } = ed, dm = ROLE === 'dm';
  let name = $('#ed-name', form).value.trim();
  const data = { icon: ed.img ? '' : ed.icon };
  if (dm) data.size = ed.size;
  if (kind === 'player'){
    if (!name){ toast('Escribe un nombre'); return; }
    data.name = name.slice(0, 20); if (ed.color) data.color = ed.color;
    if (!dm) localSet('sdm-icon', ed.icon);
  } else {
    if (!name){
      const base = ed.npc ? 'NPC' : (ed.img ? (S.imgs[ed.img]?.name || 'Enemigo') : (ENEMY_NAMES[ed.icon] || 'Enemigo'));
      const n = Object.values(S.enemies).filter(e => String(e.name).startsWith(base)).length + 1;
      name = `${base} ${n}`;
    }
    data.name = name.slice(0, 32);
    data.npc = ed.npc;
    data.img = ed.img || null;
    const sh = $('#ed-shown', form); if (sh) data.showName = sh.checked;
    const vis = $('#ed-vis', form); if (vis) data.visible = vis.checked;
  }
  if (!id){
    const c = view.center(), eid = push(ref(db, 'game/enemies')).key;
    const what = data.npc ? 'NPC' : 'Enemigo';
    if (!data.img) delete data.img;
    set(ref(db, path('enemy', eid)), { ...data, x: clampN(c.x, 20, mapW()-20), y: clampN(c.y, 20, mapH()-20), dead: false, createdAt: serverTimestamp() })
      .then(() => toast(data.visible ? `${what} «${data.name}» añadido y visible` : `${what} «${data.name}» añadido oculto. Pulsa el ojo para revelarlo.`)).catch(fail);
    $$('[data-act="tab"]').find(t => t.dataset.tab === 'enemies')?.click();
  } else patch(kind, id, data);
  closeModal();
}

/* ---------- Iconos propios (PNG/JPG) ---------- */
const imgIn = document.createElement('input');
imgIn.type = 'file'; imgIn.accept = 'image/png,image/jpeg,image/webp,image/gif'; imgIn.hidden = true;
document.body.appendChild(imgIn);
function hasAlpha(c, s){
  const d = c.getImageData(0, 0, s, s).data;
  for (let i = 3; i < d.length; i += 16) if (d[i] < 250) return true;
  return false;
}
imgIn.addEventListener('change', async () => {
  const f = imgIn.files[0]; imgIn.value = ''; if (!f) return;
  try {
    const url = URL.createObjectURL(f);
    const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    URL.revokeObjectURL(url);
    // Recorte cuadrado centrado y reducción a 160 px: suficiente para una ficha y ligero para la base de datos.
    const side = Math.min(im.naturalWidth, im.naturalHeight), S2 = Math.min(160, side);
    const cv = document.createElement('canvas'); cv.width = cv.height = S2;
    const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high';
    c.drawImage(im, (im.naturalWidth - side) / 2, (im.naturalHeight - side) / 2, side, side, 0, 0, S2, S2);
    let src = hasAlpha(c, S2) ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', 0.85);
    if (src.length > 180000) src = cv.toDataURL('image/webp', 0.8);
    if (!src.startsWith('data:image/') || src.length > 250000){ toast('La imagen es demasiado pesada. Prueba con otra más sencilla.'); return; }
    const name = f.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 24) || 'Imagen';
    const r = push(ref(db, 'game/imgs'));
    await set(r, { src, name, at: serverTimestamp() });
    S.imgs[r.key] = { src, name, at: Date.now() };
    if (ed){ ed.img = r.key; ed.icon = ''; refreshIconGrid(); }
    toast('Imagen añadida');
  } catch (e) { console.error(e); toast('No se ha podido leer esa imagen'); }
});

/* ---------- Subida de mapa (imagen o PDF) ---------- */
const fileIn = $('#fileIn');
function toDataUrl(canvas){
  for (const q of [0.82, 0.72, 0.6, 0.5]){
    const u = canvas.toDataURL('image/jpeg', q);
    if (u.length < 3_500_000) return u;
  }
  return null;
}
function canvasFromSource(src, sw, sh, maxSide = 2400){
  const k = Math.min(1, maxSide / Math.max(sw, sh));
  const cv = document.createElement('canvas'); cv.width = Math.round(sw*k); cv.height = Math.round(sh*k);
  const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0,0,cv.width,cv.height); c.drawImage(src, 0, 0, cv.width, cv.height);
  return cv;
}
async function pdfToCanvas(file){
  const pdfjs = await import('./vendor/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdf.worker.min.mjs', import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  let n = 1;
  if (doc.numPages > 1){
    const a = window.prompt(`El PDF tiene ${doc.numPages} páginas. ¿Cuál quieres usar como mapa?`, '1');
    if (a === null) return null;
    n = clampN(parseInt(a, 10) || 1, 1, doc.numPages);
  }
  const page = await doc.getPage(n);
  const vp1 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: Math.min(4, 2400 / Math.max(vp1.width, vp1.height)) });
  const cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
  const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0,0,cv.width,cv.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return cv;
}
fileIn.addEventListener('change', async () => {
  const f = fileIn.files[0]; fileIn.value = ''; if (!f) return;
  closeModal(); toast('Preparando el mapa…');
  try {
    let cv;
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)){ cv = await pdfToCanvas(f); if (!cv) return; }
    else {
      const url = URL.createObjectURL(f);
      const im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      cv = canvasFromSource(im, im.naturalWidth, im.naturalHeight); URL.revokeObjectURL(url);
    }
    let src = toDataUrl(cv);
    if (!src){ cv = canvasFromSource(cv, cv.width, cv.height, 1600); src = toDataUrl(cv); }
    if (!src){ toast('El mapa es demasiado grande. Prueba con una imagen más pequeña.'); return; }
    const w = 1000, h = Math.round(1000 * cv.height / cv.width);
    await set(ref(db, 'game/map'), { src, w, h, v: Date.now(), name: f.name.slice(0, 80) });
    const fix = {};
    for (const [id, p] of Object.entries(S.players)) if (p.y > h - 6) fix[`players/${id}/y`] = h - 20;
    for (const [id, e] of Object.entries(S.enemies)) if (e.y > h - 6) fix[`enemies/${id}/y`] = h - 20;
    if (Object.keys(fix).length) await update(ref(db, 'game'), fix);
    toast('Mapa cargado. Ajusta la casilla en Ajustes para que encaje con la rejilla.');
  } catch (e) { console.error(e); toast('No se ha podido leer ese archivo. Prueba con otra imagen o PDF.'); }
});

/* ---------- Vista DM ---------- */
function renderDM(){
  $('#app').innerHTML = `<div class="dm">
    <header class="hud"><b>SDM</b><span class="dimt">// MESA DEL DM</span><span class="live" data-live>EN VIVO</span><span class="sp"></span>
      <button type="button" class="hbtn chatb" data-act="tab-chat" aria-label="Chat secreto">${ico('chat')}<span>Chat</span><i class="nb" data-unread hidden></i></button>
      <button type="button" class="hbtn" data-act="settings">${ico('sliders')}<span>Ajustes</span></button>
      <button type="button" class="hbtn solid" data-act="qr">${ico('qr')}<span>QR</span></button></header>
    <div class="body">
      <div class="mapcol"><div class="mapwrap" data-map></div>
        <div class="msgalert" data-msgalert role="alert" hidden></div>
        <div class="zoom"><button type="button" data-act="zoom-in" aria-label="Acercar">+</button><button type="button" data-act="zoom-out" aria-label="Alejar">−</button><button type="button" data-act="fit" aria-label="Ver mapa completo">${ico('target')}</button></div>
        ${markersHTML()}</div>
      <aside class="side">
        <div class="tabsb"><button type="button" class="on" data-act="tab" data-tab="players">JUGADORES <span data-n="players">0</span></button><button type="button" data-act="tab" data-tab="enemies">ENEMIGOS·NPC <span data-n="enemies">0</span></button><button type="button" data-act="tab" data-tab="chat">CHAT <i class="nb" data-unread hidden></i></button></div>
        <ul class="list" data-list="players"></ul><ul class="list" data-list="enemies" hidden></ul><div class="chatpane" data-list="chat" hidden></div>
        <div class="sidefoot"><button type="button" class="hbtn" data-act="add-enemy">${ico('plus')} Nuevo enemigo o NPC</button><button type="button" class="hbtn" data-act="reveal-all" title="Mostrar u ocultar todos los enemigos y NPC" aria-label="Mostrar u ocultar todos los enemigos y NPC">${ico('eye')}</button></div>
        <div class="wallpanel" data-wallpanel hidden></div>
      </aside>
    </div>
    <footer class="status"><span data-cell>CASILLA --</span><span class="hide-sm">1 CASILLA = 5 PIES</span><span class="sp"></span><span><span data-n="online">0</span> CONECTADOS<span class="hide-sm"> · <span data-n="visible">0</span>/<span data-n="enemies">0</span> FICHAS VISIBLES</span></span><a class="hbtn hide-sm" href="/" target="_blank" rel="noopener">Vista jugador</a></footer>
  </div>`;
  view = new MapView($('[data-map]'), 'dm', {
    onHover: w => { const c = $('[data-cell]'); if (c) c.textContent = (w.x >= 0 && w.y >= 0 && w.x < mapW() && w.y < mapH()) ? 'CASILLA ' + cellOf(w.x, w.y) : 'CASILLA --'; },
    tool: () => !!wallEd && wallEd.tool !== 'pan',
    paint: wallPaint
  });
  lastPanelSig = ''; renderPanel(); renderChat();
}
const sizeName = v => (SIZES.find(([n]) => n === (+v || 1)) || [, 'Mediano'])[1];
function playerRow([id, p]){
  const on = !!S.online[id];
  const st = p.dead ? 'Caído' : p.locked ? 'Bloqueado' : 'Libre';
  return `<li class="row${p.dead ? ' dead' : ''}${on ? '' : ' offline'}" data-focus="${esc(id)}"><span class="sw" style="--c:${esc(p.color)}">${tokenGlyph('player', p)}</span><span class="nm"><span>${esc(p.name)}</span><small>${st} · ${on ? 'conectado' : 'desconectado'}</small></span><span class="acts">
    <button type="button" class="${p.locked ? 'on' : ''}" data-act="lock" data-id="${esc(id)}" title="${p.locked ? 'Desbloquear' : 'Bloquear'}" aria-label="${p.locked ? 'Desbloquear' : 'Bloquear'} a ${esc(p.name)}">${ico(p.locked ? 'lock' : 'unlock')}</button>
    <button type="button" class="warn ${p.dead ? 'on' : ''}" data-act="kill" data-id="${esc(id)}" title="${p.dead ? 'Revivir' : 'Matar'}" aria-label="${p.dead ? 'Revivir' : 'Matar'} a ${esc(p.name)}">${ico(p.dead ? 'heart' : 'skull')}</button>
    <button type="button" data-act="edit" data-id="${esc(id)}" title="Editar ficha" aria-label="Editar la ficha de ${esc(p.name)}">${ico('edit')}</button>
    <button type="button" data-act="kick" data-id="${esc(id)}" title="Sacar de la partida" aria-label="Sacar a ${esc(p.name)} de la partida">${ico('door')}</button></span></li>`;
}
function enemyRow([id, e]){
  const npc = isNpc(e);
  const st = e.dead ? (npc ? 'Fuera de juego' : 'Derrotado') : e.visible ? 'Visible' : 'Oculto';
  return `<li class="row${e.visible ? '' : ' off'}${e.dead ? ' dead' : ''}${npc ? ' npc' : ''}" data-focus="${esc(id)}"><span class="edot${imgOf(e) ? ' img' : ''}">${tokenGlyph('enemy', e)}</span><span class="nm"><span>${esc(e.name)}</span><small><b class="tt">${npc ? 'NPC' : 'Enemigo'}</b> · ${st} · ${sizeName(e.size)}</small></span><span class="acts">
    <button type="button" class="tx${npc ? ' on npc' : ''}" data-act="npc" data-id="${esc(id)}" title="${npc ? 'Pasar a enemigo' : 'Pasar a NPC'}" aria-label="${npc ? 'Convertir en enemigo' : 'Convertir en NPC'} a ${esc(e.name)}">NPC</button>
    <button type="button" class="${e.visible ? 'on' : ''}" data-act="vis" data-id="${esc(id)}" title="${e.visible ? 'Ocultar' : 'Mostrar'}" aria-label="${e.visible ? 'Ocultar' : 'Mostrar'} ${esc(e.name)}">${ico(e.visible ? 'eye' : 'eyeOff')}</button>
    <button type="button" class="warn ${e.dead ? 'on' : ''}" data-act="ekill" data-id="${esc(id)}" title="${e.dead ? 'Revivir' : 'Derrotar'}" aria-label="${e.dead ? 'Revivir' : 'Derrotar'} ${esc(e.name)}">${ico('skull')}</button>
    <button type="button" data-act="edit" data-id="${esc(id)}" title="Editar" aria-label="Editar ${esc(e.name)}">${ico('edit')}</button></span></li>`;
}
const byJoin = (a, b) => (a[1].joinedAt || 0) - (b[1].joinedAt || 0);
const byCreated = (a, b) => (a[1].createdAt || 0) - (b[1].createdAt || 0);
function renderPanel(){
  if (ROLE !== 'dm') return;
  const pl = Object.entries(S.players).sort(byJoin), en = Object.entries(S.enemies).sort(byCreated);
  const sig = JSON.stringify([pl.map(([id, p]) => [id, p.name, p.color, p.icon, !!p.locked, !!p.dead, !!S.online[id]]), en.map(([id, e]) => [id, e.name, e.icon, e.img && !!S.imgs[e.img], e.size, !!e.visible, !!e.dead, !!e.npc])]);
  const setN = (k, v) => $$(`[data-n="${k}"]`).forEach(el => el.textContent = v);
  setN('players', pl.length); setN('enemies', en.length); setN('visible', en.filter(([, e]) => e.visible).length);
  setN('online', pl.filter(([id]) => S.online[id]).length);
  if (sig === lastPanelSig) return; lastPanelSig = sig;
  const lp = $('[data-list="players"]'), le = $('[data-list="enemies"]');
  if (lp) lp.innerHTML = pl.length ? pl.map(playerRow).join('') : '<li class="row empty">Aún no ha entrado nadie. Pulsa QR y deja que lo escaneen con el móvil.</li>';
  if (le) le.innerHTML = en.length ? en.map(enemyRow).join('') : '<li class="row empty">Sin enemigos ni NPC. Pulsa «Nuevo enemigo o NPC», elige su tipo e icono (o sube una imagen) y aparecerá oculto en el centro de tu vista.</li>';
}
function showTab(tab){
  const side = $('.side'); if (!side) return;
  if (wallEd) closeWalls();
  $$('[data-act="tab"]', side).forEach(x => x.classList.toggle('on', x.dataset.tab === tab));
  $$('[data-list]', side).forEach(u => u.hidden = u.dataset.list !== tab);
  $('.sidefoot', side).hidden = tab === 'chat';
  if (tab === 'chat') renderChat();
}

/* ---------- Vista jugador ---------- */
let joinColor = null, joinIcon = '', joinMsg = '';
function renderJoin(){
  if (view){ view.destroy(); view = null; }
  const taken = new Set(Object.values(S.players).map(p => p.color));
  if (!joinColor || taken.has(joinColor)) joinColor = COLORS.find(c => !taken.has(c)) || COLORS[0];
  const last = localGet('sdm-name', ''); joinIcon = localGet('sdm-icon', joinIcon);
  $('#app').innerHTML = `<div class="join"><form class="jcard" data-joinform>
    <h1>Simple DyD Mapper</h1>
    <p>Únete a la partida. El DM verá tu ficha en su mapa y podrás moverla arrastrándola.</p>
    ${joinMsg ? `<div class="msg">${esc(joinMsg)}</div>` : ''}
    <label for="jn">Nombre de tu personaje</label>
    <input type="text" id="jn" maxlength="20" autocomplete="off" autocapitalize="words" placeholder="Ej. Eldrin" value="${esc(last)}">
    <span class="jl">Tu color</span>
    <div class="sws">${COLORS.map((c, i) => `<button type="button" class="swb${c === joinColor ? ' on' : ''}${taken.has(c) ? ' taken' : ''}" data-act="swatch" data-c="${c}" style="--c:${c}" aria-label="Color ${i+1}${taken.has(c) ? ', ya en uso' : ''}"></button>`).join('')}</div>
    <span class="jl">Tu clase</span>
    <div data-joinicons>${iconGrid(HEROES, joinIcon, true, 'Inicial')}</div>
    <button type="submit" class="jgo">Entrar a la partida</button>
    <button type="button" class="jdm" data-act="go-dm">Soy el DM</button>
  </form></div>`;
}
function renderPlayer(){
  $('#app').innerHTML = `<div class="pl">
    <div class="hud"><span class="me-dot" data-me-dot></span><b data-me-name></b><span class="st" data-me-status></span><span class="sp"></span><span class="live" data-live>EN VIVO</span><button type="button" class="hbtn chatb" data-act="pchat" aria-label="Chat secreto">${ico('chat')}<span>Chat</span><i class="nb" data-unread hidden></i></button><button type="button" class="hbtn" data-act="leave">Salir</button></div>
    <div class="mapcol"><div class="mapwrap" data-map></div>${markersHTML()}</div>
    <div class="foot"><span data-me-cell></span><span data-seen></span><button type="button" class="hbtn" data-act="fit">Mapa</button><button type="button" class="hbtn solid" data-act="center">Centrar</button></div>
    <div class="alert" data-me-tip></div>
  </div>`;
  view = new MapView($('[data-map]'), 'player');
  updateLive(); updateChatBadges();
}
function updateLive(){
  $$('[data-live]').forEach(el => { el.classList.toggle('off', !S.connected); el.textContent = S.connected ? 'EN VIVO' : 'SIN CONEXIÓN'; });
  if (ROLE !== 'player') return;
  const me = S.players[uid]; const root = $('.pl'); if (!me || !root) return;
  const put = (sel, v) => $$(sel).forEach(el => { if (el.textContent !== v) el.textContent = v; });
  put('[data-me-name]', me.name);
  put('[data-me-status]', me.dead ? 'Caído' : me.locked ? 'Bloqueado' : 'Libre');
  put('[data-me-tip]', me.dead ? 'Has caído. Solo el DM puede revivirte.' : me.locked ? 'El DM ha bloqueado tu ficha. Espera a tu turno.' : '');
  const vis = Object.values(S.enemies).filter(e => e.visible && !e.dead);
  const n = vis.filter(e => !isNpc(e)).length, k = vis.length - n;
  const en = n === 0 ? 'Sin enemigos a la vista' : n === 1 ? '1 enemigo a la vista' : `${n} enemigos a la vista`;
  put('[data-seen]', k ? `${en} · ${k} NPC` : en);
  put('[data-me-cell]', 'CASILLA ' + cellOf(me.x, me.y));
  $$('[data-me-dot]').forEach(el => el.style.setProperty('--c', me.color));
  root.classList.toggle('is-locked', !!me.locked && !me.dead);
  root.classList.toggle('is-dead', !!me.dead);
}
function playerRoute(){
  if (ROLE !== 'player' || !S.loaded.players) return;
  const me = S.players[uid];
  if (me && !joined){ joined = true; joinMsg = ''; renderPlayer(); return; }
  if (!me && joined){
    joined = false; joinMsg = 'El DM te ha sacado de la partida o la ha reiniciado. Puedes volver a entrar.';
    closeModal(); disarm(); renderJoin(); return;
  }
  if (!me && !$('.join')) renderJoin();
}
function spawnPoint(){
  const others = Object.values(S.players).filter(p => typeof p.x === 'number');
  let x, y;
  if (others.length){ x = others.reduce((a, p) => a + p.x, 0) / others.length; y = others.reduce((a, p) => a + p.y, 0) / others.length; }
  else if (!S.map){ x = 175; y = 140; }
  else { x = mapW() / 2; y = mapH() / 2; }
  return { x: clampN(x + (Math.random() - .5) * 50, 20, mapW() - 20), y: clampN(y + (Math.random() - .5) * 50, 20, mapH() - 20) };
}

/* ---------- Chat secreto (entre cualquier pareja de la mesa) ---------- */
// Cada conversación es privada entre sus dos participantes:
//   dmchats/{uidJugador}   jugador ↔ DM
//   pchats/{uidA}_{uidB}   jugador ↔ jugador (uids ordenados). El DM no puede leerlas.
// Mensaje: { by: uid | 'dm', n: nombre del autor, text, at }. Leído hasta: read/{uid | 'dm'} = marca de tiempo.
let openPeer = null, alertKey = null, alertAt = 0, alertDismissed = null, alertTimer = null, knownMsgs = null;
const pairSubs = new Map();
const ME = () => ROLE === 'dm' ? 'dm' : uid;
const pairId = (a, b) => a < b ? `${a}_${b}` : `${b}_${a}`;
function threadOf(peer){
  // Devuelve (y crea si hace falta) la conversación con «peer»: un uid de jugador o 'dm'.
  const key = ROLE === 'dm' ? `d:${peer}` : peer === 'dm' ? `d:${uid}` : `p:${pairId(uid, peer)}`;
  if (!S.threads[key]) S.threads[key] = { key, peer, path: key.startsWith('d:') ? `dmchats/${key.slice(2)}` : `pchats/${key.slice(2)}`, data: null };
  return S.threads[key];
}
const threadMsgs = t => Object.entries(t?.data?.m || {}).filter(([, m]) => m && typeof m.text === 'string').sort((a, b) => (a[1].at || 0) - (b[1].at || 0));
function unreadIn(t){
  const me = ME(), last = +t?.data?.read?.[me] || 0;
  return threadMsgs(t).filter(([, m]) => m.by !== me && typeof m.at === 'number' && m.at > last);
}
function peerName(peer){
  if (peer === 'dm') return 'DM';
  if (S.players[peer]?.name) return S.players[peer].name;
  for (const t of Object.values(S.threads)) for (const [, m] of threadMsgs(t)) if (m.by === peer && m.n) return m.n;
  return 'Jugador';
}
const peerAvatar = peer => peer === 'dm'
  ? `<span class="sw dmav">${ico('chat')}</span>`
  : `<span class="sw" style="--c:${esc(S.players[peer]?.color || '#6a8aa0')}">${S.players[peer] ? tokenGlyph('player', S.players[peer]) : ''}</span>`;
function chatPeers(){
  // Con quién se puede hablar: el DM (si eres jugador), los jugadores de la partida y quien ya te haya escrito.
  const set = new Set(ROLE === 'dm' ? [] : ['dm']);
  Object.keys(S.players).forEach(id => { if (id !== uid || ROLE === 'dm') set.add(id); });
  Object.values(S.threads).forEach(t => { if (threadMsgs(t).length) set.add(t.peer); });
  if (ROLE !== 'dm') set.delete(uid);
  return [...set];
}
function msgsHTML(peer){
  const t = threadOf(peer), list = threadMsgs(t), me = ME();
  if (!list.length) return `<p class="cempty">Escribe a ${esc(peerName(peer))}. Nadie más de la mesa lo verá.</p>`;
  return list.map(([, m]) => {
    const tm = typeof m.at === 'number' ? new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
    return `<div class="cm${m.by === me ? ' mine' : ''}"><span>${esc(m.text)}</span><small>${m.by === me ? 'Tú' : esc(peerName(m.by))} · ${tm}</small></div>`;
  }).join('');
}
function fillMsgs(box, peer){
  if (!box) return;
  const near = box.scrollHeight - box.scrollTop - box.clientHeight < 60, html = msgsHTML(peer);
  if (box.dataset.h !== html){ box.dataset.h = html; box.innerHTML = html; if (near || !box.dataset.init){ box.scrollTop = box.scrollHeight; box.dataset.init = '1'; } }
}
// Pinta la lista de conversaciones o la conversación abierta dentro de «el».
function renderChatInto(el, peer, visible){
  if (!el) return;
  if (S.chatErr){
    el.dataset.peer = '';
    el.innerHTML = ROLE === 'dm'
      ? '<p class="cempty err">No se puede abrir el chat secreto: faltan las reglas nuevas de la base de datos. Despliégalas con <code>firebase deploy --only database</code>.</p>'
      : '<p class="cempty err">El chat secreto no está disponible todavía. Avisa al DM.</p>';
    return;
  }
  if (peer){
    if (el.dataset.peer !== peer){
      el.dataset.peer = peer;
      el.innerHTML = `<div class="chead"><button type="button" class="hbtn" data-act="chat-back" aria-label="Volver a la lista">${ico('back')}</button>${peerAvatar(peer)}<span class="cn"><b data-chatname></b><small>${ico('lock')} Solo lo veis ${esc(peerName(peer))} y tú</small></span></div><div class="msgs" data-msgs></div>
        <form class="chatform" data-chatform data-peer="${esc(peer)}"><input type="text" maxlength="500" placeholder="Mensaje secreto…" autocomplete="off" aria-label="Mensaje secreto para ${esc(peerName(peer))}"><button type="submit" class="hbtn solid" aria-label="Enviar">${ico('send')}</button></form>`;
    }
    $('[data-chatname]', el).textContent = peerName(peer) + (peer !== 'dm' && !S.players[peer] ? ' (fuera)' : '');
    fillMsgs($('[data-msgs]', el), peer);
    if (visible && document.visibilityState === 'visible') markRead(threadOf(peer));
    return;
  }
  el.dataset.peer = '';
  const rows = chatPeers().map(p => { const t = threadOf(p), l = threadMsgs(t); return [p, l[l.length - 1]?.[1], unreadIn(t).length]; })
    .sort((a, b) => (b[2] - a[2]) || ((a[0] === 'dm') ? -1 : (b[0] === 'dm') ? 1 : 0) || ((b[1]?.at || 0) - (a[1]?.at || 0)));
  el.innerHTML = `<p class="cnote">${ico('lock')} Cada conversación solo la veis las dos personas que hablan${ROLE === 'dm' ? '. Las de jugador a jugador no las ves ni tú' : ''}.</p>` +
    (rows.length ? `<ul class="list">${rows.map(([p, last, n]) => `<li class="row crow${n ? ' new' : ''}" data-act="chat-open" data-id="${esc(p)}">${peerAvatar(p)}<span class="nm"><span>${esc(peerName(p))}</span><small>${last ? (last.by === ME() ? 'Tú: ' : '') + esc(last.text) : 'Sin mensajes'}</small></span>${n ? `<i class="nb">${n}</i>` : ''}</li>`).join('')}</ul>`
      : '<p class="cempty">Cuando entren jugadores podrás escribirles en secreto desde aquí.</p>');
}
function renderChat(){
  if (ROLE === 'dm'){
    const pane = $('[data-list="chat"]');
    renderChatInto(pane, openPeer, pane && !pane.hidden);
  } else {
    const body = $('[data-pchat] [data-chatbody]');
    if (body) renderChatInto(body, openPeer, true);
  }
  updateChatBadges();
}
const readPend = new Set();
function markRead(t){
  if (!unreadIn(t).length || readPend.has(t.key)) return;
  readPend.add(t.key);
  update(ref(db, t.path), { [`read/${ME()}`]: serverTimestamp() }).catch(console.error).finally(() => readPend.delete(t.key));
}
function sendChat(form){
  const inp = $('input', form), text = inp.value.trim(), peer = form.dataset.peer;
  if (!text || !peer) return;
  inp.value = '';
  const t = threadOf(peer), me = ME();
  const name = ROLE === 'dm' ? 'DM' : String(S.players[uid]?.name || 'Jugador').slice(0, 24);
  set(push(ref(db, `${t.path}/m`)), { by: me, n: name, text: text.slice(0, 500), at: serverTimestamp() })
    .then(() => update(ref(db, t.path), { [`read/${me}`]: serverTimestamp() }))
    .catch(e => { console.error(e); inp.value = text; toast('No se ha podido enviar el mensaje'); });
  inp.focus();
}
function openPlayerChat(peer = null){
  openPeer = peer;
  openModal(`<div class="pchat" data-pchat><h3 id="mt">${ico('lock')} Chat secreto</h3><div class="chatbody" data-chatbody></div>
    <button type="button" class="hbtn" data-act="close-modal">Cerrar</button></div>`);
  renderChat();
  const i = $('[data-chatform] input', mcard); if (i && matchMedia('(pointer:fine)').matches) i.focus();
}
function openChatWith(peer){
  openPeer = peer; alertDismissed = null;
  if (ROLE === 'dm'){ closeModal(); showTab('chat'); renderChat(); }
  else if ($('[data-pchat]')) renderChat();
  else openPlayerChat(peer);
  const i = $('[data-chatform] input'); if (i && matchMedia('(pointer:fine)').matches) i.focus();
}
const allUnread = () => Object.values(S.threads).flatMap(t => unreadIn(t).map(([mid, m]) => ({ t, mid, m }))).sort((a, b) => b.m.at - a.m.at);
function updateChatBadges(){
  const n = allUnread().length;
  $$('[data-unread]').forEach(b => { b.hidden = !n; b.textContent = n > 9 ? '9+' : n; });
  $$('.chatb').forEach(b => b.classList.toggle('pulse', !!n));
  document.title = n ? `(${n}) ✉ Simple DyD Mapper` : 'Simple DyD Mapper';
  if (ROLE === 'dm') updateMsgAlert();
}
// Aviso grande para el DM cuando le llega un mensaje secreto (para que no se olvide).
function updateMsgAlert(){
  const box = $('[data-msgalert]'); if (!box) return;
  const all = allUnread(), top = all[0];
  if (!top || (openPeer === top.t.peer && !$('[data-list="chat"]')?.hidden)){ box.hidden = true; alertKey = null; return; }
  if (top.mid !== alertKey){ alertKey = top.mid; alertAt = Date.now(); }
  const secs = +S.settings.msgAlertSecs || 0;
  clearTimeout(alertTimer);
  if (alertDismissed === top.mid || (secs > 0 && Date.now() - alertAt > secs * 1000)){ box.hidden = true; return; }
  if (secs > 0) alertTimer = setTimeout(updateMsgAlert, secs * 1000 - (Date.now() - alertAt) + 50);
  const more = all.length - 1, from = new Set(all.map(x => x.t.peer)).size;
  box.innerHTML = `<span class="mi">${ico('mail')}</span><span class="mt"><b>Mensaje secreto de ${esc(peerName(top.t.peer))}</b><span>${esc(top.m.text)}</span>${more ? `<small>+${more} sin leer${from > 1 ? ` de ${from} jugadores` : ''}</small>` : ''}</span><button type="button" class="hbtn solid" data-act="chat-open" data-id="${esc(top.t.peer)}">Leer</button><button type="button" class="hbtn x" data-act="alert-dismiss" data-id="${esc(top.mid)}" aria-label="Cerrar aviso">${ico('x')}</button>`;
  box.hidden = false;
}
function onChatsChanged(){
  // Mensajes nuevos de verdad (no los que ya estaban al cargar): sonido, vibración y aviso.
  const ids = new Set(), fresh = [];
  for (const t of Object.values(S.threads)) for (const [mid, m] of threadMsgs(t)){
    ids.add(mid);
    if (knownMsgs && !knownMsgs.has(mid) && m.by !== ME()) fresh.push(t);
  }
  knownMsgs = ids;
  if (fresh.length){
    if (ROLE === 'dm'){ if (localGet('sdm-sound', '1') !== '0') beep(); }
    else {
      const t = fresh[fresh.length - 1], reading = $('[data-pchat]') && openPeer === t.peer;
      if (!reading) toast(`✉ Mensaje secreto de ${peerName(t.peer)}. Pulsa «Chat» para leerlo.`);
    }
    if (navigator.vibrate){ try { navigator.vibrate([60, 60, 60]); } catch {} }
  }
  renderChat();
}
const chatErr = err => { console.warn('Chat secreto no disponible:', err?.message || err); S.chatErr = true; renderChat(); };
function subscribeChats(){
  if (ROLE === 'dm'){
    onValue(ref(db, 'dmchats'), snap => {
      S.chatErr = false; const v = snap.val() || {};
      for (const k of Object.keys(S.threads)) if (!v[k.slice(2)]) S.threads[k].data = null;
      for (const [pid, data] of Object.entries(v)) threadOf(pid).data = data;
      onChatsChanged();
    }, chatErr);
  } else {
    onValue(ref(db, `dmchats/${uid}`), snap => { S.chatErr = false; threadOf('dm').data = snap.val(); onChatsChanged(); }, chatErr);
    syncPairSubs();
  }
}
// Un jugador escucha una conversación por cada otro jugador de la partida.
function syncPairSubs(){
  if (ROLE === 'dm' || !uid) return;
  for (const other of Object.keys(S.players)){
    if (other === uid || pairSubs.has(other)) continue;
    const t = threadOf(other);
    pairSubs.set(other, onValue(ref(db, t.path), snap => { t.data = snap.val(); onChatsChanged(); }, err => console.warn('Chat con jugador no disponible:', err?.message || err)));
  }
}
let actx = null;
function beep(){
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime;
    [[880, 0], [1320, 0.14]].forEach(([f, d]) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.value = f; o.connect(g); g.connect(actx.destination);
      g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.18, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.22);
      o.start(t + d); o.stop(t + d + 0.25);
    });
  } catch {}
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') renderChat(); });

/* ---------- Paredes y visión (experimental) ---------- */
let wallEd = null, wallsCache = null, wallsRev = 0, autoTried = new Set();
const mapKey = () => S.map ? String(S.map.v) : 'default';
function currentWalls(){
  if (wallEd && wallEd.mask) return { gw: wallEd.gw, gh: wallEd.gh, mask: wallEd.mask, key: 'ed' + wallEd.rev };
  const w = S.walls;
  if (!w || String(w.v) !== mapKey() || !w.gw || !w.gh || typeof w.mask !== 'string') return null;
  if (!wallsCache || wallsCache.src !== w){
    wallsCache = { src: w, gw: w.gw, gh: w.gh, mask: decodeMask(w.mask, w.gw * w.gh), key: 'db' + (++wallsRev) };
  }
  return wallsCache;
}
function fovEnabledHere(){ return !!S.settings.fov && (ROLE !== 'dm' || localGet('sdm-fov-dm', '1') !== '0'); }
function fovViewers(role){
  const out = [], group = role === 'dm' || S.settings.fovWho !== 'own';
  for (const [id, p] of Object.entries(S.players)) if (!p.dead && typeof p.x === 'number' && (group || id === uid)) out.push([id, 'player', p]);
  if (group) for (const [id, e] of Object.entries(S.enemies)) if (isNpc(e) && !e.dead && typeof e.x === 'number' && (role === 'dm' || e.visible)) out.push([id, 'enemy', e]);
  return out;
}
const WSL = {
  extTol: ['Tolerancia del exterior', 5, 120, 1, v => v],
  dark: ['Umbral de oscuridad', 0, 120, 1, v => +v === 0 ? 'No' : v],
  sampleTol: ['Tolerancia de colores elegidos', 5, 120, 1, v => v],
  minBlob: ['Ignorar manchas menores de', 1, 400, 1, v => `${v} celdas`],
  grow: ['Engordar paredes', 0, 4, 1, v => `${v} celdas`],
  res: ['Detalle', 300, 1200, 50, v => `${v} celdas de ancho`],
  brush: ['Tamaño del pincel', 1, 20, 1, v => v]
};
async function sourcePixels(gw, gh){
  let src;
  if (S.map){
    src = new Image(); src.src = S.map.src;
    if (!src.complete) await new Promise((res, rej) => { src.onload = res; src.onerror = rej; });
  } else { src = document.createElement('canvas'); drawDefaultMap(src); }
  const cv = document.createElement('canvas'); cv.width = gw; cv.height = gh;
  const c = cv.getContext('2d', { willReadFrequently: true }); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  c.drawImage(src, 0, 0, gw, gh);
  return c.getImageData(0, 0, gw, gh).data;
}
function newWallEd(){
  const w = S.walls && String(S.walls.v) === mapKey() ? S.walls : null;
  const params = { ...WALL_DEFAULTS, ...(w?.params || {}) };
  params.samples = Object.values(params.samples || {}).map(s => Object.values(s).map(Number));
  const gw = w?.gw || params.res, gh = w?.gh || Math.round(gw * mapH() / mapW());
  const mask = w ? decodeMask(w.mask, gw * gh) : null;
  const edits = w?.edits ? decodeMask(w.edits, gw * gh) : null;
  return { gw, gh, params, mask, edits, auto: null, src: null, rev: 1, show: true, tool: 'pan', brush: 4, status: w ? 'Paredes guardadas para este mapa.' : 'Este mapa aún no tiene paredes.' };
}
function openWalls(){
  closeModal();
  if (ROLE !== 'dm') return;
  wallEd = newWallEd();
  const side = $('.side'); side.classList.add('walling');
  $('[data-wallpanel]', side).hidden = false;
  renderWallPanel(); view && view.render();
}
function closeWalls(){
  if (!wallEd) return;
  flushWallSave();
  wallEd = null; document.body.classList.remove('walltool');
  const side = $('.side'); if (side){ side.classList.remove('walling'); const p = $('[data-wallpanel]', side); p.hidden = true; p.innerHTML = ''; }
  view && view.render();
}
function renderWallPanel(){
  const p = $('[data-wallpanel]'); if (!p || !wallEd) return;
  const w = wallEd, pr = w.params;
  const tool = (t, label, icon) => `<button type="button" class="chip${w.tool === t ? ' on' : ''}" data-act="wall-tool" data-t="${t}">${icon ? ico(icon) : ''}${label}</button>`;
  p.innerHTML = `<div class="wphead"><b>PAREDES</b><em class="exp">Experimental</em><span class="sp"></span><button type="button" class="hbtn" data-act="walls-close">Listo</button></div>
    <div class="wpbody mgrid">
      <p class="wstat" data-wstat>${esc(w.status)}</p>
      <button type="button" class="hbtn solid" data-act="walls-detect">${ico('wall')} Detectar paredes</button>
      <label class="tgl" for="w-show"><input type="checkbox" id="w-show" ${w.show ? 'checked' : ''}> Ver paredes en rojo (solo tú)</label>
      <small>Las paredes solo sirven para calcular la zona que ve cada jugador y NPC. Se guardan solas y no bloquean el movimiento.</small>
      <span class="sec">Retoques a mano</span>
      <div class="chips">${tool('pan', 'Mover mapa')}${tool('paint', 'Pintar pared')}${tool('erase', 'Quitar pared')}${tool('pick', 'Tocar color de pared')}</div>
      ${sliderHTML('brush', w.brush, WSL, 'w')}
      <small>Con un dedo pintas o borras; con dos sigues moviendo y haciendo zoom. «Tocar color de pared» añade a la detección el color que toques.</small>
      <button type="button" class="hbtn" data-act="walls-clear-edits">Quitar retoques a mano</button>
      <span class="sec">Si la detección falla</span>
      <label class="tgl" for="w-useExt"><input type="checkbox" id="w-useExt" data-wb="useExt" ${pr.useExt ? 'checked' : ''}> El color del borde de la imagen es exterior</label>
      <label class="tgl" for="w-extAll"><input type="checkbox" id="w-extAll" data-wb="extAll" ${pr.extAll ? 'checked' : ''}> También donde no toque el borde</label>
      ${sliderHTML('extTol', pr.extTol, WSL, 'w')}
      <label class="tgl" for="w-useDark"><input type="checkbox" id="w-useDark" data-wb="useDark" ${pr.useDark ? 'checked' : ''}> Las líneas oscuras son pared</label>
      ${sliderHTML('dark', pr.dark, WSL, 'w')}
      <span class="jl">Colores de pared elegidos</span>
      <div class="chips">${pr.samples.length ? pr.samples.map((c, i) => `<button type="button" class="chip csw" data-act="wall-unsample" data-i="${i}" style="--sc:rgb(${c.map(Math.round).join(',')})" aria-label="Quitar este color">${ico('x')}</button>`).join('') : '<small>Ninguno. Usa «Tocar color de pared».</small>'}</div>
      ${sliderHTML('sampleTol', pr.sampleTol, WSL, 'w')}
      ${sliderHTML('minBlob', pr.minBlob, WSL, 'w')}
      ${sliderHTML('grow', pr.grow, WSL, 'w')}
      ${sliderHTML('res', pr.res, WSL, 'w')}
      <small>Sube la tolerancia si quedan huecos en el exterior; baja el umbral de oscuridad si los suelos oscuros salen como pared. Más detalle = paredes finas mejor detectadas, pero más lento.</small>
      <button type="button" class="hbtn" data-act="walls-defaults">Valores por defecto</button>
      <button type="button" class="hbtn danger" data-act="walls-delete">${ico('trash')} Borrar paredes de este mapa</button>
    </div>`;
  $('#w-show', p).addEventListener('change', e => { w.show = e.target.checked; view && view.render(); });
  $$('[data-wb]', p).forEach(cb => cb.addEventListener('change', () => { w.params[cb.dataset.wb] = cb.checked; redetect(); }));
  bindSliders(p, (k, v) => {
    if (k === 'brush'){ w.brush = v; return; }
    w.params[k] = v; if (k !== 'res') redetect(true);
  }, (k) => { if (k === 'res') redetect(); }, WSL);
  document.body.classList.toggle('walltool', w.tool !== 'pan');
}
const wallStatus = msg => { if (!wallEd) return; wallEd.status = msg; const s = $('[data-wstat]'); if (s) s.textContent = msg; };
let redetT = null;
function redetect(soft){
  clearTimeout(redetT);
  redetT = setTimeout(() => runDetect(), soft ? 220 : 0);
}
async function runDetect(){
  const w = wallEd; if (!w) return;
  const gw = Math.round(w.params.res), gh = Math.round(gw * mapH() / mapW());
  if (gw !== w.gw || gh !== w.gh){
    if (w.edits && w.edits.some(Boolean)) toast('Al cambiar el detalle se pierden los retoques a mano');
    w.gw = gw; w.gh = gh; w.edits = null; w.src = null;
  }
  wallStatus('Detectando…');
  try {
    if (!w.src) w.src = await sourcePixels(gw, gh);
    if (wallEd !== w) return;
    const t = performance.now();
    w.auto = detectWalls(w.src, gw, gh, w.params);
    w.mask = applyEdits(w.auto, w.edits);
    w.rev++;
    const pct = Math.round(w.mask.reduce((a, b) => a + b, 0) / w.mask.length * 100);
    wallStatus(`Detectado en ${Math.round(performance.now() - t)} ms: ${pct}% del mapa es pared o exterior.`);
    view && view.render(); queueWallSave();
  } catch (e) { console.error(e); wallStatus('No se ha podido analizar el mapa.'); }
}
function wallPaint(phase, pt){
  const w = wallEd; if (!w) return;
  if (phase === 'end'){ queueWallSave(); return; }
  if (!pt) return;
  const cw = mapW() / w.gw, cx = pt.x / cw, cy = pt.y / cw;
  if (cx < 0 || cy < 0 || cx >= w.gw || cy >= w.gh) return;
  if (w.tool === 'pick'){
    if (phase !== 'start') return;
    (async () => {
      if (!w.src) w.src = await sourcePixels(w.gw, w.gh);
      let r = 0, g = 0, b = 0, n = 0;
      for (let y = Math.max(0, (cy | 0) - 1); y <= Math.min(w.gh - 1, (cy | 0) + 1); y++)
        for (let x = Math.max(0, (cx | 0) - 1); x <= Math.min(w.gw - 1, (cx | 0) + 1); x++){ const k = (y * w.gw + x) * 4; r += w.src[k]; g += w.src[k + 1]; b += w.src[k + 2]; n++; }
      w.params.samples.push([r / n, g / n, b / n].map(v => Math.round(v)));
      w.tool = 'pan'; renderWallPanel(); runDetect(); toast('Color de pared añadido');
    })();
    return;
  }
  if (!w.mask){ w.mask = new Uint8Array(w.gw * w.gh); w.auto = w.auto || new Uint8Array(w.gw * w.gh); }
  if (!w.edits) w.edits = new Uint8Array(w.gw * w.gh);
  const rad = w.brush, val = w.tool === 'paint' ? 1 : 2;
  // Une el trazo con el punto anterior para que no queden huecos al mover rápido.
  const from = phase === 'move' && w.last ? w.last : [cx, cy], steps = Math.max(1, Math.ceil(Math.hypot(cx - from[0], cy - from[1]) / Math.max(1, rad / 2)));
  for (let s = 1; s <= steps; s++){
    const px = from[0] + (cx - from[0]) * s / steps, py = from[1] + (cy - from[1]) * s / steps;
    for (let y = Math.max(0, Math.floor(py - rad)); y <= Math.min(w.gh - 1, Math.ceil(py + rad)); y++)
      for (let x = Math.max(0, Math.floor(px - rad)); x <= Math.min(w.gw - 1, Math.ceil(px + rad)); x++){
        if ((x - px) ** 2 + (y - py) ** 2 > rad * rad) continue;
        const i = y * w.gw + x; w.edits[i] = val; w.mask[i] = val === 1 ? 1 : 0;
      }
  }
  w.last = [cx, cy]; w.rev++;
  if (!w.raf) w.raf = requestAnimationFrame(() => { w.raf = 0; view && view.render(); });
}
let wallSaveT = null, wallSavePend = false;
function queueWallSave(){ wallSavePend = true; clearTimeout(wallSaveT); wallSaveT = setTimeout(flushWallSave, 700); }
function flushWallSave(){
  clearTimeout(wallSaveT);
  const w = wallEd; if (!wallSavePend || !w || !w.mask) return;
  wallSavePend = false;
  const hasEdits = w.edits && w.edits.some(Boolean);
  const data = { v: mapKey(), gw: w.gw, gh: w.gh, mask: encodeMask(w.mask), edits: hasEdits ? encodeMask(w.edits) : null, params: { ...w.params, samples: w.params.samples }, at: serverTimestamp() };
  set(ref(db, 'game/walls'), data).then(() => { if (wallEd === w && !/Detectando/.test(w.status)) wallStatus(w.status.replace(/ Guardado\.$/, '') + ' Guardado.'); }).catch(fail);
}
// Si la visión está activa y el DM cambia de mapa, se detectan las paredes solas.
async function autoWallsForNewMap(){
  if (ROLE !== 'dm' || !S.settings.fov || currentWalls() || wallEd) return;
  const k = mapKey(); if (autoTried.has(k)) return; autoTried.add(k);
  try {
    const params = { ...WALL_DEFAULTS }, gw = params.res, gh = Math.round(gw * mapH() / mapW());
    const mask = detectWalls(await sourcePixels(gw, gh), gw, gh, params);
    if (mapKey() !== k) return;
    await set(ref(db, 'game/walls'), { v: k, gw, gh, mask: encodeMask(mask), edits: null, params, at: serverTimestamp() });
    toast('Paredes detectadas para el mapa nuevo. Revísalas en Ajustes → Editar paredes.');
  } catch (e) { console.error(e); }
}

/* ---------- Eventos de interfaz ---------- */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-act]');
  if (!e.target.closest('.markers')) $$('[data-mbar]').forEach(m => m.hidden = true);
  if (!b){ const li = e.target.closest('[data-focus]'); if (li && view) view.centerOn(li.dataset.focus); return; }
  const id = b.dataset.id;
  switch (b.dataset.act){
    case 'lock': { const p = S.players[id]; if (p) patch('player', id, { locked: !p.locked }); break; }
    case 'kill': { const p = S.players[id]; if (p) { patch('player', id, { dead: !p.dead }); toast(p.dead ? `${p.name} vuelve a la vida` : `${p.name} ha caído`); } break; }
    case 'kick': {
      const p = S.players[id]; if (!p) break;
      if (!window.confirm(`¿Sacar a ${p.name} de la partida? Podrá volver a entrar con el QR.`)) break;
      remove(ref(db, path('player', id))).catch(fail); break;
    }
    case 'edit': openTokenEditor(id); break;
    case 'vis': { const x = S.enemies[id]; if (x){ patch('enemy', id, { visible: !x.visible }); toast(x.visible ? `${x.name} queda oculto` : `${x.name} es visible para los jugadores`); } break; }
    case 'npc': { const x = S.enemies[id]; if (x){ patch('enemy', id, { npc: !x.npc }); toast(x.npc ? `${x.name} ahora es enemigo` : `${x.name} ahora es NPC`); } break; }
    case 'pick-type': {
      if (!ed) break; ed.npc = b.dataset.npc === '1';
      $$('.chip', b.parentElement).forEach(x => x.classList.toggle('on', x === b));
      const sh = $('#ed-shown', mcard); if (sh && !ed.id) sh.checked = ed.npc;
      const t = $('#mt', mcard); if (t && ed.id) t.textContent = ed.npc ? 'NPC' : 'Enemigo';
      break;
    }
    case 'pick-img': if (ed){ ed.img = b.dataset.img; ed.icon = ''; }
      $$('.icb', b.closest('.icgrid')).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); }); break;
    case 'upload-img': imgIn.click(); break;
    case 'clean-imgs': {
      const used = new Set(Object.values(S.enemies).map(x => x.img).filter(Boolean));
      const del = {}; Object.keys(S.imgs).forEach(k => { if (!used.has(k)) del[k] = null; });
      const n = Object.keys(del).length;
      if (!n){ toast('Todas las imágenes están en uso'); break; }
      if (!window.confirm(`¿Borrar ${n} ${n === 1 ? 'imagen' : 'imágenes'} que no usa ninguna ficha?`)) break;
      await update(ref(db, 'game/imgs'), del).catch(fail); toast('Imágenes borradas'); openSettings(); break;
    }
    case 'ekill': { const x = S.enemies[id]; if (x) patch('enemy', id, { dead: !x.dead }); break; }
    case 'del': remove(ref(db, path('enemy', id))).catch(fail); closeModal(); break;
    case 'add-enemy': openTokenEditor(null, 'enemy'); break;
    case 'pick-icon': if (ed){ ed.icon = b.dataset.icon; ed.img = ''; } if (b.closest('[data-joinicons]')) joinIcon = b.dataset.icon;
      $$('.icb', b.closest('.icgrid')).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); }); break;
    case 'pick-size': if (ed) ed.size = +b.dataset.size; $$('.chip', b.parentElement).forEach(x => x.classList.toggle('on', x === b)); break;
    case 'pick-color': if (ed) ed.color = b.dataset.c; $$('.swb', b.parentElement).forEach(x => x.classList.toggle('on', x === b)); break;
    case 'reveal-all': {
      const all = Object.values(S.enemies).every(x => x.visible), upd = {};
      Object.keys(S.enemies).forEach(k => upd[`${k}/visible`] = !all);
      if (Object.keys(upd).length){ update(ref(db, 'game/enemies'), upd).catch(fail); toast(all ? 'Todos los enemigos y NPC ocultos' : 'Todos los enemigos y NPC visibles'); }
      break;
    }
    case 'tab': showTab(b.dataset.tab); break;
    case 'tab-chat': openPeer = null; showTab('chat'); break;
    case 'chat-open': openChatWith(id); break;
    case 'chat-back': openPeer = null; renderChat(); break;
    case 'chat-with': openChatWith(id); break;
    case 'alert-dismiss': alertDismissed = id; updateMsgAlert(); break;
    case 'pchat': openPlayerChat(); break;
    case 'fov-who': writeSetting('fovWho', b.dataset.v, true); S.settings.fovWho = b.dataset.v; $$('.chip', b.parentElement).forEach(x => x.classList.toggle('on', x === b)); view && view.render(); break;
    case 'walls': openWalls(); break;
    case 'walls-close': closeWalls(); break;
    case 'walls-detect': runDetect(); break;
    case 'wall-tool': if (wallEd){ wallEd.tool = b.dataset.t; wallEd.last = null; renderWallPanel(); if (wallEd.tool === 'pick') toast('Toca una pared en el mapa'); } break;
    case 'walls-clear-edits': if (wallEd){ wallEd.edits = null; if (wallEd.auto) wallEd.mask = wallEd.auto.slice(); else runDetect(); wallEd.rev++; view && view.render(); queueWallSave(); toast('Retoques quitados'); } break;
    case 'wall-unsample': if (wallEd){ wallEd.params.samples.splice(+b.dataset.i, 1); renderWallPanel(); runDetect(); } break;
    case 'walls-defaults': if (wallEd){ wallEd.params = { ...WALL_DEFAULTS, samples: [] }; renderWallPanel(); runDetect(); } break;
    case 'walls-delete': {
      if (!wallEd || !window.confirm('¿Borrar las paredes de este mapa? La visión dejará de mostrarse hasta que las detectes otra vez.')) break;
      wallSavePend = false; clearTimeout(wallSaveT);
      await remove(ref(db, 'game/walls')).catch(fail);
      Object.assign(wallEd, { mask: null, auto: null, edits: null }); wallEd.rev++; wallStatus('Paredes borradas.'); view && view.render(); break;
    }
    case 'settings': openSettings(); break;
    case 'reset-sizes': {
      Object.assign(S.settings, { playerScale: DEFAULT_SETTINGS.playerScale, enemyScale: DEFAULT_SETTINGS.enemyScale });
      writeSetting('playerScale', DEFAULT_SETTINGS.playerScale); writeSetting('enemyScale', DEFAULT_SETTINGS.enemyScale, true);
      view && view.render(); openSettings(); break;
    }
    case 'upload': closeWalls(); fileIn.click(); break;
    case 'default-map': await remove(ref(db, 'game/map')).catch(fail); closeModal(); toast('Mapa de ejemplo restaurado'); break;
    case 'reset': {
      if (!window.confirm('¿Reiniciar la partida? Se sacará a todos los jugadores y se borrarán enemigos, NPC, marcadores y chats.')) break;
      await update(ref(db, 'game'), { players: null, enemies: null, pings: null }).catch(fail);
      await remove(ref(db, 'dmchats')).catch(console.error);
      await remove(ref(db, 'pchats')).catch(console.error);
      openPeer = null; closeModal(); toast('Partida reiniciada'); break;
    }
    case 'qr': openQR(); break;
    case 'copy-url': {
      try { await navigator.clipboard.writeText(PLAYER_URL); toast('Enlace copiado'); }
      catch { const r = document.createRange(); r.selectNodeContents($('#qrUrl')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast('Enlace seleccionado: cópialo'); }
      break;
    }
    case 'close-modal': closeModal(); ed = null; break;
    case 'markers': {
      if (arming){ disarm(); break; }
      const bar = b.parentElement.querySelector('[data-mbar]'); bar.hidden = !bar.hidden; break;
    }
    case 'arm': arm(b.dataset.m); break;
    case 'disarm': disarm(); break;
    case 'zoom-in': view && view.zoomBy(1.25); break;
    case 'zoom-out': view && view.zoomBy(0.8); break;
    case 'fit': view && view.showAll(); break;
    case 'center': view && view.centerOn(uid); break;
    case 'swatch': joinColor = b.dataset.c; $$('.swb', b.parentElement).forEach(x => x.classList.toggle('on', x === b)); break;
    case 'go-dm': location.hash = '#dm'; break;
    case 'leave': {
      if (!window.confirm('¿Salir de la partida? Tu ficha desaparecerá del mapa.')) break;
      joined = false; joinMsg = ''; disarm();
      await remove(ref(db, path('player', uid))).catch(fail);
      renderJoin(); break;
    }
  }
});
document.addEventListener('submit', async e => {
  const chf = e.target.closest('[data-chatform]');
  if (chf){ e.preventDefault(); sendChat(chf); return; }
  const edf = e.target.closest('[data-edform]');
  if (edf){ e.preventDefault(); saveEditor(edf); return; }
  const f = e.target.closest('[data-joinform]'); if (!f) return;
  e.preventDefault();
  const name = $('#jn', f).value.trim().slice(0, 20);
  if (!name){ toast('Escribe el nombre de tu personaje'); $('#jn', f).focus(); return; }
  localSet('sdm-name', name); localSet('sdm-icon', joinIcon);
  const btn = $('.jgo', f); btn.disabled = true; btn.textContent = 'Entrando…';
  const pos = spawnPoint();
  try {
    await set(ref(db, path('player', uid)), { name, color: joinColor, icon: joinIcon, size: 1, x: pos.x, y: pos.y, locked: false, dead: false, joinedAt: serverTimestamp() });
    toast(`Has entrado como ${name}. Arrastra tu ficha para moverte.`);
  } catch (err) { console.error(err); btn.disabled = false; btn.textContent = 'Entrar a la partida'; toast('No se ha podido entrar. Revisa la conexión e inténtalo otra vez.'); }
});
window.addEventListener('hashchange', () => location.reload());

/* ---------- Arranque y suscripciones ---------- */
function showError(msg){ $('#app').innerHTML = `<div class="boot err"><b>SDM</b><span>${esc(msg)}</span></div>`; }
function rerender(){ if (view) view.render(); renderPanel(); updateLive(); }
function keepDrag(coll, incoming){
  if (dragId && S[coll][dragId] && incoming && incoming[dragId]) { incoming[dragId].x = S[coll][dragId].x; incoming[dragId].y = S[coll][dragId].y; }
  return incoming || {};
}
let knownPings = null;
function subscribe(){
  const onErr = err => { console.error(err); showError('No se puede leer la partida. Puede que la base de datos no esté disponible o que falten permisos.'); };
  onValue(ref(db, 'game/players'), snap => { S.players = keepDrag('players', snap.val()); S.loaded.players = true; playerRoute(); rerender(); syncPairSubs(); renderChat(); }, onErr);
  onValue(ref(db, 'game/enemies'), snap => { S.enemies = keepDrag('enemies', snap.val()); rerender(); }, onErr);
  onValue(ref(db, 'game/online'), snap => { S.online = snap.val() || {}; rerender(); }, onErr);
  onValue(ref(db, 'game/settings'), snap => {
    const v = snap.val() || {};
    for (const k of Object.keys(setPend)) if (k in v) v[k] = setPend[k]; // no pisar un deslizador que se está moviendo
    S.settings = { ...DEFAULT_SETTINGS, ...v }; rerender(); updateChatBadges();
    if (ROLE === 'dm' && S.settings.fov) setTimeout(autoWallsForNewMap, 1500);
  }, onErr);
  onValue(ref(db, 'game/map'), snap => {
    const m = snap.val(), before = mapKey(); S.map = m && m.src ? m : null;
    if (ROLE === 'player' && S.map && joined) toast('El DM ha cambiado el mapa');
    if (before !== mapKey()) closeWalls();
    rerender();
    setTimeout(autoWallsForNewMap, 1500);
  }, onErr);
  onValue(ref(db, 'game/imgs'), snap => { S.imgs = snap.val() || {}; lastPanelSig = ''; rerender(); }, onErr);
  onValue(ref(db, 'game/walls'), snap => { S.walls = snap.val(); if (view) view.render(); }, onErr);
  subscribeChats();
  onValue(ref(db, 'game/pings'), snap => {
    S.pings = snap.val() || {};
    const ids = Object.keys(S.pings);
    if (knownPings){
      const fresh = ids.filter(i => !knownPings.has(i) && S.pings[i]?.uid !== uid && typeof S.pings[i]?.at === 'number' && serverNow() - S.pings[i].at < 3000);
      if (fresh.length && navigator.vibrate) { try { navigator.vibrate(40); } catch {} }
    }
    knownPings = new Set(ids);
    if (view) view.renderPings();
    schedulePingSweep();
  }, onErr);
  onValue(ref(db, '.info/serverTimeOffset'), snap => { S.timeOffset = snap.val() || 0; });
  onValue(ref(db, '.info/connected'), snap => {
    S.connected = !!snap.val(); updateLive();
    if (S.connected && ROLE === 'player'){
      const o = ref(db, `game/online/${uid}`);
      onDisconnect(o).remove().then(() => set(o, true)).catch(console.error);
    }
  });
}
if (EMU) Object.defineProperties(window, {
  __S: { get: () => S }, __uid: { get: () => uid },
  __patch: { value: patch }, __read: { value: p => get(ref(db, p)).then(x => x.val()) }
});
onAuthStateChanged(auth, user => {
  if (!user || uid) return;
  uid = user.uid;
  if (ROLE === 'dm'){
    renderDM();
    // Este dispositivo queda registrado como DM: las reglas le dejan leer todos los chats secretos.
    set(ref(db, `dms/${uid}`), true).catch(console.warn).finally(subscribe);
  } else subscribe();
});
signInAnonymously(auth).catch(err => { console.error(err); showError('No se ha podido conectar con la mesa. Revisa tu conexión y recarga la página.'); });
if (document.fonts?.ready) document.fonts.ready.then(() => view && view.redraw());
