"use client";

import { useMemo } from "react";
import type { Gap, Incident, SeriesPoint } from "@/types/availability";
import { formatCompact, formatDuration, formatInt, formatPct } from "@/lib/format";
import { toColombiaWallClock } from "@/lib/time";
import { CHART_COLORS, EChart, type EChartOption } from "./EChart";

// Las marcas de tiempo se desplazan a "reloj de Colombia" y la gráfica usa UTC:
// el eje muestra siempre hora Colombia, sin importar el huso del navegador.
const utcDateTime = new Intl.DateTimeFormat("es-CO", {
  timeZone: "UTC", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false,
});
const utcTime = new Intl.DateTimeFormat("es-CO", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", hour12: false });
const utcDay = new Intl.DateTimeFormat("es-CO", { timeZone: "UTC", day: "numeric", month: "short" });

interface Props {
  points: SeriesPoint[];
  bucketMs: number;
  incidents: Incident[];
  missingGaps: Gap[];
}

export function TimeSeriesChart({ points, bucketMs, incidents, missingGaps }: Props) {
  const option = useMemo<EChartOption>(() => {
    // Inserta null en los saltos para que la línea se corte (hueco ≠ cero).
    const data: (number | null)[][] = [];
    points.forEach((p, i) => {
      const prev = points[i - 1];
      if (prev && p.t - prev.t > bucketMs * 1.5) data.push([toColombiaWallClock(prev.t + bucketMs), null]);
      data.push([toColombiaWallClock(p.t), p.mean, p.min, p.max]);
    });

    const first = points[0]?.t ?? 0;
    const last = (points.at(-1)?.t ?? 0) + bucketMs;
    const spanDays = (last - first) / 86_400_000;
    const area = (start: number, end: number, color: string, label: string) => [
      { xAxis: toColombiaWallClock(start), itemStyle: { color }, name: label },
      { xAxis: toColombiaWallClock(end) },
    ];

    return {
      useUTC: true,
      grid: { left: 8, right: 16, top: 24, bottom: 56, containLabel: true },
      tooltip: {
        trigger: "axis",
        formatter: (raw: unknown) => {
          const [p] = raw as { value: (number | null)[] }[];
          const [t, mean, min, max] = p.value;
          if (mean == null || t == null) return "Sin datos";
          const range = bucketMs > 10_000 ? `<br/><span style="color:${CHART_COLORS.muted}">mín ${formatCompact(min!)} · máx ${formatCompact(max!)}</span>` : "";
          return `<b>${utcDateTime.format(t)}</b><br/>${formatInt(mean)} tiendas visibles${range}`;
        },
      },
      xAxis: {
        type: "time",
        axisLine: { lineStyle: { color: CHART_COLORS.grid } },
        axisLabel: {
          color: CHART_COLORS.muted,
          hideOverlap: true,
          formatter: (v: number) => (spanDays > 2 ? utcDay.format(v) : utcTime.format(v)),
        },
        splitLine: { show: false },
      },
      yAxis: {
        type: "value",
        axisLabel: { color: CHART_COLORS.muted, formatter: (v: number) => formatCompact(v) },
        splitLine: { lineStyle: { color: CHART_COLORS.grid } },
      },
      dataZoom: [
        { type: "inside", filterMode: "none" },
        { type: "slider", height: 22, bottom: 8, borderColor: "transparent", fillerColor: "rgba(121,85,217,.12)",
          handleStyle: { color: CHART_COLORS.brand }, labelFormatter: (v: number) => utcDateTime.format(v),
          dataBackground: { lineStyle: { color: CHART_COLORS.accent }, areaStyle: { color: CHART_COLORS.soft } } },
      ],
      series: [
        {
          type: "line",
          name: "Tiendas visibles",
          data,
          showSymbol: false,
          connectNulls: false,
          sampling: "lttb",
          lineStyle: { width: 2, color: CHART_COLORS.brand },
          itemStyle: { color: CHART_COLORS.brand },
          areaStyle: {
            color: { type: "linear", x: 0, y: 0, x2: 0, y2: 1,
              colorStops: [{ offset: 0, color: "rgba(121,85,217,.22)" }, { offset: 1, color: "rgba(121,85,217,0)" }] },
          },
          markArea: {
            silent: false,
            label: { show: false },
            tooltip: {
              formatter: (p: { name: string }) => p.name,
            },
            data: [
              ...incidents.map((inc) =>
                area(inc.start, inc.end,
                  inc.kind === "incident" ? "rgba(232,93,104,.16)" : "rgba(233,162,59,.10)",
                  inc.kind === "incident"
                    ? `<b>Anomalía estimada</b><br/>Caída ${formatPct(inc.depthPct)} · ${formatDuration(inc.durationMs)}`
                    : `<b>Descenso sostenido</b><br/>Sin recuperación en la ventana observada`),
              ),
              // Solo huecos contiguos a datos visibles (los filtros pueden excluir esa franja).
              ...missingGaps.filter((g) => points.some((p) => p.t <= g.start && g.start < p.t + bucketMs)).map((g) =>
                area(g.start + 10_000, g.end, "rgba(107,107,128,.10)", `<b>Sin datos</b><br/>Hueco de monitoreo de ${formatDuration(g.durationMs)}`),
              ),
            ],
          },
        },
      ],
    };
  }, [points, bucketMs, incidents, missingGaps]);

  return <EChart option={option} className="h-[320px] w-full" ariaLabel="Evolución temporal de tiendas visibles" />;
}
