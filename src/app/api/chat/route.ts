import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  isStepCount,
  streamText,
  toUIMessageStream,
  type UIMessage,
} from "ai";
import { z } from "zod";
import { buildSystemPrompt, createCopilotTools, getChatModel } from "@/lib/ai";
import { loadDataset } from "@/lib/data";
import { FiltersSchema } from "@/lib/filters";

/** Límite de la función en Vercel (s). */
export const maxDuration = 60;
const MODEL_TIMEOUT_MS = 50_000;

const BodySchema = z.object({
  messages: z.array(z.custom<UIMessage>((m) => typeof m === "object" && m !== null && "role" in m)),
  filters: z.unknown().optional(),
});

/** POST /api/chat — copiloto Tracer: Gemini + herramientas sobre el motor analítico. */
export async function POST(request: Request) {
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    return Response.json({ error: "Falta GOOGLE_GENERATIVE_AI_API_KEY en el servidor." }, { status: 500 });
  }

  const body = BodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Solicitud inválida." }, { status: 400 });

  // Filtros actuales del dashboard como contexto; si no son válidos se ignoran.
  const currentFilters = FiltersSchema.safeParse(body.data.filters ?? {});
  const dataset = await loadDataset();
  const tools = createCopilotTools(dataset);

  const timeout = AbortSignal.timeout(MODEL_TIMEOUT_MS);
  const result = streamText({
    model: getChatModel(),
    system: buildSystemPrompt(dataset, currentFilters.success ? currentFilters.data : {}),
    messages: await convertToModelMessages(body.data.messages.slice(-20)),
    tools,
    stopWhen: isStepCount(6),
    temperature: 0.2,
    // Se cancela si el usuario detiene la respuesta o si el modelo no termina a tiempo.
    abortSignal: AbortSignal.any([request.signal, timeout]),
  });

  const stream = toUIMessageStream({
    stream: result.stream,
    tools,
    onError: (error) => {
      console.error("[api/chat]", error);
      const text = String((error as Error)?.message ?? error);
      if (/quota|rate.?limit|429/i.test(text)) {
        return "Se alcanzó el límite de uso de Gemini (plan gratuito: pocas solicitudes por minuto). Espera un minuto e intenta de nuevo.";
      }
      if (/abort|timeout/i.test(text)) return "La consulta tardó demasiado y se canceló. Intenta de nuevo.";
      return "Tracer no pudo completar la consulta. Intenta de nuevo en unos segundos.";
    },
  });

  // Un corte por tiempo llega como "abort" y el chat quedaría vacío sin aviso:
  // se convierte en error visible. La cancelación del usuario se deja como abort.
  return createUIMessageStreamResponse({
    stream: stream.pipeThrough(
      new TransformStream({
        transform(chunk, controller) {
          if (chunk.type === "abort" && timeout.aborted && !request.signal.aborted) {
            console.error("[api/chat] tiempo de espera agotado");
            controller.enqueue({ type: "error", errorText: "La consulta tardó demasiado y se canceló. Intenta de nuevo." });
            return;
          }
          controller.enqueue(chunk);
        },
      }),
    ),
  });
}
