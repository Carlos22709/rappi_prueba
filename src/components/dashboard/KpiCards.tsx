"use client";

import { Activity, Hourglass, Mountain, TriangleAlert, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { Overview } from "@/lib/analytics";
import { formatCompact, formatDateTime, formatInt } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Kpi {
  label: string;
  value: string;
  exact: string;
  hint: string;
  icon: LucideIcon;
  tone: "brand" | "danger" | "warning";
}

const tones = {
  brand: "bg-brand-soft text-brand",
  danger: "bg-danger/10 text-danger",
  warning: "bg-warning/15 text-[#B5771C]",
};

export function KpiCards({ data }: { data: Overview }) {
  const { summary, incidents } = data;
  if (!summary) return null;
  const sustained = incidents.items.filter((i) => i.kind === "sustained-drop").length;

  const kpis: Kpi[] = [
    {
      label: "Visibilidad promedio",
      value: formatCompact(summary.mean),
      exact: `${formatInt(summary.mean)} tiendas visibles`,
      hint: `Ponderado por tiempo · ${summary.observedHours.toFixed(1)} h observadas`,
      icon: Activity,
      tone: "brand",
    },
    {
      label: "Pico de visibilidad",
      value: formatCompact(summary.max.value),
      exact: `${formatInt(summary.max.value)} tiendas visibles`,
      hint: formatDateTime(summary.max.t),
      icon: Mountain,
      tone: "brand",
    },
    {
      label: "Anomalías detectadas",
      value: String(incidents.summary.count),
      exact: "Caídas con recuperación (umbral heurístico)",
      hint: sustained ? `+ ${sustained} descenso(s) sostenido(s) sin clasificar` : "Sin descensos sostenidos en el rango",
      icon: TriangleAlert,
      tone: "danger",
    },
    {
      label: "Pérdida estimada",
      value: formatCompact(incidents.summary.storeHoursLost),
      exact: `${formatInt(incidents.summary.storeHoursLost)} tienda·hora`,
      hint: "Bajo la línea base previa, durante anomalías",
      icon: Hourglass,
      tone: "warning",
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {kpis.map((kpi, i) => (
        <motion.div
          key={kpi.label}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: i * 0.05 }}
          whileHover={{ y: -2 }}
          title={kpi.exact}
          className="group rounded-2xl border bg-card p-4 shadow-[0_1px_2px_rgba(32,32,50,.04),0_8px_24px_-12px_rgba(32,32,50,.10)] transition-shadow hover:shadow-[0_12px_32px_-12px_rgba(121,85,217,.28)]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">{kpi.label}</span>
            <span className={cn("grid size-7 place-items-center rounded-lg", tones[kpi.tone])}>
              <kpi.icon className="size-4" aria-hidden />
            </span>
          </div>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={kpi.value}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2 }}
              className="mt-2 text-2xl font-semibold tracking-tight tabular-nums sm:text-3xl"
            >
              {kpi.value}
            </motion.div>
          </AnimatePresence>
          <p className="mt-1 text-[0.7rem] leading-snug text-muted-foreground">{kpi.hint}</p>
        </motion.div>
      ))}
    </div>
  );
}
