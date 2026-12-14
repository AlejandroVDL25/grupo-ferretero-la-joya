# Grupo Ferretero La Joya

Sitio web de Grupo Ferretero La Joya (materiales de construcción, Calimaya, Estado de México).
Concepto: **LA JOYA — THE NEXT CONSTRUCTION EXPERIENCE**. El inicio es una escena 3D real (WebGL) que se construye con el scroll en cinco capítulos.

Desarrollado por AVDL WEB SOLUTIONS.

## Archivos

| Ruta | Qué es |
| --- | --- |
| `index.html` | La página: HTML, CSS y el código del catálogo, la cotización y el panel. |
| `js/experience.js` | Módulo de la experiencia: escena 3D del inicio, exhibidor 3D de productos y animaciones con scroll. |
| `vendor/three.module.min.js` | Three.js r160 (copia local, sin CDN). |
| `vendor/gsap.min.js`, `vendor/ScrollTrigger.min.js` | GSAP 3.12.5 y ScrollTrigger (copia local). |
| `img/p/` | Fotos de producto del catálogo (WebP). |
| `img/c/` | Fotos de las categorías (WebP). |
| `img/` | Fachada y nave (WebP para el sitio, JPG para vistas previas al compartir). |

Es un sitio estático sin proceso de compilación. Se abre con cualquier servidor web o con GitHub Pages.
Para probarlo en tu computadora: `python -m http.server 8765` en esta carpeta y abre `http://127.0.0.1:8765/`.
(Abrir `index.html` con doble clic no carga el módulo 3D: los navegadores bloquean módulos desde `file://`.)

## Cómo funciona la experiencia

- **Inicio 3D** (`hero()` en `js/experience.js`): la escena se arma con geometría y texturas generadas en el navegador, sin modelos externos. El avance del scroll (ScrollTrigger) mueve la cámara y construye la obra: trazo del terreno, zapatas y contratrabes, firme, varilla y armex, muros de block hilada por hilada, castillos, losa, aplanado, cancelería y la casa terminada al atardecer.
- **Capítulos** (`chapters()`): una línea de tiempo de GSAP sincronizada con el mismo avance. El scroll es libre en ambas direcciones y la barra inferior lleva a cada capítulo.
- **Exhibidor 3D** (`showcase()`): toma los productos marcados como «Destacado» en el panel, con su foto, precio y unidad reales del catálogo. Se gira arrastrando y se elige con clic, toque, flechas o la lista.
- **Rendimiento**: resolución limitada (DPR máx. 1.75), la escena se pausa cuando no está en pantalla o la pestaña está oculta, baja resolución y congela sombras si los cuadros tardan, y libera la memoria de la GPU al salir.
- **Respaldos**: sin WebGL el inicio queda con fondo oscuro y los textos; con render por software (equipos sin tarjeta gráfica) o con «reducir movimiento» activado se dibuja un solo cuadro de la obra terminada y los capítulos se leen como lista. Sin JavaScript se ve todo el contenido.

## Sistema visual

| Uso | Valor |
| --- | --- |
| Negro | `#101010` |
| Blanco | `#FFFFFF` |
| Blanco cálido | `#F7F7F5` |
| Gris metálico | `#A1A1A1` |
| Concreto claro | `#D7D5D0` |
| Naranja (acento) | `#E87532` |
| Naranja para texto pequeño sobre claro | `#A94E19` |

Tipografías: Oswald (titulares condensados), Space Grotesk (encabezados y etiquetas), Inter (texto). Los tokens están en `:root` al inicio del `<style>`.

## Seguridad: qué es demostración y qué falta para producción

- **Panel de administración** (`#panel`): el acceso se valida en el navegador comparando una huella SHA-256. La contraseña no está escrita en el código, pero **esto no es seguridad real**: cualquiera con conocimientos puede saltarse una validación que corre en su propio navegador. Además, la contraseña de demostración estuvo en versiones anteriores del repositorio público, así que debe considerarse conocida. No uses esa contraseña en ningún otro servicio.
- **Datos en `localStorage`**: el catálogo editado (`lj_products`), la cotización (`lj_cart`) y la sesión del panel (`lj_admin`, en `sessionStorage`) viven solo en el navegador de cada persona. Los cambios del panel no los ve nadie más, se pierden si se borra el navegador y tienen un límite de unos 5 MB (las fotos subidas lo llenan rápido).
- **Backend recomendado para producción**: una base de datos con autenticación en servidor (por ejemplo Supabase: Postgres + Auth + Storage, con reglas de acceso por fila). El sitio leería el catálogo público desde ahí, el panel requeriría iniciar sesión con una cuenta real y las fotos se subirían a Storage. Ningún secreto va en el HTML o el JavaScript; solo la clave pública de lectura.

## Pendiente de información del negocio

- **Catálogo y precios**: son datos de ejemplo. Hay que capturar los productos, precios y existencias reales.
- **Horario de atención**: no se muestra porque no está confirmado.
- **Redes sociales**: no se muestran porque no hay cuentas confirmadas.
- **Herramientas e Instalaciones**: Herramientas aparece como «Próximamente» y Instalaciones lleva a WhatsApp; no tienen productos en el catálogo.
- **Fotos de marca** (por ejemplo cemento de una marca específica): solo con fotos propias del negocio o con permiso de la marca.

## Publicar

1. Sube los cambios a la rama `main` del repositorio.
2. GitHub Pages publica la raíz del repositorio en unos minutos.
3. Abre el sitio publicado y revisa el inicio 3D en una computadora y en un celular.
