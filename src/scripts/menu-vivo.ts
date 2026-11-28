import { traerProductos, type ProductoWeb } from '../lib/productosCliente';

/** Fotos locales que el build dejó en cada tarjeta, para reusarlas si el producto no tiene foto propia. */
const locales = new Map<string, string>();

function guardarLocales() {
  document.querySelectorAll<HTMLElement>('[data-producto-id]').forEach((card) => {
    const id = card.dataset.productoId;
    const src = card.querySelector('img')?.getAttribute('src');
    if (id && src && !locales.has(id)) locales.set(id, src);
  });
}

function crearTarjeta(p: ProductoWeb): HTMLElement {
  const card = document.createElement('div');
  card.className = 'producto';
  card.dataset.productoId = p.id;

  const media = document.createElement('div');
  media.className = 'producto__media';
  media.dataset.fotoId = p.id;

  const body = document.createElement('div');
  body.className = 'producto__body';

  const cat = document.createElement('span');
  cat.className = 'producto__cat';
  const name = document.createElement('h3');
  name.className = 'producto__name';
  const desc = document.createElement('p');
  desc.className = 'producto__desc';

  const foot = document.createElement('div');
  foot.className = 'producto__foot';
  const price = document.createElement('span');
  price.className = 'producto__price';
  const btn = document.createElement('button');
  btn.className = 'producto__add';
  btn.setAttribute('data-add', '');
  btn.textContent = '+ Agregar';
  foot.append(price, btn);

  body.append(cat, name, desc, foot);
  card.append(media, body);
  return card;
}

function actualizar(card: HTMLElement, p: ProductoWeb) {
  card.dataset.precio = p.precio;
  card.classList.toggle('is-agotado', Boolean(p.agotado));

  const media = card.querySelector<HTMLElement>('.producto__media');
  if (media) {
    const etiqueta = p.agotado ? 'Agotado' : p.precio_antes ? 'Oferta' : '';
    let tag = media.querySelector<HTMLElement>('.producto__tag');
    if (etiqueta && !tag) {
      tag = document.createElement('span');
      tag.className = 'producto__tag';
      media.prepend(tag);
    } else if (!etiqueta && tag) {
      tag.remove();
      tag = null;
    }
    if (tag) {
      tag.textContent = etiqueta;
      tag.classList.toggle('producto__tag--agotado', Boolean(p.agotado));
    }

    const src = p.imagen_url || locales.get(p.id) || '';
    let img = media.querySelector('img');
    if (src && img && img.getAttribute('src') !== src) {
      img.removeAttribute('srcset');
      img.removeAttribute('sizes');
      img.setAttribute('src', src);
    } else if (src && !img) {
      img = document.createElement('img');
      img.src = src;
      img.loading = 'lazy';
      img.width = 480;
      img.height = 600;
      media.appendChild(img);
    }
    if (img) img.alt = p.nombre;
  }

  const cat = card.querySelector('.producto__cat');
  if (cat) cat.textContent = p.categoria;
  const name = card.querySelector('.producto__name');
  if (name) name.textContent = p.nombre;
  const desc = card.querySelector('.producto__desc');
  if (desc) desc.textContent = p.descripcion;

  const price = card.querySelector('.producto__price');
  if (price) {
    price.textContent = p.precio;
    if (p.precio_antes) {
      const tachado = document.createElement('s');
      tachado.textContent = p.precio_antes;
      price.append(' ', tachado);
    }
  }

  const btn = card.querySelector<HTMLButtonElement>('[data-add]');
  if (btn) {
    btn.dataset.id = p.id;
    btn.dataset.nombre = p.nombre;
    btn.dataset.precio = p.precio;
    btn.disabled = Boolean(p.agotado);
    btn.textContent = p.agotado ? 'Agotado' : '+ Agregar';
    btn.setAttribute('aria-label', `Agregar ${p.nombre} al pedido`);
  }
}

/** Deja la grilla igual a la lista: actualiza, agrega, borra y reordena. */
function aplicar(grid: HTMLElement, lista: ProductoWeb[]) {
  const actuales = new Map<string, HTMLElement>();
  grid.querySelectorAll<HTMLElement>('[data-producto-id]').forEach((card) => {
    const id = card.dataset.productoId;
    if (id) actuales.set(id, card);
  });

  for (const p of lista) {
    let card = actuales.get(p.id);
    if (!card) {
      card = crearTarjeta(p);
      actuales.set(p.id, card);
    }
    actualizar(card, p);
    grid.appendChild(card); // lo mueve al final: queda en el orden de la base
  }

  const ids = new Set(lista.map((p) => p.id));
  for (const [id, card] of actuales) {
    if (!ids.has(id)) card.remove();
  }
}

export async function iniciarMenu() {
  guardarLocales();

  const lista = await traerProductos();
  if (!lista || lista.length === 0) return;

  const carta = document.querySelector<HTMLElement>('[data-grid="carta"]');
  if (carta) aplicar(carta, lista);

  const destacados = document.querySelector<HTMLElement>('[data-grid="destacados"]');
  if (destacados) {
    const top = lista.filter((p) => p.destacado).slice(0, 3);
    const seccion = destacados.closest('section') as HTMLElement | null;
    if (seccion) seccion.style.display = top.length === 0 ? 'none' : '';
    aplicar(destacados, top);
  }

  // el carrito escucha esto para refrescar su lista sin recargar
  const conImagen = lista.map((p) => {
    const img = document.querySelector<HTMLImageElement>(`[data-foto-id="${p.id}"] img`);
    return { ...p, imagen: img?.getAttribute('src') || undefined };
  });
  window.dispatchEvent(new CustomEvent('menu-actualizado', { detail: conImagen }));
}
