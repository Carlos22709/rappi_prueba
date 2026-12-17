"use client";

import { useChat } from "@ai-sdk/react";
import { ArrowUp, RotateCcw, Square, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import TracerMascot from "@/components/mascot/TracerMascot";
import { Button } from "@/components/ui/button";
import type { Filters } from "@/lib/filters";
import { cn } from "@/lib/utils";
import { ChatMessage } from "./ChatMessage";
import { TRACER_STATUS_TEXT, deriveTracerState, toolParts } from "./tracer-state";

const SUGGESTIONS = [
  "¿Cuál fue la mayor anomalía? Muéstramela",
  "¿En qué franja horaria hay más tiendas visibles?",
  "Compara el lunes 9 con el martes 10 de febrero",
  "¿Qué tan completos están los datos?",
];

interface Props {
  filters: Filters;
  onApplyFilters: (filters: Filters) => void;
}

/** Copiloto Tracer: chat con streaming sobre /api/chat y control de filtros. */
export function CopilotPanel({ filters, onApplyFilters }: Props) {
  const [open, setOpen] = useState(false); // solo pantallas < xl
  const [input, setInput] = useState("");
  const [focused, setFocused] = useState(false);
  const [settledId, setSettledId] = useState<string | null>(null);

  // POST /api/chat (ruta por defecto). Cada envío adjunta los filtros vigentes como contexto.
  const { messages, sendMessage, status, error, stop, regenerate, setMessages } = useChat();
  const busy = status === "submitted" || status === "streaming";

  // Aplica al dashboard cada llamada exitosa a updateDashboardFilters (una sola vez).
  const applied = useRef(new Set<string>());
  useEffect(() => {
    for (const message of messages) {
      for (const { part, name } of toolParts(message)) {
        if (name !== "updateDashboardFilters" || part.state !== "output-available" || applied.current.has(part.toolCallId)) continue;
        applied.current.add(part.toolCallId);
        onApplyFilters((part.output as { filters: Filters }).filters ?? {});
        setTimeout(() => setOpen(false), 600); // en móvil, deja ver el dashboard
      }
    }
  }, [messages, onApplyFilters]);

  // Las reacciones success/alert duran unos segundos y vuelven a idle.
  const lastId = messages.at(-1)?.id ?? null;
  useEffect(() => {
    if (status !== "ready" || !lastId) return;
    const timer = setTimeout(() => setSettledId(lastId), 3500);
    return () => clearTimeout(timer);
  }, [status, lastId]);

  const tracerState = deriveTracerState({
    status,
    messages,
    hasError: !!error,
    listening: focused && input.trim().length > 0,
    settledId,
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const send = (text: string) => {
    if (!text.trim() || busy) return;
    sendMessage({ text: text.trim() }, { body: { filters } });
    setInput("");
  };

  const empty = messages.length === 0;

  return (
    <>
      <section
        aria-label="Copiloto Tracer"
        className={cn(
          "flex-col overflow-hidden rounded-2xl border bg-card shadow-[0_1px_2px_rgba(32,32,50,.04),0_8px_24px_-12px_rgba(32,32,50,.10)]",
          "xl:flex xl:h-[calc(100vh-108px)]",
          open ? "fixed inset-x-2 top-[72px] bottom-2 z-40 flex shadow-2xl" : "hidden",
        )}
      >
        {/* Encabezado con Tracer y su estado: protagonista con el chat vacío, compacto al conversar */}
        <header
          className={cn(
            "relative flex border-b bg-gradient-to-b from-brand-soft/80 to-transparent px-4",
            empty ? "flex-col items-center pt-5 pb-4 text-center" : "items-center gap-3 py-2",
          )}
        >
          <motion.div layout transition={{ type: "spring", stiffness: 260, damping: 26 }} className="shrink-0">
            <TracerMascot state={tracerState} size={empty ? 140 : 88} className="h-auto" />
          </motion.div>
          <motion.div layout="position" className={cn("min-w-0", empty ? "mt-1" : "flex-1")}>
            <p className={cn("font-semibold", empty ? "text-base" : "text-sm")}>Tracer</p>
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={tracerState}
                initial={{ opacity: 0, y: 3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                className={cn("text-xs", tracerState === "error" ? "text-danger" : "text-muted-foreground")}
                aria-live="polite"
              >
                {TRACER_STATUS_TEXT[tracerState]}
              </motion.p>
            </AnimatePresence>
          </motion.div>
          <div className={cn("flex gap-1", empty && "absolute top-2 right-2")}>
            {!empty && (
              <Button size="icon-sm" variant="ghost" aria-label="Nueva conversación" title="Nueva conversación" onClick={() => { stop(); setMessages([]); }}>
                <RotateCcw />
              </Button>
            )}
            <Button size="icon-sm" variant="ghost" className="xl:hidden" aria-label="Cerrar copiloto" onClick={() => setOpen(false)}>
              <X />
            </Button>
          </div>
        </header>

        {/* Conversación */}
        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {empty ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Pregúntame por la visibilidad de tiendas, las anomalías o la calidad de los datos.
              </p>
              <div className="flex flex-col gap-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    className="rounded-xl border px-3 py-2 text-left text-xs transition hover:border-brand-accent hover:bg-brand-soft/50"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => <ChatMessage key={m.id} message={m} />)
          )}
          {status === "submitted" && (
            <div className="flex gap-1 px-1" aria-label="Tracer está pensando">
              {[0, 1, 2].map((i) => (
                <motion.span key={i} className="size-1.5 rounded-full bg-brand-accent"
                  animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }} />
              ))}
            </div>
          )}
          {error && (
            <div role="alert" className="rounded-xl border border-danger/30 bg-danger/5 px-3 py-2 text-xs">
              <p className="text-danger">{error.message || "No se pudo completar la consulta."}</p>
              <button type="button" className="mt-1 font-medium text-brand underline-offset-2 hover:underline" onClick={() => regenerate({ body: { filters } })}>
                Reintentar
              </button>
            </div>
          )}
        </div>

        {/* Entrada */}
        <form
          className="flex items-center gap-2 border-t p-3"
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Pregúntale a Tracer…"
            aria-label="Mensaje para Tracer"
            className="h-9 min-w-0 flex-1 rounded-xl border border-input bg-background px-3 text-sm outline-none transition focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
          />
          {busy ? (
            <Button type="button" size="icon" variant="outline" aria-label="Detener" onClick={() => stop()}>
              <Square className="size-3.5" />
            </Button>
          ) : (
            <Button type="submit" size="icon" aria-label="Enviar" disabled={!input.trim()}>
              <ArrowUp />
            </Button>
          )}
        </form>
      </section>

      {/* Botón flotante en pantallas pequeñas */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "fixed right-4 bottom-4 z-30 flex items-center gap-2 rounded-full bg-brand py-1.5 pr-5 pl-1.5 text-sm font-medium text-white shadow-[0_10px_30px_-8px_rgba(121,85,217,.8)] xl:hidden",
          open && "hidden",
        )}
      >
        <span className="grid size-12 place-items-center rounded-full bg-white" aria-hidden>
          <TracerMascot state={tracerState} size={44} className="h-auto" />
        </span>
        Pregúntale a Tracer
      </button>
    </>
  );
}
