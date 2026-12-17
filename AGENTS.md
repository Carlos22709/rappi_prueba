# Instrucciones para agentes

Plataforma de inteligencia operacional sobre la disponibilidad de tiendas de Rappi
(prueba técnica Rappi Makers Tech/AI). Monolito modular en Next.js.

## Contexto esencial
- El dataset (`data/raw/`, 201 CSV) es UNA serie agregada de tiendas visibles cada 10 s.
  No hay datos por tienda. Ver `data/README.md` antes de proponer métricas.
- Arquitectura y decisiones: `docs/architecture.md`. Uso de IA: `docs/ai-usage.md`.
- Dashboard y copiloto usan el mismo motor (`src/lib/analytics.ts`): única fuente de verdad.

## Restricciones
- Stack fijo: Next.js (App Router), TypeScript, Tailwind, shadcn/ui, ECharts, Motion,
  Lucide, Papa Parse, Vercel AI SDK + Gemini, Zod. No añadir dependencias sin pedirlo.
- Sin bases de datos, microservicios, LangChain, RAG ni Redux.
- `src/lib/analytics.ts` y `src/lib/filters.ts` son puros: sin React, Next, fs ni IA.
  Solo `src/lib/data.ts` lee disco (solo servidor).
- Métricas ponderadas por tiempo, nunca por número de registros.
- Producto: TraceAsk. Nunca afirmar tiendas individuales, disponibilidad absoluta, ventas
  perdidas ni causas: las anomalías son estimaciones heurísticas, no fallas confirmadas.
- Identidad: primario #7955D9, acento #A998EC, fondo #F7F7FA, texto #202032; Geist; Lucide.
- Mascota: `src/components/mascot/TracerMascot.tsx` es la única; no duplicarla.
- Copiloto: el modelo nunca calcula cifras; toda métrica sale de herramientas en `src/lib/ai.ts`
  que llaman al motor. Cuidar la cuota de Gemini al probar (plan gratuito muy limitado).
- No inventar datos, métricas, decisiones ni resultados de pruebas.
- No exponer claves: `.env.local` está en `.gitignore`.
- Trabajar por fases; no adelantar funcionalidades de fases posteriores.
- Commits solo cuando el usuario los pida.

## Flujo por componente
1. Comprender el objetivo y el alcance pedido.
2. Definir criterios de aceptación verificables.
3. Implementar solo dentro del alcance.
4. Verificar lo que aplique: `npm test`, `npx tsc --noEmit` (tras `npm run build`, que
   genera los tipos de Next), `npm run lint`, `npm run build`.
5. Reportar resultados reales, limitaciones y desviaciones.
6. Actualizar `docs/` si cambió la arquitectura, una decisión o el uso de IA.
7. Esperar aprobación antes de avanzar.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
