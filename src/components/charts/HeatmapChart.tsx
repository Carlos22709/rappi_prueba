"use client";

import { useMemo } from "react";
import type { HeatmapCell } from "@/types/availability";
import { formatDay, formatInt } from "@/lib/format";
import { OPERATIONAL_DAY_START_HOUR } from "@/lib/time";
import { CHART_COLORS, EChart, type EChartOption } from "./EChart";

/** Orden de horas según el día operativo (04:00 → 03:59). */
const operationalOrder = (h: number) => (h - OPERATIONAL_DAY_START_HOUR + 24) % 24;

export function HeatmapChart({ cells, onSelectDay }: { cells: HeatmapCell[]; onSelectDay: (day: string) => void }) {
  const { option, days } = useMemo(() => {
    const days = [...new Set(cells.map((c) => c.day))].sort().reverse();
    const hours = [...new Set(cells.map((c) => c.hour))].sort((a, b) => operationalOrder(a) - operationalOrder(b));
    const max = Math.max(0, ...cells.map((c) => c.mean));

    const option: EChartOption = {
      grid: { left: 8, right: 8, top: 8, bottom: 44, containLabel: true },
      tooltip: {
        formatter: (p: { value: [number, number, number] }) => {
          const [x, y, v] = p.value;
          const h = hours[x];
          return `<b>${formatDay(days[y])}</b> · ${String(h).padStart(2, "0")}:00<br/>Promedio ${formatInt(v)}<br/>` +
            `<span style="color:${CHART_COLORS.muted}">Clic para explorar el día</span>`;
        },
      },
      xAxis: {
        type: "category",
        data: hours.map((h) => String(h).padStart(2, "0")),
        splitArea: { show: false },
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: { color: CHART_COLORS.muted },
      },
      yAxis: {
        type: "category",
        data: days.map(formatDay),
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: { color: CHART_COLORS.muted },
      },
      visualMap: {
        min: 0,
        max,
        calculable: false,
        orient: "horizontal",
        left: "center",
        bottom: 0,
        itemHeight: 140,
        itemWidth: 10,
        text: ["Más visibles", "Menos"],
        textStyle: { color: CHART_COLORS.muted, fontSize: 11 },
        inRange: { color: ["#F4F1FD", "#D9CEF7", CHART_COLORS.accent, CHART_COLORS.brand, "#3E2A85"] },
      },
      series: [{
        type: "heatmap",
        data: cells.map((c) => [hours.indexOf(c.hour), days.indexOf(c.day), Math.round(c.mean)]),
        itemStyle: { borderColor: "#FFFFFF", borderWidth: 2, borderRadius: 4 },
        emphasis: { itemStyle: { borderColor: CHART_COLORS.text, borderWidth: 1 } },
        cursor: "pointer",
      }],
    };
    return { option, days };
  }, [cells]);

  return (
    <EChart
      option={option}
      className="w-full"
      height={Math.min(380, 96 + days.length * 26)}
      ariaLabel="Mapa de calor de visibilidad por día y hora"
      onClick={(p) => {
        const y = (p.value as number[])[1];
        if (days[y]) onSelectDay(days[y]);
      }}
    />
  );
}
