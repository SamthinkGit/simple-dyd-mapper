# Qué queda por hacer

Estado a 27-11-2026. El código de `main` está completo, probado contra los emuladores de Firebase (ver `tests/`) y **desplegado** (reglas y web, 27-11-2026).

## 1. Desplegar (hecho el 27-11-2026)

Para futuros cambios, el orden es el mismo: primero las reglas y después la web.

- [x] **Reglas de Firebase.** Sin ellas el chat secreto no funciona: el DM verá «faltan las reglas» en la pestaña Chat y los jugadores «el chat no está disponible». El resto de la web funciona igual.
  ```bash
  firebase deploy --only database --project simple-dyd-mapper
  ```
- [x] **Web en Netlify.**
  ```bash
  netlify deploy --prod --dir public
  ```
- [x] Abrir https://simple-dyd-mapper.netlify.app/#dm y comprobar que carga. Carga sin errores con la partida en curso, y la pestaña Chat ya no avisa de que faltan las reglas.

## 2. Probar en la mesa real (no se ha podido probar aquí)

Las pruebas automáticas usan navegadores simulados. Falta comprobar en dispositivos de verdad:

- [ ] **iPhone y Android:** entrar por QR, mover la ficha, abrir el chat y escribir con el teclado abierto (que el campo de texto no quede tapado).
- [ ] **Sonido del aviso de mensaje** en el PC del DM. El navegador puede bloquearlo hasta la primera interacción con la página.
- [ ] **Aviso de mensaje con duración en segundos** (Ajustes → Alertas → «Aviso de mensaje secreto» distinto de «Hasta leerlo»): que se cierre solo.
- [ ] **Subir un PNG/JPG desde la galería del móvil** como icono de un NPC.
- [ ] **Visión en el móvil** con varios jugadores y NPC moviéndose: que vaya fluido.
- [ ] **Fuentes reales (Barlow Condensed):** que las tres pestañas del DM (Jugadores, Enemigos·NPC, Chat) quepan sin cortarse.

## 3. Afinar la detección de paredes con tus mapas

Con el mapa de ejemplo (USCSS Fidanza, pág. 2 del PDF de Alien) funciona bien con los valores por defecto. Sí detecta como pared algunos muebles oscuros pegados a las paredes.

- [ ] Probar con los mapas que vayas a usar. Si fallan, en Ajustes → Visión → Editar paredes:
  - huecos en el exterior → subir «Tolerancia del exterior»;
  - suelos oscuros marcados como pared → bajar «Umbral de oscuridad»;
  - paredes de un color concreto (piedra gris, madera…) → «Tocar color de pared»;
  - lo que quede, con el pincel «Pintar pared» o «Quitar pared».
- [ ] Si algún tipo de mapa falla siempre, los valores por defecto están en `WALL_DEFAULTS`, en `public/walls.js`.

## 4. Decisiones tomadas que quizá quieras cambiar

- **El DM no puede leer los chats entre jugadores.** Si quieres que pueda, añade en `database.rules.json`, dentro de `pchats`, un `".read"` para los dispositivos de `dms` (como en `dmchats`), y en `app.js` suscríbete a `pchats` desde la vista del DM.
- **Cualquiera que abra `/#dm` es DM** (ya pasaba antes): podría leer los chats con el DM. Si os preocupa, la mejora sería un PIN de DM. Por ejemplo, guardar un hash en la base de datos y que las reglas exijan conocerlo para registrarse en `dms/`.
- **Los chats se guardan hasta reiniciar la partida.** «Reiniciar partida» borra todas las conversaciones; sacar a un jugador no borra las suyas.
- **La visión es solo decorativa:** no bloquea movimiento ni oculta fichas. Las puertas no se distinguen de las paredes: una puerta abierta es suelo y una cerrada no se detecta como pared.
- **Iconos propios:** se guardan en `/game/imgs` (unos 5-40 KB cada uno) y los cargan todos los clientes. En Ajustes hay un botón para borrar los que no use ninguna ficha.

## 5. Ideas para más adelante

- Puertas que el DM abre y cierra (pintadas a mano en el editor de paredes) y que cuenten para la visión.
- Visión distinta por ficha (alcance propio, visión en la oscuridad).
- Chat de grupo (varios jugadores a la vez) además del uno a uno.
- Notificaciones push cuando la pestaña del DM está en segundo plano.

## Mapa del código

| Archivo | Qué hay |
| --- | --- |
| `public/app.js` | Toda la app: estado, vista del mapa (`MapView`), editor de fichas, ajustes, vistas DM y jugador, chat, editor de paredes, suscripciones a Firebase |
| `public/walls.js` | Detección de paredes, codificación RLE y cálculo de la visión (sin dependencias, se puede probar con Node) |
| `public/icons.js` | Iconos SVG de clases, criaturas y marcadores |
| `public/styles.css` | Estilos (tema «Táctico») |
| `database.rules.json` | Reglas de la base de datos. Se despliegan aparte de la web |
| `tests/` | Prueba de extremo a extremo con los emuladores de Firebase |
