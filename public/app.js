// Simple DyD Mapper — mapa en tiempo real para una única partida.
// Vista de jugador en "/", vista del DM en "/#dm". Sincronización con Firebase Realtime Database.
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { getDatabase, ref, onValue, set, update, remove, push, onDisconnect, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';
import { HEROES, CREATURES, ICONS, SIZES, MARKERS, MARKER, svg } from './icons.js';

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

/* ---------- Constantes ---------- */
const ROLE = location.hash === '#dm' ? 'dm' : 'player';
const PLAYER_URL = location.origin + '/';
const COLORS = ['#3b82f6','#22c55e','#d946ef','#f59e0b','#ef4444','#14b8a6','#a78bfa','#f97316'];
const ENEMY_NAMES = { humanoide:'Bandido', goblin:'Goblin', orco:'Orco', esqueleto:'Esqueleto', espectro:'Espectro', bestia:'Lobo', arana:'Araña', limo:'Limo', cultista:'Cultista', demonio:'Demonio', dragon:'Dragón', jefe:'Jefe', trampa:'Trampa' };
const DEFAULT_W = 1000, DEFAULT_H = 700, DG = 35;
const DEFAULT_SETTINGS = { grid: true, gridSize: DG, gridOpacity: 0.5, playerScale: 0.85, enemyScale: 0.7 };
const PING_MS = 10000;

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
  x:'<path d="M6 6l12 12M18 6L6 18"/>'
};
const ico = n => svg(UI[n], 'ic');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* ---------- Estado local (espejo de la base de datos) ---------- */
const S = {
  players: {}, enemies: {}, online: {}, pings: {}, map: null,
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
const findItem = id => S.players[id] ? ['player', S.players[id]] : S.enemies[id] ? ['enemy', S.enemies[id]] : [null, null];
const diameter = (kind, it) => gridSize() * (+it.size || 1) * (kind === 'player' ? (+S.settings.playerScale || .85) : (+S.settings.enemyScale || .7));
function tokenGlyph(kind, it){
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
    host.innerHTML = '<div class="vp"><div class="world"><canvas class="mapcv"></canvas><img class="mapimg" alt="Mapa de la partida" hidden><canvas class="gridcv" hidden></canvas><div class="tokens"></div><div class="pings"></div></div><div class="edges"></div></div>';
    this.vp = $('.vp', host); this.world = $('.world', host); this.cv = $('.mapcv', host);
    this.img = $('.mapimg', host); this.gcv = $('.gridcv', host); this.tk = $('.tokens', host);
    this.pg = $('.pings', host); this.edges = $('.edges', host);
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
        this.pinch = { d:Math.hypot(a.x-b.x, a.y-b.y) || 1, s:this.s }; return;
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
      if (it.color) el.style.setProperty('--c', it.color);
      const isMe = !dm && kind === 'player' && id === uid;
      el.classList.toggle('dead', !!it.dead);
      el.classList.toggle('locked', !!it.locked && !it.dead);
      el.classList.toggle('hiddenE', kind === 'enemy' && !it.visible);
      el.classList.toggle('noicon', kind === 'enemy' && !(it.icon && ICONS[it.icon]));
      el.classList.toggle('offline', kind === 'player' && dm && !S.online[id]);
      el.classList.toggle('me', isMe);
      el.classList.toggle('grab', this.canDrag(id));
      const gkey = `${it.icon || ''}|${kind === 'player' ? it.name : ''}`;
      if (el.dataset.g !== gkey){ el.dataset.g = gkey; $('.gl', el).innerHTML = tokenGlyph(kind, it); }
      const lbl = String(it.name || '?') + (isMe ? ' (tú)' : '');
      const l = $('.lbl', el); if (l.textContent !== lbl) l.textContent = lbl;
    }
    for (const [id, el] of this.els) if (!seen.has(id)){ el.remove(); this.els.delete(id); }
    this.renderPings();
  }
  activePings(){
    const now = serverNow();
    return Object.entries(S.pings).filter(([, p]) => p && MARKER[p.type] && typeof p.at === 'number' && now - p.at < PING_MS && now - p.at > -5000);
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
  setTimeout(() => remove(r).catch(() => {}), PING_MS + 1500);
}
function schedulePingSweep(){
  clearTimeout(pingTimer);
  const now = serverNow();
  const next = Object.values(S.pings).filter(p => typeof p?.at === 'number').map(p => p.at + PING_MS - now).filter(t => t > 0);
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
function toast(msg){ const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2800); }
const modal = $('#modal'), mcard = $('#mcard');
function openModal(html, wide = false){ mcard.innerHTML = html; mcard.classList.toggle('wide', wide); modal.hidden = false; const f = $('input[type=text], button', mcard); if (f) f.focus(); }
function closeModal(){ modal.hidden = true; mcard.innerHTML = ''; ed = null; }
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
const SLIDERS = [
  ['gridSize', 'Tamaño de casilla', 12, 160, 1, v => `${v} px`],
  ['gridOpacity', 'Opacidad de la rejilla', 0, 1, 0.05, v => `${Math.round(v * 100)}%`],
  ['playerScale', 'Tamaño de los jugadores', 0.4, 2, 0.05, v => `${Math.round(v * 100)}% de casilla`],
  ['enemyScale', 'Tamaño de los enemigos', 0.3, 2, 0.05, v => `${Math.round(v * 100)}% de casilla`]
];
let setT = null, setPend = {};
function writeSetting(k, v, now = false){
  setPend[k] = v; clearTimeout(setT);
  const go = () => { const p = setPend; setPend = {}; update(ref(db, 'game/settings'), p).catch(fail); };
  if (now) go(); else setT = setTimeout(go, 160);
}
function openSettings(){
  const st = S.settings;
  openModal(`<h3 id="mt">Ajustes de la mesa</h3>
    <div class="mgrid">
      <span class="sec">Mapa</span>
      <button type="button" class="hbtn solid" data-act="upload">${ico('map')} Subir imagen o PDF</button>
      <small>Acepta JPG, PNG, WEBP o PDF. Del PDF se usa la página que elijas.</small>
      ${S.map ? `<button type="button" class="hbtn" data-act="default-map">Volver al mapa de ejemplo</button>` : ''}
      <span class="sec">Rejilla</span>
      <label class="tgl" for="set-grid"><input type="checkbox" id="set-grid" ${st.grid ? 'checked' : ''}> Mostrar rejilla y coordenadas</label>
      ${SLIDERS.slice(0, 2).map(sliderHTML).join('')}
      <small>Ajusta la casilla hasta que coincida con la cuadrícula de tu mapa. Una casilla son 5 pies.</small>
      <span class="sec">Fichas</span>
      ${SLIDERS.slice(2).map(sliderHTML).join('')}
      <small>Cada ficha puede tener además su propio tamaño (Grande, Enorme…). Tócala en el mapa para editarla.</small>
      <button type="button" class="hbtn" data-act="reset-sizes">Restablecer tamaños</button>
      <span class="sec">Partida</span>
      <button type="button" class="hbtn danger" data-act="reset">${ico('trash')} Reiniciar partida</button>
      <small>Saca a todos los jugadores y borra enemigos y marcadores. El mapa y los ajustes se quedan.</small>
      <button type="button" class="hbtn" data-act="close-modal">Cerrar</button>
    </div>`);
  $('#set-grid', mcard).addEventListener('change', e => { S.settings.grid = e.target.checked; view && view.render(); writeSetting('grid', e.target.checked, true); });
  for (const [k, , , , , fmt] of SLIDERS){
    const inp = $(`#set-${k}`, mcard), out = $(`#out-${k}`, mcard);
    inp.addEventListener('input', () => { const v = +inp.value; out.textContent = fmt(v); S.settings[k] = v; view && view.render(); renderPanel(true); writeSetting(k, v); });
    inp.addEventListener('change', () => writeSetting(k, +inp.value, true));
  }
}
function sliderHTML([k, label, min, max, step, fmt]){
  const v = S.settings[k] ?? DEFAULT_SETTINGS[k];
  return `<label class="rng" for="set-${k}"><span>${label} <b id="out-${k}">${fmt(v)}</b></span><input type="range" id="set-${k}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
}

/* ---------- Editor de fichas ---------- */
let ed = null;
function iconGrid(list, current, allowNone, noneLabel){
  return `<div class="icgrid" role="radiogroup">
    ${allowNone ? `<button type="button" class="icb${!current ? ' on' : ''}" data-act="pick-icon" data-icon="" role="radio" aria-checked="${!current}"><span class="none">${noneLabel === 'Inicial' ? 'A' : '•'}</span>${noneLabel}</button>` : ''}
    ${list.map(([id, label, p]) => `<button type="button" class="icb${current === id ? ' on' : ''}" data-act="pick-icon" data-icon="${id}" role="radio" aria-checked="${current === id}">${svg(p)}${label}</button>`).join('')}
  </div>`;
}
function sizeChips(current){
  return `<div class="chips">${SIZES.map(([v, l]) => `<button type="button" class="chip${(+current || 1) === v ? ' on' : ''}" data-act="pick-size" data-size="${v}">${l}</button>`).join('')}</div>`;
}
function openTokenEditor(id, kindForNew){
  const isNew = !id;
  const [kind, it] = isNew ? [kindForNew, { name: '', icon: 'goblin', size: 1, visible: false }] : findItem(id);
  if (!kind || !it) return;
  const dm = ROLE === 'dm';
  ed = { id, kind, icon: it.icon || '', size: +it.size || 1, color: it.color };
  const title = isNew ? 'Nuevo enemigo' : kind === 'player' ? (dm ? 'Ficha de jugador' : 'Tu ficha') : 'Enemigo';
  openModal(`<h3 id="mt">${title}</h3>
    <form class="mgrid" data-edform>
      <label class="fld" for="ed-name"><span>Nombre</span><input type="text" id="ed-name" maxlength="${kind === 'player' ? 20 : 32}" value="${esc(it.name)}" placeholder="${kind === 'enemy' ? 'Se pone solo según el icono' : ''}" autocomplete="off"></label>
      <span class="sec">Icono</span>
      ${kind === 'player' ? iconGrid(HEROES, ed.icon, true, 'Inicial') : iconGrid(CREATURES, ed.icon, true, 'Punto')}
      ${kind === 'player' ? `<span class="sec">Color</span><div class="sws">${COLORS.map(c => `<button type="button" class="swb${c === ed.color ? ' on' : ''}" data-act="pick-color" data-c="${c}" style="--c:${c}" aria-label="Color ${c}"></button>`).join('')}</div>` : ''}
      ${dm ? `<span class="sec">Tamaño de criatura</span>${sizeChips(ed.size)}` : ''}
      ${dm && kind === 'enemy' ? `<label class="tgl" for="ed-vis"><input type="checkbox" id="ed-vis" ${it.visible ? 'checked' : ''}> Visible para los jugadores</label>` : ''}
      <button type="submit" class="hbtn solid">${isNew ? `${ico('plus')} Añadir al mapa` : 'Guardar'}</button>
      ${!isNew && dm && kind === 'enemy' ? `<button type="button" class="hbtn danger" data-act="del" data-id="${esc(id)}">${ico('trash')} Eliminar enemigo</button>` : ''}
      <button type="button" class="hbtn" data-act="close-modal">Cancelar</button>
    </form>`, true);
}
function saveEditor(form){
  if (!ed) return;
  const { id, kind } = ed, dm = ROLE === 'dm';
  let name = $('#ed-name', form).value.trim();
  const data = { icon: ed.icon };
  if (dm) data.size = ed.size;
  if (kind === 'player'){
    if (!name){ toast('Escribe un nombre'); return; }
    data.name = name.slice(0, 20); if (ed.color) data.color = ed.color;
    if (!dm) { try { localStorage.setItem('sdm-icon', ed.icon); } catch {} }
  } else {
    if (!name){
      const base = ENEMY_NAMES[ed.icon] || 'Enemigo';
      const n = Object.values(S.enemies).filter(e => String(e.name).startsWith(base)).length + 1;
      name = `${base} ${n}`;
    }
    data.name = name.slice(0, 32);
    const vis = $('#ed-vis', form); if (vis) data.visible = vis.checked;
  }
  if (!id){
    const c = view.center(), eid = push(ref(db, 'game/enemies')).key;
    set(ref(db, path('enemy', eid)), { ...data, x: clampN(c.x, 20, mapW()-20), y: clampN(c.y, 20, mapH()-20), dead: false, createdAt: serverTimestamp() })
      .then(() => toast(data.visible ? `${data.name} añadido y visible` : `${data.name} añadido oculto. Pulsa el ojo para revelarlo.`)).catch(fail);
    $$('[data-act="tab"]').find(t => t.dataset.tab === 'enemies')?.click();
  } else patch(kind, id, data);
  closeModal();
}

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
      <button type="button" class="hbtn" data-act="settings">${ico('sliders')}<span>Ajustes</span></button>
      <button type="button" class="hbtn solid" data-act="qr">${ico('qr')}<span>QR</span></button></header>
    <div class="body">
      <div class="mapcol"><div class="mapwrap" data-map></div>
        <div class="zoom"><button type="button" data-act="zoom-in" aria-label="Acercar">+</button><button type="button" data-act="zoom-out" aria-label="Alejar">−</button><button type="button" data-act="fit" aria-label="Ver mapa completo">${ico('target')}</button></div>
        ${markersHTML()}</div>
      <aside class="side">
        <div class="tabsb"><button type="button" class="on" data-act="tab" data-tab="players">JUGADORES <span data-n="players">0</span></button><button type="button" data-act="tab" data-tab="enemies">ENEMIGOS <span data-n="enemies">0</span></button></div>
        <ul class="list" data-list="players"></ul><ul class="list" data-list="enemies" hidden></ul>
        <div class="sidefoot"><button type="button" class="hbtn" data-act="add-enemy">${ico('plus')} Nuevo enemigo</button><button type="button" class="hbtn" data-act="reveal-all" title="Mostrar u ocultar todos los enemigos" aria-label="Mostrar u ocultar todos los enemigos">${ico('eye')}</button></div>
      </aside>
    </div>
    <footer class="status"><span data-cell>CASILLA --</span><span class="hide-sm">1 CASILLA = 5 PIES</span><span class="sp"></span><span><span data-n="online">0</span> CONECTADOS<span class="hide-sm"> · <span data-n="visible">0</span>/<span data-n="enemies">0</span> ENEMIGOS VISIBLES</span></span><a class="hbtn hide-sm" href="/" target="_blank" rel="noopener">Vista jugador</a></footer>
  </div>`;
  view = new MapView($('[data-map]'), 'dm', {
    onHover: w => { const c = $('[data-cell]'); if (c) c.textContent = (w.x >= 0 && w.y >= 0 && w.x < mapW() && w.y < mapH()) ? 'CASILLA ' + cellOf(w.x, w.y) : 'CASILLA --'; }
  });
  lastPanelSig = ''; renderPanel();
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
  const st = e.dead ? 'Derrotado' : e.visible ? 'Visible' : 'Oculto';
  return `<li class="row${e.visible ? '' : ' off'}${e.dead ? ' dead' : ''}" data-focus="${esc(id)}"><span class="edot">${tokenGlyph('enemy', e)}</span><span class="nm"><span>${esc(e.name)}</span><small>${st} · ${sizeName(e.size)}</small></span><span class="acts">
    <button type="button" class="${e.visible ? 'on' : ''}" data-act="vis" data-id="${esc(id)}" title="${e.visible ? 'Ocultar' : 'Mostrar'}" aria-label="${e.visible ? 'Ocultar' : 'Mostrar'} ${esc(e.name)}">${ico(e.visible ? 'eye' : 'eyeOff')}</button>
    <button type="button" class="warn ${e.dead ? 'on' : ''}" data-act="ekill" data-id="${esc(id)}" title="${e.dead ? 'Revivir' : 'Derrotar'}" aria-label="${e.dead ? 'Revivir' : 'Derrotar'} ${esc(e.name)}">${ico('skull')}</button>
    <button type="button" data-act="edit" data-id="${esc(id)}" title="Editar" aria-label="Editar ${esc(e.name)}">${ico('edit')}</button></span></li>`;
}
const byJoin = (a, b) => (a[1].joinedAt || 0) - (b[1].joinedAt || 0);
const byCreated = (a, b) => (a[1].createdAt || 0) - (b[1].createdAt || 0);
function renderPanel(){
  if (ROLE !== 'dm') return;
  const pl = Object.entries(S.players).sort(byJoin), en = Object.entries(S.enemies).sort(byCreated);
  const sig = JSON.stringify([pl.map(([id, p]) => [id, p.name, p.color, p.icon, !!p.locked, !!p.dead, !!S.online[id]]), en.map(([id, e]) => [id, e.name, e.icon, e.size, !!e.visible, !!e.dead])]);
  const setN = (k, v) => $$(`[data-n="${k}"]`).forEach(el => el.textContent = v);
  setN('players', pl.length); setN('enemies', en.length); setN('visible', en.filter(([, e]) => e.visible).length);
  setN('online', pl.filter(([id]) => S.online[id]).length);
  if (sig === lastPanelSig) return; lastPanelSig = sig;
  const lp = $('[data-list="players"]'), le = $('[data-list="enemies"]');
  if (lp) lp.innerHTML = pl.length ? pl.map(playerRow).join('') : '<li class="row empty">Aún no ha entrado nadie. Pulsa QR y deja que lo escaneen con el móvil.</li>';
  if (le) le.innerHTML = en.length ? en.map(enemyRow).join('') : '<li class="row empty">Sin enemigos. Pulsa «Nuevo enemigo», elige su icono y aparecerá oculto en el centro de tu vista.</li>';
}

/* ---------- Vista jugador ---------- */
let joinColor = null, joinIcon = '', joinMsg = '';
function renderJoin(){
  if (view){ view.destroy(); view = null; }
  const taken = new Set(Object.values(S.players).map(p => p.color));
  if (!joinColor || taken.has(joinColor)) joinColor = COLORS.find(c => !taken.has(c)) || COLORS[0];
  let last = ''; try { last = localStorage.getItem('sdm-name') || ''; joinIcon = localStorage.getItem('sdm-icon') || joinIcon; } catch {}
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
    <div class="hud"><span class="me-dot" data-me-dot></span><b data-me-name></b><span class="st" data-me-status></span><span class="sp"></span><span class="live" data-live>EN VIVO</span><button type="button" class="hbtn" data-act="leave">Salir</button></div>
    <div class="mapcol"><div class="mapwrap" data-map></div>${markersHTML()}</div>
    <div class="foot"><span data-me-cell></span><span data-seen></span><button type="button" class="hbtn" data-act="fit">Mapa</button><button type="button" class="hbtn solid" data-act="center">Centrar</button></div>
    <div class="alert" data-me-tip></div>
  </div>`;
  view = new MapView($('[data-map]'), 'player');
  updateLive();
}
function updateLive(){
  $$('[data-live]').forEach(el => { el.classList.toggle('off', !S.connected); el.textContent = S.connected ? 'EN VIVO' : 'SIN CONEXIÓN'; });
  if (ROLE !== 'player') return;
  const me = S.players[uid]; const root = $('.pl'); if (!me || !root) return;
  const put = (sel, v) => $$(sel).forEach(el => { if (el.textContent !== v) el.textContent = v; });
  put('[data-me-name]', me.name);
  put('[data-me-status]', me.dead ? 'Caído' : me.locked ? 'Bloqueado' : 'Libre');
  put('[data-me-tip]', me.dead ? 'Has caído. Solo el DM puede revivirte.' : me.locked ? 'El DM ha bloqueado tu ficha. Espera a tu turno.' : '');
  const n = Object.values(S.enemies).filter(e => e.visible && !e.dead).length;
  put('[data-seen]', n === 0 ? 'Sin enemigos a la vista' : n === 1 ? '1 enemigo a la vista' : `${n} enemigos a la vista`);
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
    case 'ekill': { const x = S.enemies[id]; if (x) patch('enemy', id, { dead: !x.dead }); break; }
    case 'del': remove(ref(db, path('enemy', id))).catch(fail); closeModal(); break;
    case 'add-enemy': openTokenEditor(null, 'enemy'); break;
    case 'pick-icon': ed && (ed.icon = b.dataset.icon); if (b.closest('[data-joinicons]')) joinIcon = b.dataset.icon;
      $$('.icb', b.closest('.icgrid')).forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); }); break;
    case 'pick-size': if (ed) ed.size = +b.dataset.size; $$('.chip', b.parentElement).forEach(x => x.classList.toggle('on', x === b)); break;
    case 'pick-color': if (ed) ed.color = b.dataset.c; $$('.swb', b.parentElement).forEach(x => x.classList.toggle('on', x === b)); break;
    case 'reveal-all': {
      const all = Object.values(S.enemies).every(x => x.visible), upd = {};
      Object.keys(S.enemies).forEach(k => upd[`${k}/visible`] = !all);
      if (Object.keys(upd).length){ update(ref(db, 'game/enemies'), upd).catch(fail); toast(all ? 'Todos los enemigos ocultos' : 'Todos los enemigos visibles'); }
      break;
    }
    case 'tab': {
      const side = b.closest('.side');
      $$('[data-act="tab"]', side).forEach(x => x.classList.toggle('on', x === b));
      $$('[data-list]', side).forEach(u => u.hidden = u.dataset.list !== b.dataset.tab); break;
    }
    case 'settings': openSettings(); break;
    case 'reset-sizes': {
      Object.assign(S.settings, { playerScale: DEFAULT_SETTINGS.playerScale, enemyScale: DEFAULT_SETTINGS.enemyScale });
      writeSetting('playerScale', DEFAULT_SETTINGS.playerScale); writeSetting('enemyScale', DEFAULT_SETTINGS.enemyScale, true);
      view && view.render(); openSettings(); break;
    }
    case 'upload': fileIn.click(); break;
    case 'default-map': await remove(ref(db, 'game/map')).catch(fail); closeModal(); toast('Mapa de ejemplo restaurado'); break;
    case 'reset': {
      if (!window.confirm('¿Reiniciar la partida? Se sacará a todos los jugadores y se borrarán enemigos y marcadores.')) break;
      await update(ref(db, 'game'), { players: null, enemies: null, pings: null }).catch(fail); closeModal(); toast('Partida reiniciada'); break;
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
  const edf = e.target.closest('[data-edform]');
  if (edf){ e.preventDefault(); saveEditor(edf); return; }
  const f = e.target.closest('[data-joinform]'); if (!f) return;
  e.preventDefault();
  const name = $('#jn', f).value.trim().slice(0, 20);
  if (!name){ toast('Escribe el nombre de tu personaje'); $('#jn', f).focus(); return; }
  try { localStorage.setItem('sdm-name', name); localStorage.setItem('sdm-icon', joinIcon); } catch {}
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
  onValue(ref(db, 'game/players'), snap => { S.players = keepDrag('players', snap.val()); S.loaded.players = true; playerRoute(); rerender(); }, onErr);
  onValue(ref(db, 'game/enemies'), snap => { S.enemies = keepDrag('enemies', snap.val()); rerender(); }, onErr);
  onValue(ref(db, 'game/online'), snap => { S.online = snap.val() || {}; rerender(); }, onErr);
  onValue(ref(db, 'game/settings'), snap => {
    const v = snap.val() || {};
    for (const k of Object.keys(setPend)) if (k in v) v[k] = setPend[k]; // no pisar un deslizador que se está moviendo
    S.settings = { ...DEFAULT_SETTINGS, ...v }; rerender();
  }, onErr);
  onValue(ref(db, 'game/map'), snap => {
    const m = snap.val(); S.map = m && m.src ? m : null;
    if (ROLE === 'player' && S.map && joined) toast('El DM ha cambiado el mapa');
    rerender();
  }, onErr);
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
onAuthStateChanged(auth, user => {
  if (!user || uid) return;
  uid = user.uid;
  if (ROLE === 'dm') renderDM();
  subscribe();
});
signInAnonymously(auth).catch(err => { console.error(err); showError('No se ha podido conectar con la mesa. Revisa tu conexión y recarga la página.'); });
if (document.fonts?.ready) document.fonts.ready.then(() => view && view.redraw());
