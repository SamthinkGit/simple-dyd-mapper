// Prueba de extremo a extremo contra los emuladores de Firebase (no toca la partida real).
// Ver tests/README.md para arrancarla. Sale con código 1 si algo falla.
import { chromium, devices } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE_URL || 'http://localhost:5173/?emu';
// Opcionales: proxy para salir a Internet y copia local de firebase@10.14.1 por si gstatic.com no es accesible.
const PROXY = process.env.PROXY;
const FIREBASE_DIR = process.env.FIREBASE_DIR;

const browser = await chromium.launch(PROXY ? { proxy: { server: PROXY, bypass: 'localhost,127.0.0.1' } } : {});
const fails = [], errors = [];
const check = (ok, msg) => { console.log(`${ok ? '✔' : '✘'} ${msg}`); if (!ok) fails.push(msg); };
async function newPage(opts, tag){
  const ctx = await browser.newContext(opts);
  if (FIREBASE_DIR) await ctx.route(/gstatic\.com\/firebasejs\/10\.14\.1\/(firebase-[a-z]+\.js)/, r => r.fulfill({ path: path.join(FIREBASE_DIR, r.request().url().split('/').pop()), contentType: 'text/javascript' }));
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(`${tag}: ${e.message}`));
  p.on('dialog', d => d.accept());
  return p;
}
async function join(name, opts){
  const p = await newPage(opts, name);
  await p.goto(BASE); await p.waitForSelector('[data-joinform]', { timeout: 20000 });
  await p.fill('#jn', name); await p.click('.jgo'); await p.waitForSelector('.pl', { timeout: 10000 });
  return p;
}
const uidOf = p => p.evaluate(() => window.__uid);
const read = (p, ref) => p.evaluate(async r => { try { await window.__read(r); return 'OK'; } catch (e) { return 'DENIED'; } }, ref);
const pair = (a, b) => a < b ? `${a}_${b}` : `${b}_${a}`;

try {
  const dm = await newPage({ viewport: { width: 1400, height: 880 } }, 'DM');
  await dm.goto(BASE + '#dm'); await dm.waitForSelector('.dm .tabsb', { timeout: 20000 });
  // Empezar de cero
  await dm.click('[data-act="settings"]'); await dm.click('[data-act="reset"]'); await dm.waitForTimeout(800);

  const ripley = await join('Ripley', devices['iPhone 13']);
  const dallas = await join('Dallas', { viewport: { width: 900, height: 700 } });
  const kane = await join('Kane', devices['Pixel 7']);
  const [uR, uD, uK] = await Promise.all([uidOf(ripley), uidOf(dallas), uidOf(kane)]);

  // Móvil: nada se sale de la pantalla
  const overflow = await ripley.evaluate(() => [...document.querySelectorAll('.pl *')].filter(e => !e.closest('.world') && e.getBoundingClientRect().right > innerWidth + 1).length);
  check(overflow === 0, 'La vista de jugador cabe en 390 px de ancho');

  // NPC con imagen propia + enemigo
  await dm.click('[data-act="add-enemy"]');
  await dm.click('[data-act="pick-type"][data-npc="1"]');
  await dm.fill('#ed-name', 'Androide Ash');
  const [chooser] = await Promise.all([dm.waitForEvent('filechooser'), dm.click('[data-act="upload-img"]')]);
  await chooser.setFiles(path.join(HERE, 'fixtures/icono.png'));
  await dm.waitForSelector('.icb.img.on', { timeout: 10000 });
  await dm.check('#ed-vis'); await dm.click('[data-edform] button[type=submit]');
  await dm.click('[data-act="add-enemy"]'); await dm.check('#ed-vis'); await dm.click('[data-edform] button[type=submit]');
  await ripley.waitForSelector('.tok.enemy.npc.hasimg.showname', { timeout: 8000 });
  check(true, 'El jugador ve el NPC con su imagen y su nombre');
  check(await ripley.locator('.tok.enemy:not(.npc) .lbl').isHidden(), 'El nombre del enemigo queda oculto para los jugadores');
  // Cambiar enemigo ↔ NPC sobre la marcha
  await dm.click('[data-act="tab"][data-tab="enemies"]');
  await dm.locator('.row:not(.npc) [data-act="npc"]').first().click();
  await ripley.waitForFunction(() => document.querySelectorAll('.tok.enemy.npc').length === 2, null, { timeout: 8000 });
  check(true, 'Cambiar de enemigo a NPC se ve al momento');

  // Paredes y visión sobre el mapa de ejemplo
  await dm.click('[data-act="settings"]'); await dm.check('#set-fov');
  await dm.click('[data-act="walls"]'); await dm.click('[data-act="walls-detect"]');
  await dm.waitForFunction(() => /Detectado/.test(document.querySelector('[data-wstat]')?.textContent || ''), null, { timeout: 15000 });
  await dm.click('[data-act="walls-close"]');
  await ripley.waitForFunction(() => { const c = document.querySelector('.fovcv'); return c && !c.hidden; }, null, { timeout: 8000 });
  check(true, 'La visión se muestra en el móvil del jugador');

  // Chat: jugador → DM
  await ripley.click('[data-act="pchat"]');
  await ripley.click('[data-chatbody] [data-act="chat-open"][data-id="dm"]');
  await ripley.fill('[data-chatform] input', 'He visto algo en el conducto.');
  await ripley.click('[data-chatform] button[type=submit]');
  await dm.waitForSelector('[data-msgalert]:not([hidden])', { timeout: 8000 });
  check(true, 'Al DM le salta el aviso de mensaje secreto');
  // Chat: jugador → jugador
  await ripley.click('[data-act="chat-back"]');
  await ripley.click(`[data-chatbody] [data-act="chat-open"][data-id="${uD}"]`);
  await ripley.fill('[data-chatform] input', 'Dallas, no te fíes de Ash.');
  await ripley.click('[data-chatform] button[type=submit]');
  await dallas.waitForFunction(() => !document.querySelector('.chatb [data-unread]').hidden, null, { timeout: 8000 });
  check(true, 'Dallas recibe el mensaje de Ripley (contador en «Chat»)');
  await dallas.click('[data-act="pchat"]');
  await dallas.click(`[data-chatbody] [data-act="chat-open"][data-id="${uR}"]`);
  check(await dallas.locator('.cm', { hasText: 'no te fíes de Ash' }).count() === 1, 'Dallas lee el mensaje');

  // Privacidad (reglas de la base de datos)
  check(await read(kane, `pchats/${pair(uR, uD)}`) === 'DENIED', 'Kane no puede leer la conversación Ripley ↔ Dallas');
  check(await read(dm, `pchats/${pair(uR, uD)}`) === 'DENIED', 'El DM no puede leer la conversación Ripley ↔ Dallas');
  check(await read(kane, `dmchats/${uR}`) === 'DENIED', 'Kane no puede leer la conversación Ripley ↔ DM');
  check(await read(kane, 'dmchats') === 'DENIED', 'Kane no puede leer todas las conversaciones con el DM');
  check(await read(ripley, `dmchats/${uR}`) === 'OK', 'Ripley sí lee su conversación con el DM');

  // El DM responde y el aviso desaparece
  await dm.click('[data-msgalert] [data-act="chat-open"]');
  await dm.fill('[data-chatform] input', 'Tira Percepción en secreto.');
  await dm.click('[data-chatform] button[type=submit]');
  await dm.waitForTimeout(800);
  check(await dm.locator('[data-msgalert]').isHidden(), 'El aviso del DM se va al leer el mensaje');
  await ripley.click('[data-act="chat-back"]');
  await ripley.waitForSelector('[data-chatbody] .crow.new', { timeout: 8000 });
  check(true, 'Ripley ve la respuesta del DM como no leída');
  await ripley.click('[data-act="close-modal"]');

  // Duración de los marcadores (3 s)
  await dm.click('[data-act="settings"]');
  await dm.locator('#set-pingSecs').fill('3'); await dm.locator('#set-pingSecs').dispatchEvent('change');
  await dm.click('[data-act="close-modal"]');
  await dm.keyboard.down('Alt'); await dm.mouse.click(500, 400); await dm.keyboard.up('Alt');
  await ripley.waitForSelector('.ping', { timeout: 5000 });
  await ripley.waitForTimeout(4000);
  check(await ripley.locator('.ping').count() === 0, 'Los marcadores duran lo configurado');

  if (process.env.SCREENSHOTS){
    await dm.screenshot({ path: path.join(process.env.SCREENSHOTS, 'dm.png') });
    await ripley.screenshot({ path: path.join(process.env.SCREENSHOTS, 'ripley.png') });
  }
} catch (e) {
  fails.push(String(e)); console.error(e);
}
const realErrors = errors.filter(e => !/fonts\./.test(e));
check(realErrors.length === 0, `Sin errores de JavaScript${realErrors.length ? ': ' + realErrors.join(' | ') : ''}`);
await browser.close();
console.log(fails.length ? `\n${fails.length} fallo(s)` : '\nTodo correcto');
process.exit(fails.length ? 1 : 0);
