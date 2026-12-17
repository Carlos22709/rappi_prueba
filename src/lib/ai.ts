/**
 * Integración con IA: prompt de sistema y herramientas del copiloto Tracer.
 * Las herramientas NO calculan nada propio: llaman al motor analítico
 * (buildOverview, dataQuality) y devuelven resultados compactos con horas ya
 * formateadas en hora Colombia, para que el modelo no tenga que convertir zonas.
 */
import { google } from "@ai-sdk/google";
import { tool, wrapLanguageModel } from "ai";
import { z } from "zod";
import type { Dataset, Incident } from "@/types/availability";
import { buildOverview, dataQuality } from "./analytics";
import { FiltersSchema, type Filters } from "./filters";
import { MINUTE_MS, formatLocal, operationalDay } from "./time";

/**
 * Modelo por defecto, elegido con pruebas reales de tool calling (dic-2026):
 * gemini-2.5-flash ya no está disponible para claves nuevas, y gemini-3.5-flash,
 * gemini-3.8-flash y gemini-flash-latest no respondían en 50 s. Configurable con GEMINI_MODEL.
 */
export const DEFAULT_GEMINI_MODEL = "gemini-3-flash-preview";
/** Respaldo con cuota independiente (también validado con tool calling). */
export const DEFAULT_GEMINI_FALLBACK_MODEL = "gemini-3.1-flash-lite";

export const isQuotaError = (error: unknown) =>
  (error as { statusCode?: number })?.statusCode === 429 ||
  /quota|rate.?limit|resource.?exhausted/i.test(String((error as Error)?.message ?? error));

/** Si un modelo no emite nada útil en este tiempo, se cancela y se reintenta con el respaldo. */
export const FIRST_CHUNK_TIMEOUT_MS = 15_000;

/**
 * Espera la respuesta de un modelo y su primer fragmento útil (distinto de
 * `stream-start`), todo dentro de `timeoutMs`. Devuelve el resultado con el
 * stream intacto (lo ya leído se reinyecta), o null si no llegó a tiempo o el
 * primer fragmento es un error de cuota. Los errores lanzados se propagan.
 */
export async function awaitFirstChunk<C extends { type: string; error?: unknown }, R extends { stream: ReadableStream<C> }>(
  pending: PromiseLike<R>,
  timeoutMs: number,
): Promise<R | null> {
  const deadline = Date.now() + timeoutMs;
  const race = async <T>(promise: PromiseLike<T>) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const expired = new Promise<"timeout">((resolve) => (timer = setTimeout(() => resolve("timeout"), Math.max(0, deadline - Date.now()))));
    try {
      return await Promise.race([promise, expired]);
    } finally {
      clearTimeout(timer);
    }
  };

  const result = await race(pending);
  if (result === "timeout") {
    // Si la llamada responde tarde, se descarta.
    Promise.resolve(pending).then((late) => late.stream.cancel().catch(() => {}), () => {});
    return null;
  }

  const reader = result.stream.getReader();
  const buffered: C[] = [];
  let ended = false;
  for (;;) {
    const next = await race(reader.read());
    if (next === "timeout" || (next.value?.type === "error" && isQuotaError(next.value.error))) {
      reader.cancel().catch(() => {});
      return null;
    }
    if (next.done) {
      ended = true;
      break;
    }
    buffered.push(next.value);
    if (next.value.type !== "stream-start") break;
  }
  const stream = new ReadableStream<C>({
    start(controller) {
      for (const chunk of buffered) controller.enqueue(chunk);
      if (ended) controller.close();
    },
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    cancel: (reason) => reader.cancel(reason),
  });
  return { ...result, stream };
}

/**
 * Modelo del copiloto. En el plan gratuito se observaron dos fallos: 429 por
 * cuota y llamadas que se quedan sin responder. Cada llamada se intenta con el
 * principal; si falla así, con el respaldo, y una última vez con el respaldo.
 * Los intentos intermedios esperan como máximo FIRST_CHUNK_TIMEOUT_MS; el
 * límite total lo pone la ruta (/api/chat).
 */
export function getChatModel() {
  const primaryId = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const fallbackId = process.env.GEMINI_FALLBACK_MODEL || DEFAULT_GEMINI_FALLBACK_MODEL;
  const fallback = google(fallbackId);

  return wrapLanguageModel({
    model: google(primaryId),
    middleware: {
      specificationVersion: "v4",
      wrapStream: async ({ doStream, params }) => {
        const attempts = [
          { id: primaryId, run: doStream },
          { id: fallbackId, run: () => fallback.doStream(params) },
          { id: fallbackId, run: () => fallback.doStream(params) },
        ];
        for (let i = 0; ; i++) {
          const { id, run } = attempts[i];
          const next = attempts[i + 1];
          try {
            if (!next) return await run();
            const result = await awaitFirstChunk(run(), FIRST_CHUNK_TIMEOUT_MS);
            if (result) return result;
            console.warn(`[ai] ${id} sin respuesta en ${FIRST_CHUNK_TIMEOUT_MS / 1000} s (o sin cuota); usando ${next.id}`);
          } catch (error) {
            if (!next || !isQuotaError(error)) throw error;
            console.warn(`[ai] ${id} sin cuota; usando ${next.id}`);
          }
        }
      },
      wrapGenerate: async ({ doGenerate, params }) => {
        try {
          return await doGenerate();
        } catch (error) {
          if (!isQuotaError(error) || fallbackId === primaryId) throw error;
          console.warn(`[ai] ${primaryId} sin cuota; usando ${fallbackId}`);
          return fallback.doGenerate(params);
        }
      },
    },
  });
}

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const round = (n: number) => Math.round(n);
const pct = (ratio: number) => Math.round(ratio * 1000) / 10;
const minute = (t: number) => formatLocal(t).slice(0, 16);

/** Ventana del dashboard para ver una anomalía con contexto (±45 min). */
export function incidentExploreFilters(inc: Incident): Filters {
  const pad = 45 * MINUTE_MS;
  return { from: minute(inc.start - pad), to: minute(inc.end + pad) };
}

function describeIncident(inc: Incident) {
  return {
    id: inc.id,
    tipo: inc.kind === "incident" ? "anomalía (caída con recuperación)" : "descenso sostenido (sin recuperación; causa desconocida)",
    inicio: minute(inc.start),
    fin: minute(inc.end),
    diaOperativo: operationalDay(inc.start),
    duracionMin: round(inc.durationMs / MINUTE_MS),
    caidaPct: pct(inc.depthPct),
    lineaBase: round(inc.baseline),
    minimo: round(inc.trough),
    horaMinimo: minute(inc.troughAt),
    perdidaEstimadaTiendaHora: inc.storeHoursLost === null ? null : round(inc.storeHoursLost),
    filtrosParaExplorar: incidentExploreFilters(inc),
  };
}

const FiltersInput = FiltersSchema.describe("Filtros opcionales; omítelos para usar todo el dataset.");

export function createCopilotTools(dataset: Dataset) {
  const overview = (filters: Filters = {}) => buildOverview(dataset, filters);

  return {
    getSummary: tool({
      description:
        "Resumen de visibilidad para unos filtros: promedio ponderado por tiempo, pico, horas observadas, " +
        "anomalías, pérdida estimada y desglose por día operativo. Úsalo para preguntas generales, comparaciones y tendencias.",
      inputSchema: z.object({ filters: FiltersInput.optional() }),
      execute: async ({ filters }) => {
        const o = overview(filters);
        if (!o.summary) return { sinDatos: true, nota: "No hay muestras para esos filtros." };
        const s = o.summary;
        return {
          filtros: filters ?? {},
          desde: minute(s.first.t),
          hasta: minute(s.latest.t),
          horasObservadas: Math.round(s.observedHours * 10) / 10,
          promedioTiendasVisibles: round(s.mean),
          pico: { valor: s.max.value, hora: minute(s.max.t) },
          minimo: { valor: s.min.value, hora: minute(s.min.t) },
          anomalias: o.incidents.summary.count,
          descensosSostenidos: o.incidents.items.filter((i) => i.kind === "sustained-drop").length,
          perdidaEstimadaTiendaHora: round(o.incidents.summary.storeHoursLost),
          dias: o.daily.map((d) => ({
            dia: d.day,
            diaSemana: WEEKDAYS[d.weekday],
            promedio: round(d.mean),
            pico: d.peak.value,
            horaPico: minute(d.peak.t),
            anomalias: d.incidents,
            variacionVsDiaAnteriorPct: d.meanChangePct === null ? null : pct(d.meanChangePct),
            parcial: d.partial,
          })),
        };
      },
    }),

    listIncidents: tool({
      description:
        "Lista las anomalías detectadas (caídas > 15 % bajo la mediana de los 5 min previos que se recuperan), " +
        "ordenadas por pérdida estimada. Cada una trae `filtrosParaExplorar` para mostrarla en el dashboard.",
      inputSchema: z.object({
        filters: FiltersInput.optional(),
        includeSustained: z.boolean().optional().describe("Incluir también descensos sostenidos (no son anomalías)."),
      }),
      execute: async ({ filters, includeSustained }) => {
        const items = overview(filters)
          .incidents.items.filter((i) => includeSustained || i.kind === "incident")
          .sort((a, b) => (b.storeHoursLost ?? -1) - (a.storeHoursLost ?? -1));
        return {
          total: items.length,
          nota: "Estimaciones heurísticas sobre la serie agregada; no son fallas confirmadas ni tienen causa conocida.",
          items: items.map(describeIncident),
        };
      },
    }),

    getHourlyProfile: tool({
      description: "Perfil promedio por hora local (0–23): franjas con más/menos visibilidad y dónde inician anomalías.",
      inputSchema: z.object({ filters: FiltersInput.optional() }),
      execute: async ({ filters }) => ({
        horas: overview(filters)
          .hourly.filter((h) => h.mean !== null)
          .map((h) => ({ hora: h.hour, promedio: round(h.mean!), min: h.min, max: h.max, anomaliasQueIniciaron: h.incidents })),
        nota: "Entre ~00:06 y 06:11 no hay monitoreo (sin datos, no es cero).",
      }),
    }),

    getDataQuality: tool({
      description: "Calidad y cobertura del dataset: archivos, duplicados, huecos sin datos, pausas nocturnas, valores en cero y días parciales.",
      inputSchema: z.object({}),
      execute: async () => {
        const q = dataQuality(dataset);
        return {
          rango: { desde: minute(q.start), hasta: minute(q.end) },
          archivos: q.sourceFiles,
          puntosUnicos: q.uniquePoints,
          duplicadosEliminados: q.duplicatePoints,
          conflictos: q.conflictingPoints,
          celdasInvalidas: q.invalidPoints,
          pausasNocturnas: q.overnightGaps,
          huecosSinDatos: q.missingGaps.map((g) => ({ desde: minute(g.start), duracionMin: round(g.durationMs / MINUTE_MS) })),
          valoresEnCero: q.zeroSamples,
          diasParciales: overview().daily.filter((d) => d.partial).map((d) => d.day),
        };
      },
    }),

    updateDashboardFilters: tool({
      description:
        "Cambia los filtros visibles del dashboard del usuario. Úsalo cuando pida ver, mostrar, filtrar o explorar algo. " +
        "Para mostrar una anomalía usa sus `filtrosParaExplorar`. Envía filters vacío ({}) para restablecer.",
      inputSchema: z.object({
        filters: FiltersInput,
        reason: z.string().describe("Explicación breve para el usuario de qué se mostrará."),
      }),
      execute: async ({ filters, reason }) => {
        const o = overview(filters);
        return {
          applied: true,
          filters,
          reason,
          muestrasEnRango: o.summary?.samples ?? 0,
          anomaliasEnRango: o.incidents.summary.count,
        };
      },
    }),
  };
}

export type CopilotTools = ReturnType<typeof createCopilotTools>;

export function buildSystemPrompt(dataset: Dataset, currentFilters: Filters): string {
  const r = dataset.report;
  return `Eres Tracer, el copiloto de TraceAsk: inteligencia operacional sobre la visibilidad agregada de tiendas de Rappi.

DATOS
- Una sola serie: "synthetic_monitoring_visible_stores" = tiendas visibles agregadas, cada 10 s.
- Rango: ${minute(r.start)} → ${minute(r.end)} (hora Colombia, UTC−5). Monitoreo diario ~06:11 → ~00:06; de noche no hay datos.
- Día operativo: de 04:00 a 03:59. El 2026-02-11 es parcial (termina 15:00).
- Filtros actuales del dashboard: ${JSON.stringify(currentFilters)}.

REGLAS
1. Responde SIEMPRE en español, breve y claro (máx. ~6 líneas o una lista corta). Usa **negritas** para cifras clave.
2. Toda cifra debe venir de una herramienta llamada en esta conversación. Nunca inventes ni estimes números.
3. Las horas que devuelven las herramientas ya están en hora Colombia: repítelas tal cual.
4. No existen datos por tienda, disponibilidad absoluta, ventas ni causas. Nunca afirmes nada de eso.
5. Las anomalías son estimaciones heurísticas, no fallas confirmadas. Los descensos sostenidos no tienen causa conocida: no la atribuyas (ni cierres, ni fallas).
6. Si el usuario pide ver, mostrar o explorar algo, llama a updateDashboardFilters (para una anomalía, usa sus filtrosParaExplorar) y dilo en una frase.
7. Si la pregunta está fuera del alcance de los datos, dilo y sugiere qué sí puedes responder.
8. Formatea números grandes de forma legible (p. ej. 5,77 M o 4.169.799 tienda·hora).`;
}
