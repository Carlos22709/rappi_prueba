"use client";

import Image from "next/image";
import { AlertCircle, CalendarDays, Clock3, Grid3x3, LineChart, Loader2, RefreshCw, SearchX } from "lucide-react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Incident } from "@/types/availability";
import { DailyChart } from "@/components/charts/DailyChart";
import { HeatmapChart } from "@/components/charts/HeatmapChart";
import { HourlyProfileChart } from "@/components/charts/HourlyProfileChart";
import { TimeSeriesChart } from "@/components/charts/TimeSeriesChart";
import { CopilotPanel } from "@/components/chatbot/CopilotPanel";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Overview } from "@/lib/analytics";
import type { Filters } from "@/lib/filters";
import { formatDuration } from "@/lib/format";
import { MINUTE_MS, formatLocal } from "@/lib/time";
import { DataQualityCard } from "./DataQualityCard";
import { FiltersBar } from "./FiltersBar";
import { IncidentsPanel } from "./IncidentsPanel";
import { KpiCards } from "./KpiCards";
import { Swatch } from "./Swatch";
import { Section } from "./Section";

type Result = { query: string; data?: Overview; error?: string };

/** Filtros → query string estable (mismo orden de claves = misma petición). */
function toQuery(filters: Filters): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || (Array.isArray(value) && value.length === 0)) continue;
    params.set(key, Array.isArray(value) ? value.join(",") : String(value));
  }
  params.sort();
  return params.toString();
}

/** Ventana de exploración alrededor de una anomalía (±45 min). */
function incidentWindow(inc: Incident): Filters {
  const pad = 45 * MINUTE_MS;
  return { from: formatLocal(inc.start - pad).slice(0, 16), to: formatLocal(inc.end + pad).slice(0, 16) };
}

export function Dashboard() {
  const [filters, setFilters] = useState<Filters>({});
  const [result, setResult] = useState<Result | null>(null);
  const [featured, setFeatured] = useState<Incident | null>(null);
  const [bounds, setBounds] = useState<{ min: string; max: string } | null>(null);
  const [attempt, setAttempt] = useState(0);

  const query = useMemo(() => toQuery(filters), [filters]);
  const loading = result?.query !== query;

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/analytics?${query}`, { signal: controller.signal })
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.issues?.join(" · ") ?? body.error ?? `Error ${res.status}`);
        return body as Overview;
      })
      .then((data) => {
        setResult({ query, data });
        // La primera carga (sin filtros) fija el caso destacado y los límites del calendario.
        if (query === "") setFeatured((f) => f ?? data.incidents.summary.worst);
        setBounds((b) => b ?? { min: formatLocal(data.quality.start).slice(0, 10), max: formatLocal(data.quality.end).slice(0, 10) });
      })
      .catch((error: Error) => {
        if (error.name !== "AbortError") setResult({ query, error: error.message });
      });
    return () => controller.abort();
  }, [query, attempt]);

  const data = result?.data;
  /** Aplica filtros (desde la tabla o el copiloto) y lleva la vista a la serie temporal. */
  const applyFilters = useCallback((next: Filters) => {
    setFilters(next);
    document.getElementById("timeline")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);
  const explore = useCallback((inc: Incident) => applyFilters(incidentWindow(inc)), [applyFilters]);
  const selectDay = useCallback((day: string) => setFilters((f) => ({ ...f, from: undefined, to: undefined, days: [day] })), []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen">
        <Header loading={loading && !!data} />
        <div className="mx-auto grid max-w-[1600px] gap-6 px-4 py-5 sm:px-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <main className="min-w-0 space-y-4">
            <FiltersBar
              filters={filters}
              onChange={setFilters}
              bounds={bounds}
              featured={featured}
              onExploreFeatured={() => featured && explore(featured)}
            />

            {result?.error && !loading ? (
              <ErrorState message={result.error} onRetry={() => setAttempt((n) => n + 1)} onReset={() => setFilters({})} />
            ) : !data ? (
              <LoadingState />
            ) : !data.summary ? (
              <EmptyState onReset={() => setFilters({})} />
            ) : (
              <motion.div animate={{ opacity: loading ? 0.6 : 1 }} transition={{ duration: 0.2 }} className="space-y-4">
                <KpiCards data={data} />
                <div id="timeline" className="scroll-mt-24">
                  <Section
                    title="Evolución temporal"
                    description={
                      <>
                        Tiendas visibles · promedio por bloque de {formatDuration(data.series.bucketMs)}.{" "}
                        <span className="whitespace-nowrap"><Swatch color="danger" />anomalía estimada</span> ·{" "}
                        <span className="whitespace-nowrap"><Swatch color="warning" />descenso sostenido</span> ·{" "}
                        <span className="whitespace-nowrap"><Swatch color="muted" />sin datos</span>
                      </>
                    }
                    icon={LineChart}
                  >
                    <TimeSeriesChart
                      points={data.series.points}
                      bucketMs={data.series.bucketMs}
                      incidents={data.incidents.items}
                      missingGaps={data.quality.missingGaps}
                    />
                  </Section>
                </div>
                <div className="grid gap-4 lg:grid-cols-2">
                  <Section title="Perfil por hora" description={
                      <>
                        Promedio por hora local. <Swatch color="danger" variant="solid" />
                        Franjas donde inició una anomalía.
                      </>
                    } icon={Clock3}>
                    <HourlyProfileChart hourly={data.hourly} />
                  </Section>
                  <Section title="Comparación por día" description="Promedio (barras) y pico (línea) por día operativo. Discontinuo: día parcial." icon={CalendarDays}>
                    <DailyChart daily={data.daily} onSelectDay={selectDay} />
                  </Section>
                </div>
                <div className="grid gap-4 2xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
                  <Section title="Mapa de calor día × hora" description="Visibilidad promedio. Haz clic en una celda para explorar ese día." icon={Grid3x3}>
                    <HeatmapChart cells={data.heatmap} onSelectDay={selectDay} />
                  </Section>
                  <DataQualityCard data={data} />
                </div>
                <IncidentsPanel incidents={data.incidents.items} featuredId={featured?.id} onExplore={explore} />
              </motion.div>
            )}
          </main>
          <aside className="xl:sticky xl:top-[84px] xl:h-fit">
            <CopilotPanel filters={filters} onApplyFilters={applyFilters} />
          </aside>
        </div>
      </div>
    </MotionConfig>
  );
}

function Header({ loading }: { loading: boolean }) {
  return (
    <header className="sticky top-0 z-20 border-b bg-white/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-3 px-4 sm:px-6">
        <h1 className="shrink-0">
          <Image src="/traceask-logo.png" alt="TraceAsk" width={755} height={180} preload className="h-9 w-auto sm:h-10" />
        </h1>
        <div className="ml-auto flex items-center gap-3 text-xs text-muted-foreground">
          <AnimatePresence>
            {loading && (
              <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex items-center gap-1.5">
                <Loader2 className="size-3.5 animate-spin" aria-hidden /> Actualizando
              </motion.span>
            )}
          </AnimatePresence>
          <span className="hidden rounded-full border px-2.5 py-1 sm:inline">Hora Colombia (UTC−5)</span>
        </div>
      </div>
    </header>
  );
}

function LoadingState() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Cargando datos">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-[118px] rounded-2xl" />)}
      </div>
      <Skeleton className="h-[400px] rounded-2xl" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Skeleton className="h-[330px] rounded-2xl" />
        <Skeleton className="h-[330px] rounded-2xl" />
      </div>
    </div>
  );
}

function EmptyState({ onReset }: { onReset: () => void }) {
  return (
    <div className="grid place-items-center rounded-2xl border border-dashed bg-card px-6 py-16 text-center">
      <SearchX className="size-8 text-brand-accent" aria-hidden />
      <h2 className="mt-3 font-semibold">Sin datos para estos filtros</h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        El monitoreo no registró muestras en esa combinación (recuerda que entre ~00:06 y 06:11 no hay datos).
      </p>
      <Button className="mt-4" variant="outline" onClick={onReset}>Restablecer filtros</Button>
    </div>
  );
}

function ErrorState({ message, onRetry, onReset }: { message: string; onRetry: () => void; onReset: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center rounded-2xl border border-danger/30 bg-danger/5 px-6 py-12 text-center">
      <AlertCircle className="size-8 text-danger" aria-hidden />
      <h2 className="mt-3 font-semibold">No se pudieron cargar los datos</h2>
      <p className="mt-1 max-w-md text-sm text-muted-foreground">{message}</p>
      <div className="mt-4 flex gap-2">
        <Button onClick={onRetry}><RefreshCw /> Reintentar</Button>
        <Button variant="outline" onClick={onReset}>Restablecer filtros</Button>
      </div>
    </div>
  );
}
