# Dataset: disponibilidad de tiendas

`raw/` contiene los 201 exports originales de SignalFx (`AVAILABILITY-data*.csv`).
Se leen tal cual, sin preprocesamiento, desde `src/lib/data.ts`.

## Qué contiene realmente

| Aspecto | Hallazgo |
|---|---|
| Formato | Ancho: 1 fila por archivo, 4 columnas de metadatos + 1 columna por timestamp |
| Métrica | Una sola serie: `synthetic_monitoring_visible_stores` (plot `NOW`) |
| Granularidad | 1 punto cada 10 s; cada archivo cubre ~1 h |
| Rango | 2026-02-01 06:11:20 → 2026-02-11 15:00:00 (hora Colombia, UTC−5) |
| Puntos | 69.128 leídos → 67.141 únicos (1.987 duplicados por solapamiento entre archivos, 0 conflictos) |
| Faltantes | 0 celdas vacías o inválidas; 7 tramos sin archivo (≈ 1 h 25 min en total, el mayor 08-feb 19:00–19:59) |
| Pausa nocturna | Todos los días el monitoreo se detiene ~00:06 y se reanuda ~06:11 |
| Valores | 0 – 6.198.472 (pico: 06-feb 16:01:10) |

## Supuestos

1. **No hay datos por tienda.** El CSV no trae `store_id` ni eventos online/offline:
   es el conteo agregado de tiendas visibles. No se puede calcular la
   disponibilidad de una tienda específica ni cuántas tiendas distintas existen.
2. **Unidad.** Se reporta el valor tal como lo entrega la métrica. Su magnitud (hasta ~6,2 M)
   podría corresponder a visibilidad sumada sobre varios puntos de monitoreo sintético; no
   lo afirmamos porque el archivo no lo documenta.
3. **Tiempo, no registros.** Cada muestra representa el tiempo hasta la siguiente
   (tope 10 s). Los huecos no se rellenan con el último valor.
4. **Zona horaria.** Colombia no tiene horario de verano → offset fijo UTC−5.
5. **Día operativo.** Empieza a las 04:00: los minutos 00:00–00:06 cuentan en el día que cierran.
6. **Incidente vs. cierre.** Una caída > 15 % bajo la mediana de los 5 min previos abre un
   evento. Si vuelve a ≥ 90 % de esa referencia es un *incidente*; si no (2 h, hueco
   o fin de datos) es un *descenso sostenido* (cierre programado / pausa nocturna).
   Los escalones de las :00 y :30 por la noche son cierres programados, no fallas.

## Limitaciones

- 10,4 días: el patrón por día de la semana tiene 1–2 observaciones por día; no es estadísticamente robusto.
- El 11-feb termina a las 15:00 (día parcial, marcado `partial`).
- Sin el universo total de tiendas no existe un "% de disponibilidad" absoluto; se usan
  métricas relativas (vs. línea base, vs. día anterior) y tienda·hora perdidas.
