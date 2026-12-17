"use client";

import { ArrowUpRight, Info, Siren } from "lucide-react";
import { motion } from "motion/react";
import type { Incident } from "@/types/availability";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime, formatDuration, formatInt, formatPct } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Swatch } from "./Swatch";
import { Section } from "./Section";

interface Props {
  incidents: Incident[];
  featuredId?: string;
  onExplore: (incident: Incident) => void;
}

export function IncidentsPanel({ incidents, featuredId, onExplore }: Props) {
  const anomalies = incidents.filter((i) => i.kind === "incident").sort((a, b) => a.start - b.start);
  const sustained = incidents.length - anomalies.length;

  return (
    <Section
      title="Anomalías detectadas"
      description="Caídas > 15 % bajo la mediana de los 5 min previos que luego se recuperan. Son estimaciones heurísticas, no fallas confirmadas."
      icon={Siren}
    >
      {anomalies.length === 0 ? (
        <p className="rounded-xl bg-muted/60 px-4 py-6 text-center text-sm text-muted-foreground">
          No se detectaron anomalías en el rango seleccionado.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-sm [&_td]:whitespace-nowrap">
            <thead>
              <tr className="text-left text-xs text-muted-foreground">
                <th className="pb-2 font-medium">Inicio (hora Colombia)</th>
                <th className="pb-2 font-medium">Caída</th>
                <th className="pb-2 font-medium">Duración</th>
                <th className="pb-2 font-medium">Pérdida estimada</th>
                <th className="pb-2" />
              </tr>
            </thead>
            <tbody>
              {anomalies.map((inc, i) => {
                const featured = inc.id === featuredId;
                return (
                  <motion.tr
                    key={inc.id}
                    initial={{ opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.04 }}
                    className={cn("border-t", featured && "bg-brand-soft/60")}
                  >
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2 font-medium tabular-nums">
                        {formatDateTime(inc.start)}
                        {featured && <Badge className="bg-brand text-white">Mayor anomalía</Badge>}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="inline-flex items-center gap-2 tabular-nums">
                        <span className="h-1.5 w-12 overflow-hidden rounded-full bg-muted">
                          <span className="block h-full rounded-full bg-danger" style={{ width: `${inc.depthPct * 100}%` }} />
                        </span>
                        <span className="font-semibold text-danger">−{formatPct(inc.depthPct, 0)}</span>
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">{formatDuration(inc.durationMs)}</td>
                    <td className="py-2.5 pr-3 tabular-nums">{formatInt(inc.storeHoursLost ?? 0)} tienda·h</td>
                    <td className="py-2.5 text-right">
                      <Button size="sm" variant={featured ? "default" : "outline"} onClick={() => onExplore(inc)}>
                        Explorar <ArrowUpRight />
                      </Button>
                    </td>
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {sustained > 0 && (
        <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            {sustained} descenso(s) sostenido(s) en el rango: caídas sin recuperación antes de un hueco, del fin de los datos
            o de 2 h. Se muestran en <Swatch color="warning" />ámbar en la serie temporal y no se cuentan como anomalías.
          </span>
        </p>
      )}
    </Section>
  );
}
