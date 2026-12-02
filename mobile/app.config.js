// Configuración dinámica sobre app.json. El CI inyecta la versión de cada compilación:
//   EXPO_VERSION_CODE  → android.versionCode (entero creciente; Android solo instala encima si es MAYOR)
//   EXPO_VERSION_NAME  → versión visible (p. ej. 1.0.57)
// En local, sin variables, se usan los valores de app.json.
module.exports = ({ config }) => {
  const code = parseInt(process.env.EXPO_VERSION_CODE || '', 10)
  return {
    ...config,
    version: process.env.EXPO_VERSION_NAME || config.version,
    android: {
      ...config.android,
      versionCode: Number.isFinite(code) ? code : config.android?.versionCode,
      // Instalar el APK descargado por el actualizador interno (distribución fuera de Play).
      permissions: [...(config.android?.permissions ?? []), 'android.permission.REQUEST_INSTALL_PACKAGES'],
    },
  }
}
