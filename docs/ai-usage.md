# Uso de IA

Registro factual; se actualiza en cada fase.

## En el desarrollo
Asistente: Claude Code (modelo Claude Opus 5.5), guiado por fases con aprobación humana entre ellas.

**Fase 1 – Fundamentos y motor de datos**
- Exploró los CSV con scripts y descubrió que no son eventos por tienda sino una serie agregada.
- Inicializó Next.js e implementó tipos, capa de datos, filtros, motor analítico y pruebas.
- Calibró los umbrales de incidentes inspeccionando episodios reales de caída; la primera
  versión (máximo como línea base, umbral 10 %) daba falsos positivos y se corrigió.
- Verificación ejecutada, no supuesta: pruebas, lint, typecheck y build.

**Harness**
- `AGENTS.md`, `CLAUDE.md` y `docs/` definen restricciones y flujo para el asistente.

## En el producto
- Gemini vía Vercel AI SDK (`@ai-sdk/google`): dependencia instalada, **aún no integrada**.
- Clave esperada en `GOOGLE_GENERATIVE_AI_API_KEY` (`.env.local`, fuera de git).
- Diseño previsto: el copiloto llamará a las funciones de `src/lib/analytics.ts` usando
  `FiltersSchema` como entrada, sin calcular métricas por su cuenta.
