# Simple DyD Mapper

Mapa en tiempo real para partidas de rol. Web estática sin compilación (`public/`) en Netlify, con Firebase Realtime Database y acceso anónimo. Toda la interfaz y el código están en español.

- **Empieza leyendo `PENDIENTE.md`**: qué falta desplegar, qué hay que probar y qué decisiones se tomaron.
- `README.md` describe las funciones y la estructura de datos.
- No hay paso de compilación: edita `public/*.js` y `public/styles.css` directamente. Firebase se carga desde gstatic (v10.14.1).
- Si cambias `database.rules.json`, recuerda que hay que desplegarlo aparte (`firebase deploy --only database`).
- Para probar sin tocar la partida real, usa los emuladores (`tests/README.md`). Nunca escribas en la base de datos de producción para probar.
- Tiene que seguir siendo cómodo en móvil (jugadores) y en PC (DM): comprueba siempre los dos anchos.
