# Grupo Ferretero La Joya

Sitio web de Grupo Ferretero La Joya (materiales de construcción, Calimaya). Diseño "Industrial Editorial".

## Archivos

- `index.html`: la página completa. HTML, CSS y JavaScript sin dependencias ni proceso de compilación.
- `f/d/`, `f/m/`: cuadros HD del recorrido del inicio (horizontal para computadora, vertical para celular).
- `img/p/`: fotos de producto del catálogo.
- `img/c/`: fotos de las categorías editoriales.
- `img/`: fachada y nave (WebP para el sitio, JPG para vistas previas al compartir).

Es un sitio estático: se abre con cualquier servidor web o con GitHub Pages.

## Sistema visual

| Uso | Valor |
| --- | --- |
| Negro carbón | `#171717` |
| Beige arquitectónico | `#EAE5DB` |
| Blanco cálido | `#F7F6F2` |
| Gris cemento | `#A6A29A` |
| Naranja industrial (acento) | `#E76A24` |
| Gris oscuro | `#30302E` |

Tipografías: Oswald (titulares editoriales), Space Grotesk (encabezados y etiquetas), Inter (texto).
Los tokens están en `:root` al inicio del `<style>`.

## Qué es demostración y qué falta para producción

- **Catálogo y precios**: son datos de ejemplo. El panel los edita, pero los cambios se guardan solo en el navegador de quien los hace (`localStorage`). Para producción se necesita una base de datos (por ejemplo Supabase o Firebase) y que el catálogo se lea de ahí.
- **Panel de administración** (`#panel`): el acceso se valida en el navegador comparando una huella SHA-256; la contraseña no está escrita en el código, pero esto no es seguridad real. Para producción se necesita autenticación en un servidor con cuentas de usuario.
- **Fotos subidas desde el panel**: se reducen y se guardan en el navegador. Para producción deben subirse a un almacenamiento de archivos.
- **Existencias**: el catálogo muestra "Disponible", "Existencia baja" o "Agotado" según el campo de existencia que captura el negocio. Si se deja vacío dice "Consultar existencia".
- **Horario**: no se muestra porque no está confirmado. Agrégalo en la sección Ubicación y en el pie de página cuando lo tengas.
- **Redes sociales**: no se muestran porque no hay cuentas confirmadas.
- **Herramientas e Instalaciones**: aparecen como categorías editoriales que llevan a WhatsApp; no tienen productos en el catálogo todavía.
