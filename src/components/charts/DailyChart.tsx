"use client";

import { useMemo } from "react";
import type { DaySummary } from "@/types/availability";
import { formatCompact, formatDay, formatInt, formatPct } from "@/lib/format";
import { CHART_COLORS, EChart, type EChartOption } from "./EChart";

export function DailyChart({ daily, onSelectDay }: { daily: DaySummary[]; onSelectDay: (day: string) => void }) {
  const option = useMemo<EChartOption>(() => ({
    grid: { left: 8, right: 8, top: 28, bottom: 8, containLabel: true },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      formatter: (raw: unknown) => {
        const d = daily[(raw as { dataIndex: number }[])[0].dataIndex];
        const change = d.meanChangePct == null ? "" : `<br/>vs. día anterior: ${d.meanChangePct >= 0 ? "+" : ""}${formatPct(d.meanChangePct)}`;
        const partial = d.partial ? `<br/><span style="color:${CHART_COLORS.warning}">Día parcial: ${d.observedHours.toFixed(1)} h observadas</span>` : "";
        const inc = d.incidents ? `<br/><span style="color:${CHART_COLORS.danger}">${d.incidents} anomalía(s) estimada(s)</span>` : "";
        return `<b>${formatDay(d.day)}</b><br/>Promedio ${formatInt(d.mean)}<br/>Pico ${formatInt(d.peak.value)}${change}${partial}${inc}` +
          `<br/><span style="color:${CHART_COLORS.muted}">Clic para explorar el día</span>`;
      },
    },
    xAxis: {
      type: "category",
      data: daily.map((d) => formatDay(d.day)),
      axisTick: { show: false },
      axisLine: { lineStyle: { color: CHART_COLORS.grid } },
      axisLabel: { color: CHART_COLORS.muted, interval: 0, rotate: daily.length > 7 ? 35 : 0, fontSize: 11 },
    },
    yAxis: {
      type: "value",
      axisLabel: { color: CHART_COLORS.muted, formatter: (v: number) => formatCompact(v) },
      splitLine: { lineStyle: { color: CHART_COLORS.grid } },
    },
    series: [
      {
        type: "bar",
        name: "Promedio",
        barMaxWidth: 34,
        cursor: "pointer",
        data: daily.map((d) => ({
          value: Math.round(d.mean),
          itemStyle: {
            color: d.partial ? CHART_COLORS.soft : CHART_COLORS.brand,
            borderColor: d.partial ? CHART_COLORS.accent : undefined,
            borderType: "dashed",
            borderWidth: d.partial ? 1.5 : 0,
            borderRadius: [6, 6, 0, 0],
          },
        })),
      },
      {
        type: "line",
        name: "Pico",
        data: daily.map((d) => d.peak.value),
        symbol: "circle",
        symbolSize: 7,
        lineStyle: { color: CHART_COLORS.accent, width: 2, type: "dashed" },
        itemStyle: { color: CHART_COLORS.accent },
      },
    ],
  }), [daily]);

  return (
    <EChart
      option={option}
      className="h-[260px] w-full"
      ariaLabel="Comparación de visibilidad promedio y pico por día"
      onClick={(p) => daily[p.dataIndex] && onSelectDay(daily[p.dataIndex].day)}
    />
  );
}
