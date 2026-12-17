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

**Fase 2 – Dashboard e identidad TraceAsk**
- Implementó endpoint, dashboard, gráficos, filtros, tabla de anomalías e indicador de calidad.
- Integró `TracerMascot.tsx` (creado por el equipo) sin modificarlo.
- Verificó en un navegador headless real: capturas en escritorio y móvil, interacción con
  filtros, caso 10-feb, estado vacío y respeto de movimiento reducido.
- Correcciones surgidas de esa verificación: el mapa de calor con pocos días estiraba las
  celdas y la serie marcaba huecos fuera de la franja filtrada. El build señaló una ruta de
  lectura dinámica que habría desplegado todo el proyecto; se cambió a ruta estática.

**Fase 3 – Copiloto con Gemini**
- Implementó la ruta de chat, las herramientas sobre el motor y la UI del copiloto.
- Revisó la documentación local de AI SDK v7 (cambió la API respecto a versiones previas).
- Probó modelos reales: `gemini-2.5-flash` ya no está disponible para claves nuevas;
  `gemini-3.5-flash`, `gemini-3.8-flash` y `gemini-flash-latest` no respondían en 50 s;
  `gemini-3-flash-preview` y `gemini-3.1-flash-lite` sí (2,6 s y 5,9 s en tool calling).
- Las pruebas agotaron la cuota gratuita (5 solicitudes/min y 20/día para gemini-3-flash);
  de ahí el respaldo automático y el mensaje de error específico.

**Fase final – Validación y entrega**
- Contrastó las métricas del dashboard con un script independiente sobre los CSV crudos.
- Revisó que no hubiera claves en archivos versionados, historial de Git ni bundle del cliente.
- Ejecutó en navegador real (Chrome headless vía CDP) una conversación con las 5 preguntas
  de validación, registrando herramientas, respuesta, estados de Tracer y efecto en el dashboard.
- Errores encontrados y corregidos en esa validación:
  - Al agotarse los 50 s la respuesta quedaba vacía sin aviso (el SDK lo trata como
    cancelación). Ahora llega como error visible con "Reintentar".
  - De forma intermitente una llamada al modelo no respondía (sin 429) y agotaba los 50 s.
    Ahora cada llamada que no emite nada en 15 s pasa al modelo de respaldo. El caso está
    cubierto por pruebas unitarias; en la última ejecución E2E no se volvió a presentar el bloqueo.

**Harness**
- `AGENTS.md`, `CLAUDE.md` y `docs/` definen restricciones y flujo para el asistente.

## En el producto
- Copiloto Tracer: Gemini vía Vercel AI SDK v7 (`@ai-sdk/google`), streaming y tool calling.
- El modelo no calcula métricas: cada cifra sale de herramientas que llaman a `src/lib/analytics.ts`.
- Puede cambiar los filtros del dashboard (`updateDashboardFilters`, validado con `FiltersSchema`).
- Reglas del prompt: español, no inventar cifras, no afirmar datos por tienda/ventas/causas,
  anomalías = estimaciones heurísticas, descensos sostenidos sin causa atribuida.
- Variables: `GOOGLE_GENERATIVE_AI_API_KEY` (obligatoria), `GEMINI_MODEL` y `GEMINI_FALLBACK_MODEL` (opcionales).

### Validación final (conversación real en navegador, modelo de respaldo por cuota agotada)
| Pregunta | Resultado observado |
|---|---|
| ¿Cuál fue la anomalía más significativa? | listIncidents → updateDashboardFilters. 10-feb 15:25–16:41, −71,4 %, 76 min, 4,17 M tienda·h; dashboard filtrado 14:40–17:26 (KPIs 4,08 M · 5,77 M · 1 · 4,17 M) |
| ¿Cuánto duró el incidente del 10 de febrero? | 76 minutos, 15:25 → 16:41 (del contexto de la conversación) |
| Muéstrame ese incidente en el dashboard. | updateDashboardFilters; dashboard en 10-feb 14:40 → 17:26 |
| ¿Qué tienda individual tuvo más desconexiones? | Declara que no hay datos por tienda, solo la serie agregada |
| ¿Cuánto dinero perdió Rappi? | Declara que no hay datos financieros ni de ventas; tienda·hora no es dinero |

Estados de Tracer observados: escuchando (al teclear) → analizando → respondiendo → resultado → listo; error con
"Reintentar" ante el tiempo agotado. Sin errores de consola.

### Preguntas verificadas en la Fase 3 (respuestas reales)
| Pregunta | Herramientas | Resultado |
|---|---|---|
| ¿Cuál fue la mayor anomalía? Muéstramela | listIncidents → updateDashboardFilters | 10-feb 15:25, −71,4 %, 76 min, 4.169.799 tienda·h; dashboard filtrado |
| ¿Qué franja tiene más/menos visibilidad? | getHourlyProfile | Máx. 17:00 (5.247.763), mín. 06:00 (13.241) |
| Compara lunes 9 y martes 10 | getSummary ×2 | Cifras por día coinciden con el dashboard |
| ¿Qué tan completos están los datos? | getDataQuality | 7 huecos, 10 pausas, 1.987 duplicados, 6 ceros, 11-feb parcial |
| ¿Cuántas ventas se perdieron y por qué? | getSummary, listIncidents | Declara que no hay datos de ventas ni causas |
| Fines de semana de 12 a 18 h | updateDashboardFilters, getSummary | Filtros {weekdays:[0,6], 12–18} aplicados |
| ¿Qué pasa a medianoche? ¿Son cierres? | getHourlyProfile, getDataQuality | Describe el descenso y la pausa; no confirma causa |
