// Vista protegida de demostración: enseña el perfil del servidor y los permisos para la UI.
import { useRouteLoaderData } from "react-router";

// Convierte objetos de perfil en texto legible sin requerir un esquema backend fijo.
function formatValue(value) {
  if (value === null || value === undefined) return "Sin datos";
  if (typeof value === "string" || typeof value === "number") {
    return String(value);
  }
  return JSON.stringify(value, null, 2);
}

// Presenta la respuesta verificada que entregó el loader de la sección protegida.
export function Component() {
  const protectedSession = useRouteLoaderData("protected");
  const rootSession = useRouteLoaderData("root");
  const session = protectedSession ?? rootSession;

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
          {formatValue(session?.user)}
        </pre>
      </section>
      <section className="space-y-3 rounded border border-outline bg-surface p-5">
        <h2 className="text-xl font-semibold text-on-surface">Permisos de interfaz</h2>
        <pre className="overflow-auto rounded border border-outline bg-surface-container p-4 text-xs tabular-nums text-on-surface">
          {formatValue(session?.permissions)}
        </pre>
        <p className="mt-3 text-sm text-on-surface-variant">
          Estos permisos solo controlan lo que se muestra; cada operación debe
          ser autorizada también por el backend.
        </p>
      </section>
    </section>
  );
}
