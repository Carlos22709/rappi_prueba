"use client";

import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { BarChart, HeatmapChart, LineChart } from "echarts/charts";
import {
  DataZoomComponent,
  GridComponent,
  MarkAreaComponent,
  TooltipComponent,
  VisualMapComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";

// Registro modular: solo lo que usamos (reduce el bundle frente a `import "echarts"`).
echarts.use([
  LineChart, BarChart, HeatmapChart,
  GridComponent, TooltipComponent, VisualMapComponent, MarkAreaComponent, DataZoomComponent,
  CanvasRenderer,
]);

export type EChartOption = echarts.EChartsCoreOption;

export const CHART_COLORS = {
  brand: "#7955D9",
  accent: "#A998EC",
  soft: "#EFEAFC",
  text: "#202032",
  muted: "#6B6B80",
  grid: "#ECECF2",
  danger: "#E85D68",
  warning: "#E9A23B",
  success: "#24A876",
};

/** Estilo común: tipografía Geist, tooltips claros, animación corta. */
export const baseOption: EChartOption = {
  textStyle: { fontFamily: "var(--font-geist-sans), system-ui, sans-serif", color: CHART_COLORS.text },
  animationDuration: 450,
  animationDurationUpdate: 350,
  tooltip: {
    backgroundColor: "#FFFFFF",
    borderColor: "#E6E6EE",
    borderWidth: 1,
    padding: [8, 12],
    textStyle: { color: CHART_COLORS.text, fontSize: 12 },
    extraCssText: "box-shadow: 0 8px 24px rgba(32,32,50,.10); border-radius: 10px;",
  },
};

interface EChartProps {
  option: EChartOption;
  className?: string;
  onClick?: (params: echarts.ECElementEvent) => void;
  ariaLabel: string;
  /** Alto en px cuando depende de los datos (p. ej. filas del mapa de calor). */
  height?: number;
}

/** Contenedor mínimo de ECharts: init, actualización, resize y limpieza. */
export function EChart({ option, className, onClick, ariaLabel, height }: EChartProps) {
  const ref = useRef<HTMLDivElement>(null);
  const chart = useRef<echarts.ECharts | null>(null);
  const clickRef = useRef(onClick);

  useEffect(() => {
    clickRef.current = onClick;
  }, [onClick]);

  useEffect(() => {
    if (!ref.current) return;
    const instance = echarts.init(ref.current, undefined, { renderer: "canvas" });
    chart.current = instance;
    instance.on("click", (p) => clickRef.current?.(p as echarts.ECElementEvent));
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      instance.dispose();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    chart.current?.setOption({ ...baseOption, ...option }, { notMerge: true });
  }, [option]);

  return <div ref={ref} role="img" aria-label={ariaLabel} className={className} style={height ? { height } : undefined} />;
}
