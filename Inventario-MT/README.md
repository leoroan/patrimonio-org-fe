# Inventario MT

Base SPA en JavaScript con React, Vite, Tailwind CSS 4 y React Router v7 en modo data. Incluye páginas públicas, login y un perfil protegido conectado a una API Node.

## Desarrollo

```bash
npm install
npm run dev
```

Copiá `.env.example` a `.env` y ajustá las direcciones para tu entorno. En desarrollo, Vite reenvía `/api` al backend configurado en `VITE_BACKEND_URL`; el cliente usa `VITE_API_BASE_URL` (por defecto `/api`). `VITE_APP_NAME` define el nombre de la navegación y el título.

Comprobaciones disponibles:

```bash
npm run build
npm run lint
```

## Autenticación

El formulario envía `POST /api/session/login` con `username` y `password`. El cliente acepta envoltorios comunes de respuestas exitosas y descarta el token del body: la autenticación depende de la cookie httpOnly que administra el navegador. Todas las peticiones incluyen credenciales.

La sesión se reconstruye con `GET /api/usuario/perfil`. Si el perfil incluye `permissions`, se usan esos valores; si no, se recuperan de `sessionStorage` bajo una clave propia. Ese respaldo existe solo para la interfaz: **el backend debe autorizar cada operación**. Logout intenta `POST /api/session/logout`; el endpoint debe invalidar la cookie con `clearCookie` para cerrar realmente la sesión.

En producción, si front y API tienen orígenes distintos, configurá CORS con `credentials: true` y el origin explícito del frontend (no `*`). Configurá la cookie con `secure: true` bajo HTTPS, `sameSite: "lax"` cuando ambos servicios sean same-site, o `sameSite: "none"` junto con `secure: true` cuando sean cross-site. Definí también un `maxAge` acorde a la política de sesión. El backend debe limpiar con los mismos atributos/path de la cookie al cerrar sesión.

## Estructura

- `src/lib`: configuración de entorno y cliente HTTP.
- `src/services`: autenticación, perfil y fábrica CRUD.
- `src/hooks`: estado CRUD, usuario y sesión para componentes.
- `src/layouts` y `src/components`: estructura y piezas compartidas.
- `src/pages` y `src/router.jsx`: páginas diferidas y loaders/actions de React Router.

## Agregar un recurso

1. Creá un servicio con `createCrudService("/recurso")` y agregá operaciones específicas si hacen falta.
2. Componé `useCrud(servicio)` desde un hook específico cuando el recurso necesite lógica adicional.
3. Consumí el hook desde una página y agregá su ruta diferida en `src/router.jsx`.
