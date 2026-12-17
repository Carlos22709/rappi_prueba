import { describe, expect, it } from "vitest";
import { FiltersSchema, createTimePredicate, filterSamples } from "./filters";
import { operationalDay, parseLocalDateTime } from "./time";

/** Epoch de una hora local de Colombia. */
const local = (iso: string) => Date.parse(`${iso}-05:00`);

describe("tiempo local (Colombia, UTC-5)", () => {
  it("interpreta fechas sin zona en hora Colombia", () => {
    expect(parseLocalDateTime("2026-02-10")).toBe(Date.UTC(2026, 1, 10, 5));
    expect(parseLocalDateTime("2026-02-10T15:00")).toBe(Date.UTC(2026, 1, 10, 20));
    expect(parseLocalDateTime("2026-02-10T15:00:00Z")).toBe(Date.UTC(2026, 1, 10, 15));
    expect(parseLocalDateTime("ayer")).toBeNaN();
  });

  it("los minutos después de medianoche pertenecen al día operativo anterior", () => {
    expect(operationalDay(local("2026-02-02T00:05:00"))).toBe("2026-02-01");
    expect(operationalDay(local("2026-02-02T06:11:20"))).toBe("2026-02-02");
  });
});

describe("createTimePredicate", () => {
  it("`to` solo-fecha incluye el día completo", () => {
    const match = createTimePredicate({ from: "2026-02-03", to: "2026-02-04" });
    expect(match(local("2026-02-02T23:59:50"))).toBe(false);
    expect(match(local("2026-02-03T00:00:00"))).toBe(true);
    expect(match(local("2026-02-04T23:59:50"))).toBe(true);
    expect(match(local("2026-02-05T00:00:00"))).toBe(false);
  });

  it("franja horaria que cruza medianoche", () => {
    const match = createTimePredicate({ hourFrom: 22, hourTo: 2 });
    expect(match(local("2026-02-03T23:30:00"))).toBe(true);
    expect(match(local("2026-02-04T00:30:00"))).toBe(true);
    expect(match(local("2026-02-03T12:00:00"))).toBe(false);
  });

  it("días y días de la semana usan el día operativo", () => {
    // 2026-02-01 fue domingo (0); 00:05 del lunes 2 aún es día operativo domingo.
    const sunday = createTimePredicate({ weekdays: [0] });
    expect(sunday(local("2026-02-02T00:05:00"))).toBe(true);
    expect(sunday(local("2026-02-02T10:00:00"))).toBe(false);
    expect(createTimePredicate({ days: ["2026-02-01"] })(local("2026-02-02T00:05:00"))).toBe(true);
  });

  it("filterSamples sin filtros devuelve todo", () => {
    const samples = [{ t: 1, value: 1 }, { t: 2, value: 2 }];
    expect(filterSamples(samples)).toEqual(samples);
  });
});

describe("FiltersSchema", () => {
  it("valida la entrada externa (API / copiloto)", () => {
    expect(FiltersSchema.safeParse({ from: "2026-02-03", hourFrom: 8, hourTo: 22 }).success).toBe(true);
    expect(FiltersSchema.safeParse({ from: "no-es-fecha" }).success).toBe(false);
    expect(FiltersSchema.safeParse({ hourFrom: 25 }).success).toBe(false);
    expect(FiltersSchema.safeParse({ days: ["10/02/2026"] }).success).toBe(false);
  });
});
