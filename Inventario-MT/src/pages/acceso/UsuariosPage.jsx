// Administración de usuarios: vínculo 1:1 con empleado, habilitación, credenciales y roles N:N.
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useEmpleado, useRol, useUsuario, useUsuarioRol } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import {
  ACCIONES,
  RECURSOS,
  isHiddenRole,
  permiso,
} from "@/domain/permissions";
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
import ButtonSpinner from "@/components/base/ButtonSpinner";
import Pagination from "@/components/base/Pagination";
import SearchableSelect from "@/components/base/SearchableSelect";
import RowActionMenu from "@/components/base/RowActionMenu";
import TableToolbar from "@/components/base/TableToolbar";
import InfoTooltip from "@/components/base/InfoTooltip";

const INITIAL_USER_FORM = {
  username: "",
  email: "",
  password: "",
  empleadoId: "",
};

const INITIAL_NEW_EMP_FORM = {
  nombre: "",
  apellido: "",
  documento: "",
  legajo: "",
  email: "",
};

export function Component() {
  const { can } = useAuth();
  const usuarios = useUsuario({
    autoFetch: true,
    initialParams: { page: 1, limit: 10, order: "username", direction: "ASC" },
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

  const [showForm, setShowForm] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showNewEmpleado, setShowNewEmpleado] = useState(false);
  const [newEmpForm, setNewEmpForm] = useState(INITIAL_NEW_EMP_FORM);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_USER_FORM);
  const [selectedUser, setSelectedUser] = useState(null);
  const [rolAsignarId, setRolAsignarId] = useState("");
  const [emailFlujo, setEmailFlujo] = useState("");
  const [auxLoadingAction, setAuxLoadingAction] = useState(null);
  const [emailFeedback, setEmailFeedback] = useState(null);
  const [estadoFiltro, setEstadoFiltro] = useState("todos");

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

  const roleMap = useMemo(() => {
    const map = new Map();
    for (const rol of roles.data) {
      map.set(String(getEntityId(rol)), rol);
    }
    return map;
  }, [roles.data]);

  const rolesOptions = useMemo(
    () =>
      roles.data
        .filter((rol) => !isHiddenRole(rol?.nombre))
        .map((rol) => {
          const rId = getEntityId(rol);
          return {
            value: String(rId),
            label: rol.nombre || `Rol #${rId}`,
            sublabel: `#${rId}`,
          };
        }),
    [roles.data],
  );

  const usuariosEmailOptions = useMemo(
    () =>
      usuarios.data
        .filter((u) => Boolean(u?.email))
        .map((u) => ({
          value: u.email,
          label: u.username || u.email,
          sublabel: u.email,
        })),
    [usuarios.data],
  );

  const normalizedEmailFlujo = emailFlujo.trim().toLowerCase();

  const matchedEmailUser = useMemo(() => {
    if (!normalizedEmailFlujo) return null;
    return (
      usuarios.data.find(
        (u) =>
          String(u?.email || "")
            .trim()
            .toLowerCase() === normalizedEmailFlujo,
      ) ?? null
    );
  }, [usuarios.data, normalizedEmailFlujo]);

  const isMatchedUserInactive = Boolean(
    matchedEmailUser &&
    (matchedEmailUser.activo === false ||
      matchedEmailUser.bloqueado ||
      matchedEmailUser.deletedAt),
  );
  const isMatchedEmailVerified = matchedEmailUser?.emailVerificado === true;
  const isMatchedEmailUnverified = matchedEmailUser?.emailVerificado === false;
  const isAuxBusy = auxLoadingAction !== null;

  const resendVerificationBlockedReason = isMatchedUserInactive
    ? "No disponible: la cuenta está deshabilitada o bloqueada."
    : isMatchedEmailVerified
      ? "No disponible: el correo de esta cuenta ya está verificado."
      : "";

  const passwordRecoveryBlockedReason = isMatchedUserInactive
    ? "No disponible: la cuenta está deshabilitada o bloqueada."
    : isMatchedEmailUnverified
      ? "No disponible: el correo de esta cuenta aún no está verificado."
      : "";

  async function handleEmailFlowAction(actionKey, requestFn, successMessage) {
    const email = emailFlujo.trim();
    if (!email || isAuxBusy) return;
    setAuxLoadingAction(actionKey);
    setEmailFeedback(null);
    try {
      await requestFn(email);
      setEmailFeedback({ type: "success", message: successMessage });
    } catch (err) {
      setEmailFeedback({
        type: "error",
        message:
          extractErrorMessage(err) || "No se pudo completar la operación.",
      });
    } finally {
      setAuxLoadingAction(null);
    }
  }

  function getUsuarioRolNombre(ur) {
    const found = roleMap.get(String(ur.rolId));
    return found?.nombre || ur.rol?.nombre || "";
  }

  function isVisibleUsuarioRol(ur) {
    return !isHiddenRole(getUsuarioRolNombre(ur));
  }

  function handleLimpiar() {
    setEditId(null);
    setForm(INITIAL_USER_FORM);
    setShowPassword(false);
    setShowNewEmpleado(false);
    setNewEmpForm(INITIAL_NEW_EMP_FORM);
    setShowForm(false);
  }

  function handleNuevoUsuario() {
    if (showForm && !editId) {
      handleLimpiar();
      return;
    }
    setEditId(null);
    setForm(INITIAL_USER_FORM);
    setShowPassword(false);
    setShowNewEmpleado(false);
    setNewEmpForm(INITIAL_NEW_EMP_FORM);
    setShowForm(true);
  }

  function handleEditar(row) {
    setEditId(getEntityId(row));
    setForm({
      username: row.username ?? "",
      email: row.email ?? "",
      password: "",
      empleadoId: String(row.empleadoId ?? ""),
    });
    setShowPassword(false);
    setShowNewEmpleado(false);
    setNewEmpForm(INITIAL_NEW_EMP_FORM);
    setShowForm(true);
  }

  async function handleCrearEmpleadoRapido(event) {
    event.preventDefault();
    if (
      !newEmpForm.nombre.trim() ||
      !newEmpForm.apellido.trim() ||
      !newEmpForm.documento.trim()
    ) {
      showError(
        "Datos incompletos",
        "Nombre, apellido y DNI son obligatorios para crear el empleado.",
      );
      return;
    }

    const payload = {
      nombre: newEmpForm.nombre.trim(),
      apellido: newEmpForm.apellido.trim(),
      dni: newEmpForm.documento.trim(),
      ...(newEmpForm.legajo.trim() ? { legajo: newEmpForm.legajo.trim() } : {}),
      ...(newEmpForm.email.trim() ? { email: newEmpForm.email.trim() } : {}),
    };

    try {
      const created = await empleados.create(payload);
      const createdId = getEntityId(created);
      if (createdId) {
        setForm((prev) => ({
          ...prev,
          empleadoId: String(createdId),
          email: prev.email || newEmpForm.email.trim() || "",
        }));
      }
      setNewEmpForm(INITIAL_NEW_EMP_FORM);
      setShowNewEmpleado(false);
      showSuccess("Empleado creado y seleccionado");
    } catch (err) {
      showError("Error al crear empleado", extractErrorMessage(err));
    }
  }

  async function handleSubmitUsuario(event) {
    event.preventDefault();
    const ok = await confirmAction({
      title: editId ? "¿Guardar cambios del usuario?" : "¿Crear nuevo usuario?",
      confirmText: editId ? "Sí, guardar" : "Sí, crear",
    });
    if (!ok) return;

    const payload = {
      username: form.username.trim(),
      email: form.email.trim(),
      ...(form.password ? { password: form.password } : {}),
      ...(form.empleadoId
        ? { empleadoId: Number(form.empleadoId) || form.empleadoId }
        : {}),
    };
    try {
      if (editId) {
        await usuarios.update(editId, payload);
        showSuccess("Usuario actualizado");
      } else {
        await usuarios.create(payload);
        showSuccess("Usuario creado");
      }
      handleLimpiar();
    } catch (err) {
      showError(
        editId ? "Error al actualizar usuario" : "Error al crear usuario",
        extractErrorMessage(err),
      );
    }
  }

  const selUserId = getEntityId(selectedUser);
  const rolesDeUsuario = usuarioRoles.data.filter(
    (ur) =>
      String(ur.usuarioId) === String(selUserId) && isVisibleUsuarioRol(ur),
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
        message={extractErrorMessage(usuarios.error || usuarioRoles.error)}
      />
      {usuarios.mutating && <LoadingSpinner label="Procesando usuarios..." />}

      {showForm &&
        (editId
          ? can(permiso(ACCIONES.EDITAR, RECURSOS.USUARIO))
          : can(permiso(ACCIONES.CREAR, RECURSOS.USUARIO))) && (
          <SectionCard
            title={editId ? `Editar usuario #${editId}` : "Alta de usuario"}
            subtitle="Asociá la cuenta de acceso a un empleado existente en el sistema"
            focusKey={editId || "nuevo-usuario"}
            actions={
              <button
                type="button"
                onClick={handleLimpiar}
                className="rounded border border-outline bg-surface px-2 py-1 text-xs"
              >
                Cerrar
              </button>
            }
          >
            <div className="space-y-4">
              {/* PASO 1: EMPLEADO VINCULADO (PRIMERO EN APARECER + ALTA RÁPIDA SI NO EXISTE) */}
              <div className="space-y-2 rounded border border-outline-variant bg-surface-container-low p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-on-surface">
                    1. Empleado vinculado
                  </span>
                  {can(permiso(ACCIONES.CREAR, RECURSOS.EMPLEADO)) && (
                    <button
                      type="button"
                      onClick={() => setShowNewEmpleado((prev) => !prev)}
                      className="rounded border border-primary px-2 py-1 text-xs text-primary hover:bg-primary-container"
                    >
                      {showNewEmpleado
                        ? "Volver al selector"
                        : "+ No está en la lista, crear empleado"}
                    </button>
                  )}
                </div>

                {!showNewEmpleado ? (
                  <SearchableSelect
                    value={form.empleadoId}
                    onChange={(val) => {
                      const emp = empleadoMap.get(String(val));
                      setForm((prev) => ({
                        ...prev,
                        empleadoId: val,
                        email: emp?.email || prev.email,
                      }));
                    }}
                    options={empleadosOptions}
                    placeholder="Vincular con un empleado existente *"
                    emptyMessage="Sin empleados coincidentes"
                    required
                  />
                ) : (
                  <form
                    onSubmit={handleCrearEmpleadoRapido}
                    className="grid gap-2 pt-1 md:grid-cols-3"
                  >
                    <input
                      placeholder="Nombre *"
                      value={newEmpForm.nombre}
                      onChange={(e) =>
                        setNewEmpForm({ ...newEmpForm, nombre: e.target.value })
                      }
                      className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                      required
                    />
                    <input
                      placeholder="Apellido *"
                      value={newEmpForm.apellido}
                      onChange={(e) =>
                        setNewEmpForm({
                          ...newEmpForm,
                          apellido: e.target.value,
                        })
                      }
                      className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                      required
                    />
                    <input
                      placeholder="DNI / Documento *"
                      value={newEmpForm.documento}
                      onChange={(e) =>
                        setNewEmpForm({
                          ...newEmpForm,
                          documento: e.target.value,
                        })
                      }
                      className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                      required
                    />
                    <input
                      placeholder="Legajo (opcional)"
                      value={newEmpForm.legajo}
                      onChange={(e) =>
                        setNewEmpForm({ ...newEmpForm, legajo: e.target.value })
                      }
                      className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                    />
                    <input
                      type="email"
                      placeholder="Correo (opcional)"
                      value={newEmpForm.email}
                      onChange={(e) =>
                        setNewEmpForm({ ...newEmpForm, email: e.target.value })
                      }
                      className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={empleados.mutating}
                        className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
                      >
                        {empleados.mutating && <ButtonSpinner />}
                        <span>
                          {empleados.mutating
                            ? "Creando..."
                            : "Crear y seleccionar"}
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowNewEmpleado(false);
                          setNewEmpForm(INITIAL_NEW_EMP_FORM);
                        }}
                        className="rounded border border-outline bg-surface px-2.5 py-1.5 text-xs"
                      >
                        Cancelar
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* PASO 2: CREDENCIALES DEL USUARIO */}
              <form
                onSubmit={handleSubmitUsuario}
                className="grid gap-3 md:grid-cols-3"
              >
                <div className="text-xs font-semibold text-on-surface md:col-span-3">
                  2. Datos de acceso del usuario
                </div>
                <input
                  placeholder="Nombre de usuario *"
                  value={form.username}
                  onChange={(e) =>
                    setForm({ ...form, username: e.target.value })
                  }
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
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    placeholder={
                      editId
                        ? "Nueva contraseña (opcional)"
                        : "Contraseña inicial"
                    }
                    value={form.password}
                    onChange={(e) =>
                      setForm({ ...form, password: e.target.value })
                    }
                    className="h-9 w-full rounded border border-outline bg-surface pl-2 pr-8 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                    }
                    title={
                      showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                    }
                    className="absolute inset-y-0 right-0 flex items-center pr-2.5 text-on-surface-variant hover:text-on-surface"
                  >
                    <i
                      className={`bi ${showPassword ? "bi-eye-slash" : "bi-eye"} text-xs`}
                      aria-hidden="true"
                    />
                  </button>
                </div>
                <div className="flex items-center gap-2 md:col-span-3">
                  <button
                    type="submit"
                    disabled={!form.empleadoId || usuarios.mutating}
                    className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
                  >
                    {usuarios.mutating && <ButtonSpinner />}
                    <span>
                      {usuarios.mutating
                        ? "Guardando..."
                        : editId
                          ? "Guardar usuario"
                          : "Crear usuario"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLimpiar}
                    className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
                  >
                    Cancelar
                  </button>
                  {!form.empleadoId && (
                    <span className="text-[11px] text-on-surface-variant">
                      Seleccioná o creá un empleado primero para habilitar el
                      alta.
                    </span>
                  )}
                </div>
              </form>
            </div>
          </SectionCard>
        )}

      <SectionCard
        title="Listado de usuarios"
        actions={
          can(permiso(ACCIONES.CREAR, RECURSOS.USUARIO)) ? (
            <button
              type="button"
              onClick={handleNuevoUsuario}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              {showForm && !editId ? "Cerrar formulario" : "+ Nuevo usuario"}
            </button>
          ) : null
        }
      >
        <TableToolbar
          crud={usuarios}
          searchFields={["username", "email"]}
          searchPlaceholder="Buscar por usuario o correo..."
          sortOptions={[
            { value: "username", label: "Usuario" },
            { value: "email", label: "Correo" },
            { value: "activo", label: "Estado" },
          ]}
          defaultOrder="username"
          extraFilters={{
            activo:
              estadoFiltro === "activos"
                ? true
                : estadoFiltro === "inactivos"
                  ? false
                  : undefined,
          }}
          hasExtraFilters={estadoFiltro !== "todos"}
          onResetExtraFilters={() => setEstadoFiltro("todos")}
        >
          <select
            aria-label="Filtrar por estado"
            value={estadoFiltro}
            onChange={(e) => {
              const next = e.target.value;
              setEstadoFiltro(next);
              usuarios
                .setFilters({
                  activo:
                    next === "activos"
                      ? true
                      : next === "inactivos"
                        ? false
                        : undefined,
                })
                .catch(() => {});
            }}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          >
            <option value="todos">Estado: Todos</option>
            <option value="activos">Activos</option>
            <option value="inactivos">Inactivos</option>
          </select>
        </TableToolbar>
        <DataTable
          actionsWidthClass="w-52"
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
          loading={usuarios.loading}
          renderActions={(r) => {
            const uId = getEntityId(r);
            const canEdit = can(permiso(ACCIONES.EDITAR, RECURSOS.USUARIO));
            const canDelete = can(permiso(ACCIONES.BORRAR, RECURSOS.USUARIO));
            const menuItems = [];

            if (canEdit) {
              menuItems.push({
                label: "Editar",
                onClick: () => handleEditar(r),
              });
              if (r.activo !== false) {
                menuItems.push({
                  label: "Deshabilitar",
                  onClick: async () => {
                    const ok = await confirmAction({
                      title: "¿Deshabilitar usuario?",
                      text: "Se suspenderá el acceso del usuario.",
                      confirmText: "Sí, deshabilitar",
                      icon: "warning",
                      danger: true,
                    });
                    if (!ok) return;
                    try {
                      await usuarios.deshabilitar(uId);
                      showSuccess("Usuario deshabilitado");
                    } catch (err) {
                      showError(
                        "Error al deshabilitar",
                        extractErrorMessage(err),
                      );
                    }
                  },
                });
              } else {
                menuItems.push({
                  label: "Rehabilitar",
                  onClick: async () => {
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
                  },
                });
              }
              menuItems.push({
                label: "Restaurar",
                onClick: async () => {
                  const ok = await confirmRestore("este usuario");
                  if (!ok) return;
                  try {
                    await usuarios.restaurar(uId);
                    showSuccess("Usuario restaurado");
                  } catch (err) {
                    showError("Error al restaurar", extractErrorMessage(err));
                  }
                },
              });
            }

            if (canDelete) {
              menuItems.push({
                label: "Eliminar",
                danger: true,
                onClick: async () => {
                  const ok = await confirmDelete("este usuario");
                  if (!ok) return;
                  try {
                    await usuarios.remove(uId);
                    showSuccess("Usuario eliminado");
                  } catch (err) {
                    showError("Error al eliminar", extractErrorMessage(err));
                  }
                },
              });
            }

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
                      (x) =>
                        String(x.usuarioId) === String(uId) &&
                        isVisibleUsuarioRol(x),
                    ).length
                  }
                  )
                </button>
                <RowActionMenu items={menuItems} />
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
                render: (r) => getUsuarioRolNombre(r) || "—",
              },
            ]}
            rows={rolesDeUsuario}
            loading={usuarioRoles.loading}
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

      <details className="group/aux-panel rounded-xl border border-outline-variant bg-surface shadow-sm">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl bg-surface-container-low/60 px-5 py-3.5 transition-colors hover:bg-surface-container-low group-open/aux-panel:rounded-b-none">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-container text-primary">
              <i className="bi bi-envelope-paper text-sm" aria-hidden="true" />
            </span>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-semibold text-on-surface">
                  Operaciones auxiliares de credenciales
                </span>
                <InfoTooltip
                  position="bottom"
                  align="left"
                  label="Acerca de las operaciones auxiliares de credenciales"
                  text="Herramientas administrativas para reenviar correos de verificación, recuperación de contraseña y enlaces de contraseña inicial."
                />
              </div>
              <p className="text-xs text-on-surface-variant">
                Envío de enlaces de verificación, recuperación y contraseña
                inicial por correo electrónico.
              </p>
            </div>
          </div>
          <i
            className="bi bi-chevron-down text-sm text-on-surface-variant transition-transform duration-200 group-open/aux-panel:rotate-180"
            aria-hidden="true"
          />
        </summary>

        <div className="space-y-4 border-t border-outline-variant p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                Verificación y recuperación por correo
              </h3>
              <InfoTooltip
                position="bottom"
                align="left"
                label="Información sobre operaciones por correo"
                text="Estas operaciones buscan al usuario por su correo electrónico registrado en el sistema y requieren que el servicio de correo esté disponible."
              />
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <span className="block text-xs font-medium text-on-surface">
                Seleccionar usuario cargado
              </span>
              <SearchableSelect
                value={matchedEmailUser?.email ?? ""}
                onChange={(val) => {
                  setEmailFlujo(val);
                  setEmailFeedback(null);
                }}
                options={usuariosEmailOptions}
                placeholder="Búsqueda rápida de usuario (opcional)"
                emptyMessage="Sin usuarios con correo en esta página"
                disabled={isAuxBusy}
              />
            </div>

            <label className="block space-y-1">
              <span className="block text-xs font-medium text-on-surface">
                Correo electrónico de la cuenta *
              </span>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-on-surface-variant">
                  <i className="bi bi-envelope text-xs" aria-hidden="true" />
                </span>
                <input
                  type="email"
                  placeholder="usuario@organismo.gob.ar"
                  value={emailFlujo}
                  onChange={(e) => {
                    setEmailFlujo(e.target.value);
                    if (emailFeedback) setEmailFeedback(null);
                  }}
                  disabled={isAuxBusy}
                  className="h-9 w-full rounded-lg border border-outline bg-surface pl-8 pr-3 text-xs text-on-surface placeholder:text-on-surface-variant/60 focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring disabled:opacity-50"
                />
              </div>
            </label>
          </div>

          {matchedEmailUser && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-low/50 px-3 py-2 text-xs">
              <i
                className="bi bi-person-circle text-on-surface-variant"
                aria-hidden="true"
              />
              <span className="font-semibold text-on-surface">
                {matchedEmailUser.username || matchedEmailUser.email}
              </span>
              <span className="text-on-surface-variant">·</span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  isMatchedUserInactive
                    ? "bg-error-container text-on-error-container"
                    : "bg-success-container text-on-success-container"
                }`}
              >
                {matchedEmailUser.bloqueado
                  ? "Bloqueado"
                  : isMatchedUserInactive
                    ? "Deshabilitado"
                    : "Activo"}
              </span>
              {isMatchedEmailVerified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-success-container px-2 py-0.5 text-[11px] font-medium text-on-success-container">
                  <i className="bi bi-check-circle" aria-hidden="true" />
                  <span>Correo verificado</span>
                </span>
              )}
              {isMatchedEmailUnverified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-warning-container px-2 py-0.5 text-[11px] font-medium text-on-warning-container">
                  <i className="bi bi-exclamation-circle" aria-hidden="true" />
                  <span>Sin verificar</span>
                </span>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                disabled={
                  !normalizedEmailFlujo ||
                  isAuxBusy ||
                  Boolean(resendVerificationBlockedReason)
                }
                title={
                  resendVerificationBlockedReason ||
                  "Reenvía el correo de verificación de cuenta"
                }
                onClick={() =>
                  handleEmailFlowAction(
                    "reenviarVerificacion",
                    (email) => usuarios.reenviarVerificacion({ email }),
                    "Solicitud de verificación enviada correctamente.",
                  )
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-outline bg-surface px-3 text-xs font-medium text-on-surface transition-colors hover:border-primary/40 hover:bg-primary-container/30 hover:text-primary focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring disabled:cursor-not-allowed disabled:opacity-50"
              >
                {auxLoadingAction === "reenviarVerificacion" ? (
                  <ButtonSpinner />
                ) : (
                  <i
                    className="bi bi-envelope-check text-sm"
                    aria-hidden="true"
                  />
                )}
                <span>Reenviar verificación</span>
              </button>
              <InfoTooltip
                position="top"
                align="left"
                label="Requisitos de Reenviar verificación"
                text="Requiere cuenta activa, correo sin verificar y token anterior vencido (24 h)."
              />
            </div>

            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                disabled={
                  !normalizedEmailFlujo ||
                  isAuxBusy ||
                  Boolean(passwordRecoveryBlockedReason)
                }
                title={
                  passwordRecoveryBlockedReason ||
                  "Envía un enlace de recuperación por correo electrónico"
                }
                onClick={() =>
                  handleEmailFlowAction(
                    "recuperarContrasenia",
                    (email) => usuarios.recuperarContrasenia({ email }),
                    "Enlace de recuperación solicitado correctamente.",
                  )
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-outline bg-surface px-3 text-xs font-medium text-on-surface transition-colors hover:border-primary/40 hover:bg-primary-container/30 hover:text-primary focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring disabled:cursor-not-allowed disabled:opacity-50"
              >
                {auxLoadingAction === "recuperarContrasenia" ? (
                  <ButtonSpinner />
                ) : (
                  <i className="bi bi-key text-sm" aria-hidden="true" />
                )}
                <span>Recuperar contraseña</span>
              </button>
              <InfoTooltip
                position="top"
                align="center"
                label="Requisitos de Recuperar contraseña"
                text="Requiere cuenta activa con correo ya verificado; envía un enlace de recuperación por correo."
              />
            </div>

            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                disabled={!normalizedEmailFlujo || isAuxBusy}
                title="Reenvía el enlace para definir la contraseña inicial"
                onClick={() =>
                  handleEmailFlowAction(
                    "reenviarEnlaceInicial",
                    (email) =>
                      usuarios.reenviarEnlaceContraseniaInicial({ email }),
                    "Enlace de contraseña inicial reenviado correctamente.",
                  )
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-outline bg-surface px-3 text-xs font-medium text-on-surface transition-colors hover:border-primary/40 hover:bg-primary-container/30 hover:text-primary focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring disabled:cursor-not-allowed disabled:opacity-50"
              >
                {auxLoadingAction === "reenviarEnlaceInicial" ? (
                  <ButtonSpinner />
                ) : (
                  <i className="bi bi-send text-sm" aria-hidden="true" />
                )}
                <span>Reenviar enlace inicial</span>
              </button>
              <InfoTooltip
                position="top"
                align="right"
                label="Requisitos de Reenviar enlace inicial"
                text="Reenvía el enlace para definir la contraseña inicial de una cuenta existente."
              />
            </div>
          </div>

          {(resendVerificationBlockedReason ||
            passwordRecoveryBlockedReason) && (
            <p className="flex items-center gap-1.5 text-xs text-on-surface-variant">
              <i className="bi bi-info-circle shrink-0" aria-hidden="true" />
              <span>
                {isMatchedUserInactive
                  ? "La cuenta seleccionada está deshabilitada o bloqueada: solo se permite reenviar el enlace inicial si corresponde."
                  : isMatchedEmailVerified
                    ? "El correo ya está verificado, por lo que «Reenviar verificación» está deshabilitado."
                    : "El correo aún no está verificado, por lo que «Recuperar contraseña» está deshabilitado."}
              </span>
            </p>
          )}

          {emailFeedback && (
            <p
              role={emailFeedback.type === "error" ? "alert" : "status"}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs ${
                emailFeedback.type === "error"
                  ? "border-error/30 bg-error-container text-on-error-container"
                  : "border-success/30 bg-success-container text-on-success-container"
              }`}
            >
              <i
                className={`bi ${
                  emailFeedback.type === "error"
                    ? "bi-exclamation-triangle"
                    : "bi-check-circle"
                } shrink-0`}
                aria-hidden="true"
              />
              <span>{emailFeedback.message}</span>
            </p>
          )}
        </div>
      </details>
    </div>
  );
}
