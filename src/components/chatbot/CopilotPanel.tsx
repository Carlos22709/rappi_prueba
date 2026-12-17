"use client";

import { Sparkles } from "lucide-react";
import TracerMascot from "@/components/mascot/TracerMascot";

/**
 * Espacio reservado para el copiloto (Fase 3). Por ahora solo presenta a
 * Tracer en estado idle: no hay IA conectada ni respuestas simuladas.
 */
export function CopilotPanel() {
  return (
    <section
      aria-label="Copiloto Tracer"
      className="flex flex-col items-center rounded-2xl border bg-card p-5 text-center shadow-[0_1px_2px_rgba(32,32,50,.04),0_8px_24px_-12px_rgba(32,32,50,.10)]"
    >
      <div className="flex w-full items-center justify-between">
        <span className="flex items-center gap-1.5 text-sm font-semibold">
          <Sparkles className="size-4 text-brand" aria-hidden /> Tracer
        </span>
        <span className="rounded-full bg-muted px-2 py-0.5 text-[0.7rem] text-muted-foreground">Próximamente</span>
      </div>
      <div className="relative mt-3 grid w-full place-items-center rounded-xl bg-gradient-to-b from-brand-soft to-transparent py-4">
        <TracerMascot state="idle" size={150} className="h-auto w-[130px] sm:w-[150px]" />
      </div>
      <h2 className="mt-3 text-base font-semibold">Tu copiloto de visibilidad</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Pronto podrás preguntarle a Tracer sobre la visibilidad y las anomalías, y Tracer ajustará los filtros del dashboard
        con los mismos datos que ves aquí.
      </p>
    </section>
  );
}
