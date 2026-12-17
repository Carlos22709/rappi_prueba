/**
 * Tipos del dominio. El CSV de Rappi es un export de SignalFx con UNA serie
 * agregada (`synthetic_monitoring_visible_stores`) muestreada cada 10 s:
 * no hay identificador de tienda ni eventos online/offline individuales.
 * Todas las métricas se derivan de esa serie.
 */

/** Una observación de la métrica. */
export interface Sample {
  /** Epoch en milisegundos (UTC). */
  t: number;
  /** Valor de `synthetic_monitoring_visible_stores` en `t`. */
  value: number;
}

/**
 * Hueco en la serie.
 * - `overnight`: pausa diaria del monitoreo (~00:06 → ~06:11 hora Colombia).
 * - `missing`: datos ausentes dentro del horario de monitoreo.
 */
export interface Gap {
  /** Última muestra antes del hueco. */
  start: number;
  /** Primera muestra después del hueco. */
  end: number;
  /** Tiempo sin datos (end − start − intervalo nominal). */
  durationMs: number;
  kind: "overnight" | "missing";
}

export interface IngestionReport {
  metric: string;
  sourceFiles: number;
  /** Puntos leídos de todos los archivos, antes de deduplicar. */
  rawPoints: number;
  uniquePoints: number;
  /** Mismo timestamp y mismo valor en dos archivos (exports solapados). */
  duplicatePoints: number;
  /** Mismo timestamp con valores distintos (se conserva el primero). */
  conflictingPoints: number;
  /** Celdas vacías, no numéricas, negativas o con timestamp ilegible. */
  invalidPoints: number;
  start: number;
  end: number;
}

export interface Dataset {
  /** Ordenadas por `t` ascendente, sin timestamps repetidos. */
  samples: Sample[];
  /** Intervalo nominal de muestreo (10 s). */
  intervalMs: number;
  gaps: Gap[];
  report: IngestionReport;
}

// ---------------------------------------------------------------------------
// Resultados analíticos (consumidos por dashboard y copiloto)
// ---------------------------------------------------------------------------

export interface SeriesSummary {
  samples: number;
  first: Sample;
  latest: Sample;
  min: Sample;
  max: Sample;
  /** Promedio ponderado por tiempo de tiendas visibles. */
  mean: number;
  /** Horas efectivamente observadas (excluye huecos). */
  observedHours: number;
  /** ∫ valor dt, en tienda·hora visibles. */
  storeHours: number;
}

/** Punto re-muestreado para gráficas. `t` es el inicio del bucket. */
export interface SeriesPoint {
  t: number;
  mean: number;
  min: number;
  max: number;
  samples: number;
}

export interface HourProfile {
  /** Hora local de Colombia (0–23). */
  hour: number;
  /** null si no hay datos en esa hora (p. ej. madrugada sin monitoreo). */
  mean: number | null;
  min: number | null;
  max: number | null;
  observedHours: number;
  /** Incidentes (recuperados) que iniciaron en esta hora. */
  incidents: number;
  storeHoursLost: number;
}

export interface DaySummary {
  /** Día operativo YYYY-MM-DD (ver OPERATIONAL_DAY_START_HOUR). */
  day: string;
  /** 0 = domingo … 6 = sábado. */
  weekday: number;
  mean: number;
  peak: Sample;
  firstSample: number;
  lastSample: number;
  observedHours: number;
  storeHours: number;
  incidents: number;
  storeHoursLost: number;
  /** Variación del promedio vs. el día anterior (null en el primero). */
  meanChangePct: number | null;
  /** true si el día tiene < 90 % de las horas observadas de un día típico. */
  partial: boolean;
}

export interface HeatmapCell {
  day: string;
  hour: number;
  mean: number;
}

export interface Incident {
  id: string;
  /**
   * - `incident`: caída que se recupera (falla operativa).
   * - `sustained-drop`: caída que no se recupera antes del límite, un hueco o
   *   el fin de los datos; típicamente cierres programados (22:00, 22:30…).
   */
  kind: "incident" | "sustained-drop";
  /** Primera muestra por debajo del umbral. */
  start: number;
  /** Muestra en que se recupera, o último instante observado. */
  end: number;
  durationMs: number;
  /** Mediana de los minutos previos (referencia "normal"). */
  baseline: number;
  trough: number;
  troughAt: number;
  /** baseline − trough. */
  depth: number;
  /** depth / baseline (0–1). */
  depthPct: number;
  /**
   * ∫ max(0, baseline − valor) dt durante el evento, en tienda·hora.
   * null en descensos sostenidos: sin recuperación no hay nivel normal de referencia.
   */
  storeHoursLost: number | null;
}

export interface IncidentSummary {
  count: number;
  totalDurationMs: number;
  storeHoursLost: number;
  /** Incidente con mayor pérdida de tienda·hora. */
  worst: Incident | null;
}

export interface DataQuality extends IngestionReport {
  intervalMs: number;
  overnightGaps: number;
  missingGaps: Gap[];
  missingMs: number;
  /** Muestras observadas con valor 0 (dato real, distinto de un hueco sin datos). */
  zeroSamples: number;
}
