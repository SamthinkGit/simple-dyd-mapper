# Simple DyD Mapper

Mapa en tiempo real para una partida de DyD. El DM coloca enemigos y controla a los jugadores; los jugadores entran por QR y mueven su ficha desde el móvil.

- Jugadores: https://simple-dyd-mapper.netlify.app
- DM: https://simple-dyd-mapper.netlify.app/#dm

## Cómo está hecho

- `public/`: web estática (HTML, CSS y JS sin compilación) publicada en Netlify (`netlify.toml`).
- Tiempo real: Firebase Realtime Database (`simple-dyd-mapper`, región europe-west1) con acceso anónimo.
- `database.rules.json`: reglas de la base de datos. Solo deja leer y escribir bajo `/game` a usuarios autenticados.
- `public/vendor/`: pdf.js 4.4.168 (para convertir mapas PDF en imagen) y qrcode-generator 1.4.4.
- `themes/`: los temas Taberna y Lienzo, que no se usan aquí y quedan guardados para otros proyectos.

## Funciones

- **Jugadores**: entran por QR, eligen nombre, color y clase, y mueven su ficha.
- **Enemigos y NPC**: cada ficha que no es de un jugador puede ser *Enemigo* (rojo) o *NPC* (ámbar), y se cambia sobre la marcha con el botón «NPC» de la lista o en su editor. Tienen nombre (el DM decide si los jugadores lo ven) y como icono pueden llevar uno del catálogo o una **imagen propia PNG/JPG** (se recorta en cuadrado y se reduce a 160 px).
- **Chat secreto entre todos**: cualquier pareja de la mesa puede hablar en privado (jugador ↔ DM y jugador ↔ jugador). Cada conversación solo la leen sus dos participantes; el DM no ve las de jugador a jugador. Los jugadores lo abren con el botón «Chat» o tocando la ficha de otro jugador; el DM, con la pestaña *Chat* o desde el editor de la ficha. Al DM le salta un aviso grande sobre el mapa cuando le escriben, con sonido opcional, contador en la pestaña y en el título de la página; dura «hasta leerlo» o los segundos que se elijan en Ajustes. Los jugadores reciben un aviso breve y un contador.
- **Alertas configurables** (Ajustes → Alertas): duración de los marcadores, de los avisos breves y del aviso de mensaje secreto.
- **Visión (experimental)**: Ajustes → Visión. Detecta las paredes del mapa y aclara un poco la zona que ve cada jugador y cada NPC visible (los enemigos no tienen visión). Es solo una ayuda visual: no tapa ni oculta nada. Se puede desactivar, cambiar la intensidad, el alcance y si cada jugador ve la del grupo o solo la suya.
  - *Editar paredes* abre un panel con «Detectar paredes» y parámetros por si falla: color del borde como exterior (y si cuenta también donde no toca el borde), tolerancia, umbral de oscuridad, colores de pared elegidos tocando el mapa, tamaño mínimo de mancha, engordar paredes y nivel de detalle. Además se pueden pintar o quitar paredes a mano.
  - Si la visión está activa y se sube un mapa nuevo, las paredes se detectan solas.

## Datos en `/game`

| Ruta | Contenido |
| --- | --- |
| `players/{uid}` | name, color, x, y, locked, dead, joinedAt |
| `enemies/{id}` | name, x, y, visible, dead, npc, showName, icon, img, size, createdAt |
| `imgs/{id}` | src (PNG/JPEG en base64, 160 px), name, at: iconos propios |
| `walls` | v (versión del mapa), gw, gh, mask y edits (RLE), params: paredes para la visión |
| `online/{uid}` | presencia del jugador (se borra al desconectarse) |
| `map` | src (JPEG en base64), w, h, v, name |
| `settings` | grid, gridSize, gridOpacity, playerScale, enemyScale, pingSecs, toastSecs, msgAlertSecs, fov, fovAlpha, fovRange, fovWho |

Fuera de `/game`, con reglas más estrictas:

| Ruta | Contenido |
| --- | --- |
| `dms/{uid}` | dispositivos que han abierto la vista del DM |
| `dmchats/{uidJugador}` | conversación jugador ↔ DM. Solo la leen ese jugador y los dispositivos de `dms` |
| `pchats/{uidA}_{uidB}` | conversación jugador ↔ jugador (uids ordenados). Solo la leen esos dos; el DM solo puede borrarlas al reiniciar |

Cada conversación tiene `m/{id}` = { by (uid o `dm`), n (nombre), text, at } y `read/{uid o dm}` = hasta cuándo se ha leído.

El chat queda protegido por las reglas, pero, como hasta ahora, cualquiera que abra `/#dm` se convierte en DM (y lee los chats con el DM).

Las posiciones se guardan en unidades de mapa: el ancho siempre es 1000.

## Desplegar cambios

Las reglas de la base de datos hay que desplegarlas cuando cambian (el chat secreto las necesita):

```bash
firebase deploy --only database --project simple-dyd-mapper
```

```bash
netlify deploy --prod --dir public
```

## Probar en local sin tocar la partida real

Con `?emu` en `localhost` la app usa los emuladores de Firebase en lugar de la base de datos real. Los pasos y la prueba automática están en [`tests/README.md`](tests/README.md).

## Qué queda por hacer

Ver [`PENDIENTE.md`](PENDIENTE.md).
