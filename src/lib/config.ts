import { diaSemanaISO, fechaCaracas, medianocheCaracas, partesCaracas, sumarDias } from './tiempo';

export type DiaHorario = { dia: number; desde: string; hasta: string };

export type Config = {
  abierto: boolean;
  forzar_abierto?: boolean;
  dias: DiaHorario[];
  margen_minutos: number;
  sobre_texto?: string | null;
  sobre_foto_url?: string | null;
  whatsapp?: string | null;
};

export const DIAS = [
  'domingo',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábado',
];

export const CONFIG_DEF: Config = {
  abierto: true,
  forzar_abierto: false,
  dias: [
    { dia: 5, desde: '16:00', hasta: '23:00' },
    { dia: 6, desde: '16:00', hasta: '23:00' },
    { dia: 0, desde: '16:00', hasta: '23:00' },
  ],
  margen_minutos: 120,
};

export async function traerConfig(): Promise<Config> {
  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return CONFIG_DEF;

  try {
    const res = await fetch(
      `${url}/rest/v1/configuracion?select=abierto,forzar_abierto,dias,margen_minutos,sobre_texto,sobre_foto_url,whatsapp&id=eq.1`,
      {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: 'no-store',
      },
    );
    if (!res.ok) return CONFIG_DEF;
    const filas = await res.json();
    const c = Array.isArray(filas) ? filas[0] : null;
    if (!c) return CONFIG_DEF;
    return {
      abierto: c.abierto !== false,
      forzar_abierto: c.forzar_abierto === true,
      dias: Array.isArray(c.dias) ? (c.dias as DiaHorario[]) : CONFIG_DEF.dias,
      margen_minutos: Number(c.margen_minutos) || 0,
      sobre_texto: typeof c.sobre_texto === 'string' ? c.sobre_texto : null,
      sobre_foto_url: typeof c.sobre_foto_url === 'string' ? c.sobre_foto_url : null,
      whatsapp: typeof c.whatsapp === 'string' ? c.whatsapp : null,
    };
  } catch {
    return CONFIG_DEF;
  }
}

export function hora12(hhmm: string) {
  const [h, m] = String(hhmm || '0:0').split(':').map(Number);
  const sufijo = h >= 12 ? 'p. m.' : 'a. m.';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m || 0).padStart(2, '0')} ${sufijo}`;
}

function minutosDe(hhmm: string) {
  const [h, m] = String(hhmm || '0:0').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** Próximo día con horario a partir de mañana (o de hoy si todavía no abrió). */
function proxima(cfg: Config, ahora: Date, incluirHoy: boolean) {
  const hoy = fechaCaracas(ahora);
  for (let salto = incluirHoy ? 0 : 1; salto <= 8; salto++) {
    const dia = diaSemanaISO(sumarDias(hoy, salto));
    const horario = cfg.dias.find((d) => Number(d.dia) === dia);
    if (!horario) continue;
    const cuando = salto === 0 ? 'hoy' : salto === 1 ? 'mañana' : `el ${DIAS[dia]}`;
    return `${cuando} a las ${hora12(horario.desde)}`;
  }
  return '';
}

export function estadoHorario(cfg: Config, ahora = new Date()) {
  if (cfg.forzar_abierto) return { abierto: true, mensaje: '' };

  if (!cfg.abierto) {
    return { abierto: false, mensaje: 'Hoy no estamos tomando pedidos.' };
  }

  const { dia, minutos } = partesCaracas(ahora);
  const horario = cfg.dias.find((d) => Number(d.dia) === dia);

  if (!horario) {
    const cuando = proxima(cfg, ahora, false);
    return {
      abierto: false,
      mensaje: cuando ? `Hoy cerrado. Abrimos ${cuando}` : 'Hoy cerrado.',
    };
  }

  const abre = minutosDe(horario.desde);
  const cierra = minutosDe(horario.hasta);
  const limite = cierra - Math.max(0, cfg.margen_minutos);

  if (minutos < abre) {
    return {
      abierto: false,
      mensaje: `Todavía no abrimos. Hoy tomamos pedidos desde las ${hora12(horario.desde)}`,
    };
  }

  if (minutos >= limite) {
    const cuando = proxima(cfg, ahora, false);
    return {
      abierto: false,
      mensaje: `Ya cerramos los pedidos de hoy. Volvemos ${cuando}`,
    };
  }

  return { abierto: true, mensaje: '' };
}

/** Próximo cambio de estado con la hora exacta, para la cuenta regresiva. */
export function proximoCambio(cfg: Config, ahora = new Date()) {
  if (cfg.forzar_abierto) {
    return { abierto: true, objetivo: null as Date | null, etiqueta: 'Abierto ahora' };
  }
  if (!cfg.abierto) {
    return { abierto: false, objetivo: null as Date | null, etiqueta: 'Pedidos pausados' };
  }

  // la meta es un instante fijo (medianoche de Caracas + minutos), así el reloj avanza
  const { dia, minutos: min } = partesCaracas(ahora);
  const base = medianocheCaracas(ahora).getTime();
  const objetivo = (minutosObjetivo: number, salto: number) =>
    new Date(base + (salto * 1440 + minutosObjetivo) * 60000);

  const horario = cfg.dias.find((d) => Number(d.dia) === dia);

  if (horario) {
    const abre = minutosDe(horario.desde);
    const cierra = minutosDe(horario.hasta);
    const limite = cierra - Math.max(0, cfg.margen_minutos);

    if (min < abre) {
      return { abierto: false, objetivo: objetivo(abre, 0), etiqueta: 'Abrimos en' };
    }
    if (min < limite) {
      return { abierto: true, objetivo: objetivo(limite, 0), etiqueta: 'Cerramos en' };
    }
  }

  const hoy = fechaCaracas(ahora);
  for (let salto = 1; salto <= 8; salto++) {
    const diaSiguiente = diaSemanaISO(sumarDias(hoy, salto));
    const h = cfg.dias.find((d) => Number(d.dia) === diaSiguiente);
    if (!h) continue;
    const [hh, mm] = String(h.desde).split(':').map(Number);
    return {
      abierto: false,
      objetivo: objetivo((hh || 0) * 60 + (mm || 0), salto),
      etiqueta: 'Abrimos en',
    };
  }

  return { abierto: false, objetivo: null as Date | null, etiqueta: 'Cerrado' };
}
