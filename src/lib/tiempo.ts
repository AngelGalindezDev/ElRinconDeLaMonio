export const TZ = 'America/Caracas';

const DIAS_SEMANA: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

/** Día de la semana (0=domingo) y minutos desde medianoche, en hora de Venezuela. */
export function partesCaracas(fecha: Date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: TZ,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const partes: Record<string, string> = {};
  for (const p of fmt.formatToParts(fecha)) partes[p.type] = p.value;

  let hora = Number(partes.hour);
  if (hora === 24) hora = 0;

  return { dia: DIAS_SEMANA[partes.weekday] ?? 0, minutos: hora * 60 + Number(partes.minute) };
}

/** Fecha YYYY-MM-DD en hora de Venezuela. */
export function fechaCaracas(fecha: Date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(fecha);
}

/** Medianoche de Venezuela (UTC-4, sin horario de verano) como instante exacto. */
export function medianocheCaracas(fecha: Date = new Date()) {
  return new Date(`${fechaCaracas(fecha)}T04:00:00.000Z`);
}

/** Suma días a una fecha YYYY-MM-DD (sin líos de zona horaria). */
export function sumarDias(iso: string, dias: number) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  t.setUTCDate(t.getUTCDate() + dias);
  return t.toISOString().slice(0, 10);
}

/** Diferencia en días entre dos fechas YYYY-MM-DD. */
export function diasEntre(desdeISO: string, hastaISO: string) {
  const a = Date.parse(`${desdeISO}T00:00:00Z`);
  const b = Date.parse(`${hastaISO}T00:00:00Z`);
  return Math.round((b - a) / 86400000);
}

export function diaSemanaISO(iso: string) {
  return new Date(`${iso}T12:00:00Z`).getUTCDay();
}
