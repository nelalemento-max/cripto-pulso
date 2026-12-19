# Observatorio diésel v1

Fuentes: ANH tabla s=522 (precio observado), EIA Gulf Coast ULSD (proxy, USD/galón US), con respaldo de las cinco observaciones recientes de la misma serie DDFUELUSGULF en FRED, BCB TCO (Bs/USD). Fechas fuente y fuentes históricas incluidas en `lib/diesel-model.ts`. No usa Argus ni pretende ejecutar el disparador normativo.

- Reconstrucción retrospectiva: promedios de 7 observaciones EIA/7 días lunes-viernes BCB, costos históricos 3,94 / 4,13 Bs/L según fecha, márgenes 0,80, divisor 0,87. Los históricos descargados pueden estar revisados: no son prueba de predicción.
- Predicción experimental: ancla al precio ANH disponible, extrapola cambio EIA × BCB con tendencia de hasta 14 observaciones, límites diarios explícitos y corrección gradual del error histórico. No anuncia una fecha de ajuste regulatorio.
- Sesgo: media de errores del pronóstico sin corrección, últimas 30 muestras por horizonte; mínimo 5 muestras; contracción n/(n+10), límite ±1 Bs/L.
- Sensibilidad: mínimo 0,50 Bs/L o dos veces el MAE observado, más 0,10 por día. No es intervalo probabilístico.
- Una emisión por hora, timestamp real y bucket separados. Solo primera emisión por día/horizonte se evalúa; días objetivo cerrados y con observación ANH. Sin imputar días ausentes.
- Velas OHLC por fecha objetivo común, agrupación 1/10/24 h (buckets UTC, etiquetas Bolivia). Datos iguales producen velas planas. No genera velas históricas anteriores al inicio.

## Persistencia y operación

Supabase tablas privadas con RLS: fuel_price_market, fuel_price_forecasts, fuel_price_ticks, fuel_price_observations. `service_role` tiene SELECT/INSERT para forecasts y ticks, sin UPDATE/DELETE. Predicciones: PK issued_hour + model_version; issued_at conserva hora efectiva. Upsert DO NOTHING preserva primera emisión de cada hora.

Cron existente diesel-price-observation llama GET /api/diesel-price cada hora, minuto 10. HTTP fuentes con caché horaria; página consulta cada hora. EIA >10 días o BCB >4 días sin datos impide nuevas emisiones. Precio ANH no confirmado impide nuevas emisiones. Se conserva lo anterior con aviso.

Retención diaria diesel-model-retention: 180 días para entradas/velas/emisiones, 365 para observaciones ANH. API muestra hasta 240 emisiones recientes y consulta hasta 2200 para evaluación (puede aplicar límite de filas PostgREST). Tablas de pequeña escala separadas del historial de estaciones.

## Verificación

`node --experimental-strip-types --test tests/diesel-model.test.mjs`
`npm run build`

Comprobar GET /api/diesel-price: fuentes con fechas, forecast emitido, scores vacíos al inicio. Segunda consulta misma hora conserva issued_at y puntos. Verificar privilegios: anon sin SELECT y service_role sin UPDATE de forecasts.
