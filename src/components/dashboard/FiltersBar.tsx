"use client";

import { CalendarRange, Clock, RotateCcw, Sparkles, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { Incident } from "@/types/availability";
import { Button } from "@/components/ui/button";
import type { Filters } from "@/lib/filters";
import { WEEKDAYS_SHORT, formatDateTime, formatDay } from "@/lib/format";
import { isDateOnly, operationalDay, parseLocalDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";

interface Props {
  filters: Filters;
  onChange: (filters: Filters) => void;
  /** Primer y último día del dataset (YYYY-MM-DD, hora Colombia). */
  bounds: { min: string; max: string } | null;
  featured: Incident | null;
  onExploreFeatured: () => void;
}

const fieldClass =
  "h-8 rounded-lg border border-input bg-card px-2 text-sm tabular-nums outline-none transition focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40";

export function FiltersBar({ filters, onChange, bounds, featured, onExploreFeatured }: Props) {
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  const hasFilters = Object.values(filters).some((v) => v !== undefined && !(Array.isArray(v) && v.length === 0));
  const isInterval = (filters.from && !isDateOnly(filters.from)) || (filters.to && !isDateOnly(filters.to));
  const weekdays = new Set(filters.weekdays ?? []);

  const toggleWeekday = (d: number) => {
    const next = new Set(weekdays);
    if (next.has(d)) next.delete(d);
    else next.add(d);
    set({ weekdays: next.size ? [...next].sort() : undefined });
  };

  return (
    <div className="rounded-2xl border bg-card p-3 shadow-[0_1px_2px_rgba(32,32,50,.04)]">
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <fieldset className="flex items-end gap-2">
          <legend className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <CalendarRange className="size-3.5" aria-hidden /> Rango de fechas
          </legend>
          <input
            type="date"
            aria-label="Desde"
            className={fieldClass}
            min={bounds?.min}
            max={bounds?.max}
            value={filters.from?.slice(0, 10) ?? ""}
            onChange={(e) => set({ from: e.target.value || undefined, days: undefined })}
          />
          <span className="pb-1.5 text-xs text-muted-foreground">a</span>
          <input
            type="date"
            aria-label="Hasta (inclusive)"
            className={fieldClass}
            min={bounds?.min}
            max={bounds?.max}
            value={filters.to?.slice(0, 10) ?? ""}
            onChange={(e) => set({ to: e.target.value || undefined, days: undefined })}
          />
        </fieldset>

        <fieldset className="flex items-end gap-2">
          <legend className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Clock className="size-3.5" aria-hidden /> Franja horaria
          </legend>
          <select
            aria-label="Hora inicial"
            className={fieldClass}
            value={filters.hourFrom ?? 0}
            onChange={(e) => {
              const v = Number(e.target.value);
              set({ hourFrom: v === 0 && (filters.hourTo ?? 24) === 24 ? undefined : v });
            }}
          >
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>
            ))}
          </select>
          <span className="pb-1.5 text-xs text-muted-foreground">a</span>
          <select
            aria-label="Hora final"
            className={fieldClass}
            value={filters.hourTo ?? 24}
            onChange={(e) => {
              const v = Number(e.target.value);
              set({ hourTo: v === 24 && (filters.hourFrom ?? 0) === 0 ? undefined : v });
            }}
          >
            {Array.from({ length: 24 }, (_, i) => i + 1).map((h) => (
              <option key={h} value={h}>{h === 24 ? "24:00" : `${String(h).padStart(2, "0")}:00`}</option>
            ))}
          </select>
        </fieldset>

        <fieldset>
          <legend className="mb-1 text-xs font-medium text-muted-foreground">Día de la semana</legend>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={weekdays.has(d)}
                onClick={() => toggleWeekday(d)}
                className={cn(
                  "h-8 min-w-9 rounded-lg border px-2 text-xs font-medium transition",
                  weekdays.has(d)
                    ? "border-brand bg-brand text-white shadow-sm"
                    : "border-input bg-card text-muted-foreground hover:border-brand-accent hover:text-foreground",
                )}
              >
                {WEEKDAYS_SHORT[d]}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="ml-auto flex items-center gap-2">
          {featured && (
            <Button size="sm" variant="outline" onClick={onExploreFeatured} className="border-brand-accent text-brand">
              <Sparkles /> Mayor anomalía · {formatDay(operationalDay(featured.start))}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => onChange({})} disabled={!hasFilters}>
            <RotateCcw /> Restablecer
          </Button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {(filters.days?.length || isInterval) && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="mt-3 flex flex-wrap gap-2 border-t pt-3 text-xs">
              {filters.days?.map((day) => (
                <Chip key={day} onRemove={() => set({ days: filters.days!.filter((d) => d !== day) })}>
                  Día operativo: {formatDay(day)}
                </Chip>
              ))}
              {isInterval && (
                <Chip onRemove={() => set({ from: undefined, to: undefined })}>
                  Intervalo: {filters.from ? formatDateTime(parseLocalDateTime(filters.from)) : "inicio"} →{" "}
                  {filters.to ? formatDateTime(parseLocalDateTime(filters.to)) : "fin"}
                </Chip>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Chip({ children, onRemove }: { children: React.ReactNode; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft py-1 pr-1 pl-3 font-medium text-secondary-foreground">
      {children}
      <button type="button" onClick={onRemove} aria-label="Quitar filtro" className="rounded-full p-0.5 hover:bg-white">
        <X className="size-3" />
      </button>
    </span>
  );
}
