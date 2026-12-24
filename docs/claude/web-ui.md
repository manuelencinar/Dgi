# EverDiv — web-ui

> Detalle movido desde CLAUDE.md (24-dic-2026). Se lee solo cuando hace falta.

## Gráficos de la web — kit mobile-first (dic-2026)
- `components/charts/kit.js` (`ChartFrame`, `useAxes`, `useChartTheme`, `TipBox`, `legendContent`) + `lib/chart-format.js` (`moneyUnit`/`fmtTick`/`fmtMoney`, testeado). Colores del tema **resueltos en JS** (los atributos SVG no resuelven `var()` → leyendas/barras negras). Unidad en una etiqueta ("mil M"), ticks solo con número, leyenda con chips, resumen del último periodo bajo el gráfico. Migrados: Finanzas (StatementCharts, QuarterlyTrends, AnalystEstimates, FinanzasSections), PriceChart (a tamaño real y táctil, antes un viewBox 800×200 que en móvil salía diminuto), renta/evolución de cartera. CSS global en `app/layout.js` mejora los ejes de recharts aún no migrados.
- **Precios tras una parada**: `update_prices.py --since YYYY-MM-DD` (+ input `since` del workflow `update_all.yml`) recupera precios y FX por rango; descarga en lotes de 60 con 2 pasadas (Yahoo throttlea en CI y falla en símbolos distintos cada vez, por eso conviene repetir la ejecución; también se puede lanzar en local con otro IP).

## Navegación
- `components/NavMenu.js` (app), `components/PublicNav.js` (landing), `components/cartera/CarteraNav.js` (cartera).
- Items principales: Mercados, Screener, **Rankings** (Aristócratas/Caníbales/Compounding), Watchlist, **Comparador**, Cartera. Construir cartera y ETFs como secundarios. (Comparador subido a primario para hacerlo descubrible.)
- **Empresas del mercado clicables**: `ConstituentRow` (`MarketDetail.js`) es un `Link` a la ficha. **Recuento de mercados consistente**: la landing usa `getEffectiveMarkets()` (activos, igual que /mercados) — antes mostraba los 48 de `MARKETS` crudo (incl. desactivados como Dow Jones Global Titans) descuadrando con el "43" de la copy. **MoS/payout saneados** también en el screener (`buildScreenerCompanies` usa `mosUnreliable(f)` y `sanePayout(f)`, no cálculos en línea). Campana de notificaciones (`NotificationBell`) junto a Ajustes cuando hay sesión. Se eliminó el botón "Mi Índice" (no aportaba). CarteraNav incluye "ETFs y Fondos".

## Analítica de producto — PostHog (`components/Analytics.js` + `lib/analytics.js`)
Snippet oficial de PostHog cargado SOLO si existe `NEXT_PUBLIC_POSTHOG_KEY` (no-op total si falta → no rompe local/preview). Autocapture (pageviews + clics). `track(event, props)`/`identify` para eventos clave; se marca `upgrade_click` en el inicio de checkout (`PricingClient`). Host EU por defecto (`NEXT_PUBLIC_POSTHOG_HOST`). Montado en `app/layout.js`. PENDIENTE: poner la key en Vercel.

## Tema claro/oscuro
- **Oscuro por defecto**; toggle SOLO en **Ajustes → Apariencia** (no en el menú, por decisión del usuario). Persiste en `localStorage` (`theme`), funciona para anónimos.
- **Variables de tema** en el `<style>` inline de `app/layout.js` (NO en globals.css, que está SIN importar = código muerto): `:root` = oscuro, `[data-theme="light"]` = claro. Tokens: `--bg`, `--bg-elev`, `--surface`(-2/-3), `--border`(-strong), `--text-strong`/`--text`/`--text-muted`/`--text-faint`/`--text-faintest`, `--accent`(-bg), `--positive`/`--positive-soft`/`--negative`/`--warning`, `--nav-bg`, `--scrollbar`.
- **Anti-parpadeo**: script inline en `<head>` fija `data-theme` antes del primer paint. `components/ThemeToggle.js` exporta `useTheme()` + `applyTheme()`.
- **Regla al escribir UI nueva**: usar `var(--token)` para chrome (fondos/bordes/textos); en oscuro las variables = valores originales (sin regresión). Acentos de datos de gráficos (p.ej. `#60a5fa`) y emails (`app/api/*`) se dejan en hex. La migración masiva se hizo con un codemod (hex/rgba→var) que excluye `layout.js`/`manifest.js`/`ThemeToggle.js`.
- **`var()` NO se resuelve en atributos de presentación SVG** (`fill=`/`stroke=`) en algunos navegadores → caía a negro (gráficos oscuros en claro). Solución: reglas CSS `[fill="var(--x)"]{fill:var(--x)}` (y stroke) en el layout, que SÍ resuelven var() y ganan al atributo → tematiza todos los SVG sin tocar componentes. **html2canvas tampoco resuelve var()** → en exports (ComparadorClient) se lee el valor real con `getComputedStyle`.

## Logos de empresa (auto-alojados)
- Bucket público de Supabase Storage **`company-logos`** (`{ticker}.png`), poblado por `scripts/fetch_logos.mjs` (descarga del CDN de FMP `images.financialmodelingprep.com/symbol/{toFmpSymbol}.png`, valida PNG, salta secundarias; ~2128/2490 = ~88% cubiertas, ~15-20 MB). Re-ejecutable.
- Componente **`components/CompanyLogo.js`** (`<img>` desde el bucket; `onError` → monograma circular con iniciales + color del nombre, nunca icono roto; logo sobre chip blanco para verse en ambos temas). **OJO**: `NEXT_PUBLIC_SUPABASE_URL` en Vercel tenía espacios al final → se sanea con `.trim()`.
- Integrado en: cabecera de la **ficha**, tabla de **posiciones** de la cartera, **recomendación de empresas** (CompanyDetector) y **watchlist**.

## Guías SEO (contenido en español DGI)
Sección de guías educativas para tráfico orgánico: `/guias` (índice) + `/guias/[slug]` (artículo). Contenido en `data/guias.js` (bloques h2/p/ul/callout/cta con markdown inline mínimo `[texto](/url)` y `**negrita**`), renderizado por `components/GuiaContent.js`. Cada artículo lleva `generateMetadata` (title/description/canonical/openGraph) + JSON-LD `Article` + relacionadas + CTA de registro, y enlaza internamente a screener/aristocratas/cartera. En el `sitemap.js` y en el footer de la landing. 4 guías iniciales (DGI, fiscalidad ES, Reyes/Aristócratas, métricas). **Editor en el panel admin** (`/dashboard/guias`, `GuiasEditorClient`): las guías viven en la tabla `guias` (SQL `guias.sql`, ejecutado; contenido en Markdown subset — `##`/`-`/`>`/`!cta` + inline `[t](/u)`/`**b**`, parseado por `lib/markdown-blocks.js`). Crear/editar/publicar con vista previa en vivo (reusa `GuiaContent`), guardar borrador o publicar. API `/api/admin/guias` (GET/POST/DELETE, admin). Las páginas públicas leen de BD (`lib/guias-db.js`) y **caen a las estáticas de `data/guias.js` si la tabla está vacía**. Seed inicial: `node scripts/seed_guias.mjs --write` (convierte las estáticas a Markdown → tabla). El sitemap lee los slugs publicados de BD.

## PWA / instalable
`app/manifest.js` (Next sirve `/manifest.webmanifest` y enlaza solo) + iconos SVG de marca: `app/icon.svg` (favicon), `public/icon.svg` + `public/icon-maskable.svg` (manifest), `app/apple-icon.svg`. "Añadir a pantalla de inicio" con arranque propio.

## Error boundaries + SEO
- `app/error.js` y `app/global-error.js` (Client Components; prop `unstable_retry` de Next 16, fallback a `reset`) → un throw ya no deja pantalla en blanco. `app/not-found.js` (404 con marca). Loguean a consola (placeholder de Sentry/PostHog).
- `app/sitemap.js` (~2000 fichas sin secundarias + índices + páginas públicas) y `app/robots.js` (bloquea `/api` y páginas privadas/de app). `generateMetadata` en `/mercados/[symbol]`.

## Email de bienvenida
- Servicio: Resend (dominio everdiv.com verificado)
- Se envía al confirmar email, no al crear la cuenta
- Contenido: bienvenida, tres acciones concretas, botón ir a la app, mención del plan premium
