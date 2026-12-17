/**
 * Filtros compartidos por dashboard, API y copiloto. El esquema Zod es el
 * contrato: lo que la IA o la URL envíen se valida aquí antes de filtrar.
 */
import { z } from "zod";
import type { Sample } from "@/types/availability";
import {
  DAY_MS,
  isDateOnly,
  operationalDay,
  parseLocalDateTime,
  toLocalParts,
  weekdayOf,
} from "./time";

const DateTimeString = z
  .string()
  .refine((v) => !Number.isNaN(parseLocalDateTime(v)), "Fecha inválida (usa YYYY-MM-DD o YYYY-MM-DDTHH:mm)");

const DayString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Usa el formato YYYY-MM-DD");

export const FiltersSchema = z.object({
  /** Desde (inclusive). Sin zona = hora Colombia. */
  from: DateTimeString.optional(),
  /** Hasta (exclusivo). Si es solo fecha, incluye ese día completo. */
  to: DateTimeString.optional(),
  /** Días operativos concretos. */
  days: z.array(DayString).optional(),
  /** Franja horaria local [hourFrom, hourTo). Si hourFrom > hourTo cruza medianoche. */
  hourFrom: z.number().int().min(0).max(23).optional(),
  hourTo: z.number().int().min(1).max(24).optional(),
  /** Días de la semana: 0 = domingo … 6 = sábado. */
  weekdays: z.array(z.number().int().min(0).max(6)).optional(),
});

export type Filters = z.infer<typeof FiltersSchema>;

/** Construye un predicado sobre timestamps; se reutiliza para muestras e incidentes. */
export function createTimePredicate(filters: Filters = {}): (t: number) => boolean {
  const from = filters.from ? parseLocalDateTime(filters.from) : -Infinity;
  const to = filters.to
    ? parseLocalDateTime(filters.to) + (isDateOnly(filters.to) ? DAY_MS : 0)
    : Infinity;
  const days = filters.days?.length ? new Set(filters.days) : null;
  const weekdays = filters.weekdays?.length ? new Set(filters.weekdays) : null;
  const hourFrom = filters.hourFrom ?? 0;
  const hourTo = filters.hourTo ?? 24;
  const allHours = hourFrom === 0 && hourTo === 24;

  return (t) => {
    if (t < from || t >= to) return false;
    if (days || weekdays) {
      const day = operationalDay(t);
      if (days && !days.has(day)) return false;
      if (weekdays && !weekdays.has(weekdayOf(day))) return false;
    }
    if (!allHours) {
      const { hour } = toLocalParts(t);
      const inside =
        hourFrom < hourTo ? hour >= hourFrom && hour < hourTo : hour >= hourFrom || hour < hourTo;
      if (!inside) return false;
    }
    return true;
  };
}

export function filterSamples(samples: Sample[], filters: Filters = {}): Sample[] {
  const matches = createTimePredicate(filters);
  return samples.filter((s) => matches(s.t));
}
