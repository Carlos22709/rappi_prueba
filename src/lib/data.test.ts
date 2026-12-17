import { beforeAll, describe, expect, it } from "vitest";
import type { Dataset } from "@/types/availability";
import { detectIncidents, summarize, summarizeIncidents } from "./analytics";
import {
  detectGaps,
  mergeSamples,
  parseExportCsv,
  parseHeaderTimestamp,
  readDatasetFromDisk,
} from "./data";
import { HOUR_MS, formatLocal } from "./time";

const HEADER = "Plot name,metric (sf_metric),Value Prefix,Value Suffix";
const ts = (hms: string) => `Sun Feb 01 2026 ${hms} GMT-0500 (hora estándar de Colombia)`;

describe("parseHeaderTimestamp", () => {
  it("convierte el encabezado de SignalFx (GMT-0500) a UTC", () => {
    expect(parseHeaderTimestamp(ts("06:59:40"))).toBe(Date.UTC(2026, 1, 1, 11, 59, 40));
  });

  it("devuelve null ante texto que no es fecha", () => {
    expect(parseHeaderTimestamp("foo")).toBeNull();
  });
});

describe("parseExportCsv", () => {
  it("lee la fila de la métrica y cuenta celdas inválidas", () => {
    const csv = [
      `${HEADER},${ts("07:00:00")},${ts("07:00:10")},${ts("07:00:20")}`,
      "NOW,synthetic_monitoring_visible_stores,,,100,,300",
    ].join("\n");
    const { samples, invalidPoints } = parseExportCsv(csv);
    expect(samples).toEqual([
      { t: Date.UTC(2026, 1, 1, 12, 0, 0), value: 100 },
      { t: Date.UTC(2026, 1, 1, 12, 0, 20), value: 300 },
    ]);
    expect(invalidPoints).toBe(1);
  });

  it("rechaza un encabezado con otra estructura", () => {
    expect(() => parseExportCsv("store_id,status,timestamp\n1,online,2026")).toThrow(/encabezado/);
  });

  it("rechaza una métrica distinta", () => {
    const csv = `${HEADER},${ts("07:00:00")}\nNOW,other_metric,,,1`;
    expect(() => parseExportCsv(csv)).toThrow(/no soportada/);
  });
});

describe("mergeSamples", () => {
  it("deduplica solapamientos, cuenta conflictos y ordena", () => {
    const { samples, duplicatePoints, conflictingPoints } = mergeSamples([
      [{ t: 20, value: 2 }, { t: 10, value: 1 }],
      [{ t: 20, value: 2 }, { t: 30, value: 3 }, { t: 10, value: 99 }],
    ]);
    expect(samples).toEqual([{ t: 10, value: 1 }, { t: 20, value: 2 }, { t: 30, value: 3 }]);
    expect(duplicatePoints).toBe(1);
    expect(conflictingPoints).toBe(1);
  });
});

describe("detectGaps", () => {
  it("distingue la pausa nocturna de datos faltantes", () => {
    const gaps = detectGaps(
      [
        { t: 0, value: 1 },
        { t: 10_000, value: 1 },
        { t: 10_000 + 5 * 60_000, value: 1 }, // 5 min sin datos
        { t: 10_000 + 5 * 60_000 + 6 * HOUR_MS, value: 1 }, // pausa nocturna
      ],
      10_000,
    );
    expect(gaps.map((g) => g.kind)).toEqual(["missing", "overnight"]);
    expect(gaps[0].durationMs).toBe(5 * 60_000 - 10_000);
  });
});

describe("dataset real (data/raw)", () => {
  let dataset: Dataset;
  beforeAll(async () => {
    dataset = await readDatasetFromDisk();
  });

  it("ingesta: 201 archivos, sin conflictos ni valores inválidos", () => {
    expect(dataset.report).toMatchObject({
      metric: "synthetic_monitoring_visible_stores",
      sourceFiles: 201,
      rawPoints: 69_128,
      uniquePoints: 67_141,
      duplicatePoints: 1_987,
      conflictingPoints: 0,
      invalidPoints: 0,
    });
    expect(formatLocal(dataset.report.start)).toBe("2026-02-01 06:11:20");
    expect(formatLocal(dataset.report.end)).toBe("2026-02-11 15:00:00");
  });

  it("huecos: 10 pausas nocturnas y 7 tramos faltantes", () => {
    expect(dataset.gaps.filter((g) => g.kind === "overnight")).toHaveLength(10);
    expect(dataset.gaps.filter((g) => g.kind === "missing")).toHaveLength(7);
  });

  it("pico histórico de tiendas visibles", () => {
    const summary = summarize(dataset.samples)!;
    expect(summary.max.value).toBe(6_198_472);
    expect(formatLocal(summary.max.t)).toBe("2026-02-06 16:01:10");
  });

  it("detecta la caída del 10-feb 15:25 como el peor incidente", () => {
    const summary = summarizeIncidents(detectIncidents(dataset.samples));
    expect(summary.count).toBe(4);
    const worst = summary.worst!;
    expect(formatLocal(worst.start)).toBe("2026-02-10 15:25:10");
    expect(worst.depthPct).toBeGreaterThan(0.7);
    expect(worst.durationMs).toBeGreaterThan(HOUR_MS);
  });
});
