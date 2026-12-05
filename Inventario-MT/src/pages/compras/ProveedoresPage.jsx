// Padrón de proveedores: alta, edición, activación/desactivación y baja lógica de proveedores.
import { useState } from "react";
import { useProveedor } from "@/hooks";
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
import Pagination from "@/components/base/Pagination";
import TableToolbar from "@/components/base/TableToolbar";
import {
  confirmAction,
  confirmDelete,
  showError,
  showSuccess,
} from "@/utils/alerts";

const INITIAL_FORM = {
  razonSocial: "",
  nombreFantasia: "",
  cuit: "",
  email: "",
  telefono: "",
  domicilio: "",
  contacto: "",
  observaciones: "",
  activo: true,
};

export function Component() {
  const { can } = useAuth();
  const proveedores = useProveedor({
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

  function handleNuevoProveedor() {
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
      razonSocial: row.razonSocial ?? "",
      nombreFantasia: row.nombreFantasia ?? "",
      cuit: row.cuit ?? "",
      email: row.email ?? "",
      telefono: row.telefono ?? "",
      domicilio: row.domicilio ?? "",
      contacto: row.contacto ?? "",
      observaciones: row.observaciones ?? "",
      activo: row.activo !== false,
    });
    setFormError("");
    setShowForm(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    const razonSocial = form.razonSocial.trim();
    if (!razonSocial) {
      setFormError("La razón social es obligatoria.");
      return;
    }

    const payload = {
      razonSocial,
      ...(form.nombreFantasia.trim()
        ? { nombreFantasia: form.nombreFantasia.trim() }
        : {}),
      ...(form.cuit.trim() ? { cuit: form.cuit.trim() } : {}),
      ...(form.email.trim() ? { email: form.email.trim() } : {}),
      ...(form.telefono.trim() ? { telefono: form.telefono.trim() } : {}),
      ...(form.domicilio.trim() ? { domicilio: form.domicilio.trim() } : {}),
      ...(form.contacto.trim() ? { contacto: form.contacto.trim() } : {}),
      ...(form.observaciones.trim()
        ? { observaciones: form.observaciones.trim() }
        : {}),
      activo: Boolean(form.activo),
    };

    try {
      if (editId) await proveedores.update(editId, payload);
      else await proveedores.create(payload);
      showSuccess(
        editId
          ? "Proveedor actualizado correctamente"
          : "Proveedor creado correctamente",
      );
      handleLimpiar();
    } catch (err) {
      showError("Error al guardar proveedor", extractErrorMessage(err));
    }
  }

  async function handleActivar(id) {
    const ok = await confirmAction({
      title: "¿Activar proveedor?",
      text: "Se habilitará este proveedor en el padrón activo.",
      confirmText: "Sí, activar",
    });
    if (!ok) return;
    try {
      await proveedores.activar(id);
      showSuccess("Proveedor activado correctamente");
    } catch (err) {
      showError("Error al activar proveedor", extractErrorMessage(err));
    }
  }

  async function handleDesactivar(id) {
    const ok = await confirmAction({
      title: "¿Desactivar proveedor?",
      text: "Se deshabilitará este proveedor del padrón activo.",
      confirmText: "Sí, desactivar",
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await proveedores.desactivar(id);
      showSuccess("Proveedor desactivado correctamente");
    } catch (err) {
      showError("Error al desactivar proveedor", extractErrorMessage(err));
    }
  }

  async function handleEliminar(id) {
    const ok = await confirmDelete("este proveedor");
    if (!ok) return;
    try {
      await proveedores.remove(id);
      showSuccess("Proveedor eliminado correctamente");
    } catch (err) {
      showError("Error al eliminar proveedor", extractErrorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Compras"
        title="Proveedores"
        description="Padrón institucional de proveedores vinculados a órdenes de compra y equipamiento."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                proveedores.setFilters({ activo: undefined }).catch(() => {});
              }}
              className={`rounded border px-3 py-1.5 text-xs ${
                proveedores.params.activo === undefined
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() => {
                proveedores.setFilters({ activo: true }).catch(() => {});
              }}
              className={`rounded border px-3 py-1.5 text-xs ${
                proveedores.params.activo === true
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
        message={formError || extractErrorMessage(proveedores.error)}
      />
      {proveedores.loading && (
        <LoadingSpinner label="Actualizando proveedores..." />
      )}

      {showForm &&
        (editId
          ? can(permiso(ACCIONES.EDITAR, RECURSOS.PROVEEDOR))
          : can(permiso(ACCIONES.CREAR, RECURSOS.PROVEEDOR))) && (
        <SectionCard
          title={editId ? `Editar proveedor #${editId}` : "Nuevo proveedor"}
          focusKey={editId || "nuevo-proveedor"}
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
              placeholder="Razón social *"
              value={form.razonSocial}
              onChange={(e) =>
                setForm({ ...form, razonSocial: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            />
            <input
              placeholder="Nombre fantasía"
              value={form.nombreFantasia}
              onChange={(e) =>
                setForm({ ...form, nombreFantasia: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              placeholder="CUIT"
              value={form.cuit}
              onChange={(e) => setForm({ ...form, cuit: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              type="email"
              placeholder="Email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              placeholder="Teléfono"
              value={form.telefono}
              onChange={(e) => setForm({ ...form, telefono: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              placeholder="Domicilio"
              value={form.domicilio}
              onChange={(e) => setForm({ ...form, domicilio: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              placeholder="Contacto"
              value={form.contacto}
              onChange={(e) => setForm({ ...form, contacto: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <label className="flex h-9 items-center gap-2 rounded border border-outline bg-surface px-2 text-xs text-on-surface">
              <input
                type="checkbox"
                checked={form.activo}
                onChange={(e) => setForm({ ...form, activo: e.target.checked })}
              />
              Activo
            </label>
            <input
              placeholder="Observaciones"
              value={form.observaciones}
              onChange={(e) =>
                setForm({ ...form, observaciones: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs md:col-span-4"
            />
            <div className="flex gap-2 md:col-span-4">
              <button
                type="submit"
                disabled={proveedores.mutating || proveedores.loading}
                className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                {proveedores.mutating && <ButtonSpinner />}
                <span>
                  {proveedores.mutating
                    ? "Guardando..."
                    : editId
                      ? "Guardar cambios"
                      : "Crear proveedor"}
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
        title="Listado de proveedores"
        actions={
          can(permiso(ACCIONES.CREAR, RECURSOS.PROVEEDOR)) ? (
            <button
              type="button"
              onClick={handleNuevoProveedor}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              {showForm && !editId ? "Cerrar formulario" : "+ Nuevo proveedor"}
            </button>
          ) : null
        }
      >
        <TableToolbar
          crud={proveedores}
          searchFields={["razonSocial", "nombreFantasia", "cuit", "email"]}
          searchPlaceholder="Buscar por razón social, fantasía, CUIT o email..."
          sortOptions={[
            { value: "razonSocial", label: "Razón social" },
            { value: "cuit", label: "CUIT" },
            { value: "activo", label: "Estado" },
          ]}
          defaultOrder="razonSocial"
        />
        <DataTable
          columns={[
            { key: "razonSocial", label: "Razón social" },
            {
              key: "nombreFantasia",
              label: "Nombre fantasía",
              render: (r) => r.nombreFantasia || "—",
            },
            { key: "cuit", label: "CUIT", render: (r) => r.cuit || "—" },
            {
              key: "contacto",
              label: "Contacto",
              render: (r) => r.contacto || r.telefono || r.email || "—",
            },
            { key: "estado", label: "Estado", render: formatEstadoActivo },
          ]}
          rows={proveedores.data}
          loading={proveedores.loading}
          renderActions={(r) => {
            const id = getEntityId(r);
            const estaActivo = r.activo !== false;
            return (
              <>
                {can(permiso(ACCIONES.EDITAR, RECURSOS.PROVEEDOR)) && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleEditar(r)}
                      className="rounded border border-outline px-2 py-1 text-xs"
                    >
                      Editar
                    </button>
                    {estaActivo ? (
                      <button
                        type="button"
                        onClick={() => handleDesactivar(id)}
                        className="rounded border border-outline px-2 py-1 text-xs"
                      >
                        Desactivar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleActivar(id)}
                        className="rounded border border-outline px-2 py-1 text-xs"
                      >
                        Activar
                      </button>
                    )}
                  </>
                )}
                {can(permiso(ACCIONES.BORRAR, RECURSOS.PROVEEDOR)) && (
                  <button
                    type="button"
                    onClick={() => handleEliminar(id)}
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
          pagination={proveedores.pagination}
          onPageChange={proveedores.setPage}
          onLimitChange={proveedores.setLimit}
          loading={proveedores.loading}
        />
      </SectionCard>
    </div>
  );
}
