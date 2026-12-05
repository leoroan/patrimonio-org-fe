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
import ButtonSpinner from "@/components/base/ButtonSpinner";
import Pagination from "@/components/base/Pagination";
import SearchableSelect from "@/components/base/SearchableSelect";
import RowActionMenu from "@/components/base/RowActionMenu";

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

  const [showForm, setShowForm] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showNewEmpleado, setShowNewEmpleado] = useState(false);
  const [newEmpForm, setNewEmpForm] = useState(INITIAL_NEW_EMP_FORM);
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
  const [searchUsuario, setSearchUsuario] = useState("");
  const [estadoFiltro, setEstadoFiltro] = useState("todos");
  const [sortBy, setSortBy] = useState("username");
  const [sortDir, setSortDir] = useState("asc");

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

  const usuariosFiltradosYOrdenados = useMemo(() => {
    const q = searchUsuario.trim().toLowerCase();

    const getEmpleadoNombre = (u) => {
      const empId = u.empleadoId ?? getEntityId(u.empleado);
      const emp = u.empleado || (empId ? empleadoMap.get(String(empId)) : null);
      if (!emp) return "";
      return [emp.apellido, emp.nombre].filter(Boolean).join(", ");
    };

    const filtered = usuarios.data.filter((u) => {
      const isActivo = u.activo !== false && !u.deletedAt && !u.eliminado;
      if (estadoFiltro === "activos" && !isActivo) return false;
      if (estadoFiltro === "inactivos" && isActivo) return false;

      if (!q) return true;
      const empLabel = getEmpleadoNombre(u).toLowerCase();
      return (
        String(u.username || "").toLowerCase().includes(q) ||
        String(u.email || "").toLowerCase().includes(q) ||
        empLabel.includes(q)
      );
    });

    const dir = sortDir === "asc" ? 1 : -1;
    return [...filtered].sort((a, b) => {
      let valA = "";
      let valB = "";
      if (sortBy === "username") {
        valA = String(a.username || "").toLowerCase();
        valB = String(b.username || "").toLowerCase();
      } else if (sortBy === "email") {
        valA = String(a.email || "").toLowerCase();
        valB = String(b.email || "").toLowerCase();
      } else if (sortBy === "empleado") {
        valA = getEmpleadoNombre(a).toLowerCase();
        valB = getEmpleadoNombre(b).toLowerCase();
      } else if (sortBy === "estado") {
        valA = formatEstadoActivo(a).toLowerCase();
        valB = formatEstadoActivo(b).toLowerCase();
      }
      return valA.localeCompare(valB, "es") * dir;
    });
  }, [usuarios.data, empleadoMap, searchUsuario, estadoFiltro, sortBy, sortDir]);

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
                      Seleccioná o creá un empleado primero para habilitar el alta.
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
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={searchUsuario}
              onChange={(e) => setSearchUsuario(e.target.value)}
              placeholder="Buscar por usuario, correo o empleado..."
              className="h-9 w-64 rounded border border-outline bg-surface px-2.5 text-xs"
            />
            <select
              aria-label="Filtrar por estado"
              value={estadoFiltro}
              onChange={(e) => setEstadoFiltro(e.target.value)}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            >
              <option value="todos">Estado: Todos</option>
              <option value="activos">Activos</option>
              <option value="inactivos">Inactivos / eliminados</option>
            </select>
            {(searchUsuario || estadoFiltro !== "todos") && (
              <button
                type="button"
                onClick={() => {
                  setSearchUsuario("");
                  setEstadoFiltro("todos");
                }}
                className="h-9 rounded border border-outline bg-surface px-2.5 text-xs text-on-surface-variant hover:bg-surface-container"
              >
                Limpiar filtros
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-on-surface-variant">Ordenar por:</span>
            <select
              aria-label="Ordenar usuarios por"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            >
              <option value="username">Usuario</option>
              <option value="email">Correo</option>
              <option value="empleado">Empleado</option>
              <option value="estado">Estado</option>
            </select>
            <button
              type="button"
              onClick={() =>
                setSortDir((prev) => (prev === "asc" ? "desc" : "asc"))
              }
              title={
                sortDir === "asc" ? "Orden ascendente" : "Orden descendente"
              }
              className="h-9 rounded border border-outline bg-surface px-2.5 text-xs text-on-surface hover:bg-surface-container"
            >
              <i
                className={`bi ${sortDir === "asc" ? "bi-sort-alpha-down" : "bi-sort-alpha-up"}`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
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
          rows={usuariosFiltradosYOrdenados}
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
                      (x) => String(x.usuarioId) === String(uId),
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
                render: (r) => {
                  const found = roles.data.find(
                    (rol) => String(getEntityId(rol)) === String(r.rolId),
                  );
                  return found?.nombre || r.rol?.nombre || "—";
                },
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
