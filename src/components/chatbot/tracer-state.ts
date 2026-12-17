import { getToolName, isToolUIPart, type ChatStatus, type UIMessage } from "ai";
import type { TracerState } from "@/components/mascot/TracerMascot";

/** Partes de herramienta de un mensaje con su nombre ya resuelto. */
export function toolParts(message: UIMessage | undefined) {
  return (message?.parts ?? []).filter(isToolUIPart).map((part) => ({ part, name: getToolName(part) }));
}

interface Input {
  status: ChatStatus;
  messages: UIMessage[];
  hasError: boolean;
  listening: boolean;
  /** Último mensaje cuya reacción (success/alert) ya expiró. */
  settledId: string | null;
}

/**
 * Estado de Tracer derivado de la conversación real (no simulado):
 * error → error · esperando/ejecutando herramientas → thinking · escribiendo
 * texto → speaking · usuario escribiendo → listening · respuesta que aplicó
 * filtros → success · respuesta que encontró anomalías → alert · resto → idle.
 */
export function deriveTracerState({ status, messages, hasError, listening, settledId }: Input): TracerState {
  if (hasError || status === "error") return "error";
  if (status === "submitted") return "thinking";

  const last = messages.at(-1);
  if (status === "streaming") {
    const part = last?.parts.at(-1);
    return part?.type === "text" ? "speaking" : "thinking";
  }

  if (listening) return "listening";
  if (last?.role === "assistant" && last.id !== settledId) {
    const tools = toolParts(last);
    const done = (name: string) => tools.find((t) => t.name === name && t.part.state === "output-available");
    if (done("updateDashboardFilters")) return "success";
    const incidents = done("listIncidents");
    if (incidents && ((incidents.part.output as { total?: number })?.total ?? 0) > 0) return "alert";
  }
  return "idle";
}

export const TRACER_STATUS_TEXT: Record<TracerState, string> = {
  idle: "Listo para explorar",
  listening: "Escuchando…",
  thinking: "Consultando los datos…",
  speaking: "Respondiendo…",
  success: "Dashboard actualizado",
  alert: "Encontré anomalías",
  error: "No pude completar la consulta",
};
