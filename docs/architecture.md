# Arquitectura

TraceAsk es un monolito modular en Next.js con tres capas.

| Capa | Ubicación | Estado |
|---|---|---|
| Datos | `data/raw/*.csv` → `src/lib/data.ts` | Fase 1 |
| Lógica | `src/lib/{time,filters,analytics}.ts` | Fase 1 |
| API | `src/app/api/analytics/route.ts` | Fase 2 |
| IA | `src/lib/ai.ts` + `src/app/api/chat/route.ts` | Fase 3 |
| Presentación | `src/components/{dashboard,charts,mascot,chatbot}` | Fases 2–3 |

```
data/raw/*.csv ──► data.ts (parseo + Zod + dedupe + caché, solo servidor)
                       │ Dataset
                       ▼
               analytics.ts (funciones puras) ◄── filters.ts (FiltersSchema)
                       │ buildOverview
                       ▼
         GET /api/analytics?from&to&days&hourFrom&hourTo&weekdays
                       │ JSON (~80–90 KB)
                       ▼
     Dashboard (cliente): KPIs · 4 gráficos ECharts · anomalías · calidad
                       ▲ filtros (updateDashboardFilters)
     Copiloto Tracer ──► POST /api/chat ──► Gemini (streamText + tools) ──► mismas funciones del motor
```

## Módulos
- `types/availability.ts`: tipos de dominio y de resultados (importables desde cliente).
- `lib/time.ts`: hora Colombia (UTC−5 fijo), día operativo (inicia 04:00), parseo de fechas.
- `lib/data.ts`: lee y valida los exports de SignalFx; falla ante estructura inesperada.
- `lib/filters.ts`: `FiltersSchema` (Zod) = contrato común de filtros para UI, API y copiloto.
- `lib/analytics.ts`: resumen, re-muestreo, perfiles, mapa de calor, incidentes, calidad y `buildOverview`.
- `lib/format.ts`: formatos es-CO en hora Colombia (solo presentación).
- `app/api/analytics/route.ts`: valida query → `loadDataset` → `buildOverview`. Sin cálculos propios. 400 con detalle si los filtros son inválidos.
- `components/dashboard/*`: `Dashboard` (estado de filtros, fetch, carga/vacío/error), `FiltersBar`, `KpiCards`, `IncidentsPanel`, `DataQualityCard`, `Section`.
- `components/charts/*`: `EChart` (wrapper con registro modular) + serie temporal, perfil horario, mapa de calor, comparación diaria.
- `components/mascot/TracerMascot.tsx`: personaje original aportado por el equipo, usado sin cambios.
- `lib/ai.ts`: modelo (Gemini con respaldo si hay 429 o no responde en 15 s), prompt de sistema y 5 herramientas: `getSummary`, `listIncidents`, `getHourlyProfile`, `getDataQuality` (consultan `buildOverview`/`dataQuality`) y `updateDashboardFilters` (valida con `FiltersSchema`; el cliente la aplica).
- `app/api/chat/route.ts`: `streamText` con hasta 6 pasos, streaming UI, límite de 50 s y errores legibles (cuota, timeout; el corte por tiempo se envía como error, no como cancelación silenciosa).
- `components/chatbot/*`: `CopilotPanel` (`useChat`, sugerencias, aplicar filtros, panel lateral en escritorio y flotante en móvil), `ChatMessage` (texto + chips de herramientas), `tracer-state.ts` (estado de Tracer derivado de la conversación).

## Decisiones técnicas

| Decisión | Motivo |
|---|---|
| Leer los 201 CSV crudos en runtime y cachear en memoria | Sin paso de build extra; los datos originales son la fuente |
| Rutas estáticas `process.cwd()/data/raw` + `outputFileTracingIncludes` | Turbopack solo traza esa carpeta (con una ruta dinámica trazaba todo el proyecto) |
| Ponderar cada muestra por el tiempo hasta la siguiente (tope 10 s) | Evita confundir % de registros con % de tiempo; los huecos no se rellenan |
| Offset fijo UTC−5 | Colombia no tiene horario de verano |
| Día operativo desde las 04:00 | El monitoreo corre ~06:11–00:06 |
| Anomalía = caída > 15 % bajo la mediana de 5 min previos que vuelve a ≥ 90 % | Calibrado con el dataset; separa caídas transitorias de cierres programados. Es heurístico, no una falla confirmada |
| Descensos sin recuperación sin pérdida estimada y sin causa atribuida | No existe nivel normal de referencia |
| Dashboard cliente que consume `/api/analytics` | Un único endpoint sirve a UI y, luego, al copiloto; filtros sin recargar página |
| Gráficas en UTC con timestamps desplazados a hora Colombia | El eje no depende del huso del navegador |
| Huecos como `null` en la serie (línea cortada) + franja gris | Distingue "sin datos" de "valor cero" |
| ECharts con importación modular (`echarts/core`) | Solo line, bar, heatmap y componentes usados |
| `MotionConfig reducedMotion="user"` | Respeta `prefers-reduced-motion` en todo el dashboard y la mascota |
| shadcn/ui (estilo `base-nova`) solo con button, card, badge, skeleton | Componentes base; el resto es Tailwind directo |
| Herramientas devuelven horas ya formateadas en hora Colombia | El modelo no convierte zonas ni maneja epoch |
| `updateDashboardFilters` como herramienta de servidor cuyo resultado aplica el cliente | Validación con Zod en servidor; el cliente aplica cada toolCallId una sola vez |
| Filtros actuales enviados en cada mensaje (`sendMessage(…, { body })`) | El modelo responde sobre lo que el usuario está viendo |
| Estado de Tracer derivado (no simulado) | thinking al consultar, speaking al escribir, success al aplicar filtros, alert si hay anomalías, error, listening al teclear |
| Modelo `gemini-3-flash-preview` + respaldo `gemini-3.1-flash-lite` ante 429 o 15 s sin respuesta (un reintento más con el respaldo) | Elegidos con pruebas reales de tool calling; el plan gratuito agota cuota rápido y en pruebas hubo llamadas que no respondían |
| Markdown mínimo propio en el chat | Negritas y listas sin añadir dependencias |
| Sin paquete `server-only` | Rompería las pruebas; `node:fs` ya impide usar `data.ts` en cliente |

## Despliegue
- Función `/api/analytics`: 356 archivos trazados, ~6,9 MB (4,9 MB son los 201 CSV).
- Respuesta típica: ~87 KB sin filtros; ≤ 1000 puntos de serie por petición.
- Primera petición en frío ~0,9 s (lectura y parseo de CSV); siguientes ~0,2 s.

## Verificación
`npm test` · `npm run lint` · `npm run build` · `npx tsc --noEmit` (después del build).

Último resultado (Fase 3): 40/40 pruebas, typecheck, lint y build sin errores ni advertencias.
Verificación visual con Chrome headless (CDP, sin dependencias): escritorio 1440 px y móvil 390 px,
caso 10-feb, filtros día/franja, estado vacío, animación idle y movimiento reducido; sin errores de consola.
Fase 3: preguntas reales contra Gemini y E2E del chat en navegador (sugerencia → herramientas → filtros aplicados → estados de Tracer).

Fase final: 45/45 pruebas, lint, build y typecheck sin errores. Métricas del dashboard contrastadas
con un cálculo independiente sobre los CSV crudos (promedio, pico, ceros, huecos, picos diarios,
filtro lunes 12–18 h y ausencia de puntos inventados en el hueco del 08-feb): todas coinciden.
E2E en navegador con las 5 preguntas de validación (ver `docs/ai-usage.md`).
