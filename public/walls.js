// Paredes y campo de visión (experimental).
// Todo trabaja sobre una rejilla de celdas (gw × gh) que cubre el mapa entero.
// mask[i] = 1 → la celda bloquea la vista (pared o exterior).

export const WALL_DEFAULTS = {
  res: 800,        // celdas de ancho de la rejilla de paredes
  useExt: true,    // tratar como pared el «exterior» (el color de los bordes de la imagen)
  extTol: 45,      // tolerancia de color del exterior
  extAll: true,    // true: ese color es exterior esté donde esté; false: solo si toca el borde de la imagen
  useDark: true,   // tratar como pared las líneas oscuras
  dark: 22,        // umbral de oscuridad (0-255): por debajo, es pared
  sampleTol: 30,   // tolerancia de los colores de pared que elige el DM tocando el mapa
  minBlob: 30,     // las manchas de pared más pequeñas que esto (en celdas) se ignoran
  grow: 0,         // engordar las paredes N celdas
  samples: []      // colores de pared elegidos a mano: [[r,g,b], …]
};

const dist2 = (d, i, r) => { const a = d[i] - r[0], b = d[i + 1] - r[1], c = d[i + 2] - r[2]; return a * a + b * b + c * c; };

// Colores dominantes en el borde de la imagen (el espacio, el pergamino, el fondo…).
function borderRefs(d, gw, gh){
  const idx = [];
  for (let x = 0; x < gw; x++){ idx.push(x, (gh - 1) * gw + x); }
  for (let y = 1; y < gh - 1; y++){ idx.push(y * gw, y * gw + gw - 1); }
  const buckets = new Map();
  for (const i of idx){
    const p = i * 4, k = (d[p] >> 5) * 64 + (d[p + 1] >> 5) * 8 + (d[p + 2] >> 5);
    let b = buckets.get(k); if (!b) buckets.set(k, b = [0, 0, 0, 0]);
    b[0] += d[p]; b[1] += d[p + 1]; b[2] += d[p + 2]; b[3]++;
  }
  const sorted = [...buckets.values()].sort((a, b) => b[3] - a[3]);
  const refs = []; let acc = 0;
  for (const b of sorted){
    if (b[3] < idx.length * 0.04) break;
    refs.push([b[0] / b[3], b[1] / b[3], b[2] / b[3]]); acc += b[3];
    if (acc > idx.length * 0.85 || refs.length >= 4) break;
  }
  return refs;
}

// Relleno desde los bordes por las celdas parecidas a los colores del borde.
function exteriorMask(d, gw, gh, tol, all){
  const n = gw * gh, out = new Uint8Array(n), refs = borderRefs(d, gw, gh), t2 = tol * tol;
  if (!refs.length) return out;
  const near = i => refs.some(r => dist2(d, i * 4, r) < t2);
  if (all){
    let c = 0;
    for (let i = 0; i < n; i++) if (near(i)){ out[i] = 1; c++; }
    if (c < n * 0.8) return out;
    out.fill(0); // el suelo se parece al borde (p. ej. pergamino): mejor solo lo que toca el borde
  }
  const q = new Int32Array(n); let qh = 0, qt = 0;
  const seed = i => { if (!out[i] && near(i)){ out[i] = 1; q[qt++] = i; } };
  for (let x = 0; x < gw; x++){ seed(x); seed((gh - 1) * gw + x); }
  for (let y = 0; y < gh; y++){ seed(y * gw); seed(y * gw + gw - 1); }
  while (qh < qt){
    const i = q[qh++], x = i % gw;
    if (x > 0) seed(i - 1);
    if (x < gw - 1) seed(i + 1);
    if (i >= gw) seed(i - gw);
    if (i < n - gw) seed(i + gw);
  }
  return out;
}

// Quita de «cand» las manchas conectadas con menos de «min» celdas (muebles, sombras, texto…).
function dropSmall(cand, gw, gh, min){
  if (min <= 1) return cand;
  const n = gw * gh, seen = new Uint8Array(n), q = new Int32Array(n);
  for (let s = 0; s < n; s++){
    if (!cand[s] || seen[s]) continue;
    let qh = 0, qt = 0; q[qt++] = s; seen[s] = 1;
    while (qh < qt){
      const i = q[qh++], x = i % gw;
      const nb = [x > 0 ? i - 1 : -1, x < gw - 1 ? i + 1 : -1, i - gw, i + gw];
      for (const j of nb) if (j >= 0 && j < n && cand[j] && !seen[j]){ seen[j] = 1; q[qt++] = j; }
    }
    if (qt < min) for (let k = 0; k < qt; k++) cand[q[k]] = 0;
  }
  return cand;
}

function dilate(m, gw, gh, times){
  for (let t = 0; t < times; t++){
    const c = m.slice();
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++){
      const i = y * gw + x; if (c[i]) continue;
      if ((x > 0 && c[i - 1]) || (x < gw - 1 && c[i + 1]) || (y > 0 && c[i - gw]) || (y < gh - 1 && c[i + gw])) m[i] = 1;
    }
  }
  return m;
}

// d: RGBA de la imagen ya reducida a gw × gh.
export function detectWalls(d, gw, gh, params = {}){
  const p = { ...WALL_DEFAULTS, ...params }, n = gw * gh;
  const ext = p.useExt ? exteriorMask(d, gw, gh, p.extTol, p.extAll) : new Uint8Array(n);
  const cand = new Uint8Array(n), st2 = p.sampleTol * p.sampleTol, samples = p.samples || [];
  for (let i = 0, k = 0; i < n; i++, k += 4){
    if (ext[i]) continue;
    if (p.useDark && (0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]) < p.dark){ cand[i] = 1; continue; }
    for (const s of samples) if (dist2(d, k, s) < st2){ cand[i] = 1; break; }
  }
  dropSmall(cand, gw, gh, p.minBlob);
  const m = new Uint8Array(n);
  for (let i = 0; i < n; i++) m[i] = ext[i] | cand[i];
  return dilate(m, gw, gh, p.grow | 0);
}

// Retoques a mano: edits[i] = 1 fuerza pared, 2 fuerza suelo.
export function applyEdits(auto, edits){
  const m = auto.slice();
  if (edits) for (let i = 0; i < m.length; i++){ if (edits[i] === 1) m[i] = 1; else if (edits[i] === 2) m[i] = 0; }
  return m;
}

/* ---------- Codificación compacta (RLE) para guardarlo en la base de datos ---------- */
// Tramos alternos de valores; para máscaras con 3 valores (edits) se guarda «valor:largo».
export function encodeMask(m){
  const out = []; let v = 0, run = 0;
  for (let i = 0; i < m.length; i++){
    if (m[i] === v) run++;
    else { out.push(run.toString(36)); v = m[i] ? 1 : 0; run = 1; if (m[i] > 1) return encodeTri(m); }
  }
  out.push(run.toString(36));
  return out.join(',');
}
function encodeTri(m){
  const out = []; let v = m[0], run = 0;
  for (let i = 0; i < m.length; i++){
    if (m[i] === v) run++; else { out.push(v + ':' + run.toString(36)); v = m[i]; run = 1; }
  }
  out.push(v + ':' + run.toString(36));
  return 't' + out.join(',');
}
export function decodeMask(s, n){
  const m = new Uint8Array(n); if (!s) return m;
  if (s[0] === 't'){
    let i = 0;
    for (const part of s.slice(1).split(',')){
      const [v, r] = part.split(':'); const len = parseInt(r, 36), val = +v;
      if (val) m.fill(val, i, Math.min(n, i + len)); i += len;
    }
    return m;
  }
  let i = 0, v = 0;
  for (const part of s.split(',')){
    const len = parseInt(part, 36);
    if (v) m.fill(1, i, Math.min(n, i + len));
    i += len; v ^= 1;
  }
  return m;
}

/* ---------- Campo de visión ---------- */
// Lanza rayos desde (cx, cy) —en celdas— hasta chocar con una pared o llegar a maxR celdas.
// Las paredes dentro de «skip» celdas del origen se ignoran (por si la ficha pisa un borde).
// Devuelve el polígono como lista plana [x0, y0, x1, y1, …] en celdas.
export function visibility(mask, gw, gh, cx, cy, maxR, skip = 1.5, rays = 720){
  const pts = new Float32Array(rays * 2), step = 0.5;
  for (let r = 0; r < rays; r++){
    const a = (r / rays) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
    let t = 0, hit = maxR;
    while (t < maxR){
      t += step;
      const x = cx + dx * t, y = cy + dy * t;
      if (x < 0 || y < 0 || x >= gw || y >= gh){ hit = t; break; }
      if (t > skip && mask[(y | 0) * gw + (x | 0)]){ hit = t; break; }
    }
    pts[r * 2] = cx + dx * hit; pts[r * 2 + 1] = cy + dy * hit;
  }
  return pts;
}
