# TraceAsk

Inteligencia operacional sobre la **visibilidad agregada de tiendas** de Rappi y sus anomalías
(prueba técnica Rappi Makers Tech/AI). El dataset es una serie agregada cada 10 s: no hay datos
por tienda, ventas ni causas de los descensos.

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # pruebas (Vitest)
npm run lint
npm run build
```

Variables (`.env.local` y Vercel): `GOOGLE_GENERATIVE_AI_API_KEY` (obligatoria); `GEMINI_MODEL` y
`GEMINI_FALLBACK_MODEL` opcionales (por defecto `gemini-3-flash-preview` y `gemini-3.1-flash-lite`).

## Qué incluye
- KPIs: visibilidad promedio (ponderada por tiempo), pico, anomalías detectadas y pérdida estimada en tienda·hora.
- Serie temporal con anomalías, descensos sostenidos y huecos resaltados; perfil por hora; mapa de calor día × hora; comparación diaria.
- Filtros por rango de fechas, franja horaria y día de la semana; clic en día para explorarlo.
- Tabla de anomalías con acceso directo al intervalo (caso destacado: 10-feb 15:25).
- Calidad de datos: huecos vs. ceros, pausas nocturnas y días parciales. Todo en hora Colombia.
- **Copiloto Tracer** (Gemini + tool calling, streaming): responde con el mismo motor del dashboard,
  cambia sus filtros y anima a Tracer según el estado real de la conversación.
- `GET /api/analytics` y `POST /api/chat`: ambos sobre el mismo motor analítico.

## Documentación
- [Dataset, supuestos y limitaciones](data/README.md)
- [Arquitectura y decisiones](docs/architecture.md)
- [Uso de IA](docs/ai-usage.md)
- [Instrucciones para agentes](AGENTS.md)
