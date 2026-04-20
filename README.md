# Playwright E2E para app local

Proyecto base para ejecutar pruebas end-to-end contra una aplicacion local.

## Requisitos

- Node.js 18+
- Aplicacion corriendo en `http://localhost:8000` (o URL definida en `PLAYWRIGHT_BASE_URL`)

## Instalacion

```bash
npm install
npx playwright install chromium
```

Opcional: crea tu archivo de entorno a partir del ejemplo (`.env.example` -> `.env`).

## Ejecutar pruebas

```bash
npm test
```

Comandos utiles:

- `npm run test:auth` ejecuta solo flujos de autenticacion
- `npm run test:dashboard` ejecuta solo CRUD autenticado
- `npm run calendar:open` login + calendario + alta de evento y deja navegador abierto
- `npm run calendar:many -- 5` ejecuta el flujo de calendario N veces (ejemplo 5)
- `npm run test:ui` abre el runner visual
- `npm run test:headed` ejecuta con navegador visible
- `npm run test:ci` ejecuta en formato amigable para CI
- `npm run report` abre reporte HTML

Cuando `calendar:open` guarda una videoconferencia correctamente, se registra una linea JSON en `logs/videoconferencias.log` con usuario y datos del evento.

## Ejemplos de ejecucion

Ejecutar 20 altas de calendario seguidas:

```bash
npm run calendar:many -- 20
```

Comentarios de salida esperada:

- `[Run 1/20] Ejecutando calendar-create-open...` indica numero de corrida actual.
- `Sesion iniciada con: ...` muestra el usuario elegido (random desde `E2E_USERS` si existe).
- `Fecha seleccionada: YYYY-MM-DD` confirma la fecha random usada para esa corrida.
- `Toast de guardado detectado correctamente.` confirma guardado exitoso.
- `Registro agregado en logs/videoconferencias.log` confirma escritura de log de exito.
- `Fallo en flujo calendario: ...` + `Fallo registrado en logs/videoconferencias.log` indica error, pero con trazabilidad.
- `Finalizado. Exitos: X | Fallos: Y | Total: N` resume el resultado total de la ejecucion.

Ejecutar 5 corridas con salida mas corta:

```bash
npm run calendar:many -- 5
```

## Credenciales reales (opcional)

El proyecto incluye una prueba de login real que se ejecuta solo si defines estas variables de entorno:

- `E2E_EMAIL`
- `E2E_PASSWORD`
- `E2E_USERS` (opcional, pool de usuarios en formato `email:password;email:password`)
- `PLAYWRIGHT_BASE_URL` (opcional, por defecto `http://localhost:8000`)

Nota: los valores ficticios de `.env` no activan login real; para ese flujo debes reemplazarlos por credenciales validas.

Ejemplo en PowerShell:

```powershell
$env:E2E_EMAIL="usuario@dominio.com"
$env:E2E_PASSWORD="tu_clave"
$env:PLAYWRIGHT_BASE_URL="http://localhost:8000"
npm test
```

Si defines `E2E_USERS`, los flujos de login toman un usuario aleatorio del pool en cada ejecucion.

Ejemplo:

```powershell
$env:E2E_USERS="admin@dominio.com:ClaveA!;operador@dominio.com:ClaveB!;auditor@dominio.com:ClaveC!"
npm test
```

## CRUD autenticado (configurable)

La suite `tests/dashboard.spec.js` trae escenarios de crear, editar y eliminar registro.
Para adaptarla a tu interfaz, puedes definir selectores por variable de entorno:

- `E2E_MODULE_PATH` (ruta del modulo, ejemplo `/usuarios`)
- `E2E_CREATE_BUTTON`
- `E2E_NAME_INPUT`
- `E2E_SAVE_BUTTON`
- `E2E_EDIT_BUTTON`
- `E2E_DELETE_BUTTON`
- `E2E_CONFIRM_DELETE_BUTTON`

Si no defines estas variables, la suite usa selectores por defecto (`data-testid` y textos comunes como "Nuevo", "Guardar", "Editar", "Eliminar").

## CI con GitHub Actions

Se incluye pipeline en `.github/workflows/playwright.yml`.

- Usa `secrets`: `E2E_EMAIL`, `E2E_PASSWORD`
- Usa `vars`: `PLAYWRIGHT_BASE_URL` y selectores `E2E_*` opcionales
- Publica `playwright-report` como artifact

Nota: si la URL base no esta disponible en CI, las pruebas se marcan como `skipped` en vez de fallar por conectividad.

## Estructura

- `playwright.config.js` configuracion global de Playwright
- `tests/auth.spec.js` flujos de autenticacion (login, recuperacion, validaciones)
- `tests/dashboard.spec.js` escenarios CRUD autenticados
- `tests/helpers/auth.js` helper reutilizable de inicio de sesion
