// Vista de perfil de usuario: muestra datos de cuenta, empleado, permisos y permite editar campos básicos.
import { useState } from "react";
import { useRevalidator, useRouteLoaderData } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { usuarioService } from "@/services/usuarioService";

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("es-AR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function Field({ label, value }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wider text-on-surface-variant">
        {label}
      </dt>
      <dd className="mt-1 text-sm text-on-surface">{value || "—"}</dd>
    </div>
  );
}

export function Component() {
  const protectedSession = useRouteLoaderData("protected");
  const rootSession = useRouteLoaderData("root");
  const session = protectedSession ?? rootSession;
  const user = session?.user ?? {};
  const empleado = user?.empleado ?? {};
  const { can } = useAuth();
  const revalidator = useRevalidator();

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [form, setForm] = useState({
    apodo: user?.apodo ?? "",
    email: user?.email ?? "",
    observaciones: user?.observaciones ?? "",
  });

  function startEditing() {
    setForm({
      apodo: user?.apodo ?? "",
      email: user?.email ?? "",
      observaciones: user?.observaciones ?? "",
    });
    setEditing(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!user?.id) return;

    setSaving(true);
    setFeedback(null);
    try {
      await usuarioService.update(user.id, {
        apodo: form.apodo.trim(),
        email: form.email.trim(),
        observaciones: form.observaciones.trim(),
      });
      setEditing(false);
      revalidator.revalidate();
      setFeedback({ type: "success", text: "Perfil actualizado correctamente." });
    } catch (error) {
      setFeedback({
        type: "error",
        text: error?.message ?? "No se pudo actualizar el perfil.",
      });
    } finally {
      setSaving(false);
    }
  }

  const fullName =
    [empleado?.nombre ?? user?.nombre, empleado?.apellido ?? user?.apellido]
      .filter(Boolean)
      .join(" ") || user?.username || "Usuario";

  const roles = Array.isArray(user?.roles)
    ? user.roles
    : user?.rol
      ? [user.rol]
      : [];

  const permisos = Array.isArray(user?.permisos)
    ? user.permisos
    : (session?.permissions ?? []).map((accion) => ({ accion }));

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Sesión protegida
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-on-surface">
            {fullName}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {roles.map((rol) => (
              <span
                key={rol}
                className="rounded bg-primary-container px-2.5 py-0.5 text-xs font-semibold text-primary"
              >
                {rol}
              </span>
            ))}
            <span
              className={`rounded px-2.5 py-0.5 text-xs font-medium ${
                user?.activo
                  ? "bg-surface-container text-on-surface"
                  : "bg-surface-container text-on-surface-variant"
              }`}
            >
              {user?.activo ? "Activo" : "Inactivo"}
            </span>
            {user?.emailVerificado && (
              <span className="rounded bg-surface-container px-2.5 py-0.5 text-xs font-medium text-on-surface-variant">
                Email verificado
              </span>
            )}
          </div>
        </div>

        {can("editar") && !editing && (
          <button
            type="button"
            onClick={startEditing}
            className="rounded border border-outline bg-surface px-4 py-2 text-xs font-medium text-on-surface transition-colors hover:bg-surface-container"
          >
            <span aria-hidden="true" className="bi bi-pencil mr-1.5" />
            Editar perfil
          </button>
        )}
      </div>

      <section className="rounded border border-outline bg-surface p-5">
        <h2 className="text-lg font-semibold text-on-surface">
          Datos de la cuenta
        </h2>

        {feedback && (
          <p
            role="status"
            className={`mt-3 rounded border px-3 py-2 text-xs font-medium ${
              feedback.type === "error"
                ? "border-error bg-error-container text-on-error-container"
                : "border-outline bg-surface-container text-on-surface"
            }`}
          >
            {feedback.text}
          </p>
        )}

        {editing ? (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="perfil-apodo"
                  className="block text-xs font-medium text-on-surface-variant"
                >
                  Apodo
                </label>
                <input
                  id="perfil-apodo"
                  type="text"
                  value={form.apodo}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, apodo: e.target.value }))
                  }
                  className="mt-1 w-full rounded border border-outline bg-surface px-3 py-2 text-sm text-on-surface"
                />
              </div>
              <div>
                <label
                  htmlFor="perfil-email"
                  className="block text-xs font-medium text-on-surface-variant"
                >
                  Email
                </label>
                <input
                  id="perfil-email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, email: e.target.value }))
                  }
                  className="mt-1 w-full rounded border border-outline bg-surface px-3 py-2 text-sm text-on-surface"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="perfil-observaciones"
                className="block text-xs font-medium text-on-surface-variant"
              >
                Observaciones
              </label>
              <textarea
                id="perfil-observaciones"
                rows={3}
                value={form.observaciones}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, observaciones: e.target.value }))
                }
                className="mt-1 w-full rounded border border-outline bg-surface px-3 py-2 text-sm text-on-surface"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded bg-primary px-4 py-2 text-xs font-medium text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {saving ? "Guardando..." : "Guardar cambios"}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditing(false)}
                className="rounded border border-outline bg-surface px-4 py-2 text-xs font-medium text-on-surface hover:bg-surface-container"
              >
                Cancelar
              </button>
            </div>
          </form>
        ) : (
          <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Field label="Usuario" value={user?.username} />
            <Field label="Apodo" value={user?.apodo} />
            <Field label="Email" value={user?.email} />
            <Field label="Último ingreso" value={formatDate(user?.ultimoIngreso)} />
            <Field label="Observaciones" value={user?.observaciones} />
          </dl>
        )}
      </section>

      <section className="rounded border border-outline bg-surface p-5">
        <h2 className="text-lg font-semibold text-on-surface">
          Datos del empleado
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Nombre" value={empleado?.nombre ?? user?.nombre} />
          <Field label="Apellido" value={empleado?.apellido ?? user?.apellido} />
          <Field label="DNI" value={empleado?.dni ?? user?.dni} />
          <Field label="Legajo" value={empleado?.legajo} />
          <Field label="Cargo" value={empleado?.cargo} />
          <Field label="Teléfono" value={empleado?.telefono} />
          <Field label="Email laboral" value={empleado?.email} />
        </dl>
      </section>

      <section className="rounded border border-outline bg-surface p-5">
        <h2 className="text-lg font-semibold text-on-surface">
          Permisos asignados
        </h2>
        {permisos.length === 0 ? (
          <p className="mt-3 text-sm text-on-surface-variant">
            No tenés permisos asignados.
          </p>
        ) : (
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {permisos.map((permiso) => (
              <li
                key={permiso.id ?? permiso.accion}
                className="flex items-start gap-2.5 rounded border border-outline-variant bg-surface-container p-3"
              >
                <span className="rounded bg-primary-container px-2 py-0.5 text-xs font-semibold text-primary">
                  {permiso.accion}
                </span>
                {permiso.descripcion && (
                  <span className="text-xs text-on-surface-variant">
                    {permiso.descripcion}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-xs text-on-surface-variant">
          Estos permisos controlan lo que se muestra en la interfaz; cada operación
          es validada también por el backend.
        </p>
      </section>
    </section>
  );
}
