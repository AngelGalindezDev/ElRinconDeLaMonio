import { DIAS, hora12, traerConfig } from '../lib/config';

/** Pinta los horarios de la sección "Dónde encontrarnos" con lo que está en el panel. */
export async function iniciarHorario() {
  const caja = document.querySelector<HTMLElement>('[data-horarios]');
  if (!caja) return;

  const cfg = await traerConfig();
  if (!Array.isArray(cfg.dias)) return;

  const orden = [1, 2, 3, 4, 5, 6, 0];

  caja.innerHTML = orden
    .map((dia) => {
      const h = cfg.dias.find((d) => Number(d.dia) === dia);
      const nombre = DIAS[dia];
      const texto = h ? `${hora12(h.desde)} a ${hora12(h.hasta)}` : 'Cerrado';
      return `<div><dt>${nombre.charAt(0).toUpperCase() + nombre.slice(1)}</dt><dd class="${
        h ? '' : 'is-cerrado'
      }">${texto}</dd></div>`;
    })
    .join('');
}
