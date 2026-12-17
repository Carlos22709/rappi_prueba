/**
 * Utilidades de tiempo. Los encabezados del CSV vienen en hora de Colombia
 * (GMT-0500). Colombia no tiene horario de verano, así que un offset fijo es
 * exacto y evita depender de librerías de zonas horarias.
 */

export const TIMEZONE = "America/Bogota";
export const UTC_OFFSET = "-05:00";
export const MINUTE_MS = 60_000;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;
const OFFSET_MS = -5 * HOUR_MS;

/** Intervalo nominal de muestreo del export de SignalFx. */
export const SAMPLE_INTERVAL_MS = 10_000;

/**
 * El monitoreo se pausa cada noche (~00:06 → ~06:11). El "día operativo"
 * empieza a las 04:00 para que los minutos posteriores a medianoche cuenten
 * en el día que están cerrando y no como un fragmento del día siguiente.
 */
export const OPERATIONAL_DAY_START_HOUR = 4;

export interface LocalParts {
  /** Fecha calendario local YYYY-MM-DD. */
  date: string;
  hour: number;
  minute: number;
  /** 0 = domingo … 6 = sábado. */
  weekday: number;
}

export function toLocalParts(t: number): LocalParts {
  const d = new Date(t + OFFSET_MS);
  return {
    date: d.toISOString().slice(0, 10),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    weekday: d.getUTCDay(),
  };
}

/** Día operativo (YYYY-MM-DD) al que pertenece un instante. */
export function operationalDay(t: number): string {
  return new Date(t + OFFSET_MS - OPERATIONAL_DAY_START_HOUR * HOUR_MS)
    .toISOString()
    .slice(0, 10);
}

/** Día de la semana de una fecha YYYY-MM-DD (0 = domingo). */
export function weekdayOf(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

/**
 * Desplaza un instante para que, leído como UTC, muestre la hora de Colombia.
 * Se usa con gráficas configuradas en UTC para que el eje no dependa del
 * huso horario del navegador.
 */
export function toColombiaWallClock(t: number): number {
  return t + OFFSET_MS;
}

/** "2026-02-10 15:24:10" en hora Colombia. */
export function formatLocal(t: number): string {
  return new Date(t + OFFSET_MS).toISOString().slice(0, 19).replace("T", " ");
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const HAS_ZONE = /(Z|[+-]\d{2}:?\d{2})$/i;

export function isDateOnly(value: string): boolean {
  return DATE_ONLY.test(value.trim());
}

/**
 * Convierte texto a epoch ms. Sin zona explícita se interpreta en hora
 * Colombia: "2026-02-10", "2026-02-10T15:00", "2026-02-10 15:00:30".
 * Devuelve NaN si no es una fecha válida.
 */
export function parseLocalDateTime(value: string): number {
  const v = value.trim();
  if (DATE_ONLY.test(v)) return Date.parse(`${v}T00:00:00${UTC_OFFSET}`);
  if (HAS_ZONE.test(v)) return Date.parse(v);
  return Date.parse(`${v.replace(" ", "T")}${UTC_OFFSET}`);
}
