# EverDiv — app nativa Android (Expo / React Native)

App 100 % nativa (TypeScript, Expo SDK 58, Expo Router). Reemplaza a la TWA de `android/` cuando esté lista
para Play. **Sin pagos dentro de la app** en la v1 (la suscripción se gestiona en la web).

## Arquitectura
- **Datos**: la lógica pesada (screener, ficha, valoración, Score DGI, cartera, gating premium) vive en el
  servidor Next. La app consume la API JSON `webapp/app/api/mobile/v1/*` con `Authorization: Bearer <token>`
  (token de Supabase). El servidor aplica el gating premium: **nunca** envía datos premium a un usuario free.
  - `GET /me`, `/markets`, `/screener` (filtra/ordena/pagina en servidor), `/company/[ticker]`, `/portfolio`, `/watchlist`.
  - El gráfico de precio reutiliza `/api/empresa/[ticker]/chart` (público).
  - Helper de auth: `webapp/lib/mobile-auth.js` (`resolvePlan` testeado).
- **Auth**: `src/lib/supabase.ts` solo para login/sesión (AsyncStorage, refresco automático). Datos por `src/lib/api.ts`.
- **Fluidez**: `useApi` es stale-while-revalidate (pinta al instante lo último visto y refresca detrás), esqueletos de
  carga, vibración háptica, gráfico de precio a tamaño real con arrastre táctil (`components/charts/PriceChart.tsx`).
- **Diseño**: tokens en `src/lib/theme.ts` (mismos colores que la web). Ninguna pantalla usa hex sueltos.

## Estructura
`src/app/` rutas (Expo Router): `(tabs)/` Mercados · Screener · Cartera · Watchlist · Más; `empresa/[ticker]`; `login`.
`src/components/` UI (`ui.tsx`), empresa (`company.tsx`), gráficos. `src/hooks/auth.tsx`. `src/lib/` api, tema, formato.

## Compilar en esta máquina (Windows)
Requisitos ya instalados: JDK 17 en `C:\jdk17` (enlace sin espacios) y Android SDK en `%USERPROFILE%\.bubblewrap\android_sdk`.
```
cd mobile
npm install --legacy-peer-deps          # (peer-deps de TS 6 con supabase-js)
set JAVA_HOME=C:\jdk17 & set ANDROID_HOME=%USERPROFILE%\.bubblewrap\android_sdk
npx expo prebuild --platform android --no-install
# android/local.properties:  sdk.dir=C\:\\Users\\manue\\.bubblewrap\\android_sdk
cd android && gradlew.bat assembleRelease      # → app/build/outputs/apk/release/app-release.apk
adb install -r app-release.apk
```
`android/` y `ios/` son GENERADOS (Continuous Native Generation): no se editan a mano ni se versionan.
`mobile/.env` (EXPO_PUBLIC_API_URL / SUPABASE_URL / SUPABASE_ANON_KEY) no se versiona.
El `release` se firma con la clave debug de Expo (solo pruebas); para Play hay que firmar con el keystore de subida.

## Login con Google
`signInWithGoogle` (src/hooks/auth.tsx): Supabase OAuth (PKCE) abre el navegador del sistema y vuelve por `everdiv://auth-callback`.
**Requisito en Supabase** (Authentication → URL Configuration → Redirect URLs): añadir `everdiv://**`. Sin eso Supabase
redirige a la web y la app no recibe la sesión. El proveedor Google ya está habilitado (lo usa la web).

## Pendiente (siguientes fases)
Alta/edición de posiciones y watchlist desde la app, calendario de dividendos, notificaciones push (FCM),
biometría, modo claro, firma de release con el keystore de subida y publicación en Play (paquete `com.everdiv.app`).
