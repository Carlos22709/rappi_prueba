# Arquitectura

Monolito modular en Next.js con tres capas.

| Capa | Ubicación | Estado |
|---|---|---|
| Datos | `data/raw/*.csv` → `src/lib/data.ts` | Implementada (Fase 1) |
| Lógica | `src/lib/{time,filters,analytics}.ts` | Implementada (Fase 1) |
| Presentación | `src/app`, `src/components` | Pendiente |

```
data/raw/*.csv ──► data.ts (parseo + Zod + dedupe + caché, solo servidor)
                       │ Dataset
                       ▼
               analytics.ts (funciones puras) ◄── filters.ts (FiltersSchema)
                       │
          ┌────────────┴────────────┐
     dashboard (pend.)        copiloto (pend.)
```

## Módulos
- `types/availability.ts`: tipos de dominio y de resultados (importables desde cliente).
- `lib/time.ts`: hora Colombia (UTC−5 fijo), día operativo (inicia 04:00), parseo de fechas.
- `lib/data.ts`: lee y valida los exports de SignalFx; falla ante estructura inesperada.
- `lib/filters.ts`: `FiltersSchema` (Zod) = contrato común de filtros para UI, API y copiloto.
- `lib/analytics.ts`: resumen, re-muestreo, perfil horario, resumen diario, mapa de calor,
  detección de incidentes, calidad de datos y `buildOverview` como punto de entrada.

## Decisiones técnicas

| Decisión | Motivo |
|---|---|
| Leer los 201 CSV crudos en runtime y cachear en memoria | Sin paso de build extra; los datos originales son la fuente. `outputFileTracingIncludes` los incluye en Vercel |
| Ponderar cada muestra por el tiempo hasta la siguiente (tope 10 s) | Evita confundir % de registros con % de tiempo; los huecos no se rellenan |
| Offset fijo UTC−5 en vez de librería de zonas | Colombia no tiene horario de verano |
| Día operativo desde las 04:00 | El monitoreo corre ~06:11–00:06; los minutos tras medianoche pertenecen al día que cierran |
| Incidente = caída > 15 % bajo la mediana de 5 min previos que vuelve a ≥ 90 % | Calibrado con el dataset: separa fallas reales de cierres programados (:00/:30) y es robusto a picos aislados |
| Descensos sin recuperación sin pérdida estimada (`null`) | No existe nivel normal de referencia |
| Sin paquete `server-only` | Rompería las pruebas; `node:fs` ya impide usar `data.ts` en cliente |
| Vitest como única herramienta añadida | Pruebas TypeScript con alias `@/` sin configuración compleja |

## Verificación
`npm test` · `npm run lint` · `npm run build` · `npx tsc --noEmit` (después del build).

Último resultado (Fase 1): 31/31 pruebas, lint y build sin errores.
