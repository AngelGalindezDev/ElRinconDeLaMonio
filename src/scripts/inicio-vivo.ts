import { proximoCambio, traerConfig, type Config } from '../lib/config';
import { normalizarNumero } from '../lib/whatsapp';
import { traerProductos } from '../lib/productosCliente';

/** Hero (más pedido), estado del horario y sección "Sobre la Moño". */
export async function iniciarInicio() {
  const [cfgInicial, productos] = await Promise.all([traerConfig(), traerProductos()]);
  let cfg: Config = cfgInicial;

  // 1) cuenta regresiva grande: "Abrimos en 00:57:12"
  const estado = document.querySelector<HTMLElement>('[data-estado]');
  if (estado) {
    const etiqueta = estado.querySelector<HTMLElement>('[data-estado-label]');
    const tiempo = estado.querySelector<HTMLElement>('[data-estado-tiempo]');

    const dos = (n: number) => String(n).padStart(2, '0');

    const pintar = () => {
      const { abierto, objetivo, etiqueta: texto } = proximoCambio(cfg);
      estado.hidden = false;
      estado.classList.toggle('is-abierto', abierto);

      if (etiqueta) etiqueta.textContent = texto;

      if (tiempo) {
        if (objetivo) {
          const resta = Math.max(0, objetivo.getTime() - Date.now());
          const s = Math.floor(resta / 1000);
          tiempo.textContent = `${dos(Math.floor(s / 3600))}:${dos(
            Math.floor((s % 3600) / 60),
          )}:${dos(s % 60)}`;
        } else {
          tiempo.textContent = '';
        }
      }
    };

    pintar();
    setInterval(pintar, 1000);

    // si cambian el horario desde el panel, se toma en 5 minutos
    setInterval(async () => {
      cfg = await traerConfig();
    }, 300000);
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

  // 2.5) WhatsApp del negocio en los enlaces estáticos
  if (cfg.whatsapp) {
    const numero = normalizarNumero(cfg.whatsapp);
    document.querySelectorAll<HTMLAnchorElement>('[data-wa]').forEach((a) => {
      const mensaje = a.dataset.wa || 'Hola! Quería consultar por un pedido.';
      a.href = `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
    });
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
