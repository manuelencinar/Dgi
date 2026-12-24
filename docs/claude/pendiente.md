# EverDiv — pendiente

> Detalle movido desde CLAUDE.md (24-dic-2026). Se lee solo cuando hace falta.

## ⏭️ PENDIENTE — retomar aquí (24-dic-2026)
Plan aprobado por el usuario para hacer la herramienta más fiable: "Adelante. Todo menos lo del proveedor de datos, ya que de momento no tengo presupuesto y todo debe ser gratis". Tras cada punto: tests, `npm test`, build, commit, push, deploy y actualizar esta lista.

**Hecho (commit `037214b`, desplegado y verificado)**: 1) alertas de watchlist al terminar la carga de precios; 2) "verde" = datos completos. Run real 51577762830: cobertura 99,5% (antes ~60%) y alertas con respuesta 200. Ver "Healthcheck de frescura de datos" y "GitHub Actions".

**Cargas de datos en curso (de una en una, sin solapar)**
- [ ] Repaso de cotización lanzado: run 51579082262 (`gh run view 51579082262`). Es la PRIMERA ejecución completa de `update_market.py`. Hasta que termine bien, `data-watch` lo marca en rojo y envía email.
- [ ] Después, puesta al día de fundamentales (~448 empresas): `gh workflow run update_all.yml -f job=fundamentals -f checked_before=2026-12-01`. La fecha es necesaria porque la carga de precios reescribía `updated_at` y las hacía parecer revisadas.
- [ ] Fondos con precio mal: `FGEQ.L`, `ISPA.AS` (sin precio), `SPYL` (0), `TDIV.AS`, `VHYL.L` (antiguo).

**3) Una sola nota por empresa — EMPEZADO**
- Problema medido: los listados usan `computeScore` (`lib/screener.js`) y la ficha `computeDGIScore`. En 1.758 empresas comparables la diferencia mediana es 1,0 punto; 847 difieren >1 y 321 >2. El `intrinsic_value` guardado difiere >5% del de la ficha en 771 de 1.284, y 549 tienen valor guardado que la ficha rechaza.
- Creado `webapp/lib/company-score.js` (`scoreCompany(f, {type, currency, manual, quarterly})` → `{detail, streak, cagr, moat, dcf, score, bank, insurer, reit}`), **todavía sin conectar a nada**. Por alinear: `balanceFirst` de la ficha toma el primer valor no nulo del array; `latestEquity` solo mira el índice 0.
- Diseño decidido:
  - El snapshot (`app/api/cron/snapshot-scores`) calcula todas con `scoreCompany` y guarda UN JSON en un bucket privado de Storage (`derived`, `scores/latest.json`): total, prepenalty, sectorType, categorías, valor intrínseco (null si no disponible), foso, erosión y confianza. Autenticar con `isCronAuthorized`. Registrar `scores_snapshot` en `admin_logs` y que `data-health` lea eso. `score_history` sigue semanal (no llenar la BD gratuita).
  - `scripts/trigger_alerts.py` llama primero al snapshot (~40 s, subir timeout) y luego a las alertas; también tras fundamentales y repaso. Cron de Vercel como respaldo.
  - Lector nuevo (`lib/score-store.js`, `memoAsync` 10 min) que aplica nota y valor intrínseco sobre la fila. NO reescribir la columna `intrinsic_value`. **Ejecutar el snapshot una vez antes de desplegar los lectores**, o las notas saldrán vacías.
  - Ficha y ficha móvil: nota con `scoreCompany` al cierre guardado; MoS con precio vivo. `_recentRevYoY` también para free (calcular en servidor, no enviar los trimestres).
  - Erosión del foso (−1,0): moverla a `buildPenalties` (`lib/dgi-score.js`), comprobando que aplica a banca/REITs, y quitarla de `screener-companies` (y del tooltip de `ScreenerClient`).
  - Mantener el gate de yield 0,3% en listados. Borrar `computeScore` al terminar.
  - Mínimo de datos: cobertura = peso de métricas con nota / peso total. Investigar notas sospechosas (la `catScore` ignora lo que falta): GARAN.IS 9,4, FCSS.L 9,3, BRSC.L 9,2, TGNO4.BA, TRAN.BA, BCG.L, FSG.L.
  - Recalibrar la zona de compra: con la nota nueva pasa de 105 a 210 empresas; mantener ~5% y unificar en una constante `BZ_MIN_SCORE` (screener), `BUYZONE_MIN_SCORE` (check-watchlist-alerts), `MIN_SCORE` (fit-recommendations), `MIN_QUALITY` (buy-price), `QUALITY_FLOOR` (build-plan) y goldenRules.
- Por migrar desde `computeScore`: `screener-companies`, `comparador` (y con él el PDF), `watchlist-enrich`, páginas `aristocratas`, `canibales`, `compounders`. Desde `computeDGIScore`: ficha, `api/mobile/v1/company/[ticker]`, `resumen-mensual`, `AlertsSettings` y `PortfolioDGIScore` (cliente → endpoint premium-gated tipo `/api/cartera/scores`). Lectores de `intrinsic_value`: además `marginSafety` y `check-watchlist-alerts`. Lectores de `score_history`: `app/page.js` y `check-watchlist-alerts`.
- Ayudas de medición (fuera del repo; pueden desaparecer, el volcado es regenerable con `dump.mjs`): `C:\Users\manue\AppData\Local\Temp\claude\D--Proyectos-EverDiv\4bfb0bc7-88b8-4a03-8c47-d629701e36b6\scratchpad` (`dump.json`, `dump.mjs`, `cmp.mjs`; copiar `cmp.mjs` a `webapp/test/_cmp.mjs`, ejecutar con `node --import ./test/register-alias.mjs test/_cmp.mjs <dump.json>` y borrarlo).

**4) Confianza del dato**: `lib/data-confidence.js` pura (alta/media/baja + motivos: cobertura, frescura, fiabilidad de la valoración), visible con la fecha del dato, guardada en el JSON del snapshot; confianza baja → fuera de zona de compra. Hacerla junto con el 3.

**5) Demostrar que el Score funciona**: con `score_history`, medir si las notas altas recortan menos el dividendo. El histórico aún es corto: indicarlo.

**6) Firma del APK** con la clave de subida propia en vez de la de debug pública (`mobile_android.yml`). El repo es PÚBLICO: no commitear ni imprimir keystore/contraseña. Crear los secrets de GitHub requiere autorización explícita del usuario. Obliga a desinstalar y reinstalar la app una vez.

**Sin verificar en un móvil real**: instalación/actualización automática del APK, retorno del login con Google, cartera y watchlist con sesión.

**No empezar sin que lo pida**: proveedor de datos de pago, nuevos rankings/secciones, edición de posiciones en la app, push, biometría, comparador en la app, tema claro en la app, Play Console.

**No son de Claude, no commitear**: `AGENTS.md` (raíz) y `android/app-release-signed.apk.idsig`.
