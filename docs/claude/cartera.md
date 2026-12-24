# EverDiv — cartera

> Detalle movido desde CLAUDE.md (24-dic-2026). Se lee solo cuando hace falta.

## Módulo de cartera (app/cartera/)
Implementado en tres partes. Páginas:
- `/cartera` — resumen, posiciones, concentración, diversificación, dividendos en riesgo, coste fiscal, Score DGI con benchmark, detector de empresas que encajan
- `/cartera/nueva-posicion` — alta de operación (compra/venta) con recálculo de precio medio ponderado
- `/cartera/proyeccion` — proyección de renta con CAGR real por empresa (3 escenarios) + análisis DRIP
- `/cartera/calendario` — calendario de dividendos personal (vista calendario y lista)
- `/cartera/simulador` — what-if: añadir posición, recorte de dividendo, reinversión DRIP, independencia financiera
- (Eliminada la página `/cartera/historial`) — las **operaciones** y las **comisiones** viven ahora dentro de `/cartera` en `components/cartera/OperationsCard.js`: tarjeta con el **resumen de comisiones SIEMPRE visible** (broker + cambio + total + media/operación, lo que cuesta operar) y un **desplegable "Operaciones"** con la tabla completa (filtros, export CSV premium, resumen por empresa con precio medio + realizado, borrar operación con recálculo de la posición). `/cartera/historial` redirige a `/cartera`. Dividendos cobrados y yield-on-cost histórico se quitaron (los dividendos se gestionan en `/cartera/dividendos`).
- `/cartera/liquidez` — **Fondo de oportunidad** (ver sección propia)
- `/cartera/alertas` — alertas personalizadas configurables + toggles de email y resumen mensual

Lógica en `lib/portfolio.js`, `lib/portfolio-calc.js`, `lib/dgi-score.js`, `lib/valuation.js`.
Navegación entre secciones en `components/cartera/CarteraNav.js`.

### Página `/cartera` (PortfolioPage) — orden y bloques (rediseño escritorio)
Orden actual: **Posiciones arriba del todo** (lo clave) → FX (tarjeta estrecha ≤~20% en escritorio) → **Resumen** (4 tarjetas compactas en UNA fila vía `.summary-grid`: Valor total · Rentabilidad · **Renta anual NETA** [vía `calcFiscal`] · YoC medio) → **Meta de renta pasiva** (`IncomeGoalCard`) → Score DGI cartera → Empresas que encajan → proyección/evolución → Próximos cobros → watchlist mini → resto.
- **Columna "Coste neto"** en la tabla de posiciones: coste de compra − dividendos netos cobrados (de `dividends_received`), con el **YoC real** debajo (renta anual / coste neto); "✓ recuperada" si los dividendos superan el coste. También columna "Cobrado".
- **Meta de renta pasiva** (`income_goal` en user_settings vía `/api/ajustes`): objetivo €/año, barra de progreso y ETA solo con el crecimiento orgánico del dividendo (g5y). SQL: `income_goal.sql`.
- **Próximos cobros** (`components/cartera/UpcomingDividends.js`): widget que reutiliza `buildDividendCalendar` y muestra los próximos 5 cobros (fecha, empresa, importe neto, confirmado/estimado).
- **Score DGI de la cartera** (`PortfolioDGIScore`): compacto — solo el ponderado por valor a la izquierda + las 4 categorías a su derecha en pequeño (misma altura); benchmark plegado en `<details>`.
- Eliminado el bloque "Simular un recorte de dividendo" de `/cartera` (el simulador completo sigue en `/cartera/simulador`).
- **Fondo de oportunidad** (`CashFundCard` en `/cartera`): tarjeta con el saldo de liquidez + patrimonio total (invertido + liquidez), enlace a `/cartera/liquidez`. Se carga aparte vía `/api/cartera/liquidez`.

### Fondo de oportunidad (liquidez) — `/cartera/liquidez`
"Pólvora seca": la liquidez disponible para nuevas inversiones. `components/cartera/LiquidezPage.js` + `app/cartera/liquidez/page.js` + API `app/api/cartera/liquidez/route.js` (GET/POST/DELETE, RLS por usuario). Lógica pura en `lib/cash-fund.js` (testeada).
- Tabla `cash_movements` (SQL `cash_fund.sql`, ejecutado): apuntes con importe CON SIGNO (+ entra, − sale); saldo = suma. `type`: deposit/withdraw/dividend/interest/investment. RLS por `auth.uid()=user_id`.
- **Intereses**: el usuario fija la **TAE** del banco (`user_settings.cash_interest_rate`, vía `/api/ajustes`). El GET del API **devenga automáticamente** (patrón del prefill de dividendos) el interés de cada mes CERRADO que falte: interés = saldo a fin de mes × TAE/12, capitalizado (compuesto), apuntado como movimiento `interest`. `pendingInterest`/`balanceOf`/`monthlyRate`/`estimateMonth|AnnualInterest` en `lib/cash-fund.js`.
- **Dividendos → fondo**: toggle `user_settings.dividends_to_cash`. Si está activo, al confirmar un cobro EN EFECTIVO en `/cartera/dividendos` (`routeToCash` en `DividendosPage`), su neto se inserta como movimiento `dividend` en `cash_movements`. (Los dividendos en acciones van a la cartera, no al fondo.)
- **Compra desde el fondo**: en `/cartera/nueva-posicion`, si es una COMPRA y el fondo tiene saldo (`fundBalance>0`), aparece una casilla "Pagar desde el fondo de oportunidad". Al guardar, se inserta un movimiento `investment` con el coste en EUR en NEGATIVO (en divisa extranjera se convierte con el tipo de cambio). Opcional, off por defecto (las compras con dinero nuevo no descuentan).
- **Inserciones directas vs API**: el saldo (`balanceOf`) suma los importes CON SIGNO. Las inserciones directas desde el cliente (`routeToCash` dividend +, compra investment −) ya llevan el signo; el POST del API lo aplica con `signOf(type)`.
- **Intereses APARTE**: no suman a la meta de renta por dividendos (decisión del usuario; renta de otra naturaleza, no DGI).
- Whitelist de `/api/ajustes`: `cash_interest_rate` (0–20%), `dividends_to_cash` (bool).

### Dividendos en riesgo — SECTOR-AWARE (`calcDividendRisks` en lib/portfolio.js)
Cada señal muestra el **valor, el umbral y el porqué** (no solo una etiqueta). Las señales son sector-aware (`riskSector` local):
- **General/tech/consumo/salud**: payout FCF (>90/110%), deuda/EBITDA (>4/5×), cobertura de intereses (<3/2×), FCF en descenso (<−5/−15%).
- **REITs**: NO FCF/deuda-EBITDA; **payout sobre AFFO** (`payout_affo`, >95/110%). AFFO = FFO − capex de mantenimiento por sub-tipo (reutiliza `reit_manual` del dashboard).
- **BDC**: **payout sobre NII** (`payout_nii` = ingresos de inversión − gastos op.; respaldo a BPA), >100/120%.
- **Banca/seguros**: ninguna señal de FCF/deuda (no aplican; se evalúan en su ficha).
- **Utilities**: umbral de deuda más alto (>6/7×), sin FCF. **Energía/materiales**: FCF en descenso solo si severo (<−25%).
- Columnas `payout_affo`/`payout_nii` en company_fundamentals (SQL `payout_affo_nii.sql`): NII lo calcula `update_fundamentals.py` (semanal); AFFO lo calcula `scripts/recalc_payout_affo_nii.mjs` (reutiliza `lib/reit-metrics` → sin drift; re-ejecutar tras editar sub-tipos o nuevas cuentas). La cartera tolera que las columnas no existan (fallback en el select).

### Diversificación por supersectores (Morningstar) + perfil de inversor
- **Taxonomía de 3 niveles** (`lib/supersectors.js` + `lib/taxonomy.js`): Supersector (Cíclico/Sensible/Defensivo + Otros para ETFs/sin dato) → Sector (los 11 de Yahoo) → Industria (lista detallada, inglés Yahoo + español). El **sector** (de `company_fundamentals.sector`) determina el supersector; la **industria** se almacena pero NO entra en el gráfico. `sectorInfo(sector)` mapea sector→{sup, es}.
- **Gráficos de cartera** (`components/cartera/SectorBreakdown.js`): donut de dos anillos (nivel super interior + nivel detalle exterior en tono del mismo color) + leyenda de barras agrupadas. **Sectores**: `SectorBreakdown` con `calcSectorBreakdown(enriched)` (supersector→sector). **Zona geográfica**: el MISMO componente `SectorBreakdown` (título/hint parametrizables) con `calcGeoBreakdown(enriched)` (continente→país, con bandera+nombre). **Divisa**: `DonutBreakdown` (export de SectorBreakdown.js, gráfico de UN nivel con el mismo estilo). Todo en `lib/portfolio.js`.
- **Alerta por país** (`calcAlerts`): si un país supera el umbral del valor de la cartera → aviso. `COUNTRY_ALERT_LIMIT=30`, EE.UU. excepción `COUNTRY_ALERT_LIMIT_US=50` (mercado dominante natural en DGI).
- **Ficha de empresa** (`app/empresa/[ticker]/page.js` → prop `classification`): la cabecera muestra los 3 niveles en español — **Supersector → Sector → Industria** (chips), desde `detail.sector`+`detail.industry` vía `sectorInfo`/`industryEs`. Fallback al sector del DICT si no hay fundamentales. El **buscador** (`app/api/search`) muestra solo el **sector en castellano** (`sectorLabelEs`).
- **Perfil de inversor** (`components/cartera/InvestorProfile.js`): el usuario elige Defensivo (60/20/20), Equilibrado (~33 c/u) o Crecimiento (20/50/30) — pesos OBJETIVO por supersector en `INVESTOR_PROFILES`. `calcProfileFit(enriched, profileKey)` compara el reparto real (excluye ETFs/fondos y renormaliza los 3) con el objetivo (score de encaje por distancia de variación total). El encaje entra como criterio en `calcDiversificationScore(enriched, profileKey)`. El perfil se guarda en **`user_settings.investor_profile`** vía `/api/ajustes` (asociado a la cuenta, no localStorage).
- **Editor de taxonomía** (Dashboard → Datos → pestaña "Sectores", `components/dashboard/SectorAssignClient.js`): buscador + tabla con 3 desplegables encadenados (supersector → sector → industria). API `/api/admin/company-taxonomy` (GET lista, POST asigna, admin-guarded): escribe `sector`/`industry` en `company_fundamentals` y marca **`taxonomy_locked=true`**. `update_fundamentals.py` (`apply_manual_protection`) preserva sector/industria de las filas bloqueadas (Yahoo no las pisa). El gráfico de cartera usa el sector corregido automáticamente. NOTA: el screener usa la taxonomía propia del DICT (pestaña "Empresas"), independiente de esta.

### Tablas Supabase del módulo de cartera
- `positions` — posiciones del usuario (ticker, shares, avg_cost, currency)
- `transactions` — historial de operaciones compra/venta
- `dividends_received` — dividendos cobrados registrados por el usuario
- Las tres con RLS por `auth.uid() = user_id`
- Columnas añadidas a `user_settings`: `monthly_summary boolean`, `alert_config jsonb`, `alert_dismissed jsonb`
  (SQL en `webapp/sql/cartera_parte3.sql` — ejecutar en Supabase)
- `user_settings.investor_profile text` (default 'equilibrado') — perfil de inversor de la cartera (SQL en `webapp/sql/investor_profile.sql`, ya ejecutado)

### Resumen mensual por email
- API route: `app/api/resumen-mensual/route.js` (GET)
- Cron job Vercel configurado en `webapp/vercel.json`: día 1 de cada mes a las 8:00 UTC
- Envío vía Resend (configurado en Vercel prod). Sin la key el endpoint calcula pero no envía.
- Seguridad opcional del cron: env var CRON_SECRET (si se define, el endpoint la exige).

## Renta de dividendos — base ÚNICA de cálculo (unificada)
Todos los cálculos de renta de dividendos comparten la MISMA base: **DPS × acciones × FX estático (`toEUR`) × (1 − impuesto efectivo POR PAÍS)** (`effectiveDivTax(getWHT(code, overrides), destWHT, isDomestic)`).
- `calcFiscal` (lib/portfolio.js) — **renta anual neta a ritmo actual** (tarjeta "Renta anual neta" del resumen + `netAnnual` de la home). Es la fuente canónica.
- `projectIncome` (lib/portfolio-calc.js) — proyección a 10 años; **el año 1 == `calcFiscal`** (impuesto por país, sin crecer todavía; el CAGR se aplica desde el año 2). Acepta `whtOverrides`. Alimenta SOLO la página `/cartera/proyeccion` (escenarios).
- **Gráfico "Renta neta por dividendos, € (real por año)"** de `/cartera` (`IncomeProjectionCard`): muestra la renta REAL por año natural desde `dividends_received` (cobrado sólido + estimado del año en curso translúcido, apilados). Llama al prefill al cargar. NO es proyección de crecimiento: cada año refleja lo realmente cobrado; el año en curso = cobrado + lo que resta con las acciones ACTUALES (= "Total año natural" de la pestaña Dividendos). Cuadra con esa pestaña, no con el ritmo anualizado.
- `buildDividendCalendar` (lib/dividend-calendar.js) — **distribución por meses** del año (home, `/cartera/calendario`, próximos cobros). Ya NO descarta posiciones sin FX real (respaldo a la tabla estática `FX`, igual que `toEUR`).
- `computeAutoDividends` (lib/dividends.js) — **año NATURAL** (cobrado + estimado, *con gating por fecha de compra*: no incluye pagos anteriores a la compra). Por eso para compras a mitad de año es legítimamente MENOR que el ritmo anual. Etiqueta de la pestaña Dividendos: "Total año natural {year}". **`period` = mes de PAGO** (no el ex), igual que `payment_date_estimated`; debe coincidir con cómo el prefill calcula `taken`/exclusiones — si no, los dividendos cuyo ex y pago caen en meses distintos (Inditex, Munich Re) reaparecían tras borrarlos. Al borrar un auto, la casilla "No volver a generar" viene marcada por defecto.
- Test: `webapp/test/portfolio-income.test.mjs` fija que `projectIncome` año 1 == `calcFiscal`.

## Fiscalidad de dividendos — retención en origen + doble imposición
- **Retención en origen por país**: `WHT_DEFAULTS` (ISO-2 → %) en `lib/sectors.js`, fuente única. Cubre los 36 países del universo (TR, MX, CL, PL, CZ, GR, AR, IN, KR, HU, TW, LU, EG… antes caían a 0). `getWHT(country, overrides)` en `lib/screener.js`.
- **Overrides por usuario/bróker**: `user_settings.wht_overrides` (jsonb `{CODE:%}`) — algunos brókers (IB) aplican el tipo de convenio, otros el completo. Se editan en **Ajustes → Fiscalidad** (`AjustesGlobalPage.js`, sección "retenciones") junto al impuesto de destino `dest_wht`. SQL: `webapp/sql/wht_overrides.sql` (**pendiente de ejecutar**: `wht_overrides` + `dest_wht`). Guardado vía `/api/ajustes` (whitelist + `sanitizeWhtOverrides`, 0-60%).
- **Doble imposición (ley española)**: el crédito por retención en origen se acredita **solo hasta el 15% del bruto**; el exceso NO es deducible. Helper único `effectiveDivTax(origen, destino, isDomestic)` en `lib/screener.js`: `total = origen + destino − min(origen, 15, destino)`; acción nacional (`code==='ES'`) → solo el impuesto español. Lo usan `netYield`/`netYieldOf`/`project10y`/`paybackYear`/`rentaScore` (screener, comparador, rankings, construir-cartera, ficha) y `calcFiscal` (coste fiscal de la cartera) y `buildDividendCalendar`. El resumen fiscal formal (`buildFiscalSummary`, casillas) ya topaba al 15%.
- Threading de overrides: `app/screener/page.js`→`ScreenerClient`, `PortfolioPage`/`CalendarioPage` (cartera), ficha (`country==='ES'`). Los scores compartidos del servidor (`calcDivQuality`, build-plan) usan los defaults.

## Tipos de cambio / FX (tabla exchange_rates) — FUENTE ÚNICA DE DIVISA
- Tabla `exchange_rates` (SQL en `webapp/sql/fx_and_settings.sql`): pares de divisa por fecha.
- `lib/currency.js`: `getExchangeRate(from, to, date)` (mira hasta 5 días hábiles atrás, null si no hay), `getLatestExchangeRate`, `getExchangeRateChange`, `convertAmount`, `formatCurrency`. Crea el cliente supabase de navegador internamente.
- Usado en alta de operación, posiciones, historial, ajustes (widget FX + alerta de comisión + análisis de divisa).
- El script de precios también puebla exchange_rates.
- **Peniques (GBp) de la Bolsa de Londres**: las acciones `.L` cotizan en PENIQUES y Yahoo las etiqueta como GBP, pero el usuario introduce el precio de compra en LIBRAS y el FX es GBP→EUR. `normalizeGbp(value, ticker, currency)`/`penceToPounds(ticker)` en `lib/portfolio.js` dividen /100 el `current_price` y el `dps` de las acciones `.L` en GBP dentro de `enrichPositions` → casan con `avg_cost` (libras) y el cambio. Sin esto el YoC salía ×100 (caso 4imprint FOUR.L: ~1033%) y el valor/ganancia inflados. `lib/dividend-calendar.js` también /100 los respaldos desde `div_history` (crudo, peniques) para `.L` (`pos.dps` ya viene normalizado de enrichPositions, NO se reescala). Solo afecta a la cartera (la ficha/screener usan peniques de forma consistente). Test `webapp/test/gbp-pence.test.mjs`.

## ETFs y fondos (módulo cartera)
- Tabla `funds` (SQL en `webapp/sql/funds.sql`, con 14 ETFs DGI precargados) + `positions.asset_type` (stock/etf/fund).
- API `/api/fund/lookup` (POST busca/descarga de Yahoo, resuelve ISIN→símbolo vía endpoint de búsqueda; PUT alta manual). Lógica compartida en `lib/fund-fetch.js` (`fetchAndStoreFund`).
- La ficha `/fondo/[ticker]` se auto-rellena de Yahoo si el fondo no está en la tabla.
- Limitación: Yahoo da pocos datos de fondos europeos (TER/ISIN suelen faltar → "—", no 0).
- El Score DGI de la cartera excluye ETFs/fondos; en concentración van a la categoría "ETFs y Fondos".
- **TER almacenado como DECIMAL** (0.0006 = 0,06%). El admin lo introduce en %, se guarda en decimal, se muestra en % con color (verde <0,20%, ámbar ≤0,50%, rojo >). Helpers `terPct`/`terColor` en `EtfsClient.js`.
- **Rentabilidades + benchmark** (SQL en `webapp/sql/funds_returns.sql`): columnas `return_1y`, `return_3y`, `benchmark_ticker`, `benchmark_name`, `benchmark_return_1y`, `benchmark_return_3y`. La página `/etfs` y la ficha muestran Rentab 1A/3A del fondo vs su benchmark (verde si lo bate). Usar `select('*')` (tolerante a columnas que aún no existan en BD).
- **Overlay de benchmark en el gráfico del fondo** (`PriceChart.js`): se superpone el índice como línea amarilla discontinua. Clave: el benchmark se interpola por **fecha real** y se **convierte a la divisa del fondo con el tipo de cambio histórico de cada día** (no rebase proporcional). Helpers: `interpSeries`, `convertToCurrency`, `alignBenchmark`. Mapa `BENCH_CCY` (^GSPC/URTH/^NDX→USD, ^STOXX/^GDAXI→EUR, ^FTSE→GBP, ^N225→JPY); se descarga el par FX `${benchCcy}${currency}=X` y se multiplica punto a punto.
- **Admin ETFs** (`components/dashboard/EtfsAdminClient.js`, en `/dashboard` → Datos): editar TER inline, elegir benchmark (selector + personalizado), recalcular rentabilidades. APIs `/api/admin/update-fund` y `/api/admin/calculate-returns` (recalcula desde daily_prices; descarga el benchmark de Yahoo si falta).

## Watchlist + notificaciones
- Tablas `watchlist` y `notifications` (SQL en `webapp/sql/watchlist.sql`, RLS por `auth.uid()=user_id`). `watchlist` tiene `target_price`, `target_yield`, `notes`, `alert_price_active`, `alert_yield_active` + flags internos anti-spam `alert_price_triggered`/`alert_yield_triggered` (no en el spec original, necesarios para no repetir alertas). `notifications` tipos: `watchlist_price`, `watchlist_yield`, `dividend_cut`, `recurring`.
- Página `/watchlist` (`app/watchlist/page.js` server → `components/WatchlistClient.js`): tabla con precio actual, variación, Score, yield, precio/yield objetivo + distancia, alerta, notas, fecha; resalte de fila verde si está en zona de compra (precio ≤ objetivo) o cerca (≤5%). Estado vacío + límite freemium.
- Página `/notificaciones` (`app/notificaciones/page.js` → `components/NotificationsClient.js`): lista completa + marcar todas como leídas.
- Campana 🔔 en el menú (`components/NotificationBell.js`, dentro de `NavMenu.js`): dropdown con últimas 5, punto rojo con nº no leídas, "Ver todas".
- Enlace Watchlist en `NavMenu` entre Screener y Cartera. Mini watchlist en la cartera (`components/cartera/WatchlistMini.js`, debajo de posiciones): 5 más próximas al objetivo.
- Botón Seguir/Siguiendo en la ficha de empresa (`components/watchlist/FollowButton.js`, junto a "Comparar con otras") con modal (precio/yield objetivo, notas, toggles de alerta). Icono ojo 👁 en las tarjetas del screener (`components/watchlist/WatchlistEyeButton.js`, alta directa sin modal; relleno si se sigue). Sin sesión → redirige a `/login?next=…&msg=watchlist` (mensaje en `app/login/page.js`).
- **Alerta de precio rápida** (`components/watchlist/PriceAlertButton.js`, botón 🔔 junto al ojo en la tarjeta del screener): mini-modal "avísame cuando baje a X€" con atajos −5/−10/−15% sobre el precio actual. Sin salir de la página: crea/actualiza la entrada de watchlist (`target_price` + `alert_price_active`) vía POST y PUT-si-existe. El cron de alertas existente hace el resto. Para free cuenta contra el límite de 10. El modal **explica cómo funciona** (campana in-app siempre; email solo Premium; se comprueba tras el cierre de cada mercado).
- Lógica: `lib/watchlist.js` (helpers puros: `FREE_WATCHLIST_LIMIT=10`, `priceProximity`, `priceForYield`), `lib/watchlist-enrich.js` (`buildWatchlistRows` server-side: combina watchlist + DICT + fundamentales + daily_prices → precio, score, yield, proximidad; `sortByProximity`).
- APIs: `/api/watchlist` (GET/POST/PUT/DELETE, RLS, aplica límite freemium en POST), `/api/watchlist/enriched` (GET, para la mini), `/api/notifications` (GET lista+nº no leídas, POST marca leídas).
- Cron `/api/check-watchlist-alerts` (service_role): lo llama `scripts/trigger_alerts.py` al terminar el job de precios; el cron de Vercel (5:00 UTC M-S) es solo respaldo. Comprueba alertas activas, crea notificación in-app siempre y envía email (Resend) solo a premium. Anti-spam: no repite hasta que el precio/yield sale de zona y vuelve a entrar. CRON_SECRET opcional.
- **Alerta "avísame cuando sea COMPRA"** (`alert_buyzone_active`/`_triggered`, SQL `watchlist_buyzone.sql`): toggle en el modal de seguir; sin precio manual, avisa cuando entra en zona de compra por **Score DGI ≥ 6,5 Y margen de seguridad ≥ 20%** (el cron lee el último Score de `score_history` + `intrinsic_value`). Notificación `watchlist_buyzone` (🟢) in-app + email premium.
- **Freemium**: gratuito hasta 10 empresas, sin alertas por email (pero sí notificación in-app); premium ilimitado + email.
- También genera notificación `recurring` al ejecutarse una aportación periódica (en `/api/procesar-aportaciones`).
- **Detector de cambios de dividendo** (`/api/check-dividend-changes`, cron lunes 8:00 UTC en `vercel.json`): en una pasada detecta **recortes** (último año completo con crecimiento<0, `lastYear>=año-2` → `dividend_cut`) y **subidas** (crecimiento>0,5%, `lastYear>=año-1` → `dividend_increase`, el evento que celebra el DGI: "tu YoC sube"). Avisa a quien la TIENE (positions) o la SIGUE (watchlist). In-app siempre + email (Resend) solo premium. Dedup: 1 aviso por usuario+ticker+tipo al año. Iconos en `NotificationsClient`/`NotificationBell` (⚠️ recorte, 📈 subida). CRON_SECRET opcional.

## Aportaciones periódicas (solo ETFs/fondos)
- Tabla `recurring_contributions` (SQL en `webapp/sql/recurring.sql`) + `transactions.price_date`.
- Configurar desde la ficha del fondo (`components/cartera/RecurringButton.js`). Helpers en `lib/recurring.js`.
- API `/api/procesar-aportaciones` (GET) + cron diario 9:00 UTC en `webapp/vercel.json`. Crea transacciones `buy_recurring`, recalcula precio medio, avanza next_date, registra en admin_logs.
- Visible en cartera (sección activas), historial (pestaña dedicada) y proyección (desglose periódicas/extra).

## Novedades (`/novedades`) — home de registrados
- `app/novedades/page.js` (server) → **`components/PortfolioHome.js`** (panel personal de la cartera, arriba) + `components/NovedadesClient.js` (feed de mercado, debajo). El **proxy** redirige `/`→`/novedades` para usuarios con sesión (el anónimo ve la landing). `/novedades` está en `ONBOARD_ROUTES`.
- **PortfolioHome** (client, carga la cartera como PortfolioPage: posiciones+fundamentales+precios+ajustes+liquidez+notificaciones+FX). 5 bloques centrados en interés compuesto y progreso:
  1. **Hero**: valor total + **Contador de Libertad Financiera** (`avgMonthlyPassive / monthly_expenses`, con barra) + ingresos pasivos estimados del mes desglosados en **dividendos** (mes actual del `buildDividendCalendar`) + **intereses** (`estimateMonthInterest`). `monthly_expenses` editable inline (user_settings vía `/api/ajustes`, SQL `monthly_expenses.sql`).
  2. **Pólvora seca**: saldo del fondo de oportunidad + intereses mensuales acumulados (de `/api/cartera/liquidez`).
  3. **Calendario**: mini-barras de renta neta por mes (mes actual resaltado) + tarjeta **Próximo Payday** (`cal.nextPayment`: días restantes, logo, importe neto).
  4. **Tu actividad**: timeline de eventos — **compras/ventas** (`transactions`), **ingresos/retiradas de liquidez** (`cash_movements` deposit/withdraw), cobros recientes (`dividends_received`), subidas/recortes/zona de compra (notificaciones) y **ex-dividend próximos** (`next_ex_date` ≤10d). Ordenado por fecha desc, 10 últimos.
  5. **Salud**: YoC vs yield actual + **termómetro de payout medio** (saneado, ponderado por valor; verde<60 / ámbar<80 / rojo).
  - **Badges de hitos** (`MilestoneBadges` + `lib/milestones.js`, testeado): logros que motivan — Patrimonio (1k…1M), Renta anual neta (100…25k/año), Libertad financiera (10…100%), Diversificación (3…50 empresas). Muestra el nivel actual + barra al siguiente. **Celebra** con banner "🎉 ¡Enhorabuena!" el hito nuevo MÁS relevante (`newlyReached`), comparando con lo ya visto en `localStorage` (`everdiv:milestones:v1`); la 1ª carga registra lo histórico sin celebrarlo.
  - Reutiliza `enrichPositions`/`calcSummary`/`calcFiscal` (portfolio), `buildDividendCalendar` (dividend-calendar), `estimateMonthInterest` (cash-fund). Estado vacío (sin posiciones) → bienvenida + CTA a construir/añadir.
- **Resultados recientes**: empresas cuya última publicación de resultados cae en los últimos 35 días, por **fecha de publicación real** (`last_report_date`) con respaldo a estimación (cierre de trimestre + 35d). Bloque destacado con mini-gráfico de ingresos por trimestre + cambio YoY de ingresos y beneficio; reparto **mitad 🇺🇸 / mitad país del usuario** (`country_residence`), priorizado por capitalización (`splitFeatured`). Listado del resto.
- **En tu cartera y watchlist**: notificaciones recientes (recortes/subidas/zona de compra).
- Lógica pura en `lib/novedades.js` (`parseQuarterlyNews`, `splitFeatured`, `daysSince`, `effectiveReportDate`). Detección de "ha presentado resultados": `update_fundamentals.py` (`compute_report_date`) marca `last_report_date=hoy` al aparecer un trimestre NUEVO (granularidad del run semanal); columnas `last_report_period`/`last_report_date` (SQL `report_dates.sql`), backfill `scripts/backfill_report_dates.mjs`.

## Calendario de compras (`/cartera/calendario-compras`)
- Planificar aportaciones futuras y proyectar la cartera. Tabla **`purchase_plan`** (`webapp/sql/purchase_plan.sql`, ejecutada, RLS por user_id, CRUD directo cliente como positions). Cola CRUD (ticker/empresa aunque no esté en cartera, fecha objetivo, importe o acciones, rango de precio en divisa de la acción, notas, estado pendiente/ejecutada/descartada; chip "en watchlist").
- Proyección "si ejecuto el plan" (6/12/24m): reutiliza `enrichPositions`+`calcConcentration` sobre posiciones HIPOTÉTICAS (`lib/purchase-plan.js` `buildHypotheticalPositions`); peso por posición con banda equiponderación 4-6%, por sector/país/divisa. Avisos de secuencia: X meses sin abrir posición nueva (desde transactions) + entrada que supera umbral de concentración (config en localStorage). `components/cartera/CalendarioComprasClient.js` + ítem en `CarteraNav`.
