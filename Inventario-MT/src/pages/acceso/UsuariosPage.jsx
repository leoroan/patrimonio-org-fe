// Administración de usuarios: vínculo 1:1 con empleado, habilitación, credenciales, registro de sesión y roles N:N.
import { useMemo, useState } from "react";
import { Link } from "react-router";
import {
  useEmpleado,
  useRol,
  useSession,
  useUsuario,
  useUsuarioRol,
} from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  extractErrorMessage,
  formatEstadoActivo,
  getEntityId,
} from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import {
  confirmAction,
  confirmDelete,
  confirmRestore,
  showError,
  showSuccess,
} from "@/utils/alerts";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
import Pagination from "@/components/base/Pagination";
import SearchableSelect from "@/components/base/SearchableSelect";

const INITIAL_USER_FORM = {
  username: "",
  email: "",
  password: "",
  empleadoId: "",
};

export function Component() {
  const { can } = useAuth();
  const usuarios = useUsuario({
    autoFetch: true,
    initialParams: { page: 1, limit: 10 },
  });
  const empleados = useEmpleado({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const roles = useRol({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const usuarioRoles = useUsuarioRol({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const sesion = useSession();

  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_USER_FORM);
  const [selectedUser, setSelectedUser] = useState(null);
  const [rolAsignarId, setRolAsignarId] = useState("");
  const [emailFlujo, setEmailFlujo] = useState("");
  const [cambioPass, setCambioPass] = useState({
    passwordActual: "",
    passwordNueva: "",
  });
  const [registroForm, setRegistroForm] = useState({
    username: "",
    email: "",
    password: "",
  });
  const [mensajeOperacion, setMensajeOperacion] = useState("");

  const empleadoMap = useMemo(() => {
    const map = new Map();
    for (const emp of empleados.data) {
      map.set(String(getEntityId(emp)), emp);
    }
    return map;
  }, [empleados.data]);

  const empleadosOptions = useMemo(
    () =>
      empleados.data.map((emp) => {
        const eId = getEntityId(emp);
        return {
          value: String(eId),
          label: `${emp.apellido}, ${emp.nombre}`,
          sublabel: `#${eId}`,
        };
      }),
    [empleados.data],
  );

  const rolesOptions = useMemo(
    () =>
      roles.data.map((rol) => {
        const rId = getEntityId(rol);
        return {
          value: String(rId),
          label: rol.nombre || `Rol #${rId}`,
          sublabel: `#${rId}`,
        };
      }),
    [roles.data],
  );

  function handleEditar(row) {
    setEditId(getEntityId(row));
    setForm({
      username: row.username ?? "",
      email: row.email ?? "",
      password: "",
      empleadoId: String(row.empleadoId ?? ""),
    });
  }

  async function handleSubmitUsuario(event) {
    event.preventDefault();
    const payload = {
      username: form.username.trim(),
      email: form.email.trim(),
      ...(form.password ? { password: form.password } : {}),
      ...(form.empleadoId
        ? { empleadoId: Number(form.empleadoId) || form.empleadoId }
        : {}),
    };
    try {
      if (editId) await usuarios.update(editId, payload);
      else await usuarios.create(payload);
      setEditId(null);
      setForm(INITIAL_USER_FORM);
    } catch {
      // Error gestionado por el hook.
    }
  }

  const selUserId = getEntityId(selectedUser);
  const rolesDeUsuario = usuarioRoles.data.filter(
    (ur) => String(ur.usuarioId) === String(selUserId),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Acceso y auditoría"
        title="Usuarios, credenciales y asignación de roles"
        description="Cuentas de acceso vinculadas 1:1 a empleados, operaciones de seguridad de cuenta y asignación N:N de roles (UsuarioRol sin edición intermedia)."
        backTo="/panel"
        backLabel="Panel de dominio"
      />

      <ErrorMessage
        message={extractErrorMessage(
          usuarios.error || usuarioRoles.error || sesion.error,
        )}
      />
      {mensajeOperacion && (
        <p
          role="status"
          className="rounded border border-outline bg-surface-container-low p-3 text-xs"
        >
          {mensajeOperacion}
        </p>
      )}
      {usuarios.loading && <LoadingSpinner label="Procesando usuarios..." />}

      {(editId
        ? can(permiso(ACCIONES.EDITAR, RECURSOS.USUARIO))
        : can(permiso(ACCIONES.CREAR, RECURSOS.USUARIO))) && (
        <SectionCard
          title={editId ? `Editar usuario #${editId}` : "Alta de usuario"}
          subtitle="Relación 1:1 obligatoria con un Empleado registrado"
          focusKey={editId}
        >
          <form
            onSubmit={handleSubmitUsuario}
            className="grid gap-3 md:grid-cols-4"
          >
            <input
              placeholder="Nombre de usuario *"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            />
            <input
              type="email"
              placeholder="Correo electrónico *"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            />
            <input
              type="password"
              placeholder={
                editId ? "Nueva contraseña (opcional)" : "Contraseña inicial"
              }
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <SearchableSelect
              value={form.empleadoId}
              onChange={(val) => setForm({ ...form, empleadoId: val })}
              options={empleadosOptions}
              placeholder="Empleado vinculado (1:1) *"
              emptyMessage="Sin empleados coincidentes"
              required
            />
            <div className="flex gap-2 md:col-span-4">
              <button
                type="submit"
                className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
              >
                {editId ? "Guardar usuario" : "Crear usuario"}
              </button>
              {editId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditId(null);
                    setForm(INITIAL_USER_FORM);
                  }}
                  className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>
        </SectionCard>
      )}

      <SectionCard title="Listado de usuarios">
        <DataTable
          columns={[
            {
              key: "username",
              label: "Usuario",
              render: (r) => r.username || "—",
            },
            { key: "email", label: "Correo", render: (r) => r.email || "—" },
            {
              key: "empleado",
              label: "Empleado",
              render: (r) => {
                const empId = r.empleadoId ?? getEntityId(r.empleado);
                if (!empId && !r.empleado) return "—";
                const emp = r.empleado || empleadoMap.get(String(empId));
                const label = emp
                  ? [emp.apellido, emp.nombre].filter(Boolean).join(", ") ||
                    `Empleado #${empId}`
                  : `Empleado #${empId}`;
                return empId ? (
                  <Link
                    to={`/organizacion/empleados/${empId}`}
                    className="text-primary underline"
                  >
                    {label}
                  </Link>
                ) : (
                  label
                );
              },
            },
            { key: "estado", label: "Estado", render: formatEstadoActivo },
          ]}
          rows={usuarios.data}
          renderActions={(r) => {
            const uId = getEntityId(r);
            return (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedUser(r)}
                  className="rounded border border-primary px-2 py-1 text-xs text-primary"
                >
                  Roles (
                  {
                    usuarioRoles.data.filter(
                      (x) => String(x.usuarioId) === String(uId),
                    ).length
                  }
                  )
                </button>
                {can(permiso(ACCIONES.EDITAR, RECURSOS.USUARIO)) && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleEditar(r)}
                      className="rounded border border-outline px-2 py-1 text-xs"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => usuarios.deshabilitar(uId).catch(() => {})}
                      className="rounded border border-outline px-2 py-1 text-xs"
                    >
                      Deshabilitar
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirmAction({
                          title: "¿Rehabilitar usuario?",
                          text: "Se rehabilitará el acceso del usuario.",
                          confirmText: "Sí, rehabilitar",
                        });
                        if (!ok) return;
                        try {
                          await usuarios.rehabilitar(uId);
                          showSuccess("Usuario rehabilitado");
                        } catch (err) {
                          showError(
                            "Error al rehabilitar",
                            extractErrorMessage(err),
                          );
                        }
                      }}
                      className="rounded border border-outline px-2 py-1 text-xs"
                    >
                      Rehabilitar
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirmRestore("este usuario");
                        if (!ok) return;
                        try {
                          await usuarios.restaurar(uId);
                          showSuccess("Usuario restaurado");
                        } catch (err) {
                          showError(
                            "Error al restaurar",
                            extractErrorMessage(err),
                          );
                        }
                      }}
                      className="rounded border border-outline px-2 py-1 text-xs"
                    >
                      Restaurar
                    </button>
                  </>
                )}
                {can(permiso(ACCIONES.BORRAR, RECURSOS.USUARIO)) && (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmDelete("este usuario");
                      if (!ok) return;
                      try {
                        await usuarios.remove(uId);
                        showSuccess("Usuario eliminado");
                      } catch (err) {
                        showError(
                          "Error al eliminar",
                          extractErrorMessage(err),
                        );
                      }
                    }}
                    className="rounded border border-error px-2 py-1 text-xs text-error"
                  >
                    Eliminar
                  </button>
                )}
              </>
            );
          }}
        />
        <Pagination
          pagination={usuarios.pagination}
          onPageChange={usuarios.setPage}
          onLimitChange={usuarios.setLimit}
          loading={usuarios.loading}
        />
      </SectionCard>

      {selectedUser && (
        <SectionCard
          title={`Roles asignados a ${selectedUser.username || selectedUser.email} (#${selUserId})`}
          subtitle="Tabla intermedia UsuarioRol: solo admite alta (create) y revocación (remove)"
          focusKey={selUserId || selectedUser.username || selectedUser.email}
          actions={
            <button
              type="button"
              onClick={() => setSelectedUser(null)}
              className="rounded border border-outline px-2 py-1 text-xs"
            >
              Cerrar panel de roles
            </button>
          }
        >
          {can(permiso(ACCIONES.CREAR, RECURSOS.USUARIO_ROL)) && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!rolAsignarId) return;
                usuarioRoles
                  .create({
                    usuarioId: Number(selUserId) || selUserId,
                    rolId: Number(rolAsignarId) || rolAsignarId,
                  })
                  .then(() => setRolAsignarId(""))
                  .catch(() => {});
              }}
              className="flex gap-2"
            >
              <SearchableSelect
                value={rolAsignarId}
                onChange={(val) => setRolAsignarId(val)}
                options={rolesOptions}
                placeholder="Seleccionar rol para asignar *"
                emptyMessage="Sin roles coincidentes"
                className="flex-1"
                required
              />
              <button
                type="submit"
                className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
              >
                Asignar rol
              </button>
            </form>
          )}

          <DataTable
            columns={[
              {
                key: "rolNombre",
                label: "Nombre de rol",
                render: (r) => {
                  const found = roles.data.find(
                    (rol) => String(getEntityId(rol)) === String(r.rolId),
                  );
                  return found?.nombre || r.rol?.nombre || "—";
                },
              },
            ]}
            rows={rolesDeUsuario}
            renderActions={(r) =>
              can(permiso(ACCIONES.BORRAR, RECURSOS.USUARIO_ROL)) ? (
                <button
                  type="button"
                  onClick={() =>
                    usuarioRoles.remove(getEntityId(r)).catch(() => {})
                  }
                  className="rounded border border-error px-2 py-1 text-xs text-error"
                >
                  Revocar rol
                </button>
              ) : null
            }
          />
        </SectionCard>
      )}

      <details className="rounded border border-outline bg-surface p-4">
        <summary className="cursor-pointer text-sm font-semibold">
          Operaciones auxiliares de credenciales y sesión (/usuario/* y
          /session/register)
        </summary>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          <div className="space-y-2 rounded border border-outline-variant p-3">
            <p className="text-xs font-semibold">
              Verificación y recuperación por correo
            </p>
            <input
              type="email"
              placeholder="Correo de la cuenta"
              value={emailFlujo}
              onChange={(e) => setEmailFlujo(e.target.value)}
              className="h-8 w-full rounded border border-outline px-2 text-xs"
            />
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() =>
                  usuarios
                    .reenviarVerificacion({ email: emailFlujo.trim() })
                    .then(() =>
                      setMensajeOperacion("Solicitud de verificación enviada."),
                    )
                    .catch(() => {})
                }
                className="rounded border border-outline px-2 py-1 text-xs"
              >
                Reenviar verificación
              </button>
              <button
                type="button"
                onClick={() =>
                  usuarios
                    .recuperarContrasenia({ email: emailFlujo.trim() })
                    .then(() =>
                      setMensajeOperacion("Enlace de recuperación solicitado."),
                    )
                    .catch(() => {})
                }
                className="rounded border border-outline px-2 py-1 text-xs"
              >
                Recuperar contraseña
              </button>
              <button
                type="button"
                onClick={() =>
                  usuarios
                    .reenviarEnlaceContraseniaInicial({
                      email: emailFlujo.trim(),
                    })
                    .then(() =>
                      setMensajeOperacion(
                        "Enlace de contraseña inicial reenviado.",
                      ),
                    )
                    .catch(() => {})
                }
                className="rounded border border-outline px-2 py-1 text-xs"
              >
                Reenviar enlace inicial
              </button>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              usuarios
                .cambiarContrasenia(cambioPass)
                .then(() => {
                  setCambioPass({ passwordActual: "", passwordNueva: "" });
                  setMensajeOperacion("Contraseña actualizada correctamente.");
                })
                .catch(() => {});
            }}
            className="space-y-2 rounded border border-outline-variant p-3"
          >
            <p className="text-xs font-semibold">
              Cambiar contraseña de sesión actual
            </p>
            <input
              type="password"
              placeholder="Contraseña actual *"
              value={cambioPass.passwordActual}
              onChange={(e) =>
                setCambioPass({ ...cambioPass, passwordActual: e.target.value })
              }
              className="h-8 w-full rounded border border-outline px-2 text-xs"
              required
            />
            <input
              type="password"
              placeholder="Contraseña nueva *"
              value={cambioPass.passwordNueva}
              onChange={(e) =>
                setCambioPass({ ...cambioPass, passwordNueva: e.target.value })
              }
              className="h-8 w-full rounded border border-outline px-2 text-xs"
              required
            />
            <button
              type="submit"
              className="rounded bg-primary px-2.5 py-1 text-xs text-on-primary"
            >
              Actualizar contraseña
            </button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sesion
                .register({
                  username: registroForm.username.trim(),
                  email: registroForm.email.trim(),
                  password: registroForm.password,
                })
                .then(() => {
                  setRegistroForm({ username: "", email: "", password: "" });
                  setMensajeOperacion(
                    "Registro vía /session/register completado.",
                  );
                  return usuarios.fetchAll(undefined, { force: true });
                })
                .catch(() => {});
            }}
            className="space-y-2 rounded border border-outline-variant p-3"
          >
            <p className="text-xs font-semibold">
              Registro de sesión (/session/register)
            </p>
            <input
              placeholder="Usuario *"
              value={registroForm.username}
              onChange={(e) =>
                setRegistroForm({ ...registroForm, username: e.target.value })
              }
              className="h-8 w-full rounded border border-outline px-2 text-xs"
              required
            />
            <input
              type="email"
              placeholder="Correo *"
              value={registroForm.email}
              onChange={(e) =>
                setRegistroForm({ ...registroForm, email: e.target.value })
              }
              className="h-8 w-full rounded border border-outline px-2 text-xs"
              required
            />
            <input
              type="password"
              placeholder="Contraseña *"
              value={registroForm.password}
              onChange={(e) =>
                setRegistroForm({ ...registroForm, password: e.target.value })
              }
              className="h-8 w-full rounded border border-outline px-2 text-xs"
              required
            />
            <button
              type="submit"
              className="rounded bg-primary px-2.5 py-1 text-xs text-on-primary"
            >
              Registrar cuenta
            </button>
          </form>
        </div>
      </details>
    </div>
  );
}
