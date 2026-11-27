# Pruebas en local

Todo corre contra los **emuladores de Firebase**, así que no se toca la partida real. La app se conecta a ellos cuando la URL es `localhost` y lleva `?emu`.

Requisitos: Node 18 o superior y Java (para el emulador de la base de datos).

```bash
cd tests
npm install
npx playwright install chromium
```

En tres terminales, desde `tests/`:

```bash
npm run emuladores
```

```bash
npm run web
```

```bash
npm run e2e
```

`npm run emuladores` levanta auth (puerto 9099) y base de datos (puerto 9000) con las reglas de `database.rules.json`. `npm run web` sirve `public/` en http://localhost:5173.

Para probar a mano: http://localhost:5173/?emu (jugador) y http://localhost:5173/?emu#dm (DM). Abre varias ventanas de incógnito para tener varios jugadores.

## Qué comprueba `e2e.mjs`

Empieza reiniciando la partida del emulador. Después comprueba:

- que la vista de jugador cabe en un móvil;
- NPC con imagen propia, nombre visible y cambio enemigo ↔ NPC;
- detección de paredes y que la visión aparece en el móvil del jugador;
- chat jugador → DM (con aviso al DM), jugador → jugador y DM → jugador;
- **privacidad**: un tercer jugador y el DM reciben «Permission denied» al leer conversaciones ajenas;
- la duración de los marcadores;
- que no haya errores de JavaScript.

Variables opcionales:

- `BASE_URL`: otra dirección para la web.
- `PROXY`: si el navegador necesita un proxy para salir a Internet.
- `FIREBASE_DIR`: carpeta local con `firebase-app.js`, `firebase-auth.js` y `firebase-database.js` de firebase@10.14.1 (por ejemplo `node_modules/firebase` tras `npm i firebase@10.14.1`), por si `gstatic.com` no es accesible.
- `SCREENSHOTS`: carpeta donde guardar capturas al final.

`fixtures/icono.png` es la imagen de prueba para el icono propio.
