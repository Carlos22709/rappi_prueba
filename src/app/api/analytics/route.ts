import { NextResponse, type NextRequest } from "next/server";
import { buildOverview } from "@/lib/analytics";
import { loadDataset } from "@/lib/data";
import { FiltersSchema } from "@/lib/filters";

/**
 * GET /api/analytics?from=2026-02-10&to=2026-02-10&hourFrom=12&hourTo=18&weekdays=1,2&days=2026-02-10
 * Valida los filtros con FiltersSchema y devuelve buildOverview: sin cálculos propios.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const list = (key: string) => params.get(key)?.split(",").filter(Boolean);
  const num = (key: string) => (params.has(key) ? Number(params.get(key)) : undefined);

  const parsed = FiltersSchema.safeParse({
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
    days: list("days"),
    hourFrom: num("hourFrom"),
    hourTo: num("hourTo"),
    weekdays: list("weekdays")?.map(Number),
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Filtros inválidos", issues: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) },
      { status: 400 },
    );
  }

  try {
    const dataset = await loadDataset();
    return NextResponse.json(buildOverview(dataset, parsed.data));
  } catch (error) {
    console.error("[api/analytics]", error);
    return NextResponse.json({ error: "No se pudo cargar el dataset" }, { status: 500 });
  }
}
