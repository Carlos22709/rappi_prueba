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

Variables: `GOOGLE_GENERATIVE_AI_API_KEY` en `.env.local` (para el copiloto, fase posterior).

## Qué incluye
- KPIs: visibilidad promedio (ponderada por tiempo), pico, anomalías detectadas y pérdida estimada en tienda·hora.
- Serie temporal con anomalías, descensos sostenidos y huecos resaltados; perfil por hora; mapa de calor día × hora; comparación diaria.
- Filtros por rango de fechas, franja horaria y día de la semana; clic en día para explorarlo.
- Tabla de anomalías con acceso directo al intervalo (caso destacado: 10-feb 15:25).
- Calidad de datos: huecos vs. ceros, pausas nocturnas y días parciales. Todo en hora Colombia.
- `GET /api/analytics`: el mismo motor que usará el copiloto.

## Documentación
- [Dataset, supuestos y limitaciones](data/README.md)
- [Arquitectura y decisiones](docs/architecture.md)
- [Uso de IA](docs/ai-usage.md)
- [Instrucciones para agentes](AGENTS.md)
