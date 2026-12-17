import { CHART_COLORS } from "@/components/charts/EChart";

const COLORS = { danger: CHART_COLORS.danger, warning: CHART_COLORS.warning, muted: CHART_COLORS.muted };

/**
 * Cuadradito con el color que usa el gráfico. `area` imita las franjas
 * translúcidas de la serie temporal; `solid`, las barras.
 */
export function Swatch({ color, variant = "area" }: { color: keyof typeof COLORS; variant?: "area" | "solid" }) {
  const hex = COLORS[color];
  return (
    <span
      aria-hidden
      className="mr-1 inline-block size-2.5 rounded-[3px] align-[-1px]"
      style={{ backgroundColor: variant === "solid" ? hex : `${hex}4D`, boxShadow: `inset 0 0 0 1px ${hex}` }}
    />
  );
}
