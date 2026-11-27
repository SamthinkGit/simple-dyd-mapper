# Temas guardados

Simple DyD Mapper usa el tema **B · Táctico** (`public/styles.css`). Los otros dos se guardan aquí para otros proyectos.

| Archivo | Qué es |
| --- | --- |
| `prototipos-a-b-c.html` | Prototipo interactivo completo con los tres temas. Ábrelo en el navegador para verlos funcionando. |
| `taberna.css` | Tema A · Taberna: madera oscura, latón y mapa de pergamino. Clase raíz `.skin-a`. |
| `lienzo.css` | Tema C · Lienzo: estilo Figma, paneles flotantes, avatares y cursores en vivo. Clase raíz `.skin-c`. |

Cada CSS lleva en la cabecera las fuentes de Google que necesita y la paleta del mapa de ejemplo dibujado en canvas.

Las clases siguen la misma estructura que la app (`.dm`, `.pl`, `.side`, `.row`, `.tok`, `.join`, `.modal`…), así que cambiar de tema consiste en cargar el otro CSS y su plantilla HTML. Las plantillas están en el objeto `TPL` del prototipo.
