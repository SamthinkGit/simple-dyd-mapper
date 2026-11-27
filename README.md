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

## Datos en `/game`

| Ruta | Contenido |
| --- | --- |
| `players/{uid}` | name, color, x, y, locked, dead, joinedAt |
| `enemies/{id}` | name, x, y, visible, dead, createdAt |
| `online/{uid}` | presencia del jugador (se borra al desconectarse) |
| `map` | src (JPEG en base64), w, h, v, name |
| `settings` | grid, gridSize |

Las posiciones se guardan en unidades de mapa: el ancho siempre es 1000.

## Desplegar cambios

```bash
firebase deploy --only database --project simple-dyd-mapper
```

```bash
netlify deploy --prod --dir public
```
