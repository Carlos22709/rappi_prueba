import type { UIMessage } from "ai";
import { beforeAll, describe, expect, it } from "vitest";
import { deriveTracerState } from "@/components/chatbot/tracer-state";
import type { Dataset } from "@/types/availability";
import { awaitFirstChunk, buildSystemPrompt, createCopilotTools, isQuotaError, type CopilotTools } from "./ai";
import { readDatasetFromDisk } from "./data";
import { FiltersSchema } from "./filters";

// Ejecuta una herramienta sin pasar por el modelo (no llama a Gemini).
type ToolName = keyof CopilotTools;
async function run<T extends ToolName>(tools: CopilotTools, name: T, input: unknown) {
  const execute = tools[name].execute as unknown as (input: unknown, options: unknown) => Promise<unknown>;
  return execute(input, { toolCallId: "test", messages: [] }) as Promise<Record<string, unknown>>;
}

describe("herramientas del copiloto (dataset real)", () => {
  let dataset: Dataset;
  let tools: CopilotTools;
  beforeAll(async () => {
    dataset = await readDatasetFromDisk();
    tools = createCopilotTools(dataset);
  });

  it("listIncidents pone primero el 10-feb con filtros válidos para explorarlo", async () => {
    const out = await run(tools, "listIncidents", {});
    const items = out.items as { inicio: string; caidaPct: number; filtrosParaExplorar: unknown }[];
    expect(out.total).toBe(4);
    expect(items[0].inicio).toBe("2026-02-10 15:25");
    expect(items[0].caidaPct).toBeCloseTo(71.4, 1);
    expect(items[0].filtrosParaExplorar).toEqual({ from: "2026-02-10 14:40", to: "2026-02-10 17:26" });
    expect(FiltersSchema.safeParse(items[0].filtrosParaExplorar).success).toBe(true);
  });

  it("getSummary devuelve las mismas cifras que el dashboard", async () => {
    const out = await run(tools, "getSummary", { filters: { days: ["2026-02-10"] } });
    expect(out.anomalias).toBe(1);
    expect(out.pico).toEqual({ valor: 5_767_000, hora: "2026-02-10 15:18" });
  });

  it("getSummary informa la ausencia de datos sin inventar", async () => {
    const out = await run(tools, "getSummary", { filters: { hourFrom: 2, hourTo: 5 } });
    expect(out.sinDatos).toBe(true);
  });

  it("updateDashboardFilters devuelve los filtros a aplicar y su efecto", async () => {
    const filters = { from: "2026-02-10 14:40", to: "2026-02-10 17:26" };
    const out = await run(tools, "updateDashboardFilters", { filters, reason: "ver caso" });
    expect(out).toMatchObject({ applied: true, filters, anomaliasEnRango: 1 });
  });

  it("el prompt de sistema incluye rango real y filtros actuales", () => {
    const prompt = buildSystemPrompt(dataset, { weekdays: [1] });
    expect(prompt).toContain("2026-02-01 06:11");
    expect(prompt).toContain('{"weekdays":[1]}');
  });
});

describe("respaldo por cuota", () => {
  it("reconoce errores de cuota y no otros", () => {
    expect(isQuotaError({ statusCode: 429 })).toBe(true);
    expect(isQuotaError(new Error("You exceeded your current quota"))).toBe(true);
    expect(isQuotaError(new Error("model not found"))).toBe(false);
  });

  type Chunk = { type: string; error?: unknown; delta?: string };
  const streamOf = (chunks: Chunk[], close = true) =>
    new ReadableStream<Chunk>({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk);
        if (close) controller.close();
      },
    });
  const readAll = async (stream: ReadableStream<Chunk>) => {
    const out: Chunk[] = [];
    const reader = stream.getReader();
    for (let r = await reader.read(); !r.done; r = await reader.read()) out.push(r.value);
    return out;
  };

  it("pasa al respaldo si el modelo acepta la llamada pero no emite nada", async () => {
    const silent = streamOf([{ type: "stream-start" }], false);
    expect(await awaitFirstChunk(Promise.resolve({ stream: silent }), 50)).toBeNull();
  });

  it("pasa al respaldo si la llamada al modelo nunca responde", async () => {
    const never = new Promise<{ stream: ReadableStream<Chunk> }>(() => {});
    expect(await awaitFirstChunk(never, 50)).toBeNull();
  });

  it("pasa al respaldo si el primer fragmento es un error de cuota", async () => {
    const quota = streamOf([{ type: "stream-start" }, { type: "error", error: { statusCode: 429 } }]);
    expect(await awaitFirstChunk(Promise.resolve({ stream: quota }), 1000)).toBeNull();
  });

  it("conserva íntegro el stream cuando el modelo responde", async () => {
    const chunks = [{ type: "stream-start" }, { type: "text-delta", delta: "Hola" }, { type: "finish" }];
    const result = await awaitFirstChunk(Promise.resolve({ stream: streamOf(chunks), extra: 1 }), 1000);
    expect(result?.extra).toBe(1);
    expect(await readAll(result!.stream)).toEqual(chunks);
  });

  it("propaga los errores de la llamada (p. ej. 429) para decidir el respaldo", async () => {
    await expect(awaitFirstChunk(Promise.reject({ statusCode: 429 }), 1000)).rejects.toEqual({ statusCode: 429 });
  });
});

describe("estado de Tracer", () => {
  const user: UIMessage = { id: "u", role: "user", parts: [{ type: "text", text: "hola" }] };
  const assistant = (parts: UIMessage["parts"]): UIMessage => ({ id: "a", role: "assistant", parts });
  const base = { hasError: false, listening: false, settledId: null };

  it("refleja la conversación real", () => {
    expect(deriveTracerState({ ...base, status: "ready", messages: [] })).toBe("idle");
    expect(deriveTracerState({ ...base, status: "ready", messages: [], listening: true })).toBe("listening");
    expect(deriveTracerState({ ...base, status: "submitted", messages: [user] })).toBe("thinking");
    expect(deriveTracerState({ ...base, status: "streaming", messages: [user, assistant([{ type: "text", text: "La" }])] })).toBe("speaking");
    expect(deriveTracerState({ ...base, status: "error", messages: [user] })).toBe("error");
  });

  it("success al aplicar filtros y vuelve a idle cuando expira", () => {
    const applied = assistant([
      { type: "tool-updateDashboardFilters", toolCallId: "t1", state: "output-available", input: {}, output: { applied: true } },
    ] as UIMessage["parts"]);
    expect(deriveTracerState({ ...base, status: "ready", messages: [user, applied] })).toBe("success");
    expect(deriveTracerState({ ...base, status: "ready", messages: [user, applied], settledId: "a" })).toBe("idle");
  });

  it("alert cuando la respuesta encontró anomalías", () => {
    const found = assistant([
      { type: "tool-listIncidents", toolCallId: "t2", state: "output-available", input: {}, output: { total: 4 } },
    ] as UIMessage["parts"]);
    expect(deriveTracerState({ ...base, status: "ready", messages: [user, found] })).toBe("alert");
  });
});
