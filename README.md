# El Rincón de la Moño

Sitio de una página para la pastelería. Astro estático, sin base de datos, sin JS de framework.
Los pedidos van a WhatsApp.

## Comandos

```bash
npm install
npm run dev      # http://localhost:4321
npm run build    # genera dist/
npm run preview  # sirve dist/ localmente
```

## Qué tocar

| Quiero cambiar… | Archivo |
|---|---|
| Teléfono, dirección, horarios, Instagram, link del mapa | `src/data/negocio.json` |
| Productos, precios, descripciones, destacados | `src/data/productos.json` |
| Colores | variables `:root` en `src/styles/global.css` |
| Textos del hero y de “Sobre la Moño” | `src/pages/index.astro` |
| Dominio (para SEO y Open Graph) | `site` en `astro.config.mjs` |

## Fotos

Las imágenes actuales son ilustraciones de reemplazo generadas con `node scripts/placeholders.mjs`.
No son fotos reales: hay que reemplazarlas.

1. Sacá las fotos en vertical 4:5 (1200 × 1500 px), luz natural, fondo liso.
2. Guardalas en `src/assets/productos/` con **el mismo nombre** que figura en `productos.json`
   (por ejemplo `torta-chocolate.jpg`).
3. El hero y la foto de “Sobre la Moño” van en `src/assets/hero.jpg` y `src/assets/sobre.jpg`.
4. Astro las convierte a WebP y genera los tamaños solo. No hace falta optimizarlas a mano.

Para agregar un producto: sumá un objeto al JSON y una imagen con ese nombre. El `.map` lo
renderiza sin tocar el HTML.

## Pendientes antes de publicar

- [ ] Reemplazar `whatsapp` por el número real (formato `54911...`, sin `+` ni espacios).
- [ ] Dirección y link del mapa reales.
- [ ] Instagram real.
- [ ] Precios reales.
- [ ] Fotos reales (ver arriba).
- [ ] Textos de “Sobre la Moño” y del hero.
- [ ] Dominio en `astro.config.mjs`.
- [ ] Cambiar el `<title>` si el nombre comercial es otro.

## Deploy (Cloudflare Pages, gratis)

1. Subí el repo a GitHub.
2. En Cloudflare Pages: *Connect to Git* → elegí el repo.
3. Build command: `npm run build`. Output directory: `dist`.
4. Dominio propio desde la pestaña *Custom domains*.

No hace falta adapter ni variables de entorno: es 100% estático.
