// Catálogo de marcas: alta, edición, activación/desactivación y baja lógica de fabricantes.
import { useState } from "react";
import { useMarca } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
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
import ButtonSpinner from "@/components/base/ButtonSpinner";
import RowActionMenu from "@/components/base/RowActionMenu";
import Pagination from "@/components/base/Pagination";
import TableToolbar from "@/components/base/TableToolbar";
import {
  confirmAction,
  confirmDelete,
  showError,
  showSuccess,
} from "@/utils/alerts";

const INITIAL_FORM = {
  nombre: "",
  descripcion: "",
  activo: true,
};

export function Component() {
  const { can } = useAuth();
  const marcas = useMarca({
    autoFetch: true,
    initialParams: { activo: true, page: 1, limit: 10 },
  });

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");

  function handleLimpiar() {
    setEditId(null);
    setForm(INITIAL_FORM);
    setFormError("");
    setShowForm(false);
  }

  function handleNuevaMarca() {
    if (showForm && !editId) {
      handleLimpiar();
      return;
    }
    setEditId(null);
    setForm(INITIAL_FORM);
    setFormError("");
    setShowForm(true);
  }

  function handleEditar(row) {
    setEditId(getEntityId(row));
    setForm({
      nombre: row.nombre ?? "",
      descripcion: row.descripcion ?? "",
      activo: row.activo !== false,
    });
    setFormError("");
    setShowForm(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    const nombre = form.nombre.trim();
    if (!nombre) {
      setFormError("El nombre de la marca es obligatorio.");
      return;
    }

    const payload = {
      nombre,
      ...(form.descripcion.trim()
        ? { descripcion: form.descripcion.trim() }
        : { descripcion: null }),
      activo: Boolean(form.activo),
    };

    try {
      if (editId) await marcas.update(editId, payload);
      else await marcas.create(payload);
      showSuccess(
        editId
          ? "Marca actualizada correctamente"
          : "Marca creada correctamente",
      );
      handleLimpiar();
    } catch (err) {
      showError("Error al guardar marca", extractErrorMessage(err));
    }
  }

  async function handleActivar(id) {
    const ok = await confirmAction({
      title: "¿Activar marca?",
      text: "Se habilitará esta marca en el catálogo.",
      confirmText: "Sí, activar",
    });
    if (!ok) return;
    try {
      await marcas.activar(id);
      showSuccess("Marca activada correctamente");
    } catch (err) {
      showError("Error al activar marca", extractErrorMessage(err));
    }
  }

  async function handleDesactivar(id) {
    const ok = await confirmAction({
      title: "¿Desactivar marca?",
      text: "Se deshabilitará esta marca del catálogo activo.",
      confirmText: "Sí, desactivar",
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await marcas.desactivar(id);
      showSuccess("Marca desactivada correctamente");
    } catch (err) {
      showError("Error al desactivar marca", extractErrorMessage(err));
    }
  }

  async function handleEliminar(id) {
    const ok = await confirmDelete("esta marca");
    if (!ok) return;
    try {
      await marcas.remove(id);
      showSuccess("Marca eliminada correctamente");
    } catch (err) {
      showError("Error al eliminar marca", extractErrorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Catálogo base"
        title="Marcas"
        description="Administración de marcas y fabricantes utilizados en modelos y bienes."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            <button
              type="button"
              onClick={() =>
                marcas.setFilters({ activo: undefined }).catch(() => {})
              }
              className={`rounded border px-3 py-1.5 text-xs ${
                marcas.params.activo === undefined
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Todas
            </button>
            <button
              type="button"
              onClick={() =>
                marcas.setFilters({ activo: true }).catch(() => {})
              }
              className={`rounded border px-3 py-1.5 text-xs ${
                marcas.params.activo === true
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Solo activas
            </button>
          </>
        }
      />

      <ErrorMessage message={formError || extractErrorMessage(marcas.error)} />
      {marcas.mutating && <LoadingSpinner label="Actualizando marcas..." />}

      {showForm &&
        (editId
          ? can(permiso(ACCIONES.EDITAR, RECURSOS.MARCA))
          : can(permiso(ACCIONES.CREAR, RECURSOS.MARCA))) && (
        <SectionCard
          title={editId ? `Editar marca #${editId}` : "Nueva marca"}
          focusKey={editId || "nueva-marca"}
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
          <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-4">
            <input
              placeholder="Nombre *"
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            />
            <input
              placeholder="Descripción"
              value={form.descripcion}
              onChange={(e) =>
                setForm({ ...form, descripcion: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs md:col-span-2"
            />
            <label className="flex h-9 items-center gap-2 rounded border border-outline bg-surface px-2 text-xs text-on-surface">
              <input
                type="checkbox"
                checked={form.activo}
                onChange={(e) => setForm({ ...form, activo: e.target.checked })}
              />
              Activa
            </label>
            <div className="flex gap-2 md:col-span-4">
              <button
                type="submit"
                disabled={marcas.mutating || marcas.loading}
                className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                {marcas.mutating && <ButtonSpinner />}
                <span>
                  {marcas.mutating
                    ? "Guardando..."
                    : editId
                      ? "Guardar cambios"
                      : "Crear marca"}
                </span>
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

      <SectionCard
        title="Listado de marcas"
        actions={
          can(permiso(ACCIONES.CREAR, RECURSOS.MARCA)) ? (
            <button
              type="button"
              onClick={handleNuevaMarca}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              {showForm && !editId ? "Cerrar formulario" : "+ Nueva marca"}
            </button>
          ) : null
        }
      >
        <TableToolbar
          crud={marcas}
          searchFields={["nombre"]}
          searchPlaceholder="Buscar por nombre..."
          sortOptions={[
            { value: "nombre", label: "Nombre" },
            { value: "activo", label: "Estado" },
          ]}
          defaultOrder="nombre"
        />
        <DataTable
          actionsWidthClass="w-44"
          columns={[
            { key: "nombre", label: "Nombre" },
            {
              key: "descripcion",
              label: "Descripción",
              render: (r) => r.descripcion || "—",
            },
            { key: "estado", label: "Estado", render: formatEstadoActivo },
          ]}
          rows={marcas.data}
          loading={marcas.loading}
          renderActions={(r) => {
            const id = getEntityId(r);
            const estaActiva = r.activo !== false;
            const canEdit = can(permiso(ACCIONES.EDITAR, RECURSOS.MARCA));
            const canDelete = can(permiso(ACCIONES.BORRAR, RECURSOS.MARCA));
            const menuItems = [
              canEdit &&
                (estaActiva
                  ? { label: "Desactivar", onClick: () => handleDesactivar(id) }
                  : { label: "Activar", onClick: () => handleActivar(id) }),
              canDelete && {
                label: "Eliminar",
                danger: true,
                onClick: () => handleEliminar(id),
              },
            ];
            return (
              <>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => handleEditar(r)}
                    className="whitespace-nowrap rounded border border-outline px-2 py-1 text-xs"
                  >
                    Editar
                  </button>
                )}
                <RowActionMenu items={menuItems} />
              </>
            );
          }}
        />
        <Pagination
          pagination={marcas.pagination}
          onPageChange={marcas.setPage}
          onLimitChange={marcas.setLimit}
          loading={marcas.loading}
        />
      </SectionCard>
    </div>
  );
}
