// Vista protegida de demostración: enseña el perfil del servidor y los permisos para la UI.
import { redirect, useLoaderData } from "react-router";
import { authService } from "@/services/authService";

// Convierte objetos de perfil en texto legible sin requerir un esquema backend fijo.
function formatValue(value) {
  if (value === null || value === undefined) return "Sin datos";
  if (typeof value === "string" || typeof value === "number")
    return String(value);
  return JSON.stringify(value, null, 2);
}

// Consulta la cookie en el servidor y conserva el destino original al exigir autenticación.
export async function loader({ request }) {
  const session = await authService.getSession();
  if (!session) {
    const url = new URL(request.url);
    const returnTo = `${url.pathname}${url.search}`;
    throw redirect(`/login?redirectTo=${encodeURIComponent(returnTo)}`);
  }
  return session;
}

// Presenta la respuesta verificada que entregó el loader de la ruta protegida.
export function Component() {
  const session = useLoaderData();

  console.log(session);

  return (
    <section className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-primary">
          Sesión protegida
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-on-surface">Tu perfil</h1>
      </div>
      <section className="space-y-3 rounded border border-outline bg-surface p-5">
        <h2 className="text-xl font-semibold text-on-surface">Datos del usuario</h2>
        <pre className="overflow-auto rounded border border-outline bg-surface-container p-4 text-xs tabular-nums text-on-surface">
          {formatValue(session.user)}
        </pre>
      </section>
      <section className="space-y-3 rounded border border-outline bg-surface p-5">
        <h2 className="text-xl font-semibold text-on-surface">Permisos de interfaz</h2>
        <pre className="overflow-auto rounded border border-outline bg-surface-container p-4 text-xs tabular-nums text-on-surface">
          {formatValue(session.permissions)}
        </pre>
        <p className="mt-3 text-sm text-on-surface-variant">
          Estos permisos solo controlan lo que se muestra; cada operación debe
          ser autorizada también por el backend.
        </p>
      </section>
    </section>
  );
}
