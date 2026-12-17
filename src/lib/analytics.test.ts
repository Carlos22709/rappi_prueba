import { describe, expect, it } from "vitest";
import type { Sample } from "@/types/availability";
import {
  dailySummary,
  detectIncidents,
  hourlyProfile,
  pickBucketMs,
  resample,
  sampleDurations,
  summarize,
  summarizeIncidents,
} from "./analytics";
import { HOUR_MS, MINUTE_MS } from "./time";

const STEP = 10_000;
/** Serie sintética cada 10 s a partir de un instante local de Colombia. */
function series(startLocal: string, values: number[]): Sample[] {
  const start = Date.parse(`${startLocal}-05:00`);
  return values.map((value, i) => ({ t: start + i * STEP, value }));
}
const repeat = (value: number, n: number) => Array<number>(n).fill(value);

describe("ponderación temporal", () => {
  it("cada muestra pesa el tiempo hasta la siguiente, con tope en el intervalo", () => {
    const samples = [{ t: 0, value: 1 }, { t: 5_000, value: 1 }, { t: 15_000, value: 1 }, { t: HOUR_MS, value: 1 }];
    expect(sampleDurations(samples, STEP)).toEqual([5_000, 10_000, 10_000, 10_000]);
  });

  it("el promedio es por tiempo, no por número de registros", () => {
    // 100 durante 5 s, 0 durante 10 s, 100 durante 10 s → 1500/25 = 60 (no 66.7).
    const samples = [{ t: 0, value: 100 }, { t: 5_000, value: 0 }, { t: 15_000, value: 100 }];
    expect(summarize(samples, STEP)!.mean).toBeCloseTo(60);
  });

  it("un hueco no se rellena con el último valor", () => {
    const samples = [{ t: 0, value: 100 }, { t: 10_000, value: 100 }, { t: 10_000 + HOUR_MS, value: 0 }];
    const s = summarize(samples, STEP)!;
    expect(s.mean).toBeCloseTo(200 / 3);
    expect(s.observedHours).toBeCloseTo(30_000 / HOUR_MS);
  });

  it("tienda·hora = valor × horas observadas", () => {
    const s = summarize(series("2026-02-03T10:00:00", repeat(3600, 360)), STEP)!;
    expect(s.observedHours).toBeCloseTo(1);
    expect(s.storeHours).toBeCloseTo(3600);
  });

  it("summarize de una serie vacía es null", () => {
    expect(summarize([])).toBeNull();
  });
});

describe("resample", () => {
  it("agrupa en buckets de 1 minuto con media, mínimo y máximo", () => {
    const samples = series("2026-02-03T10:00:00", [...repeat(10, 5), 70, ...repeat(20, 6)]);
    const points = resample(samples, MINUTE_MS, STEP);
    expect(points).toHaveLength(2);
    expect(points[0]).toMatchObject({ mean: 20, min: 10, max: 70, samples: 6 });
    expect(points[1]).toMatchObject({ mean: 20, min: 20, max: 20, samples: 6 });
  });

  it("elige el bucket más fino que respeta el máximo de puntos", () => {
    const day = [{ t: 0, value: 1 }, { t: 24 * HOUR_MS, value: 1 }];
    expect(pickBucketMs(day, 1000)).toBe(5 * MINUTE_MS);
  });
});

describe("detectIncidents", () => {
  const NORMAL = 1_000_000;

  it("detecta una caída en V y calcula profundidad, duración y pérdida", () => {
    const samples = series("2026-02-03T15:00:00", [...repeat(NORMAL, 60), ...repeat(400_000, 18), ...repeat(NORMAL, 30)]);
    const [inc, ...rest] = detectIncidents(samples);
    expect(rest).toHaveLength(0);
    expect(inc.kind).toBe("incident");
    expect(inc.baseline).toBe(NORMAL);
    expect(inc.depthPct).toBeCloseTo(0.6);
    expect(inc.durationMs).toBe(3 * MINUTE_MS);
    // 600.000 tiendas × 3 min = 30.000 tienda·hora
    expect(inc.storeHoursLost).toBeCloseTo(30_000);
  });

  it("una caída sin recuperación es un descenso sostenido (sin pérdida estimada)", () => {
    const samples = series("2026-02-03T22:00:00", [...repeat(NORMAL, 60), ...repeat(500_000, 60)]);
    const [inc] = detectIncidents(samples);
    expect(inc.kind).toBe("sustained-drop");
    expect(inc.storeHoursLost).toBeNull();
    expect(summarizeIncidents([inc]).count).toBe(0);
  });

  it("ignora variaciones pequeñas, líneas base bajas y picos aislados", () => {
    expect(detectIncidents(series("2026-02-03T15:00:00", [...repeat(NORMAL, 60), ...repeat(900_000, 30)]))).toHaveLength(0);
    expect(detectIncidents(series("2026-02-03T06:30:00", [...repeat(1_000, 60), ...repeat(0, 30)]))).toHaveLength(0);
    // Un pico de 2M no debe convertir el nivel normal posterior en "caída".
    expect(detectIncidents(series("2026-02-03T15:00:00", [...repeat(NORMAL, 60), 2_000_000, ...repeat(NORMAL, 60)]))).toHaveLength(0);
  });

  it("un hueco de datos cierra el evento como no recuperado", () => {
    const before = series("2026-02-03T15:00:00", [...repeat(NORMAL, 60), ...repeat(300_000, 10)]);
    const after = series("2026-02-03T18:00:00", repeat(NORMAL, 10));
    const [inc] = detectIncidents([...before, ...after]);
    expect(inc.kind).toBe("sustained-drop");
    expect(inc.end).toBe(before[before.length - 1].t + STEP);
  });
});

describe("agrupaciones", () => {
  it("perfil horario en hora local, con null donde no hay datos", () => {
    const samples = [
      ...series("2026-02-03T09:00:00", repeat(100, 360)),
      ...series("2026-02-03T10:00:00", repeat(300, 360)),
    ];
    const profile = hourlyProfile(samples);
    expect(profile).toHaveLength(24);
    expect(profile[9].mean).toBeCloseTo(100);
    expect(profile[10].mean).toBeCloseTo(300);
    expect(profile[3].mean).toBeNull();
  });

  it("resumen diario por día operativo con variación vs. día anterior", () => {
    const samples = [
      ...series("2026-02-03T12:00:00", repeat(100, 6)),
      ...series("2026-02-04T00:03:00", repeat(100, 6)), // aún día operativo 03
      ...series("2026-02-04T12:00:00", repeat(150, 12)),
    ];
    const days = dailySummary(samples);
    expect(days.map((d) => d.day)).toEqual(["2026-02-03", "2026-02-04"]);
    expect(days[0].observedHours).toBeCloseTo(120_000 / HOUR_MS);
    expect(days[1].mean).toBeCloseTo(150);
    expect(days[1].meanChangePct).toBeCloseTo(0.5);
    expect(days[0].weekday).toBe(2); // martes
  });
});
