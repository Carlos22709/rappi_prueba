"use client";

import { useMemo } from "react";
import type { HourProfile } from "@/types/availability";
import { formatCompact, formatInt } from "@/lib/format";
import { CHART_COLORS, EChart, type EChartOption } from "./EChart";

const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;

export function HourlyProfileChart({ hourly }: { hourly: HourProfile[] }) {
  const option = useMemo<EChartOption>(() => ({
    grid: { left: 8, right: 8, top: 16, bottom: 8, containLabel: true },
    tooltip: {
      trigger: "axis",
      axisPointer: { type: "shadow" },
      formatter: (raw: unknown) => {
        const h = hourly[(raw as { dataIndex: number }[])[0].dataIndex];
        if (h.mean == null) return `<b>${hourLabel(h.hour)}</b><br/>Sin monitoreo en esta franja`;
        const inc = h.incidents ? `<br/><span style="color:${CHART_COLORS.danger}">${h.incidents} anomalía(s) iniciaron aquí</span>` : "";
        return `<b>${hourLabel(h.hour)} – ${hourLabel((h.hour + 1) % 24)}</b><br/>Promedio ${formatInt(h.mean)}<br/>` +
          `<span style="color:${CHART_COLORS.muted}">mín ${formatCompact(h.min!)} · máx ${formatCompact(h.max!)}</span>${inc}`;
      },
    },
    xAxis: {
      type: "category",
      data: hourly.map((h) => String(h.hour).padStart(2, "0")),
      axisTick: { show: false },
      axisLine: { lineStyle: { color: CHART_COLORS.grid } },
      axisLabel: { color: CHART_COLORS.muted, interval: 1 },
    },
    yAxis: {
      type: "value",
      axisLabel: { color: CHART_COLORS.muted, formatter: (v: number) => formatCompact(v) },
      splitLine: { lineStyle: { color: CHART_COLORS.grid } },
    },
    series: [{
      type: "bar",
      barMaxWidth: 18,
      data: hourly.map((h) => ({
        value: h.mean,
        itemStyle: {
          color: h.incidents ? CHART_COLORS.danger : CHART_COLORS.brand,
          opacity: h.incidents ? 0.85 : 0.9,
          borderRadius: [4, 4, 0, 0],
        },
      })),
      emphasis: { itemStyle: { color: CHART_COLORS.accent } },
    }],
  }), [hourly]);

  return <EChart option={option} className="h-[260px] w-full" ariaLabel="Perfil promedio de visibilidad por hora" />;
}
