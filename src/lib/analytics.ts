/**
 * Motor analítico: funciones puras sobre la serie de tiendas visibles.
 * No depende de React, de Next.js ni del proveedor de IA; dashboard y
 * copiloto consumen exactamente estas funciones (única fuente de verdad).
 *
 * Principio clave: toda agregación pondera cada muestra por el TIEMPO que
 * representa, no por el número de registros. Cada muestra cubre desde su
 * timestamp hasta la siguiente, con tope en el intervalo nominal, para que
 * un hueco de datos nunca se rellene con el último valor conocido.
 */
import type {
  DataQuality,
  Dataset,
  DaySummary,
  HeatmapCell,
  HourProfile,
  Incident,
  IncidentSummary,
  Sample,
  SeriesPoint,
  SeriesSummary,
} from "@/types/availability";
import { createTimePredicate, filterSamples, type Filters } from "./filters";
import {
  HOUR_MS,
  MINUTE_MS,
  SAMPLE_INTERVAL_MS,
  operationalDay,
  toLocalParts,
  weekdayOf,
} from "./time";

// ---------------------------------------------------------------------------
// Ponderación temporal
// ---------------------------------------------------------------------------

/** Duración (ms) que representa cada muestra. */
export function sampleDurations(samples: Sample[], intervalMs = SAMPLE_INTERVAL_MS): number[] {
  return samples.map((s, i) => {
    const next = samples[i + 1];
    return next ? Math.min(next.t - s.t, intervalMs) : intervalMs;
  });
}

/** Acumulador de promedio ponderado por tiempo + extremos. */
class Accumulator {
  weighted = 0;
  durationMs = 0;
  count = 0;
  min: Sample | null = null;
  max: Sample | null = null;

  add(sample: Sample, durationMs: number) {
    this.weighted += sample.value * durationMs;
    this.durationMs += durationMs;
    this.count++;
    if (!this.min || sample.value < this.min.value) this.min = sample;
    if (!this.max || sample.value > this.max.value) this.max = sample;
  }

  get mean() {
    return this.durationMs > 0 ? this.weighted / this.durationMs : 0;
  }
}

// ---------------------------------------------------------------------------
// Resumen y series
// ---------------------------------------------------------------------------

export function summarize(samples: Sample[], intervalMs = SAMPLE_INTERVAL_MS): SeriesSummary | null {
  if (samples.length === 0) return null;
  const durations = sampleDurations(samples, intervalMs);
  const acc = new Accumulator();
  samples.forEach((s, i) => acc.add(s, durations[i]));

  return {
    samples: samples.length,
    first: samples[0],
    latest: samples[samples.length - 1],
    min: acc.min!,
    max: acc.max!,
    mean: acc.mean,
    observedHours: acc.durationMs / HOUR_MS,
    storeHours: acc.weighted / HOUR_MS,
  };
}

export const BUCKET_SIZES_MS = [
  10_000,
  MINUTE_MS,
  5 * MINUTE_MS,
  15 * MINUTE_MS,
  HOUR_MS,
] as const;

/** Bucket más fino que deja la serie en ≤ maxPoints puntos (para gráficas y prompts). */
export function pickBucketMs(samples: Sample[], maxPoints = 1000): number {
  if (samples.length === 0) return MINUTE_MS;
  const spanMs = samples[samples.length - 1].t - samples[0].t;
  return BUCKET_SIZES_MS.find((size) => spanMs / size <= maxPoints) ?? HOUR_MS;
}

/**
 * Re-muestrea en buckets alineados al reloj. Como el offset de Colombia es de
 * horas enteras, los buckets ≤ 1 h quedan alineados también en hora local.
 * Los buckets sin datos se omiten (no se inventan puntos).
 */
export function resample(samples: Sample[], bucketMs: number, intervalMs = SAMPLE_INTERVAL_MS): SeriesPoint[] {
  const durations = sampleDurations(samples, intervalMs);
  const buckets = new Map<number, Accumulator>();
  samples.forEach((s, i) => {
    const key = Math.floor(s.t / bucketMs) * bucketMs;
    let acc = buckets.get(key);
    if (!acc) buckets.set(key, (acc = new Accumulator()));
    acc.add(s, durations[i]);
  });
  return Array.from(buckets, ([t, acc]) => ({
    t,
    mean: acc.mean,
    min: acc.min!.value,
    max: acc.max!.value,
    samples: acc.count,
  }));
}

// ---------------------------------------------------------------------------
// Incidentes (caídas de visibilidad)
// ---------------------------------------------------------------------------

export interface IncidentOptions {
  /** Ventana previa cuya mediana es la línea base "normal" (robusta a picos aislados). */
  baselineWindowMs: number;
  /** Se abre un evento si el valor cae más de este % bajo la línea base. */
  dropThreshold: number;
  /** Se considera recuperado al volver a ≥ este % de la línea base. */
  recoveryRatio: number;
  /** Sin recuperación tras este tiempo → descenso sostenido (cierre). */
  maxDurationMs: number;
  /** Ignora líneas base pequeñas (madrugada: pocos cientos de tiendas, ruido relativo alto). */
  minBaseline: number;
}

/**
 * Calibrado con el dataset: los cierres programados de :00/:30 bajan la serie
 * ~10–17 % en escalones sin recuperación; las fallas reales (p. ej. 10-feb
 * 15:24, −72 %) caen más y vuelven al nivel previo.
 */
export const DEFAULT_INCIDENT_OPTIONS: IncidentOptions = {
  baselineWindowMs: 5 * MINUTE_MS,
  dropThreshold: 0.15,
  recoveryRatio: 0.9,
  maxDurationMs: 2 * HOUR_MS,
  minBaseline: 50_000,
};

interface OpenEvent {
  start: number;
  baseline: number;
  trough: number;
  troughAt: number;
  lostWeighted: number;
}

/**
 * Detecta caídas bruscas comparando cada muestra con la mediana de los
 * minutos previos. Un evento se cierra como:
 *  - `incident` si la visibilidad se recupera (falla operativa transitoria);
 *  - `sustained-drop` si no se recupera antes de `maxDurationMs`, de un
 *    hueco de datos o del fin de la serie (p. ej. cierres de las 22:00).
 * Debe ejecutarse sobre la serie completa (contigua) y filtrarse después.
 */
export function detectIncidents(
  samples: Sample[],
  options: Partial<IncidentOptions> = {},
  intervalMs = SAMPLE_INTERVAL_MS,
): Incident[] {
  const o = { ...DEFAULT_INCIDENT_OPTIONS, ...options };
  const durations = sampleDurations(samples, intervalMs);
  const incidents: Incident[] = [];
  let open: OpenEvent | null = null;
  let segmentStart = 0;

  const close = (end: number, recovered: boolean) => {
    const ev = open!;
    const depth = ev.baseline - ev.trough;
    incidents.push({
      id: `inc-${ev.start}`,
      kind: recovered ? "incident" : "sustained-drop",
      start: ev.start,
      end,
      durationMs: end - ev.start,
      baseline: ev.baseline,
      trough: ev.trough,
      troughAt: ev.troughAt,
      depth,
      depthPct: depth / ev.baseline,
      // Sin recuperación no hay un "nivel normal" al que comparar: no se estima pérdida.
      storeHoursLost: recovered ? ev.lostWeighted / HOUR_MS : null,
    });
    open = null;
  };

  for (let i = 0; i < samples.length; i++) {
    const { t, value } = samples[i];

    // Un hueco corta la continuidad: cierra el evento y reinicia la ventana.
    if (i > 0 && t - samples[i - 1].t > intervalMs * 1.5) {
      if (open) close(samples[i - 1].t + durations[i - 1], false);
      segmentStart = i;
    }

    if (open) {
      if (value >= o.recoveryRatio * open.baseline) close(t, true);
      else if (t - open.start >= o.maxDurationMs) close(t, false);
      else {
        open.lostWeighted += Math.max(0, open.baseline - value) * durations[i];
        if (value < open.trough) {
          open.trough = value;
          open.troughAt = t;
        }
      }
      continue;
    }

    const window: number[] = [];
    for (let j = i - 1; j >= segmentStart && t - samples[j].t <= o.baselineWindowMs; j--) {
      window.push(samples[j].value);
    }
    const baseline = median(window);
    if (baseline >= o.minBaseline && value < (1 - o.dropThreshold) * baseline) {
      open = {
        start: t,
        baseline,
        trough: value,
        troughAt: t,
        lostWeighted: (baseline - value) * durations[i],
      };
    }
  }

  if (open) close(samples[samples.length - 1].t + durations[samples.length - 1], false);
  return incidents;
}

export function filterIncidents(incidents: Incident[], filters: Filters = {}): Incident[] {
  const matches = createTimePredicate(filters);
  return incidents.filter((inc) => matches(inc.start));
}

/** Resume solo incidentes recuperados: los descensos sostenidos son cierres, no fallas. */
export function summarizeIncidents(incidents: Incident[]): IncidentSummary {
  const real = incidents.filter((i) => i.kind === "incident");
  return {
    count: real.length,
    totalDurationMs: real.reduce((n, i) => n + i.durationMs, 0),
    storeHoursLost: real.reduce((n, i) => n + (i.storeHoursLost ?? 0), 0),
    worst: real.reduce<Incident | null>(
      (w, i) => (!w || (i.storeHoursLost ?? 0) > (w.storeHoursLost ?? 0) ? i : w),
      null,
    ),
  };
}

// ---------------------------------------------------------------------------
// Agrupaciones: franja horaria, día operativo, mapa de calor
// ---------------------------------------------------------------------------

/** Perfil por hora local (0–23): comportamiento típico y franjas críticas. */
export function hourlyProfile(
  samples: Sample[],
  incidents: Incident[] = [],
  intervalMs = SAMPLE_INTERVAL_MS,
): HourProfile[] {
  const durations = sampleDurations(samples, intervalMs);
  const accs = Array.from({ length: 24 }, () => new Accumulator());
  samples.forEach((s, i) => accs[toLocalParts(s.t).hour].add(s, durations[i]));

  const profile: HourProfile[] = accs.map((acc, hour) => ({
    hour,
    mean: acc.count ? acc.mean : null,
    min: acc.min?.value ?? null,
    max: acc.max?.value ?? null,
    observedHours: acc.durationMs / HOUR_MS,
    incidents: 0,
    storeHoursLost: 0,
  }));
  for (const inc of incidents) {
    if (inc.kind !== "incident") continue;
    const slot = profile[toLocalParts(inc.start).hour];
    slot.incidents++;
    slot.storeHoursLost += inc.storeHoursLost ?? 0;
  }
  return profile;
}

/** Resumen por día operativo, con variación vs. el día anterior. */
export function dailySummary(
  samples: Sample[],
  incidents: Incident[] = [],
  intervalMs = SAMPLE_INTERVAL_MS,
): DaySummary[] {
  const durations = sampleDurations(samples, intervalMs);
  const byDay = new Map<string, { acc: Accumulator; first: number; last: number }>();
  samples.forEach((s, i) => {
    const day = operationalDay(s.t);
    let entry = byDay.get(day);
    if (!entry) byDay.set(day, (entry = { acc: new Accumulator(), first: s.t, last: s.t }));
    entry.acc.add(s, durations[i]);
    entry.last = s.t;
  });

  const days = Array.from(byDay, ([day, { acc, first, last }]) => {
    const own = incidents.filter((inc) => inc.kind === "incident" && operationalDay(inc.start) === day);
    return {
      day,
      weekday: weekdayOf(day),
      mean: acc.mean,
      peak: acc.max!,
      firstSample: first,
      lastSample: last,
      observedHours: acc.durationMs / HOUR_MS,
      storeHours: acc.weighted / HOUR_MS,
      incidents: own.length,
      storeHoursLost: own.reduce((n, inc) => n + (inc.storeHoursLost ?? 0), 0),
    };
  }).sort((a, b) => a.day.localeCompare(b.day));

  const typicalHours = median(days.map((d) => d.observedHours));
  return days.map((d, i) => ({
    ...d,
    meanChangePct: i > 0 ? (d.mean - days[i - 1].mean) / days[i - 1].mean : null,
    partial: d.observedHours < 0.9 * typicalHours,
  }));
}

/** Matriz día operativo × hora local con el promedio ponderado. */
export function dayHourMatrix(samples: Sample[], intervalMs = SAMPLE_INTERVAL_MS): HeatmapCell[] {
  const durations = sampleDurations(samples, intervalMs);
  const cells = new Map<string, { day: string; hour: number; acc: Accumulator }>();
  samples.forEach((s, i) => {
    const day = operationalDay(s.t);
    const hour = toLocalParts(s.t).hour;
    const key = `${day}|${hour}`;
    let cell = cells.get(key);
    if (!cell) cells.set(key, (cell = { day, hour, acc: new Accumulator() }));
    cell.acc.add(s, durations[i]);
  });
  return Array.from(cells.values(), ({ day, hour, acc }) => ({ day, hour, mean: acc.mean }));
}

// ---------------------------------------------------------------------------
// Calidad de datos y vista general
// ---------------------------------------------------------------------------

export function dataQuality(dataset: Dataset): DataQuality {
  const missingGaps = dataset.gaps.filter((g) => g.kind === "missing");
  return {
    ...dataset.report,
    intervalMs: dataset.intervalMs,
    overnightGaps: dataset.gaps.length - missingGaps.length,
    missingGaps,
    missingMs: missingGaps.reduce((n, g) => n + g.durationMs, 0),
    zeroSamples: dataset.samples.filter((s) => s.value === 0).length,
  };
}

/**
 * Punto de entrada único: todo lo que el dashboard necesita para un set de
 * filtros. Los incidentes se detectan sobre la serie completa y luego se
 * filtran, para que un filtro horario no rompa la continuidad.
 */
export function buildOverview(dataset: Dataset, filters: Filters = {}, maxPoints = 1000) {
  const samples = filterSamples(dataset.samples, filters);
  const incidents = filterIncidents(detectIncidents(dataset.samples, {}, dataset.intervalMs), filters);
  const bucketMs = pickBucketMs(samples, maxPoints);

  return {
    filters,
    summary: summarize(samples, dataset.intervalMs),
    series: { bucketMs, points: resample(samples, bucketMs, dataset.intervalMs) },
    hourly: hourlyProfile(samples, incidents, dataset.intervalMs),
    daily: dailySummary(samples, incidents, dataset.intervalMs),
    heatmap: dayHourMatrix(samples, dataset.intervalMs),
    incidents: { items: incidents, summary: summarizeIncidents(incidents) },
    quality: dataQuality(dataset),
  };
}

export type Overview = ReturnType<typeof buildOverview>;

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
