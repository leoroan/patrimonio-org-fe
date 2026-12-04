// Nómina de empleados: jerarquía superiorId, estado activo y acceso al legajo relacional.
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useEmpleado } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { esJerarquiaValida } from "@/domain";
import {
  extractErrorMessage,
  formatEstadoActivo,
  getEntityId,
} from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
import Pagination from "@/components/base/Pagination";
import SearchableSelect from "@/components/base/SearchableSelect";
import {
  confirmAction,
  confirmDelete,
  confirmRestore,
  showError,
  showSuccess,
} from "@/utils/alerts";

const INITIAL_FORM = {
  nombre: "",
  apellido: "",
  legajo: "",
  documento: "",
  email: "",
  superiorId: "",
};

export function Component() {
  const { can } = useAuth();
  const empleados = useEmpleado({
    autoFetch: true,
    initialParams: { activo: true, page: 1, limit: 10 },
  });
  const empleadosCatalogo = useEmpleado({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");

  const empleadoMap = useMemo(() => {
    const map = new Map();
    for (const emp of empleadosCatalogo.data) {
      map.set(String(getEntityId(emp)), emp);
    }
    return map;
  }, [empleadosCatalogo.data]);

  const superioresOptions = useMemo(
    () =>
      empleadosCatalogo.data.map((emp) => {
        const eId = getEntityId(emp);
        return {
          value: String(eId),
          label: `${emp.apellido}, ${emp.nombre}`,
          sublabel: `#${eId}`,
        };
      }),
    [empleadosCatalogo.data],
  );

  function handleEditar(row) {
    setEditId(getEntityId(row));
    setForm({
      nombre: row.nombre ?? "",
      apellido: row.apellido ?? "",
      legajo: row.legajo ?? "",
      documento: row.documento ?? row.dni ?? "",
      email: row.email ?? "",
      superiorId: String(row.superiorId ?? ""),
    });
    setFormError("");
    setShowForm(true);
  }

  function handleLimpiar() {
    setEditId(null);
    setForm(INITIAL_FORM);
    setFormError("");
    setShowForm(false);
  }

  function handleNuevo() {
    if (showForm && !editId) {
      handleLimpiar();
      return;
    }
    setEditId(null);
    setForm(INITIAL_FORM);
    setFormError("");
    setShowForm(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    if (!form.nombre.trim() || !form.apellido.trim()) {
      setFormError("Nombre y apellido son obligatorios.");
      return;
    }

    if (!form.documento.trim()) {
      setFormError("El DNI del empleado es obligatorio.");
      return;
    }

    if (!esJerarquiaValida(editId, form.superiorId)) {
      setFormError(
        "Un empleado no puede asignarse a sí mismo como superior directo.",
      );
      return;
    }

    const ok = await confirmAction({
      title: editId
        ? "¿Guardar cambios del empleado?"
        : "¿Crear nuevo empleado?",
      confirmText: editId ? "Sí, guardar" : "Sí, crear",
    });
    if (!ok) return;

    const payload = {
      nombre: form.nombre.trim(),
      apellido: form.apellido.trim(),
      dni: form.documento.trim(),
      ...(form.legajo.trim() ? { legajo: form.legajo.trim() } : {}),
      ...(form.email.trim() ? { email: form.email.trim() } : {}),
      superiorId: form.superiorId
        ? Number(form.superiorId) || form.superiorId
        : null,
    };

    try {
      if (editId) {
        await empleados.update(editId, payload);
        showSuccess("Empleado actualizado");
      } else {
        await empleados.create(payload);
        showSuccess("Empleado creado");
      }
      handleLimpiar();
    } catch (err) {
      showError("Error al guardar empleado", extractErrorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Organización"
        title="Empleados"
        description="Gestión del personal, línea de supervisión jerárquica (superiorId) y acceso al legajo de adscripciones, responsabilidades y bienes."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            {can(permiso(ACCIONES.CREAR, RECURSOS.EMPLEADO)) && (
              <button
                type="button"
                onClick={handleNuevo}
                className="rounded border border-transparent bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
              >
                Nuevo empleado
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                empleados.setFilters({ activo: undefined }).catch(() => {})
              }
              className={`rounded border px-3 py-1.5 text-xs ${
                empleados.params.activo === undefined
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() =>
                empleados.setFilters({ activo: true }).catch(() => {})
              }
              className={`rounded border px-3 py-1.5 text-xs ${
                empleados.params.activo === true
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Solo activos
            </button>
          </>
        }
      />

      <ErrorMessage
        message={formError || extractErrorMessage(empleados.error)}
      />
      {empleados.loading && <LoadingSpinner label="Procesando empleados..." />}

      {(showForm || Boolean(editId)) &&
        (editId
          ? can(permiso(ACCIONES.EDITAR, RECURSOS.EMPLEADO))
          : can(permiso(ACCIONES.CREAR, RECURSOS.EMPLEADO))) && (
        <SectionCard
          title={editId ? `Editar empleado #${editId}` : "Nuevo empleado"}
          subtitle="Valida no autorreferencia en superiorId"
          focusKey={editId}
        >
          <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-3">
            <label className="space-y-1 text-xs">
              <span>Nombre *</span>
              <input
                value={form.nombre}
                onChange={(e) => setForm({ ...form, nombre: e.target.value })}
                className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
                required
              />
            </label>
            <label className="space-y-1 text-xs">
              <span>Apellido *</span>
              <input
                value={form.apellido}
                onChange={(e) => setForm({ ...form, apellido: e.target.value })}
                className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
                required
              />
            </label>
            <label className="space-y-1 text-xs">
              <span>Legajo</span>
              <input
                value={form.legajo}
                onChange={(e) => setForm({ ...form, legajo: e.target.value })}
                className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span>Documento</span>
              <input
                value={form.dni}
                onChange={(e) =>
                  setForm({ ...form, documento: e.target.value })
                }
                className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span>Correo electrónico</span>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="h-9 w-full rounded border border-outline bg-surface px-2 text-sm"
              />
            </label>
            <div className="space-y-1 text-xs">
              <span>Superior jerárquico</span>
              <SearchableSelect
                value={form.superiorId}
                onChange={(val) =>
                  setForm({ ...form, superiorId: val })
                }
                options={superioresOptions}
                placeholder="Sin superior asignado"
                emptyMessage="Sin empleados coincidentes"
              />
            </div>
            <div className="flex gap-2 md:col-span-3">
              <button
                type="submit"
                className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
              >
                {editId ? "Guardar cambios" : "Registrar empleado"}
              </button>
              <button
                type="button"
                onClick={handleLimpiar}
                className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
              >
                Cancelar
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      <SectionCard title="Listado de empleados">
        <DataTable
          columns={[
            {
              key: "nombreCompleto",
              label: "Apellido y nombre",
              render: (r) =>
                [r.apellido, r.nombre].filter(Boolean).join(", ") || "—",
            },
            { key: "legajo", label: "Legajo", render: (r) => r.legajo || "—" },
            {
              key: "superior",
              label: "Superior",
              render: (r) => {
                const supId = r.superiorId ?? getEntityId(r.superior);
                if (!supId && !r.superior) return "—";
                const sup = r.superior || empleadoMap.get(String(supId));
                const label = sup
                  ? [sup.apellido, sup.nombre].filter(Boolean).join(", ") ||
                    `Empleado #${supId}`
                  : `Empleado #${supId}`;
                return supId ? (
                  <Link
                    to={`/organizacion/empleados/${supId}`}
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
          rows={empleados.data}
          renderActions={(row) => {
            const id = getEntityId(row);
            const estaActivo = row.activo !== false;
            const estaEliminado = Boolean(row.deletedAt || row.eliminado);
            return (
              <>
                <Link
                  to={`/organizacion/empleados/${id}`}
                  className="rounded border border-primary px-2 py-1 text-xs text-primary"
                >
                  Legajo
                </Link>
                {can(permiso(ACCIONES.EDITAR, RECURSOS.EMPLEADO)) && (
                  <button
                    type="button"
                    onClick={() => handleEditar(row)}
                    className="rounded border border-outline px-2 py-1 text-xs"
                  >
                    Editar
                  </button>
                )}
                {can(permiso(ACCIONES.EDITAR, RECURSOS.EMPLEADO)) && !estaActivo && !estaEliminado && (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmAction({
                        title: "¿Activar empleado?",
                        confirmText: "Sí, activar",
                      });
                      if (!ok) return;
                      try {
                        await empleados.activar(id);
                        showSuccess("Empleado activado");
                      } catch (err) {
                        showError("Error al activar", extractErrorMessage(err));
                      }
                    }}
                    className="rounded border border-outline px-2 py-1 text-xs"
                  >
                    Activar
                  </button>
                )}
                {can(permiso(ACCIONES.EDITAR, RECURSOS.EMPLEADO)) && estaActivo && !estaEliminado && (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmAction({
                        title: "¿Desactivar empleado?",
                        confirmText: "Sí, desactivar",
                        icon: "warning",
                        danger: true,
                      });
                      if (!ok) return;
                      try {
                        await empleados.desactivar(id);
                        showSuccess("Empleado desactivado");
                      } catch (err) {
                        showError(
                          "Error al desactivar",
                          extractErrorMessage(err),
                        );
                      }
                    }}
                    className="rounded border border-outline px-2 py-1 text-xs"
                  >
                    Desactivar
                  </button>
                )}
                {estaEliminado ? (
                  can(permiso(ACCIONES.EDITAR, RECURSOS.EMPLEADO)) && (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirmRestore("este empleado");
                        if (!ok) return;
                        try {
                          await empleados.restaurar(id);
                          showSuccess("Empleado restaurado");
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
                  )
                ) : (
                  can(permiso(ACCIONES.BORRAR, RECURSOS.EMPLEADO)) && (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await confirmDelete("este empleado");
                        if (!ok) return;
                        try {
                          await empleados.remove(id);
                          showSuccess("Empleado eliminado");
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
                  )
                )}
              </>
            );
          }}
        />
        <Pagination
          pagination={empleados.pagination}
          onPageChange={empleados.setPage}
          onLimitChange={empleados.setLimit}
          loading={empleados.loading}
        />
      </SectionCard>
    </div>
  );
}
