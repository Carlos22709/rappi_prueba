"use client";

import { CalendarClock, CircleSlash, Database, MoonStar, ShieldCheck, Unplug } from "lucide-react";
import type { ReactNode } from "react";
import type { Overview } from "@/lib/analytics";
import { formatDateTime, formatDay, formatDuration, formatInt } from "@/lib/format";
import { Section } from "./Section";

function Row({ icon, label, value, children }: { icon: ReactNode; label: string; value: string; children?: ReactNode }) {
  return (
    <div className="flex gap-3 border-t py-2.5 first:border-t-0 first:pt-0">
      <span className="mt-0.5 text-muted-foreground">{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-sm">{label}</span>
          <span className="text-sm font-semibold tabular-nums">{value}</span>
        </div>
        {children && <div className="mt-0.5 text-xs text-muted-foreground">{children}</div>}
      </div>
    </div>
  );
}

export function DataQualityCard({ data }: { data: Overview }) {
  const { quality, daily, summary } = data;
  const partialDays = daily.filter((d) => d.partial);
  const icon = "size-4";

  return (
    <Section title="Calidad y cobertura" description="Del dataset completo; la cobertura es del rango filtrado." icon={ShieldCheck}>
      <Row icon={<Database className={icon} />} label="Puntos únicos" value={formatInt(quality.uniquePoints)}>
        {quality.sourceFiles} archivos · {formatInt(quality.duplicatePoints)} duplicados eliminados ·{" "}
        {quality.conflictingPoints} conflictos · {quality.invalidPoints} celdas inválidas
      </Row>
      <Row icon={<CalendarClock className={icon} />} label="Cobertura del rango" value={`${(summary?.observedHours ?? 0).toFixed(1)} h`}>
        Horas con datos en la selección actual (muestras cada 10 s).
      </Row>
      <Row icon={<MoonStar className={icon} />} label="Pausas nocturnas" value={String(quality.overnightGaps)}>
        Sin monitoreo ~00:06 – 06:11. Es ausencia de datos, no visibilidad cero: la línea se corta.
      </Row>
      <Row icon={<Unplug className={icon} />} label="Huecos de datos" value={`${quality.missingGaps.length} · ${formatDuration(quality.missingMs)}`}>
        <ul className="mt-1 space-y-0.5">
          {quality.missingGaps.map((g) => (
            <li key={g.start} className="tabular-nums">
              {formatDateTime(g.start)} → {formatDuration(g.durationMs)}
            </li>
          ))}
        </ul>
      </Row>
      <Row icon={<CircleSlash className={icon} />} label="Valores en cero" value={String(quality.zeroSamples)}>
        Observaciones reales con 0 tiendas visibles (al inicio/cierre del monitoreo), distintas de un hueco.
      </Row>
      <Row
        icon={<CalendarClock className={icon} />}
        label="Días parciales"
        value={partialDays.length ? String(partialDays.length) : "0"}
      >
        {partialDays.length
          ? partialDays.map((d) => `${formatDay(d.day)} (${d.observedHours.toFixed(1)} h)`).join(" · ")
          : "Todos los días del rango tienen cobertura típica."}
      </Row>
    </Section>
  );
}
