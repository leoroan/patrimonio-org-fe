// Catálogo de modelos: vincula marcas y categorías de bien con especificaciones base opcionales.
import { useState } from "react";
import { useCategoriaBien, useMarca, useModelo } from "@/hooks";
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
import Pagination from "@/components/base/Pagination";
import KeyValueEditor from "@/components/base/KeyValueEditor";
import {
  confirmAction,
  confirmDelete,
  showError,
  showSuccess,
} from "@/utils/alerts";

const INITIAL_FORM = {
  marcaId: "",
  categoriaBienId: "",
  nombre: "",
  codigoFabricante: "",
  descripcion: "",
  especificacionesBase: undefined,
  activo: true,
};

export function Component() {
  const { can } = useAuth();
  const modelos = useModelo({
    autoFetch: true,
    initialParams: { activo: true, page: 1, limit: 10 },
  });
  const marcas = useMarca({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const categorias = useCategoriaBien({
    autoFetch: true,
    initialParams: { noPagination: true },
  });

  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [formError, setFormError] = useState("");
  const [filtroMarcaId, setFiltroMarcaId] = useState("");

  function handleEditar(row) {
    setEditId(getEntityId(row));
    let specs;
    if (
      row.especificacionesBase &&
      typeof row.especificacionesBase === "object" &&
      !Array.isArray(row.especificacionesBase)
    ) {
      specs = row.especificacionesBase;
    } else if (typeof row.especificacionesBase === "string" && row.especificacionesBase.trim()) {
      try {
        const parsed = JSON.parse(row.especificacionesBase);
        specs =
          parsed && typeof parsed === "object" && !Array.isArray(parsed)
            ? parsed
            : { notas: row.especificacionesBase.trim() };
      } catch {
        specs = { notas: row.especificacionesBase.trim() };
      }
    }
    setForm({
      marcaId: String(row.marcaId ?? ""),
      categoriaBienId: String(row.categoriaBienId ?? ""),
      nombre: row.nombre ?? "",
      codigoFabricante: row.codigoFabricante ?? "",
      descripcion: row.descripcion ?? "",
      especificacionesBase: specs,
      activo: row.activo !== false,
    });
    setFormError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    const especificacionesBase =
      form.especificacionesBase &&
      typeof form.especificacionesBase === "object" &&
      Object.keys(form.especificacionesBase).length > 0
        ? form.especificacionesBase
        : undefined;

    const payload = {
      marcaId: Number(form.marcaId) || form.marcaId,
      categoriaBienId: Number(form.categoriaBienId) || form.categoriaBienId,
      nombre: form.nombre.trim(),
      ...(form.codigoFabricante.trim()
        ? { codigoFabricante: form.codigoFabricante.trim() }
        : {}),
      ...(form.descripcion.trim()
        ? { descripcion: form.descripcion.trim() }
        : {}),
      ...(especificacionesBase !== undefined ? { especificacionesBase } : {}),
      activo: Boolean(form.activo),
    };

    try {
      if (editId) await modelos.update(editId, payload);
      else await modelos.create(payload);
      showSuccess(
        editId
          ? "Modelo actualizado correctamente"
          : "Modelo creado correctamente",
      );
      setEditId(null);
      setForm(INITIAL_FORM);
    } catch (err) {
      showError("Error al guardar modelo", extractErrorMessage(err));
    }
  }

  function handleFiltroMarca(marcaId) {
    setFiltroMarcaId(marcaId);
    modelos.setFilters({ marcaId: marcaId || undefined }).catch(() => {});
  }

  async function handleActivar(id) {
    const ok = await confirmAction({
      title: "¿Activar modelo?",
      text: "Se habilitará este modelo en el catálogo.",
      confirmText: "Sí, activar",
    });
    if (!ok) return;
    try {
      await modelos.activar(id);
      showSuccess("Modelo activado correctamente");
    } catch (err) {
      showError("Error al activar modelo", extractErrorMessage(err));
    }
  }

  async function handleDesactivar(id) {
    const ok = await confirmAction({
      title: "¿Desactivar modelo?",
      text: "Se deshabilitará este modelo del catálogo activo.",
      confirmText: "Sí, desactivar",
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await modelos.desactivar(id);
      showSuccess("Modelo desactivado correctamente");
    } catch (err) {
      showError("Error al desactivar modelo", extractErrorMessage(err));
    }
  }

  async function handleEliminar(id) {
    const ok = await confirmDelete("este modelo");
    if (!ok) return;
    try {
      await modelos.remove(id);
      showSuccess("Modelo eliminado correctamente");
    } catch (err) {
      showError("Error al eliminar modelo", extractErrorMessage(err));
    }
  }

  function getMarcaNombre(row) {
    if (row.marca?.nombre) return row.marca.nombre;
    const found = marcas.data.find(
      (m) => String(getEntityId(m)) === String(row.marcaId),
    );
    return found?.nombre || (row.marcaId ? `#${row.marcaId}` : "—");
  }

  function getCategoriaNombre(row) {
    if (row.categoriaBien?.nombre) return row.categoriaBien.nombre;
    const found = categorias.data.find(
      (c) => String(getEntityId(c)) === String(row.categoriaBienId),
    );
    return (
      found?.nombre || (row.categoriaBienId ? `#${row.categoriaBienId}` : "—")
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Catálogo base"
        title="Modelos"
        description="Catálogo de modelos técnicos clasificados por marca y categoría de bien."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            <select
              aria-label="Filtrar por marca"
              value={filtroMarcaId}
              onChange={(e) => handleFiltroMarca(e.target.value)}
              className="h-8 rounded border border-outline bg-surface px-2 text-xs"
            >
              <option value="">Todas las marcas</option>
              {marcas.data.map((m) => {
                const mId = getEntityId(m);
                return (
                  <option key={mId} value={mId}>
                    {m.nombre}
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              onClick={() => {
                setFiltroMarcaId("");
                modelos
                  .setFilters({ marcaId: undefined, activo: undefined })
                  .catch(() => {});
              }}
              className={`rounded border px-3 py-1.5 text-xs ${
                modelos.params.activo === undefined
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() => {
                setFiltroMarcaId("");
                modelos
                  .setFilters({ marcaId: undefined, activo: true })
                  .catch(() => {});
              }}
              className={`rounded border px-3 py-1.5 text-xs ${
                modelos.params.activo === true
                  ? "border-primary bg-primary-container font-semibold text-primary"
                  : "border-outline bg-surface"
              }`}
            >
              Solo activos
            </button>
          </>
        }
      />

      <ErrorMessage message={formError || extractErrorMessage(modelos.error)} />
      {modelos.loading && <LoadingSpinner label="Actualizando modelos..." />}

      {(editId
        ? can(permiso(ACCIONES.EDITAR, RECURSOS.MODELO))
        : can(permiso(ACCIONES.CREAR, RECURSOS.MODELO))) && (
        <SectionCard
          title={editId ? `Editar modelo #${editId}` : "Nuevo modelo"}
          focusKey={editId}
        >
          <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-4">
            <select
              value={form.marcaId}
              onChange={(e) => setForm({ ...form, marcaId: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            >
              <option value="">Marca *</option>
              {marcas.data.map((m) => {
                const mId = getEntityId(m);
                return (
                  <option key={mId} value={mId}>
                    {m.nombre}
                  </option>
                );
              })}
            </select>
            <select
              value={form.categoriaBienId}
              onChange={(e) =>
                setForm({ ...form, categoriaBienId: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            >
              <option value="">Categoría de bien *</option>
              {categorias.data.map((c) => {
                const cId = getEntityId(c);
                return (
                  <option key={cId} value={cId}>
                    {c.nombre}
                  </option>
                );
              })}
            </select>
            <input
              placeholder="Nombre *"
              value={form.nombre}
              onChange={(e) => setForm({ ...form, nombre: e.target.value })}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            />
            <input
              placeholder="Código fabricante"
              value={form.codigoFabricante}
              onChange={(e) =>
                setForm({ ...form, codigoFabricante: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              placeholder="Descripción"
              value={form.descripcion}
              onChange={(e) =>
                setForm({ ...form, descripcion: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs md:col-span-3"
            />
            <label className="flex h-9 items-center gap-2 rounded border border-outline bg-surface px-2 text-xs text-on-surface">
              <input
                type="checkbox"
                checked={form.activo}
                onChange={(e) => setForm({ ...form, activo: e.target.checked })}
              />
              Activo
            </label>
            <KeyValueEditor
              label="Especificaciones base (opcional)"
              value={form.especificacionesBase}
              onChange={(val) =>
                setForm({ ...form, especificacionesBase: val })
              }
              keyPlaceholder="Ej: RAM, Disco, Procesador"
              valuePlaceholder="Ej: 16GB, 512GB SSD"
              notesPlaceholder="Notas o descripción libre del modelo (opcional)"
              className="md:col-span-4"
            />
            <div className="flex gap-2 md:col-span-4">
              <button
                type="submit"
                disabled={modelos.mutating || modelos.loading}
                className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                {editId ? "Guardar cambios" : "Crear modelo"}
              </button>
              {editId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditId(null);
                    setForm(INITIAL_FORM);
                    setFormError("");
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

      <SectionCard title="Listado de modelos">
        <DataTable
          columns={[
            { key: "nombre", label: "Nombre" },
            { key: "marca", label: "Marca", render: getMarcaNombre },
            { key: "categoria", label: "Categoría", render: getCategoriaNombre },
            {
              key: "codigoFabricante",
              label: "Cód. fabricante",
              render: (r) => r.codigoFabricante || "—",
            },
            { key: "estado", label: "Estado", render: formatEstadoActivo },
          ]}
          rows={modelos.data}
          renderActions={(r) => {
            const id = getEntityId(r);
            const estaActivo = r.activo !== false;
            return (
              <>
                {can(permiso(ACCIONES.EDITAR, RECURSOS.MODELO)) && (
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
                {can(permiso(ACCIONES.BORRAR, RECURSOS.MODELO)) && (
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
          pagination={modelos.pagination}
          onPageChange={modelos.setPage}
          onLimitChange={modelos.setLimit}
          loading={modelos.loading}
        />
      </SectionCard>
    </div>
  );
}
