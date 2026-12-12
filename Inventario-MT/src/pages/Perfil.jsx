// Vista de perfil de usuario: muestra datos de cuenta, empleado, permisos y permite editar campos básicos.
import { useMemo, useState } from "react";
import { useRevalidator, useRouteLoaderData } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryClient";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { usuarioService } from "@/services/usuarioService";
import Pagination from "@/components/base/Pagination";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import { confirmAction, showError, showSuccess } from "@/utils/alerts";

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("es-AR", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function getInitials(name) {
  return String(name || "U")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "U";
}

function Field({ icon, label, value }) {
  return (
    <div className="rounded border border-outline-variant/60 bg-surface-container/40 px-3.5 py-2.5">
      <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-on-surface-variant">
        {icon && <i className={`bi ${icon} text-primary`} aria-hidden="true" />}
        <span>{label}</span>
      </dt>
      <dd className="mt-1 text-sm font-medium text-on-surface">{value || "—"}</dd>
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
  const queryClient = useQueryClient();

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [permSearch, setPermSearch] = useState("");
  const [permPage, setPermPage] = useState(1);
  const [permLimit, setPermLimit] = useState(12);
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

    const confirmed = await confirmAction({
      title: "¿Guardar cambios del perfil?",
      text: "Se actualizarán los datos de tu cuenta.",
      confirmText: "Sí, guardar",
      cancelText: "Cancelar",
      icon: "question",
    });
    if (!confirmed) return;

    setSaving(true);
    setFeedback(null);
    try {
      await usuarioService.update(user.id, {
        apodo: form.apodo.trim(),
        email: form.email.trim(),
        observaciones: form.observaciones.trim(),
      });
      setEditing(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.perfil() }),
        queryClient.invalidateQueries({ queryKey: queryKeys.all("usuario") }),
      ]);
      revalidator.revalidate();
      setFeedback({ type: "success", text: "Perfil actualizado correctamente." });
      await showSuccess("Perfil actualizado correctamente.");
    } catch (error) {
      const message = error?.message ?? "No se pudo actualizar el perfil.";
      setFeedback({
        type: "error",
        text: message,
      });
      await showError("No se pudo actualizar el perfil", message);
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

  const userPermisos = user?.permisos;
  const sessionPermissions = session?.permissions;

  const permisos = useMemo(
    () =>
      Array.isArray(userPermisos)
        ? userPermisos
        : (sessionPermissions ?? []).map((accion) => ({ accion })),
    [userPermisos, sessionPermissions],
  );

  const filteredPermisos = useMemo(() => {
    const q = permSearch.trim().toLowerCase();
    if (!q) return permisos;
    return permisos.filter(
      (p) =>
        String(p.accion || "").toLowerCase().includes(q) ||
        String(p.descripcion || "").toLowerCase().includes(q),
    );
  }, [permisos, permSearch]);

  const permTotal = filteredPermisos.length;
  const permPages = Math.max(1, Math.ceil(permTotal / permLimit));
  const safePermPage = Math.min(permPage, permPages);

  const paginatedPermisos = useMemo(() => {
    const start = (safePermPage - 1) * permLimit;
    return filteredPermisos.slice(start, start + permLimit);
  }, [filteredPermisos, safePermPage, permLimit]);

  const permPagination = useMemo(
    () => ({
      total: permTotal,
      pages: permPages,
      current: safePermPage,
      limit: permLimit,
    }),
    [permTotal, permPages, safePermPage, permLimit],
  );

  return (
    <section className="space-y-6">
      <header className="rounded border border-outline bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div
              aria-hidden="true"
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded bg-primary-container text-lg font-semibold text-primary"
            >
              {getInitials(fullName)}
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                <i className="bi bi-shield-lock" aria-hidden="true" />
                <span>Sesión protegida</span>
              </p>
              <h1 className="mt-1 text-2xl font-semibold text-on-surface sm:text-3xl">
                {fullName}
              </h1>
              {user?.username && (
                <p className="mt-0.5 flex items-center gap-1 text-xs text-on-surface-variant">
                  <i className="bi bi-at" aria-hidden="true" />
                  <span>{user.username}</span>
                </p>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {roles.map((rol) => (
                  <span
                    key={rol}
                    className="inline-flex items-center gap-1.5 rounded bg-primary-container px-2.5 py-0.5 text-xs font-semibold text-primary"
                  >
                    <i className="bi bi-person-badge" aria-hidden="true" />
                    {rol}
                  </span>
                ))}
                <span
                  className={`inline-flex items-center gap-1.5 rounded px-2.5 py-0.5 text-xs font-medium ${
                    user?.activo
                      ? "bg-surface-container text-on-surface"
                      : "bg-error-container text-on-error-container"
                  }`}
                >
                  <i
                    className={`bi ${
                      user?.activo ? "bi-check-circle-fill text-primary" : "bi-x-circle"
                    }`}
                    aria-hidden="true"
                  />
                  {user?.activo ? "Activo" : "Inactivo"}
                </span>
                {user?.emailVerificado && (
                  <span className="inline-flex items-center gap-1.5 rounded bg-surface-container px-2.5 py-0.5 text-xs font-medium text-on-surface-variant">
                    <i className="bi bi-patch-check-fill text-primary" aria-hidden="true" />
                    Email verificado
                  </span>
                )}
              </div>
            </div>
          </div>

          {can(permiso(ACCIONES.EDITAR, RECURSOS.USUARIO)) && !editing && (
            <button
              type="button"
              onClick={startEditing}
              className="inline-flex items-center gap-1.5 rounded border border-outline bg-surface px-4 py-2 text-xs font-medium text-on-surface transition-colors hover:bg-surface-container"
            >
              <i aria-hidden="true" className="bi bi-pencil" />
              <span>Editar perfil</span>
            </button>
          )}
        </div>
      </header>

      <section className="rounded border border-outline bg-surface p-5">
        <div className="flex items-center gap-2">
          <i className="bi bi-person-vcard text-lg text-primary" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-on-surface">
            Datos de la cuenta
          </h2>
        </div>

        {feedback && (
          <p
            role="status"
            className={`mt-3 flex items-center gap-2 rounded border px-3 py-2 text-xs font-medium ${
              feedback.type === "error"
                ? "border-error bg-error-container text-on-error-container"
                : "border-outline bg-surface-container text-on-surface"
            }`}
          >
            <i
              className={`bi ${
                feedback.type === "error"
                  ? "bi-exclamation-triangle"
                  : "bi-check-circle text-primary"
              }`}
              aria-hidden="true"
            />
            <span>{feedback.text}</span>
          </p>
        )}

        {editing ? (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="perfil-apodo"
                  className="flex items-center gap-1.5 text-xs font-medium text-on-surface-variant"
                >
                  <i className="bi bi-tag text-primary" aria-hidden="true" />
                  <span>Apodo</span>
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
                  className="flex items-center gap-1.5 text-xs font-medium text-on-surface-variant"
                >
                  <i className="bi bi-envelope text-primary" aria-hidden="true" />
                  <span>Email</span>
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
                className="flex items-center gap-1.5 text-xs font-medium text-on-surface-variant"
              >
                <i className="bi bi-chat-left-text text-primary" aria-hidden="true" />
                <span>Observaciones</span>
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
                className="inline-flex items-center gap-1.5 rounded bg-primary px-4 py-2 text-xs font-medium text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {saving ? (
                  <ButtonSpinner />
                ) : (
                  <i className="bi bi-check2" aria-hidden="true" />
                )}
                <span>{saving ? "Guardando..." : "Guardar cambios"}</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditing(false)}
                className="inline-flex items-center gap-1.5 rounded border border-outline bg-surface px-4 py-2 text-xs font-medium text-on-surface hover:bg-surface-container"
              >
                <i className="bi bi-x-lg" aria-hidden="true" />
                <span>Cancelar</span>
              </button>
            </div>
          </form>
        ) : (
          <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Field icon="bi-at" label="Usuario" value={user?.username} />
            <Field icon="bi-tag" label="Apodo" value={user?.apodo} />
            <Field icon="bi-envelope" label="Email" value={user?.email} />
            <Field
              icon="bi-clock-history"
              label="Último ingreso"
              value={formatDate(user?.ultimoIngreso)}
            />
            <Field
              icon="bi-chat-left-text"
              label="Observaciones"
              value={user?.observaciones}
            />
          </dl>
        )}
      </section>

      <section className="rounded border border-outline bg-surface p-5">
        <div className="flex items-center gap-2">
          <i className="bi bi-briefcase text-lg text-primary" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-on-surface">
            Datos del empleado
          </h2>
        </div>
        <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field
            icon="bi-person"
            label="Nombre"
            value={empleado?.nombre ?? user?.nombre}
          />
          <Field
            icon="bi-person"
            label="Apellido"
            value={empleado?.apellido ?? user?.apellido}
          />
          <Field
            icon="bi-credit-card-2-front"
            label="DNI"
            value={empleado?.dni ?? user?.dni}
          />
          <Field icon="bi-hash" label="Legajo" value={empleado?.legajo} />
          <Field icon="bi-award" label="Cargo" value={empleado?.cargo} />
          <Field icon="bi-telephone" label="Teléfono" value={empleado?.telefono} />
          <Field
            icon="bi-envelope-at"
            label="Email laboral"
            value={empleado?.email}
          />
        </dl>
      </section>

      <section className="rounded border border-outline bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <i className="bi bi-key text-lg text-primary" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-on-surface">
              Permisos asignados
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {permisos.length > 0 && (
              <input
                type="text"
                placeholder="Buscar permiso..."
                value={permSearch}
                onChange={(e) => {
                  setPermSearch(e.target.value);
                  setPermPage(1);
                }}
                className="h-8 w-48 rounded border border-outline bg-surface px-2.5 text-xs text-on-surface"
              />
            )}
            <span className="rounded bg-surface-container px-2.5 py-0.5 text-xs font-medium text-on-surface-variant tabular-nums">
              {permisos.length} {permisos.length === 1 ? "permiso" : "permisos"}
            </span>
          </div>
        </div>
        {permisos.length === 0 ? (
          <p className="mt-3 text-sm text-on-surface-variant">
            No tenés permisos asignados.
          </p>
        ) : paginatedPermisos.length === 0 ? (
          <p className="mt-3 text-sm text-on-surface-variant">
            No se encontraron permisos que coincidan con &quot;{permSearch}&quot;.
          </p>
        ) : (
          <>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {paginatedPermisos.map((p) => (
                <li
                  key={p.id ?? p.accion}
                  className="flex items-start gap-2.5 rounded border border-outline-variant bg-surface-container p-3"
                >
                  <span className="inline-flex shrink-0 items-center gap-1 rounded bg-primary-container px-2 py-0.5 text-xs font-semibold text-primary">
                    <i className="bi bi-shield-check" aria-hidden="true" />
                    {p.accion}
                  </span>
                  {p.descripcion && (
                    <span className="text-xs text-on-surface-variant">
                      {p.descripcion}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <Pagination
              pagination={permPagination}
              onPageChange={setPermPage}
              onLimitChange={(nextLimit) => {
                setPermLimit(nextLimit);
                setPermPage(1);
              }}
              limitOptions={[12, 24, 50, 100]}
            />
          </>
        )}
        <p className="mt-3 flex items-center gap-1.5 text-xs text-on-surface-variant">
          <i className="bi bi-info-circle text-primary" aria-hidden="true" />
          <span>
            Estos permisos controlan lo que se muestra en la interfaz; cada
            operación es validada también por el backend.
          </span>
        </p>
      </section>
    </section>
  );
}
