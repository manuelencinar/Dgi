# EverDiv — Contexto del proyecto

(Antes "Mi Índice DGI"; renombrada a **EverDiv** en jun-2026. Dominio: www.everdiv.com.)
Plataforma web freemium de análisis DGI (Dividend Growth Investing): 43 mercados, ~2000 empresas de más de 30 países.
Repo público: https://github.com/manuelencinar/Dgi (rama **master**; `main` es el HTML original de GitHub Pages).

## Cómo está organizada esta documentación
Este fichero es corto a propósito: se carga en cada sesión. El detalle vive en `docs/claude/` y
**solo se lee cuando la tarea lo necesita** (con Grep o leyendo la sección concreta, no el fichero entero).
NO importar esos ficheros con `@`. Al documentar algo nuevo, añadirlo al fichero temático que toque, no aquí.

| Si vas a tocar… | Lee |
|---|---|
| Lo pendiente (plan de fiabilidad, detalle completo) | `docs/claude/pendiente.md` |
| Páginas existentes, stack, estructura, tests, despliegue, reglas largas, lib clave | `docs/claude/general.md` |
| Cartera, liquidez, renta, fiscalidad, FX, peniques `.L`, ETFs, watchlist, Novedades | `docs/claude/cartera.md` |
| Score DGI, valoración, ROIC, bonificaciones, banca, racha, seguridad del dividendo | `docs/claude/score-valoracion.md` |
| Screener, rankings, comparador, construir cartera, cotizaciones múltiples, PDF | `docs/claude/screener-rankings.md` |
| Ficha de empresa (extras, trimestral, estimaciones, Sankey) | `docs/claude/ficha-empresa.md` |
| Precios, scripts Python/Node, GitHub Actions, SQL, tablas, histórico, healthcheck | `docs/claude/datos-pipeline.md` |
| Tema, gráficos, navegación, logos, guías SEO, PWA, PostHog, emails | `docs/claude/web-ui.md` |
| App Android (TWA) y app nativa Expo (`mobile/`) | `docs/claude/movil.md` |
| Admin, ajustes, onboarding, cancelación, Paddle, planes, free vs premium | `docs/claude/admin-negocio.md` |

Copia íntegra del CLAUDE.md anterior (643 líneas): `docs/claude/_backup/CLAUDE.full-2026-12-24.md` (no leer entera).

## ⏭️ PENDIENTE — retomar aquí (24-dic-2026)
Plan de fiabilidad aprobado: "Todo menos lo del proveedor de datos… todo debe ser gratis". Tras cada punto: tests,
`npm test`, build, commit, push, deploy y actualizar esta lista **y** `docs/claude/pendiente.md` (que tiene el detalle).

- **Hecho** (`037214b`): 1) alertas de watchlist al terminar los precios; 2) "verde" = datos completos (cobertura 99,5%).
- **Cargas de datos** (de una en una, sin solapar):
  - [ ] Repaso de cotización: run 51579082262 (`gh run view 51579082262`), primera ejecución completa de `update_market.py`.
  - [ ] Después: `gh workflow run update_all.yml -f job=fundamentals -f checked_before=2026-12-01` (~448 empresas).
  - [ ] Fondos con precio mal: `FGEQ.L`, `ISPA.AS`, `SPYL`, `TDIV.AS`, `VHYL.L`.
- **3) Una sola nota por empresa — EMPEZADO**: `lib/company-score.js` (`scoreCompany`) sustituye a `computeScore`
  (listados) y `computeDGIScore` (ficha). Snapshot → JSON privado `derived/scores/latest.json`; lector
  `lib/score-store.js`. **Ejecutar el snapshot antes de desplegar los lectores.** Diseño, lista de migración y
  constantes de zona de compra a unificar: ver `docs/claude/pendiente.md`.
- **4)** Confianza del dato (`lib/data-confidence.js`), junto con el 3. **5)** Demostrar que el Score funciona con
  `score_history`. **6)** Firma del APK con la clave propia (repo PÚBLICO: no commitear ni imprimir keystore;
  crear secrets requiere autorización explícita).
- **Sin verificar en móvil real**: instalación/actualización del APK, login con Google, cartera/watchlist con sesión.
- **No empezar sin que lo pida**: proveedor de datos de pago, nuevos rankings/secciones, edición de posiciones en la
  app, push, biometría, comparador en la app, tema claro en la app, Play Console.
- **No son de Claude, no commitear**: `AGENTS.md` (raíz) y `android/app-release-signed.apk.idsig`.

## Stack
- Next.js 16 (Turbopack, App Router) en `webapp/`. **Usa `proxy.js` como middleware, NO `middleware.js`.**
  Next 16 tiene breaking changes: consultar `webapp/node_modules/next/dist/docs/` antes de escribir código de framework.
- Supabase (Postgres + Auth + RLS + Storage). Paginar `company_fundamentals` con `.range()` (límite 1000 de PostgREST).
- Vercel (proyecto `invest-dgi`). Deploy: `cd webapp && vercel --prod --yes`.
- Pagos: Paddle (oferta fundador) y Stripe. Emails: Resend (best-effort). Datos: yfinance en GitHub Actions (`scripts/`).
- App nativa: Expo en `mobile/`; TWA en `android/`.

## Estructura
```
webapp/   app Next.js (app/, components/, lib/, data/, sql/, test/)
scripts/  Python/Node de actualización de datos
mobile/   app Expo        android/  TWA (Bubblewrap)
project/  HTML original   docs/claude/  documentación detallada para Claude
```

## Reglas importantes
- Commit antes de cualquier cambio grande. Al terminar y validar cada tarea: commit + push + deploy.
- Los commits terminan con la línea `Co-Authored-By` que indique el sistema.
- No tocar páginas ni componentes que funcionan y no se han pedido. Reutilizar componentes existentes.
- Crear ficheros nuevos cuando haga falta sin preguntar, dentro de la estructura existente.
- **Tests**: `cd webapp && npm test` (runner nativo de Node). Al tocar lógica pura de `lib/` (fiscalidad, scoring,
  valoración, riesgos, seguridad del dividendo) añadir/actualizar su test en `webapp/test/`. CI en cada push.
- **Premium**: no basta difuminar. El server NO envía datos premium al free; el gate pinta un esqueleto ficticio +
  botón de upgrade (nunca pantalla de bloqueo agresiva).
- **NO nombrar la fuente de datos** (Yahoo/FMP/…) en ningún texto visible al usuario.
- Sin dato → guión, nunca romper la página. Nunca inventar datos (perfiles de empresa: buscar, no inventar).
- Escrituras de `user_settings` solo vía `/api/ajustes` (service_role + whitelist); plan/role/stripe/premium_until
  nunca escribibles por el cliente.
- **DICT** (`webapp/data/dict.js`): `[nombre, ticker_real, paisISO2, divisa, superSector, sectorName, type]`;
  tickers sin espacios, nada de nombres numéricos.
- UI nueva con tokens `var(--…)` del `<style>` de `app/layout.js` (`globals.css` es código muerto).
- Lógica duplicada JS↔Python (valoración, foso, bonificaciones, racha) debe mantenerse en espejo.
- Crons de GitHub se apagan tras 60 días sin commits (`keepalive.yml`); tras reactivar, lanzar a mano con `gh`
  (`C:\Program Files\GitHub CLI\gh.exe`).
- Email admin: vayaebookk@gmail.com.
- **No leer enteros ficheros grandes**: `webapp/data/dict.js` (265 KB), `webapp/data/profiles.js` (143 KB),
  `scripts/*.log`, `scripts/output/*.json`, `AGENTS.md` (raíz), `*.xlsx`, APK/AAB de `android/`. Usar Grep o rangos.
