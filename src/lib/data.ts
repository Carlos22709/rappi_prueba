/**
 * Capa de datos: lee los exports de SignalFx en `data/raw/`, los valida,
 * los une en una única serie ordenada y sin duplicados, y la cachea en memoria.
 *
 * Formato de cada archivo (ancho, 1 fila por serie):
 *   Plot name, metric (sf_metric), Value Prefix, Value Suffix, <ts1>, <ts2>, …
 *   NOW, synthetic_monitoring_visible_stores, , , 18647, 18846, …
 * donde cada <ts> es "Sun Feb 01 2026 06:59:40 GMT-0500 (hora estándar de Colombia)".
 *
 * Solo para servidor: usa `node:fs`.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import Papa from "papaparse";
import { z } from "zod";
import type { Dataset, Gap, Sample } from "@/types/availability";
import { HOUR_MS, SAMPLE_INTERVAL_MS } from "./time";

export const METRIC_NAME = "synthetic_monitoring_visible_stores";
/** Huecos ≥ 3 h son la pausa nocturna del monitoreo; los menores son datos faltantes. */
export const OVERNIGHT_GAP_MIN_MS = 3 * HOUR_MS;
export const DATA_DIR = path.join(process.cwd(), "data", "raw");

const META_COLUMNS = 4;

const HeaderSchema = z.tuple(
  [
    z.literal("Plot name"),
    z.literal("metric (sf_metric)"),
    z.literal("Value Prefix"),
    z.literal("Value Suffix"),
  ],
  z.string(),
);

const MetricSchema = z.literal(METRIC_NAME);

const MONTHS: Record<string, string> = {
  Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06",
  Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12",
};

const HEADER_TIMESTAMP =
  /^\w{3} (\w{3}) (\d{2}) (\d{4}) (\d{2}):(\d{2}):(\d{2}) GMT([+-])(\d{2})(\d{2})/;

/** "Sun Feb 01 2026 06:59:40 GMT-0500 (…)" → epoch ms, o null si no es válido. */
export function parseHeaderTimestamp(label: string): number | null {
  const m = HEADER_TIMESTAMP.exec(label.trim());
  if (!m) return null;
  const [, mon, dd, yyyy, hh, mi, ss, sign, oh, om] = m;
  const month = MONTHS[mon];
  if (!month) return null;
  const t = Date.parse(`${yyyy}-${month}-${dd}T${hh}:${mi}:${ss}${sign}${oh}:${om}`);
  return Number.isNaN(t) ? null : t;
}

/** Celda → número de tiendas visibles, o null si está vacía o no es válida. */
export function parseValue(raw: string | undefined): number | null {
  if (raw === undefined || raw.trim() === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

export interface ParsedExport {
  samples: Sample[];
  invalidPoints: number;
}

/**
 * Parsea y valida un archivo. Lanza un error descriptivo si la estructura no
 * es la esperada: preferimos fallar a producir métricas incorrectas.
 */
export function parseExportCsv(text: string, source = "CSV"): ParsedExport {
  const { data, errors } = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), {
    skipEmptyLines: true,
  });
  if (errors.length > 0) {
    throw new Error(`${source}: CSV ilegible (${errors[0].message})`);
  }

  const [header, ...rows] = data;
  if (!header || !HeaderSchema.safeParse(header).success) {
    throw new Error(
      `${source}: encabezado inesperado; se esperaba un export de SignalFx ` +
        `(Plot name, metric (sf_metric), Value Prefix, Value Suffix, <timestamps>)`,
    );
  }

  const timestamps = header.slice(META_COLUMNS).map(parseHeaderTimestamp);
  const samples: Sample[] = [];
  let invalidPoints = 0;

  for (const row of rows) {
    if (!MetricSchema.safeParse(row[1]).success) {
      throw new Error(`${source}: métrica "${row[1]}" no soportada; se esperaba "${METRIC_NAME}"`);
    }
    timestamps.forEach((t, i) => {
      const value = parseValue(row[META_COLUMNS + i]);
      if (t === null || value === null) invalidPoints++;
      else samples.push({ t, value });
    });
  }

  return { samples, invalidPoints };
}

/**
 * Une las series de varios archivos. Los exports se solapan en los bordes
 * (cada archivo repite ~3 puntos del anterior): se deduplican por timestamp.
 * Ante valores distintos para el mismo timestamp se conserva el primero.
 */
export function mergeSamples(parts: Sample[][]) {
  const byTime = new Map<number, number>();
  let duplicatePoints = 0;
  let conflictingPoints = 0;

  for (const part of parts) {
    for (const { t, value } of part) {
      const previous = byTime.get(t);
      if (previous === undefined) byTime.set(t, value);
      else if (previous === value) duplicatePoints++;
      else conflictingPoints++;
    }
  }

  const samples = Array.from(byTime, ([t, value]) => ({ t, value })).sort((a, b) => a.t - b.t);
  return { samples, duplicatePoints, conflictingPoints };
}

/** Detecta saltos mayores que 1.5× el intervalo nominal y los clasifica. */
export function detectGaps(samples: Sample[], intervalMs = SAMPLE_INTERVAL_MS): Gap[] {
  const gaps: Gap[] = [];
  for (let i = 1; i < samples.length; i++) {
    const delta = samples[i].t - samples[i - 1].t;
    if (delta > intervalMs * 1.5) {
      gaps.push({
        start: samples[i - 1].t,
        end: samples[i].t,
        durationMs: delta - intervalMs,
        kind: delta >= OVERNIGHT_GAP_MIN_MS ? "overnight" : "missing",
      });
    }
  }
  return gaps;
}

/** Construye el dataset a partir del contenido de los archivos (función pura). */
export function buildDataset(files: { name: string; text: string }[]): Dataset {
  const parsed = files.map((f) => parseExportCsv(f.text, f.name));
  const { samples, duplicatePoints, conflictingPoints } = mergeSamples(parsed.map((p) => p.samples));
  if (samples.length === 0) throw new Error("Los CSV no contienen puntos válidos");

  return {
    samples,
    intervalMs: SAMPLE_INTERVAL_MS,
    gaps: detectGaps(samples, SAMPLE_INTERVAL_MS),
    report: {
      metric: METRIC_NAME,
      sourceFiles: files.length,
      rawPoints: parsed.reduce((n, p) => n + p.samples.length, 0),
      uniquePoints: samples.length,
      duplicatePoints,
      conflictingPoints,
      invalidPoints: parsed.reduce((n, p) => n + p.invalidPoints, 0),
      start: samples[0].t,
      end: samples[samples.length - 1].t,
    },
  };
}

/**
 * Las rutas se escriben de forma estática (process.cwd() + "data/raw") para
 * que el bundler solo incluya esa carpeta en el despliegue.
 */
export async function readDatasetFromDisk(): Promise<Dataset> {
  const names = (await readdir(path.join(process.cwd(), "data", "raw")))
    .filter((n) => n.toLowerCase().endsWith(".csv"))
    .sort();
  if (names.length === 0) throw new Error(`No se encontraron archivos CSV en ${DATA_DIR}`);
  const files = await Promise.all(
    names.map(async (name) => ({
      name,
      text: await readFile(path.join(process.cwd(), "data", "raw", name), "utf8"),
    })),
  );
  return buildDataset(files);
}

let cached: Promise<Dataset> | null = null;

/** Dataset en memoria: se lee del disco una vez por proceso. */
export function loadDataset(): Promise<Dataset> {
  cached ??= readDatasetFromDisk().catch((error: unknown) => {
    cached = null; // permite reintentar si la lectura falla
    throw error;
  });
  return cached;
}
