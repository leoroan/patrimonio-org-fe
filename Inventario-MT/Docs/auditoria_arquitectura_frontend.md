# Auditoría de arquitectura — Inventario-MT (frontend)

> Documento orientado a un desarrollador **backend**. El objetivo no es explicar cada pantalla, sino **cómo está diseñado el sistema**, para qué existe cada capa, **qué pasa, cuándo pasa, por qué y cómo**. Siempre que se pueda, se hace la equivalencia con conceptos de backend (Express/Node).

---

## 1. La idea en una frase

Es una **SPA** (Single Page Application): el navegador descarga una sola vez un `index.html` + JavaScript, y a partir de ahí **toda la navegación ocurre en el navegador**. El servidor de Vite (o el hosting en producción) no "renderiza páginas": solo entrega archivos estáticos. Los datos reales siempre vienen de **tu backend Node** vía `fetch` a `/api/...`.

### Equivalencia mental con backend

| Concepto backend (Express) | Equivalente en este frontend | Archivo |
|---|---|---|
| `app.js` / bootstrap | Punto de entrada | [main.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/main.jsx) |
| Router + middlewares de ruta (`authMiddleware`) | Router con **loaders** (se ejecutan antes de mostrar la ruta) | [router.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/router.jsx) |
| Handler de `POST` | **Action** de React Router | `Login.jsx` (action), `logoutAction` |
| Cliente HTTP / driver de BD | `apiClient` (wrapper de `fetch`) | [apiClient.js](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/lib/apiClient.js) |
| Repository genérico | `createCrudService` (fábrica de endpoints REST) | [createCrudService.js](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/services/createCrudService.js) |
| Repository por entidad | `empresaService`, `bienService`, ... | `src/services/<subdominio>/` |
| Service con estado / Unit of Work | **Custom hooks** (`useCrud`, `useEmpresa`, ...) | `src/hooks/` |
| Controller + vista | **Pages** (componentes de pantalla) | `src/pages/` |
| Templates/partials | Components y Layouts | `src/components/`, `src/layouts/` |
| Reglas de dominio / validadores | `domain/` (constantes y validaciones puras) | `src/domain/` |
| `process.env` | `import.meta.env` centralizado | [env.js](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/lib/env.js) |

> [!IMPORTANT]
> Diferencia clave con el backend: en el frontend **nada es seguro**. Todo el código y todos los datos que llegan al navegador los puede ver y modificar el usuario (DevTools). Por eso el frontend **nunca autoriza**: solo decide **qué mostrar**. La autorización real es responsabilidad exclusiva del backend. El proyecto lo asume correctamente (ver §6).

---

## 2. Stack y para qué sirve cada pieza

| Herramienta | Rol | Analogía |
|---|---|---|
| **Vite 8** | Servidor de desarrollo + empaquetador (bundler) para producción. En dev además hace **proxy** de `/api` al backend. | `nodemon` + `webpack` + un reverse proxy |
| **React 19** | Librería de UI: describís *cómo se ve la pantalla según el estado*, y React actualiza el DOM. | Motor de templates, pero reactivo |
| **React Compiler** (babel plugin) | Optimiza re-renderizados automáticamente. | Optimizador del compilador |
| **React Router 7 (modo data)** | Ruteo del lado del cliente **con loaders/actions** (pre-carga de datos y manejo de formularios). | Express Router + middlewares |
| **Tailwind CSS 4** | Estilos por clases utilitarias (`flex`, `p-4`, ...). | — |
| **bootstrap-icons** | Íconos (`bi bi-...`). | — |

No hay librería de estado global (Redux, Zustand) ni de cache de datos (TanStack Query). El estado vive en **hooks locales por pantalla** y la sesión en el **loader raíz del router**. Es una decisión válida para el tamaño actual (ver §9).

---

## 3. Mapa de capas

```mermaid
flowchart TD
    U["Usuario / Navegador"] --> R["router.jsx<br/>rutas + loaders + actions"]
    R --> L["Layouts<br/>RootLayout / ProtectedLayout"]
    L --> P["Pages<br/>EmpresasPage, BienesPage..."]
    P --> C["Components<br/>DataTable, PageHeader..."]
    P --> D["domain/<br/>validadores y constantes"]
    P --> H["Custom hooks de dominio<br/>useEmpresa, useBien..."]
    H --> HC["useCrud / useResourceExtras<br/>estado: data, loading, error"]
    H --> S["Services de dominio<br/>empresaService..."]
    HC --> S
    S --> F["createCrudService<br/>rutas REST estándar"]
    S --> A["apiClient<br/>fetch + cookies + errores"]
    F --> A
    R --> AS["authService<br/>login / getSession / logout"]
    AS --> A
    A --> E["env.js<br/>VITE_API_BASE_URL"]
    A -->|"HTTP /api/... con cookie httpOnly"| B["Backend Node"]
```

**Regla de dependencias** (se respeta en todo el proyecto, y está bien):
- Las **pages** nunca llaman a `fetch` ni a `apiClient` directamente: usan **hooks**.
- Los **hooks** no conocen URLs: usan **services**.
- Los **services** no tienen estado ni React: son funciones puras que devuelven promesas.
- Solo **apiClient** sabe de `fetch`, cookies, headers y formato de errores.

Esto es el equivalente a *controller → service → repository → driver*. Cada capa puede cambiarse sin romper la de arriba.

---

## 4. Estructura de carpetas (qué vive dónde y por qué)

```
src/
├─ main.jsx              Bootstrap: monta React y el Router.
├─ router.jsx            Tabla de rutas, loaders (guardas) y actions.
├─ index.css             Tailwind + tokens de diseño (colores, etc.).
├─ lib/                  Infraestructura transversal SIN React.
│  ├─ env.js             Lee y valida variables de entorno una sola vez.
│  ├─ apiClient.js       Único punto que habla HTTP con el backend.
│  └─ formatters.js      Helpers de presentación (fechas, ids, mensajes de error).
├─ services/             Capa de acceso a la API (sin estado).
│  ├─ createCrudService.js  Fábrica genérica CRUD.
│  ├─ authService.js        Login / sesión / logout (lo usa el router).
│  ├─ usuarioService.js
│  └─ <subdominio>/*.js     Un servicio por recurso del backend (26).
├─ hooks/                Capa de estado de UI (con React).
│  ├─ useCrud.js         Motor genérico: data, item, loading, error, abort.
│  ├─ useAuth.js         Lee la sesión ya cargada por el router.
│  ├─ useUsuario.js
│  └─ <subdominio>/*.js  Un hook por recurso (26).
├─ domain/               Reglas de negocio puras (CUIT, transiciones de estado...).
├─ layouts/              Esqueleto de pantalla (sidebar, navbar, footer).
├─ components/           Piezas visuales reutilizables.
└─ pages/                Pantallas, agrupadas por los 5 subdominios.
```

Los 5 subdominios (Organización, Infraestructura, Inventario, Trazabilidad, Acceso) se repiten en `services/`, `hooks/` y `pages/`. Es una organización **por capa técnica primero, dominio después**. Ver §9 sobre la alternativa *screaming architecture*.

---

## 5. Ciclo de vida: ¿qué pasa cuando alguien abre la app?

### 5.1 Arranque

1. El navegador pide `/inventario/bienes`. El servidor devuelve **siempre el mismo** `index.html`.
2. Se ejecuta [main.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/main.jsx): crea la raíz de React y monta `<RouterProvider router={router} />`.
3. El router mira la URL y arma la **cadena de rutas que coinciden** (como Express resolviendo middlewares): `root` → `protected` → `inventario/bienes`.
4. Antes de dibujar algo, ejecuta **todos los loaders de esa cadena en paralelo**:
   - `rootLoader` → `authService.getSession()` → `GET /api/usuario/perfil`
   - `protectedLoader` → `authService.getSession()` → `GET /api/usuario/perfil` (otra vez)
   - Además descarga el JS de la página (`lazy: () => import(...)`) — **code splitting**: el código de cada pantalla se baja recién cuando se visita.
5. Mientras tanto se muestra `RootHydrateFallback` (spinner "Cargando aplicación").
6. Resultado:
   - Si hay sesión → se renderiza `RootLayout` (sidebar + navbar) → `ProtectedLayout` → `BienesPage`.
   - Si **no** hay sesión (401) → `protectedLoader` lanza `redirect("/login?redirectTo=/inventario/bienes")`.
   - Si el backend está caído (status 0 o ≥ 500) → `rootLoader` devuelve una sesión vacía con `sessionUnavailable: true` y el layout muestra un aviso. Las páginas públicas siguen funcionando.
   - Cualquier otro error → `RouteErrorBoundary` (pantalla de error genérica).

```mermaid
sequenceDiagram
    participant B as Navegador
    participant R as Router
    participant AS as authService
    participant API as Backend
    B->>R: abre /inventario/bienes
    par loaders en paralelo
        R->>AS: rootLoader getSession()
        AS->>API: GET /usuario/perfil (cookie)
    and
        R->>AS: protectedLoader getSession()
        AS->>API: GET /usuario/perfil (cookie)
    and
        R->>R: import() del JS de BienesPage
    end
    alt 200
        API-->>AS: perfil
        R-->>B: render RootLayout + BienesPage
    else 401
        API-->>AS: 401
        AS-->>R: null
        R-->>B: redirect /login?redirectTo=...
    end
```

### 5.2 ¿Cuándo se vuelven a ejecutar los loaders? (importante)

React Router **no** re-ejecuta todos los loaders en cada clic. Las reglas son:

| Evento | ¿Qué loaders corren? |
|---|---|
| Navegar entre dos páginas protegidas (ej. Empresas → Bienes) | Solo los de rutas **nuevas** en la cadena. `root` y `protected` **no** se re-ejecutan. |
| Entrar a la zona protegida desde una pública | `protectedLoader` |
| Enviar un `<Form>` de React Router (login, logout) | **Todos** los loaders activos se re-ejecutan (revalidación). Así es como el navbar "se entera" de que el usuario se logueó. |
| Operaciones CRUD de las pages (usan hooks, no `<Form>`) | **Ninguno**. Bien: no se vuelve a pedir el perfil por cada alta/edición. |

Consecuencia: **la sesión y los permisos se leen del backend al cargar la app y en login/logout, no en cada navegación**. Si un administrador cambia los roles de un usuario logueado, ese usuario no lo ve en la UI hasta recargar (F5) o re-loguearse. El backend sí lo aplica de inmediato.

### 5.3 Dentro de una página

Una page es una función que React ejecuta ("render") cada vez que cambia su estado. Ejemplo [EmpresasPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/organizacion/EmpresasPage.jsx):

1. Primer render: `useEmpresa({ autoFetch: true })` crea el estado (`data = []`, `loading = false`).
2. Después de pintarse, el `useEffect` de autoFetch dispara `GET /api/empresa/activas`.
3. `loading` pasa a `true` → React re-renderiza → se ve el spinner.
4. Llega la respuesta → `data = [...]`, `loading = false` → re-render → se ve la tabla.
5. El usuario guarda el formulario → `empresa.create(payload)` → `POST /api/empresa/nuevo` → el resultado se **agrega a `data` en memoria** (sin volver a pedir la lista).
6. El usuario se va de la página → el componente se "desmonta" → `useCrud` **aborta** las peticiones pendientes (AbortController) para no actualizar estado de algo que ya no existe.

> [!NOTE]
> En desarrollo, `StrictMode` monta, desmonta y vuelve a montar cada componente una vez para detectar bugs. Por eso en DevTools vas a ver **peticiones duplicadas y una cancelada**. En producción no pasa. No es un bug.

---

## 6. Autenticación (en detalle)

### 6.1 Modelo elegido: cookie httpOnly

- El backend, al hacer login, setea una **cookie httpOnly** con el token.
- *httpOnly* significa que **JavaScript no puede leerla**. Ni el código del proyecto ni un script malicioso inyectado (XSS) pueden robar el token. Es el modelo **más seguro** para SPAs y es correcto.
- El navegador adjunta esa cookie automáticamente en cada request porque `apiClient` usa `credentials: "include"` ([apiClient.js L100-L106](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/lib/apiClient.js#L100-L106)).
- Si el backend devuelve el token en el body, `authService.login` **lo descarta a propósito** ([authService.js L55-L63](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/services/authService.js#L55-L63)). Bien hecho: nunca toca `localStorage`.

**Consecuencia de diseño:** el frontend **no sabe** si está logueado leyendo algo local. La única forma de saberlo es **preguntarle al backend** (`GET /usuario/perfil`). Si responde 200, hay sesión; si 401, no.

### 6.2 Flujo de login

```mermaid
sequenceDiagram
    participant U as Usuario
    participant LP as Login (action)
    participant AS as authService
    participant API as Backend
    participant R as Router
    U->>LP: submit Form (username, password)
    LP->>LP: valida campos vacíos
    LP->>AS: login()
    AS->>AS: limpia permisos previos (sessionStorage)
    AS->>API: POST /session/login
    API-->>AS: Set-Cookie httpOnly + body {permissions?, token?}
    AS->>AS: guarda permissions en sessionStorage, descarta token
    LP->>LP: valida redirectTo (solo rutas internas)
    LP-->>R: redirect(redirectTo o /perfil)
    R->>AS: revalida rootLoader getSession()
    AS->>API: GET /usuario/perfil
    R-->>U: render con sesión (sidebar completo)
```

Puntos a favor en [Login.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/Login.jsx):
- Usa `<Form>` + `action` de React Router: no hay `useState` para el form ni manejo manual de "enviando".
- `isInternalRedirect` evita **open redirect** (que alguien mande `/login?redirectTo=https://sitio-malo.com`). Correcto y no trivial.
- El `loader` de Login redirige a `/perfil` si ya hay sesión.

### 6.3 Reconstrucción de sesión (`getSession`)

[authService.js L69-L82](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/services/authService.js#L69-L82):

1. `GET /usuario/perfil`.
2. Extrae el usuario de `profile.user ?? profile.usuario ?? profile.profile ?? profile` (acepta varias formas).
3. Permisos: `profile.permissions ?? user.permissions ?? sessionStorage`.
4. 401 → `null` (no hay sesión). Otros errores → se propagan.

El resultado `{ user, permissions }` queda guardado como **dato del loader `root`** y cualquier componente lo lee con `useRouteLoaderData("root")`, que es lo que hace [useAuth.js](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/hooks/useAuth.js). **No hay Context ni store global**: el router *es* el store de la sesión. Es un patrón limpio y moderno.

### 6.4 Logout

`Navbar`/`Sidebar` tienen `<Form method="post" action="/logout">` → `logoutAction` → `authService.logout()` → `POST /session/logout` → limpia `sessionStorage` → `redirect("/login")` → revalidación de loaders → `rootLoader` recibe 401 → sesión `null` → UI pública.

> [!WARNING]
> El cierre real de sesión depende del backend: como JS no puede borrar una cookie httpOnly, **el endpoint `/session/logout` debe hacer `res.clearCookie(...)` con los mismos atributos (path, domain, sameSite, secure)**. Si el backend responde 404, el front lo tolera en silencio y el usuario *parece* deslogueado, pero la cookie sigue viva.

### 6.5 Hallazgos de autenticación

| # | Hallazgo | Impacto | Recomendación |
|---|---|---|---|
| A1 | **No hay manejo global de 401 a mitad de sesión.** Si la cookie expira mientras el usuario trabaja, cada operación CRUD falla y se muestra el mensaje del backend en la página, pero **no se redirige a login** y el sidebar sigue mostrando "logueado". | Alto (UX confusa) | Interceptar 401 en un punto central (ej. en `useCrud.runRequest` o un callback en `apiClient`) y navegar a `/login?redirectTo=...`. |
| A2 | **Doble `GET /usuario/perfil` en la carga inicial** (`rootLoader` y `protectedLoader` corren en paralelo y ambos llaman a `getSession`). | Bajo (una request extra) | Que `protectedLoader` reutilice el resultado del root (ej. memoizar la promesa de `getSession` por navegación) o que solo verifique `user` del root. |
| A3 | **Dos caminos de login**: `authService` (el que realmente se usa, desde el router) y `sessionService` + `useSession` (exportado, sin uso en páginas para login). `useSession().login` **no guarda permisos ni revalida el router**. | Medio (riesgo de que alguien use el equivocado) | Dejar un único camino. `sessionService.register` puede quedar, pero login/logout deberían vivir solo en `authService`. |
| A4 | Un **403** en `/usuario/perfil` cae en `RouteErrorBoundary` como "500 / No pudimos completar la solicitud". | Bajo | Tratar 403 como sesión inválida o mostrar mensaje específico. |
| A5 | `getUserFromProfile` y `apiClient.unwrapSuccess` aceptan **muchas formas** de respuesta (`payload`, `data`, `result`, `response`, `user`, `usuario`...). | Medio (deuda) | Es tolerante pero oculta inconsistencias del contrato. Como sos dueño del backend, conviene **fijar un único formato** y simplificar. |

---

## 7. Permisos (¿lo está haciendo bien?)

### 7.1 Qué existe hoy

1. **Origen**: el backend manda `permissions` en el login y/o en `/usuario/perfil`.
2. **Almacenamiento**: queda en el dato del loader `root` y, como respaldo, en `sessionStorage` (clave `inventario-mt.permissions`, se borra al cerrar la pestaña).
3. **Consulta**: `useAuth().can("permiso")` ([useAuth.js L10-L22](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/hooks/useAuth.js#L10-L22)), que acepta array, string u objeto (`{permissions: [...]}`, `{roles: [...]}`, `{ "permiso": true }`).
4. **Pantalla de administración**: [RolesPermisosPage.jsx](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/pages/acceso/RolesPermisosPage.jsx) gestiona el modelo RBAC del backend (Rol, Permiso, RolPermiso, UsuarioRol).

### 7.2 Qué **no** existe (hallazgo principal)

> [!CAUTION]
> **`can()` no se usa en ningún lugar del proyecto.** Lo verifiqué buscando en todo `src/`: solo aparece su definición. La única decisión de UI basada en sesión es `isAuthenticated` (logueado sí/no) en `Navbar` y `Sidebar`.

Esto significa, en la práctica:

- **Cualquier usuario autenticado ve todo el menú** (incluido "Usuarios", "Roles y permisos", "Auditoría").
- **Cualquier usuario autenticado puede entrar a cualquier URL protegida** (no hay guardas por permiso en los loaders).
- **Todos los botones** (crear, editar, eliminar, restaurar, activar) se muestran a todos.
- Si el backend rechaza (403), el usuario ve el error recién **después** de intentar la acción.

¿Es inseguro? **No**, siempre que el backend autorice cada endpoint (que es donde debe estar la seguridad). ¿Es correcto como producto? **No**: el modelo de permisos existe en el backend pero el frontend lo ignora. Es una casa con cerraduras en cada puerta (backend), pero sin carteles que digan qué puertas te corresponden: el usuario se entera tocando el picaporte.

Además, la forma de `permissions` **no está definida**: `can()` intenta adivinar entre 5 formatos distintos. Eso indica que el contrato con el backend nunca se cerró.

### 7.3 Cómo debería quedar (propuesta, a validar con lo que vos querés)

Tres niveles, de menos a más granular, todos usando la misma fuente (`permissions` del perfil):

| Nivel | Dónde | Qué hace |
|---|---|---|
| **Ruta** | `loader` de cada ruta (o un `handle: { permiso: "bien:leer" }` leído por `protectedLoader`) | Si no tiene permiso → redirect a una página 403. Evita entrar por URL. |
| **Menú** | `SUBDOMAIN_GROUPS` en `Sidebar` con un campo `permiso` por link | Oculta lo que no puede usar. |
| **Acción** | Pages: `{can("empresa:crear") && <button>…}` | Oculta/deshabilita botones. |

Y del lado del contrato: que `/usuario/perfil` devuelva siempre `permissions: string[]` (lista plana de códigos, ya resueltos desde los roles del usuario). Con eso `can()` se reduce a `permissions.includes(p)` y desaparece el respaldo en `sessionStorage` (deja de ser necesario).

---

## 8. Consumo de la API: services y custom hooks

Esta es la parte más elaborada del proyecto y **está bien diseñada**. Son 4 niveles apilados:

```mermaid
flowchart LR
    P["EmpresasPage"] -->|"empresa.create(payload)"| H["useEmpresa"]
    H -->|"delegado"| UC["useCrud.create"]
    UC -->|"runRequest: loading, error, abort"| S["empresaService.create"]
    S -->|"heredado de"| F["createCrudService"]
    F -->|"api.post('/empresa/nuevo')"| A["apiClient.request"]
    A -->|"fetch + cookie"| B["Backend"]
```

### 8.1 Nivel 1 — `apiClient` (el "driver")

[apiClient.js](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/lib/apiClient.js). Responsabilidades:

- **Construir la URL**: `VITE_API_BASE_URL` (`/api`) + path. En dev, Vite redirige `/api/*` a `VITE_BACKEND_URL` (proxy), así el navegador cree que front y back son el mismo origen → **no hay CORS** y la cookie funciona sin configuración extra.
- **Siempre `credentials: "include"`** → manda la cookie.
- **JSON automático**: serializa el body y pone `Content-Type`.
- **Desenvuelve la respuesta** (`unwrapSuccess`): si el backend responde `{ status, message, payload: X }`, devuelve solo `X`. Solo pela el envoltorio si no hay otras claves "de datos" al lado (por eso `{ data: [...], pagination }` se conserva entero, bien).
- **Normaliza errores**: todo error HTTP se convierte en `ApiError { status, message, data }`. Sin conexión → `status 0`. Cancelación → se re-lanza el `AbortError` tal cual (no es un error real).

Es el **único lugar** que conoce `fetch`. Si mañana cambiás a axios o agregás un header, se toca solo acá.

### 8.2 Nivel 2 — `createCrudService` (el "repository genérico")

[createCrudService.js](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/services/createCrudService.js). Dado `"/empresa"` genera:

| Método | HTTP |
|---|---|
| `getAll(params)` | `GET /empresa?filtro=x` (con `serializeParams`) |
| `getById(id)` | `GET /empresa/:id` |
| `create(data)` | `POST /empresa/nuevo` (convención de tu backend) |
| `update(id, data)` | `PUT /empresa/:id` |
| `remove(id)` | `DELETE /empresa/:id` |
| `restaurar(id)` | `PUT /empresa/restaurar/:id` (solo si `paranoid: true`) |

Las **capacidades** (`canCreate`, `canUpdate`, `canDelete`, `paranoid`) hacen que el servicio **solo tenga los métodos que el backend soporta**. Ej: `rolPermisoService` no tiene `update` porque la relación N:N no se edita. Es un reflejo fiel del modelo Sequelize del backend (paranoid = soft delete).

### 8.3 Nivel 3 — Services de dominio

Ej. [empresaService.js](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/services/organizacion/empresaService.js): esparce el CRUD genérico y **agrega los endpoints propios** del recurso (`getActivas`, `getEstructura`, `getDependencias`, `crearDireccion`, `activar`, `desactivar`...). `Object.freeze` impide que alguien lo modifique en runtime.

- Sin estado, sin React → se pueden usar en un loader, en un hook o en un test.
- Todos aceptan `options` (para pasar el `signal` de cancelación).

### 8.4 Nivel 4 — `useCrud` (el motor de estado)

[useCrud.js](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/hooks/useCrud.js). Un **hook** es una función que "engancha" estado de React a un componente. Cada vez que una page llama `useEmpresa()`, obtiene **su propia instancia** de este estado:

| Estado | Significado |
|---|---|
| `data` | Lista actual (lo que muestra la tabla) |
| `pagination` | Metadatos si el backend los manda |
| `item` | Registro seleccionado (detalle) |
| `loading` | `true` mientras haya **al menos una** request en vuelo |
| `error` | Último `ApiError` (la page lo muestra con `extractErrorMessage`) |

Mecánica interna (`runRequest`, [L83-L119](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/hooks/useCrud.js#L83-L119)):
1. Crea un `AbortController` por request y lo registra.
2. `loading = true`, `error = null`.
3. Ejecuta la operación del service pasándole el `signal`.
4. Si falla (y no fue cancelación) → `error = e` y **re-lanza** (por eso las pages hacen `try { await ... } catch {}`: el error ya quedó en el estado).
5. Al terminar, desregistra y recalcula `loading`.
6. Al desmontar el componente, aborta todo lo pendiente.

Operaciones expuestas y su efecto en memoria (**actualización optimista post-respuesta**, sin re-pedir la lista):

| Operación | Efecto local |
|---|---|
| `fetchAll` / `fetchListWith` | Reemplaza `data` (normaliza arrays, `{data}`, `{items}`, `{rows}`) |
| `fetchOne` | Setea `item` |
| `create` / `appendCreatedWith` | Agrega el resultado al final de `data` |
| `update` / `mutateItemWith` / `activar` | Reemplaza el registro por id en `data` e `item` |
| `remove` | Lo quita de `data` |
| `restaurar` | Lo reemplaza o lo reincorpora |
| `execute` | Ejecuta cualquier cosa con loading/error/abort, **sin tocar `data`** (para endpoints especiales) |

Igual que el service, **solo expone lo que el service soporta** (`canCreate ? { create } : {}`).

`useResourceExtras` agrega estados secundarios (`estructura`, `dependencias`) y `activar/desactivar` si el service los tiene.

### 8.5 Nivel 5 — Hooks de dominio

Ej. [useEmpresa.js](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/hooks/organizacion/useEmpresa.js): compone `useCrud(empresaService, { fetchMethod: "getActivas" })` + extras + métodos propios. Es el **único contrato que ve la page**.

Patrón: *composición, no herencia*. Cada hook de dominio es delgado (1–2 KB) y todo el comportamiento pesado está en `useCrud`. Es correcto.

### 8.6 Hallazgos en el consumo de API

| # | Hallazgo | Impacto | Recomendación |
|---|---|---|---|
| H1 | **`loading` y `error` son compartidos** por todas las operaciones de una instancia. Si estás editando y a la vez se carga la lista, un único spinner/error para todo. Un error de "eliminar" queda visible hasta la próxima operación. | Medio | Aceptable hoy. Si molesta: estados por operación o limpiar error al cambiar de acción. |
| H2 | **Sin cache entre pantallas**: cada page que necesita empresas (Edificios, Direcciones, Categorías...) hace su propio `GET`. `UsuariosPage` dispara 4 requests al montar, `BienDetallePage` varias más. | Medio (performance/carga del backend) | Si crece, evaluar TanStack Query (cache, deduplicación, invalidación). Tradeoff: una dependencia y un concepto más que aprender. |
| H3 | `create` agrega al final de `data` **ignorando filtros y paginación** (ej. en "Solo activas" se agrega aunque no corresponda; si hay paginación, la página queda con un elemento extra). | Bajo | Re-fetch tras crear cuando hay filtros/paginación. |
| H4 | `autoFetch` siempre llama con `{}` (sin filtros iniciales). | Bajo | Agregar `initialParams` si se necesita. |
| H5 | `normalizeList` y `unwrapSuccess` aceptan múltiples formatos. | Medio (deuda) | Igual que A5: fijar contrato en el backend. |

---

## 9. Capas de soporte

### 9.1 `domain/`
[patrimonioConstants.js](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/domain/patrimonioConstants.js) y [patrimonioValidators.js](file:///c:/Users/lmaselli/Documents/proyectosWeb/2027/patrimonio-org-fe/Inventario-MT/src/domain/patrimonioValidators.js): enums (`ESTADOS_BIEN`, `TRANSICIONES_ESTADO_BIEN`...) y validaciones puras (`esCuitValido`, `esTransicionEstadoBienValida`, `validarConfirmacionRemito`...).

- **Por qué existe**: dar feedback inmediato al usuario sin ir al servidor.
- **Riesgo**: es una **copia** de reglas del backend. Si cambian allá y no acá, el front puede bloquear algo válido o permitir algo que el backend rechaza. El backend sigue siendo la fuente de verdad.

### 9.2 `layouts/`
- `RootLayout`: esqueleto (sidebar fijo, navbar, `<Outlet />` donde se inyecta la página hija, footer). Muestra spinner durante navegaciones y el aviso de backend caído.
- `ProtectedLayout`: hoy solo `<Outlet />`. Existe para que el `protectedLoader` cuelgue de él. Es el lugar natural para un futuro chequeo de permisos o estructura exclusiva de la zona privada.

### 9.3 `components/`
- `base/` (`DataTable`, `PageHeader`, `SectionCard`, `TabBar`, `JsonPreview`): **presentacionales**, reciben props y no hacen requests. Correcto (patrón container/presentational: la page es el container).
- `Navbar`, `Sidebar`: navegación. El menú está **hardcodeado** en `SUBDOMAIN_GROUPS`.
- `RouteErrorBoundary`: atrapa errores de loaders/actions/render y muestra un mensaje neutro (no filtra detalles internos: bien).

### 9.4 `pages/`
Son los **containers**: combinan varios hooks, manejan el estado del formulario con `useState`, validan con `domain/` y renderizan componentes base. Algunas son grandes (`BienDetallePage` ~35 KB, `UsuariosPage` ~17 KB) porque concentran varios sub-formularios. Candidatas a dividir en componentes por sección.

---

## 10. Resumen de evaluación

| Área | Estado | Comentario |
|---|---|---|
| Separación de capas | ✅ Bien | Dependencias en una sola dirección, sin `fetch` en pages. |
| Cliente HTTP | ✅ Bien | Centralizado, errores tipados, cancelación. |
| Services / factory CRUD | ✅ Bien | Refleja capacidades reales del backend. |
| Custom hooks | ✅ Bien, con matices | Ver H1–H3. |
| Autenticación (modelo) | ✅ Bien | Cookie httpOnly, sin token en JS, anti open-redirect. |
| Autenticación (expiración) | ⚠️ Incompleto | Sin manejo global de 401 (A1). Doble camino de login (A3). |
| **Permisos en UI** | ❌ **No implementado** | `can()` existe pero no se usa; sin guardas de ruta ni menú por permiso (§7). |
| Contrato con backend | ⚠️ Difuso | Demasiada tolerancia a formatos (A5, H5, forma de `permissions`). |
| Cache de datos | ⚠️ Inexistente | Aceptable hoy; vigilar al crecer (H2). |
| Organización de carpetas | ➖ Válida | Por capa técnica. Alternativa: por feature (`features/inventario/{services,hooks,pages}`) — más "screaming", pero implica mover todo; no urgente. |

---

## 11. Glosario rápido (React para backend)

| Término | Qué es |
|---|---|
| **Componente** | Función que devuelve la UI (JSX) a partir de props y estado. |
| **Render** | Ejecución de esa función. Ocurre cada vez que cambia su estado o props. |
| **Estado (`useState`)** | Variable que, al cambiar, provoca un re-render. |
| **Efecto (`useEffect`)** | Código que corre **después** de pintar (ej. pedir datos). Su función de retorno corre al desmontar (limpieza). |
| **Hook** | Función `useXxx` que encapsula estado/efectos reutilizables. |
| **Montar / desmontar** | Aparecer / desaparecer de la pantalla. |
| **Loader** | Función del router que corre **antes** de mostrar una ruta (como un middleware que además devuelve datos). |
| **Action** | Función del router que procesa un `<Form method="post">` (como un handler POST). |
| **Outlet** | Hueco donde el layout padre inyecta la ruta hija. |
| **Lazy route** | El JS de la página se descarga recién al visitarla. |
| **AbortController** | Mecanismo para cancelar un `fetch` en curso. |
