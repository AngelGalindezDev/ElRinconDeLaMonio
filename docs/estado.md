# El Rincón de la Moño — estado del proyecto

Documento de traspaso. Última actualización: 28/11/2026.

## Qué es

Web + panel de pedidos para un negocio de comida venezolano (pollo, arepas,
salchipapas, cochino) en Mijagüito. Los clientes piden desde la web, pagan por
Pago Móvil con comprobante y siguen el estado del pedido. La dueña administra
todo desde el celular.

## URLs y accesos

| Qué | Dónde |
|---|---|
| Web | https://elrincondelamono.pages.dev |
| Panel | https://elrincondelamono.pages.dev/panel |
| Repo | git@github.com:AngelGalindezDev/ElRinconDeLaMonio.git (rama `main`) |
| Carpeta | `/home/shiuawa/proyectos/rincon-mono` |
| Supabase | https://rxzmuctbjthmcxtnlccq.supabase.co |

Usuarios del panel (usuario / PIN): `magda` / `2203` (la dueña), `juan` / `2706`,
`norlis` / `1603`, `some` / `6969` (prueba).

Credenciales de base en `supabase/.env.local` (ignorado por git). Usar el
**pooler** (`aws-0-us-west-2.pooler.supabase.com`); el host directo es IPv6.

## Deploy

```bash
cd /home/shiuawa/proyectos/rincon-mono
npm run deploy      # build estático + wrangler pages deploy
```

- Cloudflare Pages, proyecto `elrincondelamono`, rama `main`.
- Wrangler ya está autenticado en esta PC (cuenta de Angel).
- El sitio es **estático**; los datos viven en Supabase y se leen en el navegador.
- Si aparece "deploy configuration at .wrangler/...": `rm -rf .wrangler` y reintentar.
- La primera vez hizo falta `pages project create ... --force` (crear en Pages en vez de Workers).

## Arquitectura

- Astro (estático) + islas React. `@astrojs/sitemap`.
- `src/pages/home.astro`: la web. `src/pages/panel.astro`: el panel (React, `AdminApp.tsx`).
- Scripts de cliente en `src/scripts/`:
  - `menu-vivo.ts` — sincroniza carta y fotos desde Supabase al cargar.
  - `horario-vivo.ts` — pinta los horarios de la sección "Dónde encontrarnos".
  - `inicio-vivo.ts` — cuenta regresiva, foto del "más pedido", Sobre, links de WhatsApp.
- `src/lib/`: `config.ts` (horario, WhatsApp, Sobre), `tiempo.ts` (hora Caracas),
  `productos*.ts`, `whatsapp.ts`, `supabase.ts`.
- Imágenes: `sharp` en el panel (WebP 1200×1500) y en el carrito (captura a 1400 px, JPEG 85).

## Base de datos (Supabase)

- `productos`: nombre, categoria, precio, precio_antes, descripcion, imagen_url,
  activo, destacado, agotado, sugerido, mas_pedido, orden.
- `pedidos`: cliente, telefono, items (jsonb), total, nota, estado
  (nuevo/preparando/listo/entregado/cancelado), origen, pago, codigo (6 letras),
  comprobante_url, created_at, actualizado_at.
- `gastos`: descripcion, monto, fecha.
- `configuracion` (fila única id=1): abierto, forzar_abierto, dias (jsonb),
  margen_minutos, sobre_texto, sobre_foto_url, whatsapp.
- `navegacion`: existe pero la UI se sacó; el header usa enlaces fijos.
- Storage: `productos` (fotos) y `comprobantes` (capturas de pago).
- Función `estado_pedido(codigo)` (security definer): devuelve el pedido por código
  sólo si tiene menos de 12 h.

RLS importante: los visitantes solo leen productos con `activo = true`. Pedidos:
solo inserción anónima, sin lectura. Configuración: lectura pública. Gastos: solo sesión.

## Reglas de negocio

- **Horario:** viernes a domingo 17:30–23:00, últimos pedidos 2 h antes de cerrar.
  Fuera de horario el carrito no deja confirmar. Botón "Siempre abierto" para pruebas.
- **Visibilidad de productos:** Invisible / Visible / Solo en compra (`sugerido`).
  El "Refresco" está en "Solo en compra" ($1).
- **Más pedido:** solo uno (índice único). Su foto reemplaza la ilustración del hero
  con la etiqueta "El más pedido".
- **Pago Móvil:** 0102 · Banco de Venezuela · V-21058424 · 04245138531 · Norlis Carrillo.
  Exige referencia de 4 dígitos y captura del comprobante.
- **WhatsApp:** 04245138531 (editable en el panel, se usa en toda la web).
- **Hora:** todo se calcula en `America/Caracas`, sin importar dónde esté el visitante.
- **Avisos del panel:** obligatorios (sin interruptor), Realtime + repaso cada 30 s;
  al marcar listo/entregado se abre el WhatsApp del cliente con el mensaje.

## Funcionalidades hechas

Carta en vivo, carrito persistente (localStorage), totales en Bs con tasa BCV
(dolarapi.com), Pago Móvil con captura, seguimiento por código 12 h, PWA instalable
(ícono gallina en la web, moño en el panel), agotados, horario configurable,
contabilidad (ventas/gastos/ganancia), filtros por período y estado, exportar CSV,
editor de "Sobre la Moño", hero con el más pedido, cuenta regresiva, metadata y
Search Console verificados.

## Pendientes

1. **Google Business Profile** (Google Maps) — lo que más mueve clientes.
2. **Imagen para compartir (og:image)** con foto real 1200×630 (hoy es ilustración).
3. **QR** para las mesas, **ticket de cocina**, **push con el panel cerrado**.
4. Dominio propio (`.com`) cuando se pueda: se conecta a Pages sin tocar código.
5. El schema JSON-LD (horarios/teléfono) se graba en el build: si cambian, hace falta deploy.

## Para el video

**Paleta y tipografía**
- Papel `#ECEBE7`, tinta `#262A33`, rojo `#C93836`, amarillo `#E5E01A`,
  naranja `#D95C26`, azul `#2965B5`, violeta `#7A539E`, marrón `#7C3A28`.
- Títulos: **Fraunces** (serif). Textos: **Inter**.

**Material disponible**
- 7 fotos reales de los platos (Supabase Storage, bucket `productos`).
- Logo gallina con moño y moño solo (`src/assets/logo.svg`, `public/favicon-mono.svg`).
- Textos de marca: "Pollo, arepas y salchipapas", "Comida de casa en Mijagüito",
  "Pasa a buscar tu pedido", historia de la olla grande.
- El sitio funcionando: sirve como demo en pantalla para mostrar el pedido completo.

**Ángulos posibles**
1. **Promo del negocio (30–45 s):** fotos reales en primer plano, texto grande,
   la cuenta regresiva como recurso ("abrimos en…"), cierre con la URL y el QR.
2. **Cómo se hizo (detrás de escena):** el sitio y el panel en uso, la dueña
   cambiando precios y viendo entrar un pedido. Buen material para mostrar el trabajo.
3. **Tutorial para la dueña:** 90 s explicando pedidos, menú, horario y cuentas.

**Assets para el video:** en `~/making-videos` está el estudio (skill `video-studio`,
`short-drama`, `memoria`). Las fotos conviene descargarlas en alta desde Storage.
