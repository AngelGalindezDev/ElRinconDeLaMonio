# El Rincón de la Moño

Sitio de una página para el local de pollo, arepas y salchipapas. Astro estático,
sin base de datos, sin JS de framework. Los pedidos van a WhatsApp.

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
| Teléfono, dirección, horarios, Instagram, mapa | `src/data/negocio.json` |
| Combos, precios, descripciones, destacados | `src/data/productos.json` |
| Colores | variables `:root` en `src/styles/global.css` |
| Textos del hero y de “Sobre la Moño” | `src/pages/index.astro` |
| Dominio (SEO y Open Graph) | `site` en `astro.config.mjs` |

## Menú actual (del flyer)

| Producto | Precio |
|---|---|
| 5 piezas de pollo + 8 arepas + ensalada | $6 |
| 10 piezas de pollo + 18 arepas + ensalada + 1 refresco | $12 |
| Salchipapas personales | $3 |
| Salchipapas medianas | $5 |
| Salchipapas familiares | $10 |
| 1 kg de cochino + arepas + ensalada + 1 refresco | $12 |

## Fotos

Las imágenes actuales son ilustraciones de reemplazo generadas con
`node scripts/placeholders.mjs`. No son fotos reales: hay que reemplazarlas.

1. Sacá las fotos en vertical 4:5 (1200 × 1500 px), luz natural, fondo liso.
2. Guardalas en `src/assets/productos/` con **el mismo nombre** que figura en
   `productos.json` (`combo-5.jpg`, `combo-10.jpg`, `salchipapas-personal.jpg`,
   `salchipapas-mediana.jpg`, `salchipapas-familiar.jpg`, `cochino.jpg`).
3. Hero y foto de “Sobre la Moño”: `src/assets/hero.jpg` y `src/assets/sobre.jpg`.
4. Astro las convierte a WebP y genera los tamaños solo.

## Pedidos desde la web

La carta tiene botones **+ Agregar**. El carrito (isla React) arma el pedido, pide
nombre y teléfono, y lo inserta en `pedidos` con `origen: 'web'` y estado `nuevo`.
No hace falta WhatsApp: el panel lo recibe y desde ahí se cambia el estado.

La política RLS permite `insert` anónimo pero no `select`: nadie puede leer los pedidos
desde el navegador, solo el panel autenticado.

La **carta completa se sincroniza en el navegador**: la home pide los productos a Supabase
al cargar y actualiza precios, ofertas, fotos, nombres y visibilidad sin esperar un rebuild.
Los productos nuevos aparecen y los ocultos desaparecen. El carrito usa la misma lista.

El carrito se guarda en `localStorage` (`rincon_carrito`): si el cliente recarga o cierra la
página, el pedido sigue armado. Se borra al enviar el pedido o al dejar el carrito vacío.

Cada pedido web recibe un **código de 6 letras** (`/home/?c=ABC123#pedido`) para consultar el
estado durante 12 horas, sin exponer la tabla de pedidos (función `estado_pedido`).

Con Pago Móvil el cliente debe dejar el **número de referencia** y subir la **captura del pago**;
la imagen se achica en el navegador y se guarda en el bucket `comprobantes`. El panel muestra
un botón "Comprobante" en el pedido.

El **Pago Móvil** se configura en `src/data/negocio.json` → `pagoMovil` (banco, teléfono,
cédula y titular). Mientras esos campos estén vacíos, el paso de pago muestra solo
"Al recibir". Al completarlos aparece la opción Pago Móvil con el monto en bolívares.

Al pasar un pedido a **listo** o **entregado**, el panel abre el WhatsApp del cliente con el
aviso ya escrito (el trabajador solo confirma el envío). También hay un botón **Avisar** por pedido.

El panel escucha los **pedidos nuevos** en tiempo real (Supabase Realtime, tabla `pedidos` en
la publicación `supabase_realtime`) y además revisa cada 30 segundos por las dudas: suena, cambia el título de la pestaña
y muestra una notificación del sistema. El permiso se pide al iniciar sesión: no hay interruptor
para apagarlo y, si el navegador lo bloquea, el panel muestra un aviso.

## Panel de administración (`/panel`)

App para el celular. Usa Supabase para base de datos, login y fotos.

- **Pedidos:** resumen del día (total y cantidad), filtros (hoy, nuevos, preparando,
  listos, todos), estados, llamar/WhatsApp, copiar resumen y borrar. Los pedidos
  hechos en la web entran solos con origen `web`.
- **Pedido manual:** para los que llegan por WhatsApp o mostrador. Elegís productos,
  cantidades, forma de pago y origen; calcula el total solo.
- **Menú:** crear/editar productos, precio, descripción, orden, foto; toggles rápidos
  de visible y destacado, agrupados por categoría.

### Puesta en marcha (una sola vez)

1. Crear un proyecto en [supabase.com](https://supabase.com) (plan free).
2. **SQL Editor → New query** → pegar `supabase/schema.sql` → **Run**.
3. **Authentication → Users → Add user**: el email y la contraseña de tu mamá.
   Desactivá “Allow new users to sign up” en Authentication → Providers → Email.
4. **Project Settings → API**: copiar `Project URL` y `anon public key`.
5. Crear `.env` (copiá `.env.example`) con esas dos claves.
6. `npm run dev` → `http://localhost:4321/panel`.

### Usuarios del panel

Supabase Auth pide email, pero el panel pide **usuario**. La app arma el email así:

| Escribís | Se envía a Supabase |
|---|---|
| `magda` | `magda@rincon.local` |
| `juan` | `juan@rincon.local` |

Y la contraseña lleva el prefijo `rincon` (Supabase exige mínimo 6 caracteres):

| Escribís | Contraseña real |
|---|---|
| `2203` | `rincon2203` |

Al crear el usuario en **Authentication → Users → Add user** hay que poner el email
completo (`magda@rincon.local`) y la contraseña con prefijo (`rincon2203`).

### Cómo funciona

- La web lee los productos desde Supabase **en el build**. Si no hay credenciales o
  falla la conexión, usa `src/data/productos.json` como respaldo.
- Los cambios de la carta se ven al volver a publicar el sitio (no en caliente).
- Las fotos se suben al bucket `productos` de Supabase Storage.
- `/panel` tiene `noindex`: no aparece en Google.

## Pendientes antes de publicar

- [ ] Reemplazar `whatsapp` por el número real (formato internacional, sin `+`).
- [ ] Confirmar el nombre del negocio (hoy “El Rincón de la Moño”).
- [ ] Horarios reales (los actuales son inventados).
- [ ] Dirección exacta en Mijagüito (punto de referencia).
- [ ] Instagram real.
- [ ] Confirmar país en el JSON-LD (`addressCountry: "VE"`).
- [ ] Fotos reales.
- [ ] Dominio en `astro.config.mjs`.

## Subir a Git

El repo ya está inicializado con historial. Solo falta el remoto:

```bash
cd ~/proyectos/rincon-mono
git remote add origin git@github.com:TU-USUARIO/rincon-mono.git
git branch -M main
git push -u origin main
```

Antes de subir, verificá que `.env` **no** aparezca:

```bash
git status --short
git ls-files | grep -i env    # solo debe salir .env.example
```

## Deploy (Cloudflare Pages, gratis)

1. Crear el repo vacío en GitHub y hacer el push de arriba.
2. Cloudflare Pages → *Connect to Git* → elegir el repo.
3. Build command: `npm run build`. Output directory: `dist`.
4. **Environment variables** (Production y Preview):
   - `PUBLIC_SUPABASE_URL`
   - `PUBLIC_SUPABASE_ANON_KEY`
   - `NODE_VERSION` = `20`

   Son las mismas del `.env`. Si faltan, el build usa el JSON local y los cambios
   del panel no se ven.
5. Dominio propio desde *Custom domains*.

No hace falta adapter: la web es estática y el panel habla directo con Supabase.
Los redirects `/home → /` y `/admin → /panel` están en `public/_redirects`.



## PWA, agotados, horario y exportar

- **App instalable:** `public/manifest.webmanifest` (gallina) y `public/panel.webmanifest`
  (moño). Service worker en `public/sw.js`. La sección "Llevá la carta en tu celular"
  usa el evento `beforeinstallprompt`.
- **Agotado:** columna `productos.agotado`; se prende desde la pestaña Menú ("Se acabó").
- **Horario:** tabla `configuracion` (días, horas y margen de 120 min). Pestaña **Horario**.
  Fuera de horario el carrito no deja confirmar y la home muestra los horarios reales.
- **Exportar:** en Cuentas, botones Pedidos/Gastos que descargan un CSV (con BOM y `;`)
  del período elegido; se abre en Excel.


## Inicio editable

- **Más pedido:** columna `productos.mas_pedido` (índice único: solo uno). La estrella en el
  panel lo marca; su foto reemplaza la ilustración del hero con la etiqueta "El más pedido".
- **Sobre la Moño:** `configuracion.sobre_texto` y `sobre_foto_url`, editables desde Menú.
- **Estado del horario:** debajo del título, "Abrimos en…" / "Cerramos en…", calculado con la
  configuración y actualizado cada 30 segundos.


## Hora de Venezuela

Todas las fechas y horarios se calculan en `America/Caracas` (`src/lib/tiempo.ts`), sin importar
la zona horaria del visitante o del servidor: la cuenta regresiva del hero, el estado del
carrito, el filtro "Hoy" de pedidos y las fechas relativas.


## WhatsApp configurable

El número vive en `configuracion.whatsapp` y se edita en la pestaña Horario. La web lo toma en
tiempo real para "Escríbenos", el carrito y el seguimiento (`data-wa` + `normalizarNumero`).
