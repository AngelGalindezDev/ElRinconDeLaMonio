export type DiaHorario = { dia: number; desde: string; hasta: string };

export type Config = {
  abierto: boolean;
  forzar_abierto?: boolean;
  dias: DiaHorario[];
  margen_minutos: number;
  sobre_texto?: string | null;
  sobre_foto_url?: string | null;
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
      `${url}/rest/v1/configuracion?select=abierto,forzar_abierto,dias,margen_minutos,sobre_texto,sobre_foto_url&id=eq.1`,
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
  for (let salto = incluirHoy ? 0 : 1; salto <= 8; salto++) {
    const fecha = new Date(ahora);
    fecha.setDate(fecha.getDate() + salto);
    const dia = fecha.getDay();
    const horario = cfg.dias.find((d) => Number(d.dia) === dia);
    if (!horario) continue;
    const cuando =
      salto === 0 ? 'hoy' : salto === 1 ? 'mañana' : `el ${DIAS[dia]}`;
    return `${cuando} a las ${hora12(horario.desde)}`;
  }
  return '';
}

export function estadoHorario(cfg: Config, ahora = new Date()) {
  if (cfg.forzar_abierto) return { abierto: true, mensaje: '' };

  if (!cfg.abierto) {
    return { abierto: false, mensaje: 'Hoy no estamos tomando pedidos.' };
  }

  const dia = ahora.getDay();
  const horario = cfg.dias.find((d) => Number(d.dia) === dia);
  const minutos = ahora.getHours() * 60 + ahora.getMinutes();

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

function fmtMinutos(min: number) {
  if (min <= 0) return 'menos de 1 min';
  const dias = Math.floor(min / 1440);
  if (dias >= 1) return `${dias} ${dias === 1 ? 'día' : 'días'}`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h > 0) return `${h} h${m ? ` ${m} min` : ''}`;
  return `${m} min`;
}

/** Cuenta regresiva para el hero: "Cerramos en 1 h 20 min" / "Abrimos en 45 min". */
export function cuentaRegresiva(cfg: Config, ahora = new Date()) {
  if (cfg.forzar_abierto) return { abierto: true, texto: 'Abierto ahora' };
  if (!cfg.abierto) return { abierto: false, texto: 'Pedidos pausados por ahora' };

  const dia = ahora.getDay();
  const horario = cfg.dias.find((d) => Number(d.dia) === dia);
  const min = ahora.getHours() * 60 + ahora.getMinutes();

  if (!horario) {
    const cuando = proxima(cfg, ahora, false);
    return { abierto: false, texto: cuando ? `Hoy cerrado · abrimos ${cuando}` : 'Hoy cerrado' };
  }

  const abre = minutosDe(horario.desde);
  const cierra = minutosDe(horario.hasta);
  const limite = cierra - Math.max(0, cfg.margen_minutos);

  if (min < abre) {
    return { abierto: false, texto: `Abrimos en ${fmtMinutos(abre - min)}` };
  }
  if (min < limite) {
    return { abierto: true, texto: `Cerramos en ${fmtMinutos(limite - min)}` };
  }

  const cuando = proxima(cfg, ahora, false);
  return {
    abierto: false,
    texto: cuando ? `Ya cerramos · abrimos ${cuando}` : 'Ya cerramos por hoy',
  };
}

/** Próximo cambio de estado con la hora exacta, para la cuenta regresiva. */
export function proximoCambio(cfg: Config, ahora = new Date()) {
  if (cfg.forzar_abierto) {
    return { abierto: true, objetivo: null as Date | null, etiqueta: 'Abierto ahora' };
  }
  if (!cfg.abierto) {
    return { abierto: false, objetivo: null as Date | null, etiqueta: 'Pedidos pausados' };
  }

  const aFecha = (base: Date, hhmm: string) => {
    const [h, m] = String(hhmm).split(':').map(Number);
    const f = new Date(base);
    f.setHours(h || 0, m || 0, 0, 0);
    return f;
  };

  const dia = ahora.getDay();
  const horario = cfg.dias.find((d) => Number(d.dia) === dia);
  const min = ahora.getHours() * 60 + ahora.getMinutes();

  if (horario) {
    const abre = minutosDe(horario.desde);
    const cierra = minutosDe(horario.hasta);
    const limite = cierra - Math.max(0, cfg.margen_minutos);

    if (min < abre) {
      return { abierto: false, objetivo: aFecha(ahora, horario.desde), etiqueta: 'Abrimos en' };
    }
    if (min < limite) {
      const cierre = new Date(ahora);
      cierre.setHours(0, 0, 0, 0);
      cierre.setMinutes(limite);
      return { abierto: true, objetivo: cierre, etiqueta: 'Cerramos en' };
    }
  }

  for (let salto = 1; salto <= 8; salto++) {
    const f = new Date(ahora);
    f.setDate(f.getDate() + salto);
    const h = cfg.dias.find((d) => Number(d.dia) === f.getDay());
    if (!h) continue;
    return { abierto: false, objetivo: aFecha(f, h.desde), etiqueta: 'Abrimos en' };
  }

  return { abierto: false, objetivo: null as Date | null, etiqueta: 'Cerrado' };
}
