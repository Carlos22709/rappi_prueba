/** Formatos de presentación (es-CO, hora de Colombia). Sin lógica de negocio. */
import { MINUTE_MS, TIMEZONE } from "./time";

const compact = new Intl.NumberFormat("es-CO", { notation: "compact", maximumFractionDigits: 2 });
const integer = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 0 });
const dateTime = new Intl.DateTimeFormat("es-CO", {
  timeZone: TIMEZONE, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false,
});
const dateOnly = new Intl.DateTimeFormat("es-CO", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });

export const formatCompact = (n: number) => compact.format(n);
export const formatInt = (n: number) => integer.format(n);
export const formatPct = (ratio: number, digits = 1) =>
  `${(ratio * 100).toLocaleString("es-CO", { maximumFractionDigits: digits })} %`;
/** Instante → "10 feb, 15:25" en hora Colombia. */
export const formatDateTime = (t: number) => dateTime.format(t);
/** Día operativo "2026-02-10" → "mar, 10 feb". */
export const formatDay = (day: string) => dateOnly.format(new Date(`${day}T00:00:00Z`));

export function formatDuration(ms: number): string {
  const minutes = Math.round(ms / MINUTE_MS);
  if (minutes < 1) return `${Math.round(ms / 1000)} s`;
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export const WEEKDAYS_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
