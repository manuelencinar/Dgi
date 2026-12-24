# EverDiv — general

> Detalle movido desde CLAUDE.md (24-dic-2026). Se lee solo cuando hace falta.

## Qué es esta app
Plataforma web freemium de análisis DGI (Dividend Growth Investing).
Cubre 43 mercados globales, casi 2000 empresas de más de 30 países.
URL del repositorio: https://github.com/manuelencinar/Dgi

## Stack técnico
- Frontend: Next.js 16 (Turbopack) con TypeScript/JS, App Router
- Base de datos y auth: Supabase (Postgres + Auth, RLS)
- Pagos: Stripe (configurado con plan mensual y anual)
- Hosting: Vercel (proyecto `invest-dgi`, https://invest-dgi.vercel.app)
- Emails: Resend (dominio everdiv.com verificado y configurado en Vercel prod; envío best-effort, se omite si falta RESEND_API_KEY)
- Datos financieros: yfinance via scripts Python en GitHub Actions (ya creados y en marcha)
- Next.js 16 usa `proxy.js` como middleware (NO `middleware.js`)

## Estructura de carpetas
```
/
├── webapp/        ← app Next.js principal
├── project/       ← ficheros del proyecto HTML original
├── scripts/       ← scripts Python para actualización de datos
└── .git/          ← repositorio git
```

## Páginas construidas y funcionando
- Landing page pública — presenta la app y los planes de precio; testimonios sustituidos por **métricas reales** (nº mercados, empresas, etc.). Secciones (en `app/page.js`): Hero → **ForWhom** ("¿Es para ti?", #9) → **CompanyShowcase** (mockup de la ficha de empresa con Score/salud/insights, #11) → Benefits → **DualRanking** → **UseCase** (mockup del screener filtrado, #8) → HowItWorks → Markets → PlatformMetrics → Pricing → FAQ. (La sección de noticias se quitó de la landing y el subsistema de noticias `LandingNews`/`CompanyNews` + `/api/news/*` se **eliminó** del repo —dependía de NewsAPI y no estaba montado.) FAQ ampliado (`LandingFaq.js`): cómo se calcula el Score, datos no en tiempo real, diferencias vs competidores, uso desde España/brókers.
- Página de mercados — lista de 43 mercados globales con tarjetas resumen
- Página de cada mercado individual — empresas del índice con análisis DGI
- Screener avanzado rediseñado (`/screener`) — tarjetas, filtros free+premium, proyección €1k, comparador — ver "Screener rediseñado"
- Reyes, Aristócratas y Aspirantes (`/aristocratas`) — clasificación por racha de dividendo — ver "Clasificación DGI por racha"
- Comparador de empresas (`/comparador`) — radar, tabla, proyección, export CSV/PNG — ver "Comparador"
- Página de detalle de cada empresa — gauge salud financiera, valoración sector-aware, ROIC, historial dividendos, gráfico de precios (daily_prices), estados financieros
- Módulo de cartera completo (app/cartera/) — ver sección "Módulo de cartera"
- Watchlist (`/watchlist`) — empresas seguidas con precio/yield objetivo y alertas — ver "Watchlist + notificaciones"
- Notificaciones (`/notificaciones`) + campana en el menú — ver "Watchlist + notificaciones"
- Página de ETFs (`/etfs`) — ETFs DGI de referencia + fondos de usuarios, con TER/rentabilidades/benchmark
- Ficha de producto de ETF/fondo (`/fondo/[ticker]`) — precio, métricas, distribuciones, rentab. vs benchmark, posición
- Ajustes (`/ajustes`) — preferencias del usuario, divisa, plan, alertas — guarda vía `/api/ajustes` (service_role)
- Onboarding (`/onboarding`) — 3 pasos tras registro — ver "Onboarding"
- Cancelación con retención (`/cancelar`) — pausa/descuento/feedback — ver "Flujo de cancelación"
- Panel de administración (`/dashboard`) — solo admin — ver sección "Panel de administración"
- **Novedades (`/novedades`)** — home de los usuarios REGISTRADOS (el proxy redirige `/`→`/novedades` si hay sesión; el visitante anónimo ve la landing) — ver "Novedades"

## Tests + CI — runner nativo de Node (cero dependencias)
`npm test` → `node --import ./test/register-alias.mjs --test "test/**/*.test.mjs"`. `test/alias-resolver.mjs` mapea el alias `@/` e imports relativos sin extensión para cargar los `lib/` sin Next. Cubre la lógica financiera crítica: `fiscal-es` (tramos/exención/resolveDestWHT), `screener.effectiveDivTax` (doble imposición 15%), `helpers` (tiers/dividendTrend), `metrics.calculateROIC`, `dividend-safety`, `novedades`, `portfolio.calcDividendRisks` (sector-aware), `analyst-estimates` (toFmpSymbol/buildEstimateSeries), `gbp-pence` (normalización peniques `.L`). 56 tests. CI en `.github/workflows/test.yml`.

## Infraestructura / despliegue
- Repo GitHub: rama por defecto **master** (la app vive ahí); `main` es el proyecto HTML original + funds.json de GitHub Pages (historiales independientes).
- Deploy: Vercel proyecto `invest-dgi`, dominio https://www.everdiv.com. Deploy con `cd webapp && vercel --prod --yes`.
- GitHub Action `update_all.yml`: precios, fundamentales, repaso semanal y fondos (ver "GitHub Actions"). `update_fundamentals.yml` queda solo manual (botón del dashboard).
- GitHub Action de precios corre `scripts/update_prices.py` (daily_prices + exchange_rates + benchmarks).
- El script de fundamentals: pausa 1.5s/ticker (evita rate-limit de yfinance), `fundamentals_plan.py` decide a quién le toca, escribe en admin_logs, actualiza también la tabla `funds` (`update_funds`).
- NOTA: `update_fundamentals.py` NO tiene flag `--half` (asumirlo rompió update_all.yml en el pasado; ya corregido).

## Diseño
- Fondo oscuro: #080b14
- Tipografía: Figtree
- Colores principales: índigo (#818cf8), verde (#34d399), rojo (#f87171), amarillo (#fbbf24)
- Diseño responsive — mobile first
- **Gráficos recharts**: `app/layout.js` lleva un `<style>` global que quita el contorno blanco de foco (`outline:none` en `.recharts-*`) que el navegador dibujaba al hacer hover/click sobre los SVG.
- **Banderas + nombres de país**: fuente única `COUNTRY_INFO` (código ISO-2 → {flag, name ES}) en `lib/helpers.js`; `getCountry` la usa (cubre los ~40 países del universo; antes solo 15 → el resto salía 🌍 "Otro"). `getContinent` ampliado para que ningún país conocido caiga en "Otros". La ficha genera la bandera desde el código ISO con `countryFlag` (Unicode).

## Reglas importantes para Claude Code
- Hacer git commit antes de cualquier cambio grande
- No tocar componentes que funcionan sin pedirlo explícitamente
- Crear ficheros nuevos cuando haga falta SIN preguntar antes (decisión del usuario, dic-2026); mantenerlos dentro de la estructura existente
- **Keepalive de GitHub Actions**: `.github/workflows/keepalive.yml` (día 1 de cada mes) hace un commit vacío y reactiva workflows en `disabled_inactivity`. GitHub apaga los crons tras 60 días sin commits (pasó en oct-2026: fundamentales, precios, FX y FMP). `gh` está instalado en `C:\Program Files\GitHub CLI\gh.exe` (sesión iniciada como manuelencinar).
- Si un componente ya existe reutilizarlo en lugar de crear uno nuevo
- El contenido premium NO basta con difuminarlo: el server no debe enviar los datos premium al cliente free (ver "Gating premium SIN CSS-blur"). El gate muestra un esqueleto ficticio + botón de upgrade — nunca pantalla de bloqueo agresiva.
- **DICT** (`data/dict.js`): formato `[nombre, ticker_real, paisISO2, divisa, superSector, sectorName, type]`. NO meter entradas con el nombre como número ni el ticker como nombre de empresa (hubo basura de Dow Jones Global Titans: 53 filas DICT + 52 stubs en company_fundamentals + 1 override, ya eliminadas). Los tickers reales no llevan espacios.
- Mostrar guión en lugar de número cuando no hay dato disponible — nunca romper la página por datos ausentes
- No tocar ninguna otra página ni componente que no se haya pedido explícitamente
- **NO exponer la fuente de datos** (Yahoo/FMP/etc.) en NINGÚN texto visible al usuario (FAQ, hints, mensajes de error, notas de ficha). Se eliminaron todas las menciones a "Yahoo Finance" de la UI de usuario (quedan solo comentarios de código y el panel admin). Las nuevas cadenas no deben nombrar la fuente.
- **Insiders** (`components/empresa/InsiderCard.js` + `lib/insiders.js`): operaciones de directivos (premium). Veredicto 12m + tabla de operaciones + **gráfico de volumen comprado/vendido por tramos de 3 meses** (0–3/3–6/6–9/9–12), estilo diverging (vendidas ámbar a la izq., compradas verde a la der.). Cobertura sobre todo EE.UU.; fuera → la sección no se muestra. La fuente NO se nombra.
- Email admin: vayaebookk@gmail.com
- Los commits terminan con: `Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>`
- webapp/AGENTS.md: esta versión de Next.js (16) tiene breaking changes; consultar `node_modules/next/dist/docs/` antes de escribir código de framework
- **Hay tests** (`cd webapp && npm test`, runner nativo de Node, cero deps). Al tocar lógica pura de `lib/` (fiscalidad, scoring, valoración, riesgos, seguridad del dividendo) añadir/actualizar el test correspondiente en `webapp/test/`. CI los corre en cada push (`.github/workflows/test.yml`).

## Ficheros lib clave
`lib/metrics.js` (ROIC), `lib/valuation.js`, `lib/screener.js`, `lib/screener-companies.js` (motor + `selectFreeSample`), `lib/comparador.js`, `lib/currency.js` (FX), `lib/prices.js`, `lib/company-chart.js`, `lib/portfolio.js` (incl. `normalizeGbp`/`penceToPounds`), `lib/portfolio-calc.js`, `lib/dgi-score.js`, `lib/bank-metrics.js` (métricas y scoring de banca), `lib/supersectors.js` (3 supersectores + perfiles), `lib/taxonomy.js` (3 niveles sector/industria), `lib/build-plan.js`, `lib/index-constituents.js`, `lib/fund-fetch.js`, `lib/recurring.js`, `lib/admin.js`, `lib/admin-stats.js`, `lib/email.js`, `lib/dividend-safety.js` (seguridad 0–100), `lib/reit-metrics.js` (FFO/AFFO/payout), `lib/novedades.js`, `lib/analytics.js` (PostHog), `lib/analyst-estimates.js` (FMP).

## Componentes UI clave (sesión reciente)
`components/ThemeToggle.js` (tema claro/oscuro), `components/CompanyLogo.js` (logos auto-alojados + fallback monograma), `components/empresa/AnalystEstimates.js` (estimaciones FMP), `components/empresa/IncomeSankey.js` (Sankey del estado de resultados).
