# EverDiv Android (TWA)

App Android = la web `https://www.everdiv.com` empaquetada con Bubblewrap (Trusted Web Activity).
Sin código nativo. Versión 1: **sin pagos dentro de la app** (ni precios ni enlaces al pago externo).

## Pasos
1. Cuenta de Google Play Console (25 € únicos, verificación de identidad).
2. `npm i -g @bubblewrap/cli` (necesita JDK 17 y Android SDK; Bubblewrap los descarga).
3. En esta carpeta: `bubblewrap build` (usa `twa-manifest.json`). Genera el `.aab` y crea
   `everdiv-upload.keystore` (**no se sube a git**, guardarlo y su contraseña a buen recaudo).
4. Subir el `.aab` a una prueba cerrada en Play Console (12+ testers, 14 días).
5. Con Play App Signing activo, copiar la huella SHA-256 de la clave de firma de Play
   (Integridad de la app) y ponerla en Vercel: `ANDROID_SHA256_FINGERPRINTS` (varias, separadas por comas;
   conviene incluir también la de la clave de subida). Redesplegar.
   Comprobar `https://www.everdiv.com/.well-known/assetlinks.json`. Sin esto la app muestra la barra del navegador.
6. Ficha: categoría Finanzas, declaración de app financiera, aviso de que no es asesoramiento,
   política de privacidad `https://www.everdiv.com/privacidad`.

## Más adelante
Play Billing (suscripciones dentro de la app) si hay base de usuarios. Webhook de Paddle y Play deberían
escribir en el mismo `user_settings.premium_until`.
