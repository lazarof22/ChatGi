# ChatGi — Chat corporativo para redes LAN

**ChatGi** es una aplicación de mensajería corporativa full-stack pensada para funcionar dentro de una red local (LAN) de una empresa u organización, sin depender de servicios en la nube. Incluye chat 1:1 y grupal en tiempo real, historial persistente, envío de archivos grandes con subida reanudable, notas de voz, emojis y reacciones, notificaciones, PWA instalable y un panel de administración con aprobación de solicitudes de registro.

> **Idea central:** los trabajadores se registran con su nombre, usuario, correo (`@gmail.com` o `@correo.co.cu`), teléfono y contraseña. La cuenta queda **pendiente** hasta que el administrador la acepta o deniega en tiempo real. Solo los usuarios **aprobados y habilitados** pueden iniciar sesión y chatear. El administrador nunca participa en el chat de los usuarios: usa un panel propio en `/admin`.

---

## Índice

1. [Características](#características)
2. [Tecnologías](#tecnologías)
3. [Estructura del proyecto](#estructura-del-proyecto)
4. [Requisitos](#requisitos)
5. [Instalación y puesta en marcha](#instalación-y-puesta-en-marcha)
6. [Credenciales de demostración](#credenciales-de-demostración)
7. [Flujo de registro y aprobación](#flujo-de-registro-y-aprobación)
8. [Panel de administración](#panel-de-administración)
9. [Acceso desde la red local (LAN) y Firewall de Windows](#acceso-desde-la-red-local-lan-y-firewall-de-windows)
10. [HTTPS con mkcert (recomendado)](#https-con-mkcert-recomendado)
11. [Notificaciones, sonido y PWA](#notificaciones-sonido-y-pwa)
12. [Copias de seguridad y restauración](#copias-de-seguridad-y-restauración)
13. [Privacidad y moderación](#privacidad-y-moderación)
14. [Arquitectura](#arquitectura)
15. [API REST](#api-rest)
16. [Eventos Socket.IO](#eventos-socketio)
17. [Variables de entorno](#variables-de-entorno)
18. [Scripts disponibles](#scripts-disponibles)
19. [Pruebas automatizadas](#pruebas-automatizadas)
20. [Solución de problemas](#solución-de-problemas)
21. [Checklist de despliegue seguro](#checklist-de-despliegue-seguro)

---

## Características

### Mensajería
- **Chat en tiempo real 1:1 y grupal** (Socket.IO) con historial persistente en MongoDB.
- **Estados de mensaje:** enviado ✓, entregado ✓✓ y leído ✓✓ (ticks), indicador *"está escribiendo…"* y presencia en línea / última conexión.
- **Acciones sobre mensajes:** responder (cita), reenviar, editar, eliminar para mí / para todos, seleccionar varios, copiar texto, reaccionar con emojis rápidos o desde el selector completo, y buscar dentro de la conversación.
- **Bandeja de conversaciones:** pestañas **Todos / Nuevos / Archivados**, búsqueda por nombre, contadores de no leídos, archivar, silenciar, bloquear chat directo y limpiar el historial propio, y creación de chats directos desde **Contactos**.
- **Contactos:** el diálogo de contactos muestra **todos los usuarios registrados en la base de datos** (aprobados, pendientes, deshabilitados o rechazados, estén en línea o no) con su estado visible; solo los usuarios aprobados y habilitados ofrecen el botón **Chatear**. Un usuario recién registrado o que inicia sesión por primera vez ve a todos sus compañeros existentes. La creación de equipos solo permite añadir usuarios activos.
- **Equipos (grupos):** crear y editar equipo (nombre, descripción, foto), añadir y quitar miembros, nombrar administradores del equipo, salir del equipo, y avatares con color o icono.
- **Contenido enriquecido:** emojis (selector `emoji-picker-react`), **notas de voz** grabadas con `MediaRecorder` (se muestran con reproductor y forma de onda), **galería de imágenes** con visor (lightbox) y **tarjetas de archivos** descargables.

### Archivos
- **Archivos sin límite práctico de tamaño** mediante subida **por fragmentos (chunks) y reanudable**: si se corta la red o se recarga la página, la subida se reanuda desde el último fragmento confirmado.
- Dos modos de subida: **en streaming** (archivos pequeños/medianos en una sola petición) y **por chunks** (archivos grandes, con progreso, pausa/cancelación y reintento).
- Validación del contenido real con `file-type`, almacenamiento en `server/uploads/files`, descarga autenticada en streaming y **moderación de archivos** desde el panel de administración.
- Vista de **Archivos / Fotos** por conversación en el panel de información.

### Cuenta y perfil
- Registro con validación en tiempo real (usuario de 3–20 caracteres sin espacios, correo `@gmail.com` o `@correo.co.cu`, confirmación de contraseña en vivo) y **diálogo bloqueante** mientras el administrador decide.
- Inicio de sesión con **usuario o correo**, contraseña cifrada con **bcrypt**, sesión en **cookie httpOnly** con JWT y cierre de sesión inmediato en todos los dispositivos cuando el administrador deshabilita la cuenta (`tokenVersion`).
- **Perfil y ajustes:** editar nombre completo, teléfono, cargo, departamento y biografía (con selector de fecha de nacimiento **MUI X DatePicker** en español), cambiar contraseña, subir foto de avatar y preferencias de notificaciones de escritorio y sonido.

### Administración (`/admin`)
- Acceso exclusivo del rol administrador (nunca tiene acceso al chat).
- **Solicitudes:** aceptar o denegar en tiempo real con notificación instantánea al solicitante; historial de solicitudes resueltas.
- **Usuarios:** búsqueda, filtros por estado, editar datos, restablecer contraseña, ver/ajustar rol de cuenta, **deshabilitar** (expulsa la sesión activa al instante e impide volver a entrar) y **habilitar** (solo disponible para usuarios aprobados y deshabilitados), eliminar cuenta.
- **Historial de accesos:** registros de inicio de sesión (exitosos y fallidos) con fecha/hora, IP, navegador y sistema operativo; filtros (con **calendarios MUI X DatePicker** en español para «Desde» y «Hasta») y estadísticas.
- **Archivos enviados:** listado de todos los archivos del sistema, tamaño, quién lo envió, filtros por texto, categoría y rango de fechas con calendarios MUI X, y eliminación con moderación.
- Cambio de contraseña del propio administrador.

### Experiencia
- Interfaz tipo escritorio de mensajería en 3 paneles (rail de navegación, lista de chats y conversación + panel de información) adaptada a tablet y móvil.
- **PWA** con Service Worker, instalación en escritorio/móvil, notificaciones del sistema y **sonido** de mensaje nuevo.
- Diseño oscuro-teal para login/registro con ilustración propia (portátil, planta, taza, logo) y diseño claro-teal para el chat, según las referencias aprobadas.

---

## Tecnologías

| Capa | Tecnología |
|------|-----------|
| Servidor | Node.js (≥ 20, probado en 26), **Express 5**, **Socket.IO 4**, **Mongoose 9** / MongoDB 8 |
| Autenticación | JWT en cookie `httpOnly` (`jsonwebtoken`), `bcryptjs`, `tokenVersion` para invalidación inmediata |
| Subidas | `busboy` (streaming), subida por chunks propia, `file-type` para validar contenido real |
| Cliente | **React 19**, **Vite 8**, **MUI 9** + `@mui/icons-material`, **Zustand**, **TanStack Query**, `react-hook-form` + `zod`, `react-router-dom`, `notistack`, `@mui/x-date-pickers`, `date-fns`, `emoji-picker-react`, `socket.io-client` |
| PWA | Service Worker propio + Web App Manifest + Web Notifications + `MediaRecorder` |
| Tipografía | `@fontsource-variable/plus-jakarta-sans` (local, sin CDN) |

Todo el frontend se sirve desde el propio servidor en producción (`client/dist`), sin dependencias externas de Internet.

---

## Estructura del proyecto

```
chatgi/
├─ package.json              Scripts raíz (dev, build, start, seed, backup, test…)
├─ README.md
├─ scripts/
│  ├─ start-db.mjs           Inicia MongoDB local con data/db (sin permisos de administrador)
│  ├─ backup.ps1             Copia de seguridad de MongoDB + archivos subidos
│  ├─ firewall.ps1           Abre/cierra el puerto TCP 4080 en el Firewall de Windows
│  ├─ db-dump.mjs            Volcado/restauración JSON de MongoDB (alternativa a mongodump)
│  └─ smoke-test.mjs         Pruebas de integración REST + Socket.IO
├─ server/
│  ├─ .env / .env.example    Configuración del servidor
│  ├─ demo-assets/           Recursos usados por seedDemo (imágenes, PDF, DOCX, ZIP, WAV)
│  ├─ uploads/               Archivos subidos: files/, chunks/, tmp/, avatars/, group-avatars/
│  └─ src/
│     ├─ index.js            Arranque HTTP/HTTPS, Socket.IO y parada ordenada
│     ├─ app.js              Express, seguridad básica, estáticos, rutas y SPA fallback
│     ├─ config.js           Lectura de variables de entorno y directorios
│     ├─ db.js               Conexión Mongoose
│     ├─ seed.js             Crea la cuenta de administrador
│     ├─ seedDemo.js         Datos de demostración (usuarios, chats, archivos, historial)
│     ├─ models/             User, Conversation, Message, Attachment, RegistrationRequest, LoginLog
│     ├─ middleware/         Autenticación, autorización, validación, errores
│     ├─ controllers/        Lógica REST (auth, users, conversations, files, admin)
│     ├─ services/           Presencia, mensajes, notificaciones, archivos…
│     ├─ sockets/            Eventos Socket.IO (chat, presencia, registro, administración)
│     ├─ routes/             Definición de rutas REST
│     └─ utils/              Serializadores, validadores, helpers
├─ client/
│  ├─ public/                manifest.webmanifest, sw.js, iconos PWA
│  ├─ src/
│  │  ├─ pages/              AuthPage (login/registro), ChatPage, AdminPage
│  │  ├─ components/
│  │  │  ├─ auth/            Formularios y PendingDialog
│  │  │  ├─ chat/            LeftPanel, ChatHeader, MessageList, MessageBubble, Composer, InfoPanel, SearchPanel, GroupDialog, ContactsDialog, SettingsDialog, Lightbox, ForwardDialog, VoicePlayer, FileCard, ImageGallery…
│  │  │  ├─ admin/           RequestsSection, UsersSection, LoginsSection, FilesSection
│  │  │  └─ common/          ChatLogo, UserAvatar, LoadingScreen, ConfirmDialog…
│  │  ├─ hooks/              useChatSocket (tiempo real), useNotificaciones…
│  │  ├─ store/              authStore, chatStore (Zustand)
│  │  ├─ services/           api.js (fetch con credenciales), socket.js, uploads.js…
│  │  ├─ styles/             index.css + auth.css, chat.css, admin.css, responsive.css
│  │  └─ utils/              formato de fechas, constantes, helpers
│  └─ vite.config.js         Proxy /api, /uploads y /socket.io → http://localhost:4080
└─ data/                     (ignorado por git) db/ local de MongoDB, logs y capturas de prueba
```

---

## Requisitos

- **Node.js 20 o superior** (probado con Node 26) y npm.
- **MongoDB 7 u 8**. Opciones:
  - Servicio de MongoDB instalado en Windows, o
  - `mongod` disponible en `C:\Program Files\MongoDB\Server\<versión>\bin\mongod.exe` y ejecutar `npm run db` (usa `data/db`, no requiere administrador).
- Windows 10/11 (los scripts de firewall y backup son de PowerShell; el servidor y el cliente son multiplataforma).
- Opcional para HTTPS: [mkcert](https://github.com/FiloSottile/mkcert).

---

## Instalación y puesta en marcha

Todos los comandos se ejecutan desde la raíz del proyecto (`C:\Users\LAZARO\Desktop\chatgi`).

> **Nota sobre PowerShell:** si PowerShell bloquea `npm.ps1` con un error de *"ejecución de scripts deshabilitada"*, usa `cmd /c "npm ..."` o `npm.cmd ...`. En esta guía `npm ...` es equivalente.

### 1. Instalar dependencias

```powershell
npm run install:all
```

Esto instala dependencias del servidor y del cliente. Las dependencias de la raíz (`concurrently`) se instalan con `npm install` si no existían.

### 2. Configurar el servidor

```powershell
copy server\.env.example server\.env
```

Edita `server/.env` y define al menos:

- `JWT_SECRET`: una cadena larga y aleatoria (por ejemplo, genera 48 bytes aleatorios en base64).
- `ADMIN_PASSWORD`: contraseña inicial del administrador (solo se usa al ejecutar el seed).

El resto de valores por defecto funciona para una instalación local (`PORT=4080`, `MONGO_URI=mongodb://127.0.0.1:27017/chatgi`).

### 3. Iniciar MongoDB

- Si tienes MongoDB como servicio de Windows, asegúrate de que esté iniciado.
- Si no, abre una terminal y ejecuta:

```powershell
npm run db
```

Se inicia `mongod` en `127.0.0.1:27017` usando la carpeta `data\db` del proyecto. Deja esa terminal abierta.

### 4. Crear el administrador y (opcional) datos de demostración

```powershell
npm run seed          # crea el administrador con ADMIN_USERNAME/ADMIN_PASSWORD de server/.env
npm run seed:demo     # opcional: carga usuarios, chats, mensajes, archivos, solicitudes e historial de ejemplo
```

- `npm run seed` es idempotente: si el administrador ya existe no cambia su contraseña. Para restablecerla: define `ADMIN_PASSWORD` en `server/.env` y ejecuta `npm run seed -- --reset` (o `RESET_ADMIN_PASSWORD=true`).
- `npm run seed:demo` **no modifica** la cuenta de administrador. Es seguro volver a ejecutarlo: elimina y regenera los datos de demostración (usuarios `@gmail.com`/`@correo.co.cu` de demo, conversaciones, mensajes, archivos, registros de acceso y solicitudes de demo).
- Para una instalación real sin datos de ejemplo, ejecuta solo `npm run seed`.

### 5. Modo desarrollo (con recarga en caliente)

```powershell
npm run dev
```

- Servidor API + Socket.IO: `http://localhost:4080`
- Cliente Vite: `http://localhost:5173` (proxy de `/api`, `/uploads` y `/socket.io` al servidor)

### 6. Modo producción (recomendado para la LAN)

```powershell
npm run build         # compila el cliente en client/dist
npm start             # el servidor sirve la API y el cliente en el puerto 4080
```

Abre `http://localhost:4080`. Desde otro equipo de la LAN: `http://<IP-del-servidor>:4080` (ver sección de firewall).

El servidor imprime al arrancar su dirección local, las IP de LAN detectadas y la base de datos a la que se conectó.

---

## Credenciales de demostración

Tras ejecutar `npm run seed` y `npm run seed:demo` (con la configuración local actual):

| Rol | Usuario | Contraseña | Notas |
|-----|---------|-----------|-------|
| **Administrador** | `administrador` | `ChatGiAdmin2026!` | Solo panel `/admin`. Cámbiala en *Cambiar mi contraseña*. En una instalación nueva será la que definas en `ADMIN_PASSWORD`. |
| Usuaria principal de demo | `donald_g` | `Demo1234!` | Donald García. Tiene chats directos, grupos, archivos, fotos, nota de voz y mensajes sin leer. |
| Otros usuarios activos | `k_watson`, `alex_m`, `diana_p`, `carlos_l`, `sofia_r`, `miguel_s`, `pedro_v` | `Demo1234!` | Todos aprobados y habilitados. |
| Usuario deshabilitado | `roberto_c` | `Demo1234!` | Aprobado pero deshabilitado: no puede iniciar sesión; el admin puede habilitarlo. |
| Usuario rechazado | `laura_m` | `Demo1234!` | Solicitud denegada: no puede iniciar sesión y el botón *Habilitar* permanece desactivado. |

> Cambia siempre la contraseña del administrador y elimina o deshabilita las cuentas de demo antes de usar ChatGi con datos reales.

---

## Flujo de registro y aprobación

1. El trabajador abre **`/register`** (enlace *"Regístrate"* / *"Crear cuenta"* en la pantalla de acceso) y completa:
   - Nombre completo.
   - Nombre de usuario (3–20 caracteres, sin espacios; se valida en vivo).
   - Correo electrónico: **solo se aceptan dominios `@gmail.com` o `@correo.co.cu`**.
   - Número de teléfono.
   - Contraseña (mínimo 8 caracteres) y confirmación; si no coinciden se avisa en tiempo real y no se permite enviar.
2. Al enviar, se crea una **solicitud pendiente** y el usuario ve un **diálogo bloqueante** ("Solicitud enviada — espere a que el administrador acepte su solicitud") con su nombre de usuario. No puede acceder al chat ni cerrar el diálogo para entrar.
3. El administrador, que tiene `/admin` abierto, recibe la solicitud **al instante** (`registration:new`), con insignia de pendientes en el menú lateral.
   - **Aceptar** → el solicitante recibe `registration:accepted` en tiempo real, el diálogo se cierra y se le redirige a `/login` con la alerta exacta:
     > **Su solicitud ha sido aceptada, por favor inicie sesión para acceder al chat**
   - **Denegar** → el solicitante recibe `registration:denied`, ve el aviso correspondiente y no puede iniciar sesión.
4. Si el solicitante cierra la pestaña, al volver a `/register` (misma sesión del navegador) se le recuerda su solicitud pendiente.
5. Solo las cuentas **aprobadas y habilitadas** pueden iniciar sesión. Las cuentas deshabilitadas reciben un mensaje de error claro y, si estaban conectadas, son **expulsadas inmediatamente** al recibir `user:disabled`.

---

## Panel de administración

Disponible solo para el rol `admin` en **`/admin`** (el administrador no tiene acceso al chat de usuarios). Secciones:

| Sección | Qué permite |
|---------|-------------|
| **Solicitudes** | Ver solicitudes pendientes en tiempo real (tarjetas con datos del solicitante), **Aceptar** o **Denegar** con confirmación, e historial de solicitudes aceptadas/denegadas. |
| **Usuarios** | Buscar y filtrar usuarios por estado; editar datos de perfil y contraseña; **deshabilitar** (cierra la sesión activa al instante y bloquea el acceso), **habilitar** (solo activo si el usuario está aprobado y deshabilitado), eliminar cuenta (borra sus conversaciones directas huérfanas y archivos no referenciados). |
| **Historial de accesos** | Registro de inicios de sesión exitosos y fallidos con fecha/hora (zona horaria configurable, por defecto `America/Havana`), IP, navegador y sistema operativo; filtros por usuario, resultado y fecha; resumen y gráficos. |
| **Archivos enviados** | Todos los archivos compartidos con tamaño, tipo, remitente, conversación y fecha; filtros y búsqueda; descarga y **eliminación por moderación**. |
| **Cambiar mi contraseña** | Cambio de contraseña del administrador con validación de la contraseña actual. |

---

## Acceso desde la red local (LAN) y Firewall de Windows

1. **Averigua la IP del equipo servidor:** ejecuta `ipconfig` y localiza la dirección IPv4 de la interfaz conectada a la red corporativa (por ejemplo `192.168.1.132`). El servidor escucha en `0.0.0.0:4080` (`HOST=0.0.0.0` en `server/.env`).
2. **Abre el puerto en el Firewall de Windows** (PowerShell como **Administrador**):

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\firewall.ps1
   ```

   Crea la regla de entrada `ChatGi LAN TCP 4080` para los perfiles **Privado** y **Dominio**. Opciones:

   ```powershell
   # Otro puerto
   powershell -ExecutionPolicy Bypass -File scripts\firewall.ps1 -Port 4080
   # Eliminar la regla
   powershell -ExecutionPolicy Bypass -File scripts\firewall.ps1 -Remove
   ```

   > Si la red de Windows está marcada como **"Pública"**, cámbiala a *Privada* (Configuración → Red e Internet) o añade manualmente el perfil Público a la regla. No expongas el puerto a redes públicas.
3. **Desde los demás equipos** de la LAN abre `http://<IP-del-servidor>:4080`. Deben estar en la misma red/subred y no tener aislamiento de clientes (habitual en redes de invitados).
4. Si usas HTTPS (recomendado), abre también el puerto si cambias el puerto, o el mismo `4080` con `https://`.

> **Consejo:** asigna una IP fija o reserva DHCP al equipo servidor para que la URL no cambie.

---

## HTTPS con mkcert (recomendado)

ChatGi funciona por HTTP en la LAN, pero los navegadores solo habilitan **Web Notifications**, **portapapeles**, **Service Worker completo** y **micrófono (`MediaRecorder`)** en *contextos seguros* (`https://` o `localhost`). En equipos que accedan por `http://<IP>`, la grabación de voz y las notificaciones del sistema pueden quedar bloqueadas. Para una experiencia completa en LAN, sirve ChatGi con **HTTPS** usando certificados locales de confianza.

### 1. Generar una CA local y un certificado para el servidor con mkcert

Instala [mkcert](https://github.com/FiloSottile/mkcert) (por ejemplo `winget install FiloSottile.mkcert` o descargando el binario) y ejecuta en la raíz del proyecto:

```powershell
# 1) Crear e instalar la CA local de mkcert en este equipo (solo una vez)
mkcert -install

# 2) Generar el certificado para localhost y la IP de LAN del servidor
mkcert -cert-file certs\chatgi.pem -key-file certs\chatgi-key.pem localhost 127.0.0.1 192.168.1.132
```

Sustituye `192.168.1.132` por la IP real del servidor (puedes añadir varias IP o un nombre interno, por ejemplo `chatgi.local`). La carpeta `certs/` no debe subirse a repositorios.

### 2. Configurar `server/.env`

```env
HTTPS=true
SSL_KEY=certs/chatgi-key.pem
SSL_CERT=certs/chatgi.pem
```

Las rutas pueden ser absolutas o relativas a la raíz del proyecto. Reinicia el servidor (`npm start`). Al arrancar mostrará `ChatGi servidor iniciado (https)` y las URL `https://…:4080`.

### 3. Confiar en la CA en los equipos cliente

Para que no aparezca la advertencia de certificado, instala la CA de mkcert (`rootCA.pem`, que puedes localizar con `mkcert -CAROOT`) en el almacén **"Entidades de certificación raíz de confianza"** de cada equipo Windows que usará ChatGi:

```powershell
# Copia rootCA.pem desde el servidor y, en cada cliente (PowerShell como Administrador):
Import-Certificate -FilePath .\rootCA.pem -CertStoreLocation Cert:\LocalMachine\Root
```

En Firefox puede requerir activar la CA también en su almacén propio. Si no puedes distribuir la CA, los usuarios verán un aviso que deberán aceptar una vez (y algunas funciones como notificaciones pueden no estar disponibles hasta confiar en el certificado).

### 4. Notas

- Con HTTPS activo, abre `https://<IP-del-servidor>:4080`. El WebSocket de Socket.IO usa automáticamente `wss://`.
- Si usas un proxy inverso (IIS, Nginx, Caddy) que termina TLS, mantén `HTTPS=false` en ChatGi, activa `COOKIE_SECURE=true` y configura `CLIENT_ORIGIN` con el origen público exacto (`https://chatgi.empresa.local`). Asegúrate de reenviar los encabezados `Upgrade`/`Connection` para Socket.IO.
- La cookie de sesión es `httpOnly`, `sameSite=lax` y se marca `Secure` cuando `HTTPS=true` o `COOKIE_SECURE=true`. Si activas HTTPS, accede siempre por `https://` (no mezcles `http://` y `https://` en distintas pestañas o marcadores).

---

## Notificaciones, sonido y PWA

- **Instalar como aplicación:** desde Chrome/Edge en `https://…` (o `http://localhost`) aparece la opción *Instalar ChatGi* en la barra de direcciones o en el menú del navegador (PWA con `manifest.webmanifest`, iconos y Service Worker `sw.js`).
- **Notificaciones del sistema:** en **Ajustes → Notificaciones** puedes activar las notificaciones de escritorio (el navegador pedirá permiso) y activar o silenciar el sonido. Cuando llega un mensaje y la pestaña no está visible se muestra una notificación Web; al hacer clic se enfoca la conversación. Las conversaciones **silenciadas** no generan aviso.
- **Sonido:** tono corto al recibir mensajes (se puede desactivar en Ajustes). Los navegadores exigen una interacción previa del usuario para reproducir audio, por eso el audio se desbloquea con el primer clic/tecla.
- **Título de la pestaña:** refleja el total de mensajes no leídos.
- El Service Worker almacena en caché el shell de la aplicación para cargas rápidas y gestiona la estrategia de red; los datos siempre se piden al servidor local.

---

## Copias de seguridad y restauración

### Crear una copia

```powershell
npm run backup
```

Ejecuta `scripts\backup.ps1` y genera `backups\chatgi-backup-AAAAMMDD-HHMMSS.zip` con:

- `db\`: volcado de MongoDB. Si `mongodump` está instalado lo usa; si no, usa `scripts\db-dump.mjs` (volcado JSON con Extended JSON de todas las colecciones, usando el driver de MongoDB que ya trae el servidor). **Funciona con MongoDB en marcha** y no requiere administrador.
- `uploads\`: archivos del chat, avatares y avatares de equipos (`files`, `avatars`, `group-avatars`). Los fragmentos temporales de subidas (`chunks`, `tmp`) no se incluyen.
- Opcionalmente `env\` con `server\.env` si se indica `-IncludeEnv` (contiene secretos; protégelo).

Opciones:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\backup.ps1 -OutDir D:\backups -KeepDays 30
powershell -ExecutionPolicy Bypass -File scripts\backup.ps1 -IncludeEnv
```

- `-OutDir` cambia la carpeta de destino (por defecto `backups\`).
- `-KeepDays N` elimina backups con más de N días (por defecto 14; `0` desactiva la rotación).

**Automatización sugerida:** crea una tarea programada de Windows que ejecute a diario:

```powershell
schtasks /Create /TN "ChatGi Backup" /SC DAILY /ST 23:00 /RL HIGHEST /TR "powershell -NoProfile -ExecutionPolicy Bypass -File \"C:\ruta\a\chatgi\scripts\backup.ps1\" -OutDir D:\backups -KeepDays 30"
```

### Restaurar una copia

1. Detén el servidor ChatGi.
2. Descomprime el ZIP en una carpeta temporal.
3. Restaura la base de datos (con MongoDB en marcha):
   - Si el ZIP contiene `db\chatgi\*.bson` (backup con `mongodump`): `mongorestore --uri="mongodb://127.0.0.1:27017/chatgi" --drop "carpeta_temporal\db"`.
   - Si contiene archivos `.json` (backup con `db-dump.mjs`): `npm run restore -- "carpeta_temporal\db"` (equivale a `node scripts\db-dump.mjs restore "carpeta_temporal\db"`). La restauración reemplaza por completo cada colección incluida.
4. Copia el contenido de `uploads\` en `server\uploads\` (respeta `files`, `avatars` y `group-avatars`).
5. Inicia MongoDB y el servidor (`npm start`). Comprueba `GET /api/health` y el panel `/admin`.

> Recomendación: guarda los backups en un disco o equipo distinto del servidor y limita el acceso a la carpeta (contienen todos los mensajes y archivos).

---

## Privacidad y moderación

ChatGi está pensado para uso interno en una LAN corporativa. Ten en cuenta lo siguiente y comunícalo a los usuarios:

- **Contenido almacenado en el servidor:** usuarios (nombre, usuario, correo, teléfono, cargo, departamento, biografía, avatar), conversaciones y grupos, mensajes (texto, imágenes, archivos, notas de voz), reacciones, metadatos de archivos, solicitudes de registro e historial de accesos (IP, navegador, fecha/hora, resultado). Todo se guarda en MongoDB y en `server/uploads`.
- **Sin cifrado extremo a extremo:** los mensajes y archivos se cifran en tránsito solo si se usa HTTPS (recomendado), y en reposo únicamente si el sistema operativo/disco aplica cifrado. El administrador del servidor tiene acceso técnico a la base de datos y a los archivos; por tanto, ChatGi **no es adecuado para información que deba ocultarse al personal de TI**.
- **Acceso de usuarios:** cada usuario solo ve las conversaciones de las que es miembro, los perfiles públicos de sus compañeros y los archivos de sus conversaciones. Los archivos se descargan con autenticación y comprobación de pertenencia a la conversación.
- **Rol del administrador:** no participa en los chats; puede aprobar/denegar solicitudes, gestionar cuentas, consultar el historial de accesos y **moderar/eliminar archivos** compartidos. No existe un buzón de denuncias: los usuarios deben reportar contenido inapropiado a un administrador por los canales internos que defina la organización.
- **Moderación y uso aceptable:** se recomienda publicar una política interna de uso aceptable (prohibición de acoso, contenido ilícito o confidencial ajeno al trabajo), informar que las comunicaciones pueden ser auditadas y conservadas, y definir plazos de retención. Al eliminar un archivo desde *Archivos enviados* se borra del disco, se bloquean también las copias reenviadas y los mensajes que lo contenían dejan de ofrecerlo; al eliminar una cuenta se eliminan sus conversaciones directas huérfanas y los archivos no referenciados.
- **Retención y backups:** los backups contienen todo lo anterior; aplícalos las mismas medidas de protección y elimínalos según la política de retención.
- **Minimización y seguridad:** usa HTTPS, contraseñas robustas, cambia la contraseña del administrador por defecto, elimina las cuentas de demo (`npm run seed:demo` solo en entornos de prueba) y restringe el acceso físico y de red al servidor y a `server/.env` (contiene `JWT_SECRET`).
- **Consentimiento:** al registrarse, los usuarios deben conocer estas condiciones. Ajusta esta sección y añade un aviso legal si tu organización lo requiere.

---

## Arquitectura

```
┌───────────────────────────── Equipos de la LAN (navegador / PWA) ─────────────────────────────┐
│  React 19 + MUI 9 + Zustand + TanStack Query                                                  │
│   ├─ HTTPS/HTTP (fetch con cookie httpOnly)  ───────────────►  REST /api/*  (Express 5)        │
│   └─ Socket.IO cliente (WSS/WS)              ───────────────►  /socket.io                   │
└────────────────────────────────────────────────────────────────────────────────────────────────┘
                                     │
                         ┌───────────▼────────────┐
                         │  servidor Node (4080)  │
                         │  ├─ express.static(client/dist)  ← SPA + PWA
                         │  ├─ /uploads/avatars, /uploads/group-avatars (estáticos)
                         │  ├─ /api/files/*  (subida directa o por chunks, descarga autenticada)
                         │  ├─ controladores REST + middleware de auth/rol
                         │  └─ Socket.IO: salas por usuario y por conversación
                         └──────┬──────────────┬───────────────────────────────┘
                                │              │
                    ┌───────────▼───┐   ┌──────▼────────────────────────────┐
                    │ MongoDB 8     │   │ server/uploads                    │
                    │ users, convs, │   │ files/  chunks/  tmp/             │
                    │ messages,     │   │ avatars/ group-avatars/           │
                    │ attachments,  │   └───────────────────────────────────┘
                    │ requests,logs │
                    └───────────────┘
```

### Decisiones clave

- **Autenticación:** al iniciar sesión se emite un JWT firmado con `JWT_SECRET`, guardado en la cookie `chatgi_token` (`httpOnly`, `sameSite=lax`). Cada usuario tiene `tokenVersion`; al deshabilitar/eliminar/restablecer contraseña se incrementa y los tokens anteriores dejan de ser válidos. Socket.IO autentica la cookie en el handshake y rechaza conexiones de usuarios no aprobados/habilitados.
- **Presencia y entrega:** cada usuario autenticado se une a una sala personal `user:<id>` y a una sala por conversación `conv:<id>`. Los mensajes nuevos se persisten y emiten a `conv:<id>`; los eventos de entregado/leído actualizan el estado del mensaje y notifican al remitente. Al desconectarse, se marca `offline` con `lastSeen`.
- **Subida de archivos:**
  - *Streaming:* `POST /api/files/upload` (multipart con `busboy`) para archivos normales.
  - *Por chunks reanudable:* `POST /api/files/init` reserva el archivo y devuelve `id`, `chunkSize`, `totalChunks`; el cliente envía `PUT /api/files/:id/chunks/:index` (cuerpo binario); `GET /api/files/:id/upload-status` indica qué fragmentos faltan para reanudar; al completar, el servidor une los fragmentos en `uploads/files`, valida el tipo real con `file-type` y registra el `Attachment`. `DELETE /api/files/:id/upload` cancela y limpia. El tamaño de chunk se configura con `CHUNK_SIZE` (por defecto 5 MiB).
  - *Descarga:* `GET /api/files/:id` exige sesión y pertenencia a la conversación; sirve el archivo con `Content-Disposition` seguro.
- **Registro en tiempo real:** sin sesión, el solicitante abre un socket con `auth.waitToken` (token temporal devuelto al registrarse) y se une a `reg:<requestId>`. El administrador recibe `registration:new` en su sala de administradores; al resolver, el servidor emite `registration:accepted` o `registration:denied` a `reg:<requestId>` además de `registration:resolved` a los administradores.
- **Frontend:** `authStore` (sesión y usuario actual), `chatStore` (conversaciones, mensajes por conversación, no leídos, borradores, presencia y escritura), `useChatSocket` centraliza la suscripción a eventos y la actualización de cachés de TanStack Query.
- **Producción:** un solo proceso Node sirve API + sockets + estáticos en el puerto 4080. El servidor elimina `requestTimeout`/`timeout` para permitir subidas grandes y sirve `client/dist` con fallback a `index.html` para las rutas de React Router (`/login`, `/register`, `/admin`, `/`).

---

## API REST

Todas las rutas van bajo `/api`. Las respuestas son JSON; los errores usan `{ "message": "..." }` con códigos HTTP estándar (`400`, `401`, `403`, `404`, `409`, `413`, `429`…). Salvo las públicas indicadas, requieren la cookie de sesión.

### Salud

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/health` | Estado del servidor y de la conexión a MongoDB. |

### Autenticación (`/api/auth`)

| Método | Ruta | Descripción |
|--------|------|-------------|
| POST | `/api/auth/register` | Crea una solicitud de registro (`username`, `fullName`, `email`, `phone`, `password`). Devuelve `requestId` y `waitToken` para el seguimiento en tiempo real. Valida dominio de correo (`@gmail.com` / `@correo.co.cu`), usuario (3–20, sin espacios) y contraseña (≥ 8). |
| POST | `/api/auth/login` | Inicia sesión con `identifier` (usuario o correo) y `password`. Solo permite usuarios aprobados y habilitados; emite la cookie de sesión. |
| POST | `/api/auth/logout` | Cierra la sesión y limpia la cookie. |
| GET | `/api/auth/me` | Devuelve el usuario autenticado y su rol. |

### Usuarios (`/api/users`)

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/users/me` | Perfil propio. |
| PUT | `/api/users/me` | Actualiza perfil (nombre completo, teléfono, cargo, departamento, biografía, preferencias de notificaciones). |
| POST | `/api/users/me/avatar` | Sube la foto de avatar (multipart). |
| PUT | `/api/users/me/password` | Cambia la contraseña propia (actual + nueva). |
| GET | `/api/users?q=` | Lista todos los usuarios registrados (rol `user`, cualquier estado de cuenta y conexión) para el diálogo de contactos; `q` filtra por usuario, nombre, departamento o cargo. La creación de equipos filtra en el cliente solo a los aprobados y habilitados. |

### Conversaciones (`/api/conversations`)

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/conversations` | Lista las conversaciones del usuario con último mensaje, no leídos, flags (archivada, silenciada, bloqueada) y datos del otro usuario o del grupo. |
| POST | `/api/conversations` | Crea un chat directo (`{ userId }`) o un grupo (`{ type: 'group', name, description, memberIds }`). |
| PATCH | `/api/conversations/:id` | Edita nombre/descripción/icono/color del grupo (administradores del grupo). |
| POST | `/api/conversations/:id/avatar` | Sube la foto del grupo (administradores del grupo). |
| POST | `/api/conversations/:id/members` | Añade miembros al grupo. |
| DELETE | `/api/conversations/:id/members/:userId` | Quita un miembro o sale del grupo. |
| PATCH | `/api/conversations/:id/admins` | Nombra o revoca administradores del grupo. |
| PATCH | `/api/conversations/:id/flags` | Activa/desactiva flags propios: `archived` (archivar), `muted` (silenciar) y `blocked` (bloquear chat directo). |
| POST | `/api/conversations/:id/clear` | Limpia el historial para el usuario actual. |
| GET | `/api/conversations/:id/messages` | Historial paginado de mensajes (con `before`/`limit`). |
| GET | `/api/conversations/:id/messages/search?q=` | Busca mensajes dentro de la conversación. |
| GET | `/api/conversations/:id/media` | Imágenes, archivos y notas de voz de la conversación (panel de información y galería). |

### Archivos (`/api/files`)

| Método | Ruta | Descripción |
|--------|------|-------------|
| POST | `/api/files/upload` | Subida directa en streaming (multipart, campo `file`; `conversationId` opcional). Para archivos pequeños/medianos. |
| POST | `/api/files/init` | Inicia una subida por chunks (`{ conversationId?, fileName, size, mimeType }`). Devuelve `id`, `chunkSize`, `totalChunks`, `received`. |
| PUT | `/api/files/:id/chunks/:index` | Sube el fragmento binario `index` (cuerpo `application/octet-stream`). Idempotente; al recibir el último fragmento ensambla el archivo. |
| GET | `/api/files/:id/upload-status` | Fragmentos recibidos/faltantes para reanudar. |
| DELETE | `/api/files/:id/upload` | Cancela una subida en curso y borra los temporales. |
| GET | `/api/files/:id` | Descarga autenticada del archivo. |

### Administración (`/api/admin`, solo rol `admin`)

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/api/admin/requests` | Solicitudes de registro (pendientes e historial). |
| PATCH | `/api/admin/requests/:id/accept` | Acepta una solicitud; notifica al instante al solicitante. |
| PATCH | `/api/admin/requests/:id/deny` | Deniega una solicitud; notifica al instante al solicitante. |
| GET | `/api/admin/users?q=&status=&page=&limit=` | Lista usuarios con filtros (`status`: `all`, `pending`, `approved`, `disabled`, `rejected`…). |
| PUT | `/api/admin/users/:id` | Edita datos de un usuario y opcionalmente su contraseña. |
| PATCH | `/api/admin/users/:id/disable` | Deshabilita al usuario, invalida sus tokens y cierra sus sockets (`user:disabled`). |
| PATCH | `/api/admin/users/:id/enable` | Habilita a un usuario aprobado y deshabilitado (rechazado si no cumple la condición). |
| DELETE | `/api/admin/users/:id` | Elimina la cuenta, sus conversaciones directas huérfanas, archivos no referenciados y cierra su sesión. |
| GET | `/api/admin/logins?username=&result=&from=&to=&page=&limit=` | Historial de accesos (exitosos y fallidos) con metadatos del cliente. |
| GET | `/api/admin/files?q=&type=&page=&limit=` | Archivos enviados con filtros y resumen para estadísticas. |
| DELETE | `/api/admin/files/:id` | Elimina un archivo del disco y su registro; las referencias en mensajes dejan de estar disponibles. |

---

## Eventos Socket.IO

Conexión: mismo origen, `withCredentials: true`, transporte `websocket` (con respaldo `polling`). El handshake acepta la cookie de sesión (usuarios) o `auth.waitToken` (solicitudes de registro pendientes).

### Cliente → Servidor (con *ack*)

| Evento | Datos | Descripción |
|--------|-------|-------------|
| `message:send` | `{ conversationId, clientId, text?, attachmentIds?, replyToId?, voice? }` | Envía un mensaje. Acknowledge con el mensaje creado o error. |
| `message:delivered` | `{ messageIds: [...] }` | Marca como entregados los mensajes recibidos. |
| `message:read` | `{ conversationId, messageIds? }` | Marca como leídos los mensajes de la conversación y actualiza `lastReadAt`. |
| `message:edit` | `{ messageId, text }` | Edita un mensaje de texto propio. |
| `message:delete` | `{ messageId, scope: 'me' \| 'all' }` | Elimina para mí o para todos (propio). |
| `message:react` | `{ messageId, emoji }` | Añade o quita una reacción. |
| `message:forward` | `{ messageId, conversationIds: [...] }` | Reenvía un mensaje a una o varias conversaciones. |
| `typing:start` | `{ conversationId }` | Indica que el usuario está escribiendo. |
| `typing:stop` | `{ conversationId }` | Deja de escribir. |

### Servidor → Cliente

| Evento | Descripción |
|--------|-------------|
| `message:new` | Nuevo mensaje en una conversación (sala `conv:<id>`). |
| `message:update` | Mensaje editado, reacciones o cambios de estado (entregado/leído). |
| `message:removed` | Mensaje eliminado (para todos o para el usuario actual). |
| `conversation:update` | Cambios en una conversación (último mensaje, nombre, miembros, flags, no leídos…). |
| `conversation:removed` | La conversación ya no está disponible para el usuario (eliminada o expulsado). |
| `presence:online` / `presence:offline` | Un contacto se conecta o desconecta (incluye `lastSeen`). |
| `typing:start` / `typing:stop` | Indicador de escritura de otro miembro. |
| `registration:new` | Nueva solicitud de registro (sala de administradores). |
| `registration:resolved` | Una solicitud fue aceptada/denegada (actualiza el panel de administración). |
| `registration:accepted` | La solicitud pendiente fue aceptada (sala `reg:<requestId>`). |
| `registration:denied` | La solicitud pendiente fue denegada (sala `reg:<requestId>`). |
| `registration:pending` | Recordatorio de solicitud aún pendiente. |
| `user:disabled` | La cuenta fue deshabilitada o eliminada: el cliente cierra sesión y redirige a `/login` con aviso. |
| `user:updated` | Datos de perfil/avatar actualizados (para refrescar nombres y avatares). |

---

## Variables de entorno

Archivo `server/.env` (ver `server/.env.example`):

| Variable | Por defecto / ejemplo | Descripción |
|----------|-----------------------|-------------|
| `PORT` | `4080` | Puerto HTTP/HTTPS y de Socket.IO. |
| `HOST` | `0.0.0.0` | Interfaz de escucha (`0.0.0.0` para aceptar conexiones de la LAN). |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/chatgi` | Cadena de conexión de MongoDB. |
| `JWT_SECRET` | *(obligatorio)* | Clave secreta para firmar los JWT. Usa un valor aleatorio largo y no lo compartas. |
| `ADMIN_USERNAME` | `administrador` | Usuario del administrador que crea `npm run seed`. |
| `ADMIN_EMAIL` | `administrador@correo.co.cu` | Correo del administrador. |
| `ADMIN_PASSWORD` | *(definir antes del seed)* | Contraseña inicial del administrador (`npm run seed`); con `npm run seed -- --reset` la restablece. |
| `RESET_ADMIN_PASSWORD` | `false` | Si es `true`, `npm run seed` restablece la contraseña del administrador existente. |
| `HTTPS` | `false` | Activa HTTPS (`true`) usando `SSL_KEY` y `SSL_CERT`. |
| `COOKIE_SECURE` | `false` | Marca la cookie de sesión como `Secure`. Actívala con `true` cuando HTTPS termine en Nginx/IIS/Caddy (con `HTTPS=false`). |
| `SSL_KEY`, `SSL_CERT` | *(vacío)* | Rutas al archivo de clave privada PEM y al certificado (absolutas o relativas a la raíz del proyecto). |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Orígenes permitidos para CORS/Socket.IO en desarrollo (lista separada por comas). En producción con el cliente servido por Express no es necesario ampliarlo. |
| `APP_TIMEZONE` | `America/Havana` | Zona horaria usada para formatear fechas en la interfaz. |
| `CHUNK_SIZE` | `5242880` | Tamaño en bytes de cada fragmento en subidas grandes (5 MiB). |

---

## Scripts disponibles

Desde la raíz del proyecto:

| Comando | Descripción |
|---------|-------------|
| `npm run install:all` | Instala dependencias del servidor y del cliente. |
| `npm run db` | Inicia MongoDB local con `data/db` (si no usas el servicio de Windows). |
| `npm run dev` | Servidor (`node --watch`) + cliente Vite con proxy, en paralelo. |
| `npm run build` | Compila el cliente de producción en `client/dist`. |
| `npm start` | Inicia el servidor en producción sirviendo `client/dist`. |
| `npm run seed` | Crea la cuenta de administrador (o restablece su contraseña con `-- --reset`). |
| `npm run seed:demo` | Carga/regenera los datos de demostración. |
| `npm run backup` | Crea un backup ZIP de MongoDB + archivos subidos (`scripts/backup.ps1`). |
| `npm run restore -- <carpeta>` | Restaura un volcado JSON de `db-dump.mjs` (`node scripts/db-dump.mjs restore <carpeta>`). |
| `npm test` | Ejecuta las pruebas de integración (`scripts/smoke-test.mjs`). |

Scripts individuales:

- `powershell -ExecutionPolicy Bypass -File scripts\firewall.ps1` (como administrador) — abre el puerto TCP 4080 en el Firewall de Windows (`-Port`, `-Remove`).
- `node scripts\db-dump.mjs dump <carpeta>` / `restore <carpeta>` — volcado/restauración JSON de la base de datos.

---

## Pruebas automatizadas

Con el servidor en marcha (`http://localhost:4080`) y MongoDB activo:

```powershell
npm test
```

`scripts/smoke-test.mjs` prueba de extremo a extremo, contra el servidor real:

- Salud, registro (incluidas validaciones de dominio de correo, usuario y contraseña), solicitud pendiente y su resolución en tiempo real por socket (`registration:new`, `accepted`/`denied`).
- Inicio/cierre de sesión, cookie, `/api/auth/me`, usuario deshabilitado y expulsión por socket (`user:disabled`).
- Conversaciones directas y grupales, envío de mensajes, entrega/lectura, edición, reacción, respuesta, reenvío y eliminación para mí / para todos.
- Subida directa y por chunks con reanudación, descarga autenticada y moderación.
- Búsqueda de mensajes, medios, flags (archivar, silenciar, bloquear), gestión de miembros y administradores de grupo.
- Panel de administración: solicitudes, usuarios (editar, deshabilitar, habilitar, eliminar), historial de accesos y archivos.

Las pruebas usan usuarios temporales con prefijo `smoke_` y se limpian al inicio y al final. Resultado esperado: **162 comprobaciones superadas, 0 fallidas**.

---

## Solución de problemas

| Problema | Causa / solución |
|----------|------------------|
| PowerShell: *"la ejecución de scripts está deshabilitada… npm.ps1"* | Ejecuta `cmd /c "npm ..."` o `npm.cmd ...`, o habilita scripts con `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. |
| El servidor no arranca: `ECONNREFUSED 127.0.0.1:27017` | MongoDB no está en marcha. Inicia el servicio o ejecuta `npm run db` en otra terminal. |
| El servidor no arranca: `EADDRINUSE` en el puerto 4080 | Otro proceso usa el puerto. Ciérralo o cambia `PORT` en `server/.env` (y vuelve a abrir el firewall con `-Port`). |
| `npm run seed` no cambia la contraseña del administrador | Es intencional si ya existe. Usa `npm run seed -- --reset` con `ADMIN_PASSWORD` definido en `server/.env`. |
| Los demás equipos no cargan `http://<IP>:4080` | Falta la regla de firewall (ejecuta `scripts\firewall.ps1` como administrador), la red está marcada como Pública/Pública con aislamiento, o los equipos no están en la misma subred. Comprueba con `ping` y `Test-NetConnection <IP> -Port 4080`. |
| Las notificaciones o el micrófono no funcionan desde otra PC | Estás en `http://<IP>` (contexto no seguro). Configura HTTPS con mkcert e instala la CA en los clientes. Revisa también que el navegador tenga permiso de micrófono/notificaciones para el sitio. |
| No se puede grabar voz | El navegador requiere micrófono disponible y contexto seguro (HTTPS o localhost). Concede el permiso cuando lo pida. |
| La app no aparece para instalar como PWA | Debe servirse por HTTPS (o localhost) y el navegador debe ser Chrome/Edge actualizado. |
| Error de certificado tras activar HTTPS | Instala `rootCA.pem` de mkcert en *Entidades de certificación raíz de confianza* de cada cliente y reinicia el navegador. |
| `scripts\firewall.ps1` dice que necesita administrador | Abre PowerShell con *Ejecutar como administrador*. |
| `scripts\backup.ps1` no encuentra `mongodump` | Es normal: el script usa automáticamente el volcado JSON (`scripts\db-dump.mjs`). Para usar `mongorestore`, instala *MongoDB Database Tools*. |
| Las subidas grandes se cortan | Revisa la red y vuelve a intentarlo: la subida por chunks se reanuda desde el último fragmento confirmado. El servidor no impone tiempo máximo de petición. |
| Demasiados intentos fallidos de inicio de sesión | ChatGi no limita intentos por sí mismo (registra los fallos en *Historial de accesos*). Usa contraseñas robustas y restringe el acceso a la LAN; si lo necesitas, limita intentos en un proxy inverso. |

---

## Checklist de despliegue seguro

- [ ] `server/.env` con `JWT_SECRET` aleatorio largo y `ADMIN_PASSWORD` fuerte; archivo fuera de repositorios y backups no cifrados.
- [ ] `npm run build` ejecutado y servidor iniciado con `npm start` (no usar `npm run dev` en producción).
- [ ] `npm run seed` ejecutado; contraseña del administrador cambiada tras el primer acceso.
- [ ] Sin datos de demo en producción (si se cargaron, reinstala la base o elimina usuarios/archivos de demo).
- [ ] HTTPS con mkcert (o proxy inverso) y CA instalada en los clientes.
- [ ] Regla de firewall creada solo para perfiles Privado/Dominio; red del servidor configurada como Privada.
- [ ] IP fija o reserva DHCP para el servidor.
- [ ] Tarea programada de `scripts\backup.ps1` con destino externo y copia de `server\uploads`.
- [ ] Política de uso aceptable y aviso de privacidad/moderación comunicados a los usuarios.
- [ ] `npm test` en verde tras cualquier actualización.
