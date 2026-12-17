# TraceAsk

Inteligencia operacional sobre la **visibilidad agregada de tiendas** de Rappi y sus anomalías
(prueba técnica Rappi Makers Tech/AI). Combina un dashboard analítico con **Tracer**, un copiloto
conversacional (Gemini) que consulta el mismo motor de métricas y puede filtrar el dashboard.

**Demo:** https://rappiprueba.vercel.app/

## Descripción
El dataset son 201 exports CSV de SignalFx con **una sola métrica agregada**
(`synthetic_monitoring_visible_stores`): número de tiendas visibles cada 10 s, del
2026-02-01 06:11 al 2026-02-11 15:00 (hora Colombia). Tras limpiar duplicados quedan 67.141 puntos.

- **KPIs**: visibilidad promedio ponderada por tiempo, pico, anomalías detectadas y pérdida estimada (tienda·hora).
- **Gráficos** (ECharts): serie temporal con anomalías (rojo), descensos sostenidos (ámbar) y huecos sin datos (gris);
  perfil por hora; mapa de calor día × hora; comparación diaria con días parciales marcados.
- **Filtros** por fechas, franja horaria y día de la semana; clic en un día de los gráficos para explorarlo.
- **Anomalías**: tabla con acceso directo a cada intervalo; caso destacado 10-feb 15:25 (−71,4 %, 76 min).
- **Calidad de datos**: huecos frente a ceros, pausas nocturnas, duplicados y días parciales.
- **Copiloto Tracer**: responde en español con streaming, consulta el motor mediante herramientas,
  aplica filtros al dashboard y su mascota refleja el estado real de la conversación
  (escuchando, consultando, respondiendo, resultado, error).

## Arquitectura
Monolito modular en Next.js (App Router), sin base de datos: los CSV se leen en el servidor y se
cachean en memoria. Dashboard y copiloto usan el mismo motor (`src/lib/analytics.ts`).

```
data/raw/*.csv ─► lib/data.ts (parseo, validación Zod, dedupe, caché; solo servidor)
                      ▼
              lib/analytics.ts (funciones puras) ◄── lib/filters.ts (FiltersSchema)
               ▲                    ▲
 GET /api/analytics          POST /api/chat ─► Gemini (streamText + herramientas de lib/ai.ts)
               ▲                    ▲
          Dashboard ◄── filtros ── CopilotPanel (useChat) + TracerMascot
```

Detalle de módulos y decisiones: [docs/architecture.md](docs/architecture.md).

## Tecnologías
Next.js 16 (App Router, Turbopack) · React 19 · TypeScript · Tailwind CSS 4 · shadcn/ui ·
ECharts 6 · Motion · Lucide · Papa Parse · Zod 4 · Vercel AI SDK 7 + `@ai-sdk/google` (Gemini) ·
Vitest. Despliegue en Vercel.

## Decisiones principales
- **Métricas ponderadas por tiempo**, nunca por número de registros; los huecos no se rellenan
  ni se confunden con ceros.
- **Hora Colombia** (UTC−5 fijo) y día operativo desde las 04:00.
- **Anomalía** = caída > 15 % bajo la mediana de los 5 min previos que se recupera a ≥ 90 %.
  Es una estimación heurística calibrada con este dataset, no una falla confirmada. Las caídas
  sin recuperación se tratan como "descensos sostenidos", sin pérdida estimada ni causa.
- **El modelo nunca calcula cifras**: cada número sale de herramientas que llaman al motor.
- **Modelo** `gemini-3-flash-preview`, con respaldo `gemini-3.1-flash-lite` si el principal
  responde 429 o no emite nada en 15 s; límite total de 50 s con error visible y opción de reintentar.

## Limitaciones
- No hay datos por tienda, ventas, ingresos ni causas: TraceAsk no puede responder qué tienda
  falló ni cuánto dinero se perdió (el copiloto lo declara).
- La visibilidad es un conteo agregado, no disponibilidad absoluta; no se conoce el total de tiendas.
- Huecos sin datos (7 cortos, ≈ 1 h 25 min, y pausas nocturnas ~00:06–06:11); el 11-feb es parcial.
- Los umbrales de anomalía están calibrados con estos 11 días y pueden no generalizar.
- Plan gratuito de Gemini: pocas solicitudes por minuto y por día. Con la cuota agotada se usa el
  modelo de respaldo; si tampoco responde, el chat muestra el error. La redacción de las
  respuestas puede variar entre ejecuciones.

Más detalle del dataset y supuestos: [data/README.md](data/README.md).

## Ejecución
Requisitos: Node.js ≥ 20.9 y una clave de Google AI Studio (solo para el copiloto).

```bash
npm install
# crear .env.local con GOOGLE_GENERATIVE_AI_API_KEY=...
npm run dev        # http://localhost:3000
```

| Variable (`.env.local` / Vercel) | Obligatoria | Por defecto |
|---|---|---|
| `GOOGLE_GENERATIVE_AI_API_KEY` | Sí, para el copiloto | — |
| `GEMINI_MODEL` | No | `gemini-3-flash-preview` |
| `GEMINI_FALLBACK_MODEL` | No | `gemini-3.1-flash-lite` |

Verificación:

```bash
npm test           # Vitest
npm run lint
npm run build
npx tsc --noEmit   # después del build (genera los tipos de rutas de Next)
```

## Uso de IA
- **En el desarrollo**: Claude Code construyó el proyecto por fases con aprobación humana entre
  ellas, siguiendo [AGENTS.md](AGENTS.md). Cada fase se verificó con pruebas, lint, build y
  pruebas en un navegador real.
- **En el producto**: Gemini vía Vercel AI SDK con tool calling. El prompt prohíbe inventar cifras
  y afirmar datos por tienda, ventas o causas.

Registro detallado y preguntas verificadas: [docs/ai-usage.md](docs/ai-usage.md).
