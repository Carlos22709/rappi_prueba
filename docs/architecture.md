# Arquitectura

TraceAsk es un monolito modular en Next.js con tres capas.

| Capa | Ubicación | Estado |
|---|---|---|
| Datos | `data/raw/*.csv` → `src/lib/data.ts` | Fase 1 |
| Lógica | `src/lib/{time,filters,analytics}.ts` | Fase 1 |
| API | `src/app/api/analytics/route.ts` | Fase 2 |
| Presentación | `src/components/{dashboard,charts,mascot,chatbot}` | Fase 2 (copiloto pendiente) |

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
                       └── panel lateral reservado al copiloto (Tracer, idle)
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
- `components/chatbot/CopilotPanel.tsx`: espacio reservado; muestra a Tracer en `idle`, sin IA.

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
| Sin paquete `server-only` | Rompería las pruebas; `node:fs` ya impide usar `data.ts` en cliente |

## Despliegue
- Función `/api/analytics`: 356 archivos trazados, ~6,9 MB (4,9 MB son los 201 CSV).
- Respuesta típica: ~87 KB sin filtros; ≤ 1000 puntos de serie por petición.
- Primera petición en frío ~0,9 s (lectura y parseo de CSV); siguientes ~0,2 s.

## Verificación
`npm test` · `npm run lint` · `npm run build` · `npx tsc --noEmit` (después del build).

Último resultado (Fase 2): 31/31 pruebas, typecheck, lint y build sin errores ni advertencias.
Verificación visual con Chrome headless (CDP, sin dependencias): escritorio 1440 px y móvil 390 px,
caso 10-feb, filtros día/franja, estado vacío, animación idle y movimiento reducido; sin errores de consola.
