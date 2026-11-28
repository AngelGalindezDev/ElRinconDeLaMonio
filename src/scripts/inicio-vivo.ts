import { cuentaRegresiva, traerConfig } from '../lib/config';
import { traerProductos } from '../lib/productosCliente';

/** Hero (más pedido), estado del horario y sección "Sobre la Moño". */
export async function iniciarInicio() {
  const [cfg, productos] = await Promise.all([traerConfig(), traerProductos()]);

  // 1) "Abrimos en…" / "Cerramos en…" debajo del título
  const estado = document.querySelector<HTMLElement>('[data-estado]');
  if (estado) {
    const pintar = () => {
      const { abierto, texto } = cuentaRegresiva(cfg);
      estado.textContent = texto;
      estado.hidden = false;
      estado.classList.toggle('is-abierto', abierto);
    };
    pintar();
    setInterval(pintar, 30000);
  }

  // 2) la foto del más pedido reemplaza la ilustración
  const hero = document.querySelector<HTMLElement>('[data-hero]');
  if (hero) {
    const img = hero.querySelector('img');
    const badge = hero.querySelector<HTMLElement>('[data-badge]');
    const mas = productos?.find((p) => p.mas_pedido && p.imagen_url);
    const src = mas?.imagen_url || '';
    const fallback = hero.dataset.fallback || '';

    if (img) {
      const destino = src || fallback;
      img.removeAttribute('srcset');
      img.removeAttribute('sizes');
      if (destino && img.getAttribute('src') !== destino) img.setAttribute('src', destino);
      if (mas?.nombre) img.setAttribute('alt', mas.nombre);
    }
    if (badge) badge.hidden = !src;
  }

  // 3) "Sobre la Moño": foto y texto desde el panel
  const foto = document.querySelector<HTMLElement>('[data-sobre-foto]');
  if (foto && cfg.sobre_foto_url) {
    const img = foto.querySelector('img');
    if (img) {
      img.removeAttribute('srcset');
      img.removeAttribute('sizes');
      img.setAttribute('src', cfg.sobre_foto_url);
    }
  }

  const texto = document.querySelector<HTMLElement>('[data-sobre-texto]');
  if (texto && cfg.sobre_texto && cfg.sobre_texto.trim()) {
    texto.textContent = cfg.sobre_texto;
  }
}
