# EverDiv — admin-negocio

> Detalle movido desde CLAUDE.md (24-dic-2026). Se lee solo cuando hace falta.

## Ajustes del usuario (`/ajustes`)
- API `app/api/ajustes/route.js` (GET + POST) vía **service_role** con whitelist de preferencias — soluciona que la RLS de user_settings solo tiene policy SELECT (no INSERT/UPDATE de cliente), lo que hacía que "Guardado" no guardara nada.
- Lee también con `select('*')` + filtro JS (tolerante a columnas que no existan, p.ej. `premium_until`).
- IMPORTANTE seguridad: campos sensibles de user_settings (plan, role, stripe_customer_id, premium_until) NO deben ser escribibles por el cliente — toda escritura pasa por esta API con whitelist.

## Onboarding (`/onboarding`)
- `app/onboarding/page.js`, `components/OnboardingClient.js`, API `app/api/onboarding/route.js`. 3 pasos tras el registro.
- `proxy.js` redirige a `/onboarding` si `onboarding_completed=false`. SQL en `webapp/sql/onboarding.sql`.
- **Enganche al wizard #11**: en el paso "primera empresa" y en la pantalla final hay un CTA "🧭 Construir mi cartera desde cero →" a `/construir-cartera`. El handler `goWizard` llama antes a `save('complete')` para marcar el onboarding completado (si no, el proxy devolvería al usuario al onboarding al navegar).

## Flujo de cancelación con retención (`/cancelar`)
- `app/cancelar/page.js`, `components/CancelarClient.js`. APIs en `app/api/cancelar/{pausa,descuento,feedback,confirmar}/route.js` + `app/api/recovery-email/route.js`.
- Ofrece pausar la suscripción (Stripe pause_collection), aplicar descuento (cupón) o recoger feedback antes de confirmar la baja (cancel_at_period_end). SQL en `webapp/sql/cancellations.sql`.
- Pendiente: requiere Stripe real configurado por el usuario para probar de extremo a extremo.

## Panel de administración (`/dashboard`)
- Protección en `proxy.js` (Next.js 16 usa proxy, no middleware): solo `role='admin'` en user_settings (o email admin hardcodeado), redirección silenciosa a `/`.
- Páginas: Resumen, Datos (carga manual/CSV), Usuarios (métricas+gráfico), Índices (cobertura 43 mercados), Sistema (logs+acciones).
- **Conceder/revocar Premium con fecha de fin** (Usuarios → "Ver detalle" → "Gestionar premium"): datepicker "premium hasta" + casilla "sin caducidad" (permanente) + botones conceder/actualizar/revocar. API `/api/admin/grant-premium` (POST, admin-guarded, service_role: `{email, premiumUntil, revoke}`). La caducidad se respeta sola (la app marca free si `premium_until < hoy`).
- **Alta de empresas nuevas con búsqueda** (Datos → gestión del DICT, `DictManagerClient.js`): se escribe un ticker de Yahoo y se pulsa **Buscar** → `/api/admin/fetch-ticker` comprueba si ya está en el DICT efectivo (`getEffectiveDict`), descarga de Yahoo (módulo `assetProfile` incl.) y **prerrellena** nombre, divisa, país (ISO-2 por nombre de país inglés o sufijo de bolsa), sector, industria y `type` inferido (banco/aseguradora/reit/utilities por sector). Guarda los escalares en `company_fundamentals` (y sector/industria/país si la empresa es NUEVA). El admin revisa y pulsa **Añadir al DICT** (`dict_overrides` action='add'). El run semanal (`update_fundamentals.py` → `load_override_tickers`) **incluye los tickers añadidos por overrides** (y excluye los 'remove') → la empresa nueva recibe los estados financieros completos en el siguiente run.
- API admin: `/api/admin/fetch-ticker`, `/api/admin/trigger-github-action`, `/api/admin/clean-logs`, `/api/admin/grant-premium`.
- Tabla `admin_logs` + columna `user_settings.role` (SQL en `webapp/sql/admin.sql`). Lógica en `lib/admin.js`, `lib/admin-stats.js`.
- Requiere env var `GITHUB_TOKEN` (ya configurada en Vercel) para disparar el workflow.
- IMPORTANTE: paginar consultas a company_fundamentals (límite 1000 de PostgREST) con `.range()`.

## Limpieza de código muerto / seguridad
Se eliminó el shell legacy NO montado: `DgiApp`+`IndexTab`+`CarteraTab`+`SettingsPage`+`UpgradeModal`, y los endpoints `/api/settings` (POST hacía `upsert` de user_settings SIN whitelist → riesgo de escalada; solo lo salvaba la RLS sin policy UPDATE), `/api/portfolio` (sin uso) y `/api/news/*` + componentes de noticias. Toda escritura de ajustes pasa por `/api/ajustes` (service_role + whitelist).

## Tracking de actividad de usuarios (dashboard → Actividad)
- Tabla **`user_events`** (`webapp/sql/user_events.sql`, ejecutada): RLS solo INSERT propio (`auth.uid()=user_id`), sin SELECT; lectura/limpieza por service_role. Índices `(user_id,section)` y `created_at`.
- Captura en **`proxy.js`** (server-side, sin JS cliente): `event.waitUntil()` fire-and-forget + try/catch silencioso, reutiliza el `supabase`/`user` ya existentes. `lib/event-tracking.js` mapea ruta→sección por **lista blanca** (páginas GET + acciones clave POST: `comparacion_hecha`, `watchlist_accion`, `aportacion_procesada`; ticker en metadata para la ficha).
- Agregación `lib/activity-stats.js` (`getSectionUsage`/`getDailyActiveUsers`/`getActiveAccounts`, paginado, email vía `auth.admin.listUsers`). UI `components/dashboard/ActividadClient.js` (uso por sección + DAU recharts + cuentas activas). Retención 90d añadida a `/api/admin/clean-logs` (junto a admin_logs).

## Oferta beta fundadores (Paddle) + Reyes gratis
- **Oferta**: los 100 primeros suscriptores → **20 €/año bloqueado de por vida**. Anunciada en la landing (`BetaBanner` + sección `BetaOffer` + CTA → `/fundador`).
- **Pago por Paddle Billing** (merchant of record — gestiona el IVA de la UE). `/fundador` (`FundadorClient`, requiere sesión) carga Paddle.js del CDN (sin dep npm) y abre el checkout overlay con el price de fundador, pasando `customData:{user_id}`. Env: `NEXT_PUBLIC_PADDLE_CLIENT_TOKEN`, `NEXT_PUBLIC_PADDLE_ENV` (sandbox|production), `NEXT_PUBLIC_PADDLE_PRICE_FOUNDER`, `PADDLE_WEBHOOK_SECRET`.
- **Webhook** `app/api/paddle/webhook/route.js`: verifica la firma HMAC (`Paddle-Signature`), y por `subscription.*`/`transaction.completed` **concede/renueva/revoca Premium** en `user_settings` (plan/premium_until + `paddle_subscription_id`/`paddle_customer_id`, SQL `paddle.sql`). Usuario por `custom_data.user_id` (o `paddle_customer_id` en renovaciones). Activo → premium_until = fin de periodo + 3d de gracia; cancelado → hasta fin de periodo. Es recurrente (renueva solo), a diferencia del Bizum manual anterior (eliminado: `/api/beta/*`, `beta_requests` admin, `NEXT_PUBLIC_BIZUM_PHONE`).
- **PENDIENTE (setup Paddle)**: crear cuenta Paddle + producto/price 20 €/año, poner las 4 env vars en Vercel, configurar el webhook a `/api/paddle/webhook`, y ejecutar `paddle.sql`. El límite de 100 plazas se controla despublicando el price en Paddle cuando se alcance.
- **Reyes del dividendo GRATIS** (gancho): en `app/empresa/[ticker]/page.js`, si `div_streak ≥ 50` y el usuario es free → `isKingFree=true` → `isPremium=true` (ficha COMPLETA gratis, con banner 👑). Escaparate del análisis Premium antes de suscribirse. Es dinámico (cualquier empresa que alcance 50 de racha entra).

## Planes y precios
- Gratuito: acceso permanente sin tarjeta con funciones básicas
- Premium mensual: 9,99€/mes
- Premium anual: 59,90€/año (equivale a 4,99€/mes, mostrar como 50% descuento)
- Sin prueba gratuita — el usuario premium paga desde el primer día
- Gestión de pagos via Stripe — ya configurado con los dos price IDs

## Contenido gratuito
- Lista de 43 mercados con cotización, variación diaria, Score DGI y yield real
- Yield real del índice vs bono del país
- Termómetro DGI como gráfico sin detalle de empresas
- Cotización de empresas dentro de cada mercado
- Número de empresas en zona de compra sin revelar cuáles
- Screener con filtros básicos: yield, zona geográfica y sector
- Página de empresa: cabecera, precio, yield, rango 52 semanas, historial dividendos básico

## Contenido premium
- Radar de oportunidades: empresas concretas en zona de compra
- Mapa de salud financiera detallado por empresa
- Evolución histórica del dividendo del índice completa
- Comparador de índices con todos los criterios DGI
- Desglose completo del Score DGI por índice
- Screener con filtros avanzados: racha, CAGR dividendo, ROIC, deuda, foso, margen de seguridad
- Página de empresa completa: gauge salud financiera, foso, DCF, proyección, insights, scoring, estados financieros completos
