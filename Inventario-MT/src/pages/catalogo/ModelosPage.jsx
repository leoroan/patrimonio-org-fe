// Catálogo de modelos: vincula marcas y categorías de bien con especificaciones base opcionales.
import { useMemo, useState } from "react";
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
import ButtonSpinner from "@/components/base/ButtonSpinner";
import RowActionMenu from "@/components/base/RowActionMenu";
import Pagination from "@/components/base/Pagination";
import KeyValueEditor from "@/components/base/KeyValueEditor";
import SearchableSelect from "@/components/base/SearchableSelect";
import TableToolbar from "@/components/base/TableToolbar";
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

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState(INITIAL_FORM);
  const [selectedCategoriaPadreId, setSelectedCategoriaPadreId] = useState("");
  const [selectedModelo, setSelectedModelo] = useState(null);
  const [formError, setFormError] = useState("");
  const [filtroMarcaId, setFiltroMarcaId] = useState("");

  const marcasOptions = useMemo(
    () =>
      marcas.data.map((m) => ({
        value: String(getEntityId(m)),
        label: m.nombre || `Marca #${getEntityId(m)}`,
      })),
    [marcas.data],
  );

  const categoriasPrimariasOptions = useMemo(
    () =>
      categorias.data
        .filter((c) => !c.categoriaPadreId)
        .map((c) => ({
          value: String(getEntityId(c)),
          label: c.nombre || `Categoría #${getEntityId(c)}`,
        })),
    [categorias.data],
  );

  const subcategoriasOptions = useMemo(() => {
    if (!selectedCategoriaPadreId) return [];
    return categorias.data
      .filter(
        (c) =>
          String(c.categoriaPadreId ?? "") === String(selectedCategoriaPadreId),
      )
      .map((c) => ({
        value: String(getEntityId(c)),
        label: c.nombre || `Subcategoría #${getEntityId(c)}`,
      }));
  }, [categorias.data, selectedCategoriaPadreId]);

  function handleLimpiar() {
    setEditId(null);
    setForm(INITIAL_FORM);
    setSelectedCategoriaPadreId("");
    setFormError("");
    setShowForm(false);
  }

  function handleNuevoModelo() {
    if (showForm && !editId) {
      handleLimpiar();
      return;
    }
    setEditId(null);
    setForm(INITIAL_FORM);
    setSelectedCategoriaPadreId("");
    setFormError("");
    setShowForm(true);
  }

  function handleChangeCategoriaPadre(padreId) {
    setSelectedCategoriaPadreId(padreId);
    if (!padreId) {
      setForm((prev) => ({ ...prev, categoriaBienId: "" }));
      return;
    }
    const tieneHijas = categorias.data.some(
      (c) => String(c.categoriaPadreId ?? "") === String(padreId),
    );
    setForm((prev) => ({
      ...prev,
      categoriaBienId: tieneHijas ? "" : padreId,
    }));
  }

  function parseSpecs(raw) {
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      return raw;
    }
    if (typeof raw === "string" && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed)
          ? parsed
          : { notas: raw.trim() };
      } catch {
        return { notas: raw.trim() };
      }
    }
    return undefined;
  }

  function handleEditar(row) {
    setEditId(getEntityId(row));
    const specs = parseSpecs(row.especificacionesBase);
    const catId = String(row.categoriaBienId ?? "");
    const catObj = categorias.data.find(
      (c) => String(getEntityId(c)) === catId,
    );
    setSelectedCategoriaPadreId(
      catObj?.categoriaPadreId ? String(catObj.categoriaPadreId) : catId,
    );
    setForm({
      marcaId: String(row.marcaId ?? ""),
      categoriaBienId: catId,
      nombre: row.nombre ?? "",
      codigoFabricante: row.codigoFabricante ?? "",
      descripcion: row.descripcion ?? "",
      especificacionesBase: specs,
      activo: row.activo !== false,
    });
    setFormError("");
    setShowForm(true);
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
      handleLimpiar();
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
            <SearchableSelect
              value={filtroMarcaId}
              onChange={(val) => handleFiltroMarca(val)}
              options={marcasOptions}
              placeholder="Todas las marcas"
              emptyMessage="Sin marcas coincidentes"
              className="w-48"
            />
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
      {modelos.mutating && <LoadingSpinner label="Actualizando modelos..." />}

      {showForm &&
        (editId
          ? can(permiso(ACCIONES.EDITAR, RECURSOS.MODELO))
          : can(permiso(ACCIONES.CREAR, RECURSOS.MODELO))) && (
          <SectionCard
            title={editId ? `Editar modelo #${editId}` : "Nuevo modelo"}
            focusKey={editId || "nuevo-modelo"}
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
              <SearchableSelect
                value={form.marcaId}
                onChange={(val) => setForm({ ...form, marcaId: val })}
                options={marcasOptions}
                placeholder="Marca *"
                emptyMessage="Sin marcas coincidentes"
                required
              />
              <SearchableSelect
                value={selectedCategoriaPadreId}
                onChange={handleChangeCategoriaPadre}
                options={categoriasPrimariasOptions}
                placeholder="Categoría primaria *"
                emptyMessage="Sin categorías primarias"
                required
              />
              {subcategoriasOptions.length > 0 && (
                <SearchableSelect
                  value={form.categoriaBienId}
                  onChange={(val) => setForm({ ...form, categoriaBienId: val })}
                  options={subcategoriasOptions}
                  placeholder="Subcategoría *"
                  emptyMessage="Sin subcategorías coincidentes"
                  required
                />
              )}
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
                  onChange={(e) =>
                    setForm({ ...form, activo: e.target.checked })
                  }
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
              <div className="flex justify-end gap-2 md:col-span-4">
                <button
                  type="submit"
                  disabled={modelos.mutating || modelos.loading}
                  className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
                >
                  {modelos.mutating && <ButtonSpinner />}
                  <span>
                    {modelos.mutating
                      ? "Guardando..."
                      : editId
                        ? "Guardar cambios"
                        : "Crear modelo"}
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
        title="Listado de modelos"
        actions={
          can(permiso(ACCIONES.CREAR, RECURSOS.MODELO)) ? (
            <button
              type="button"
              onClick={handleNuevoModelo}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              {showForm && !editId ? "Cerrar formulario" : "+ Nuevo modelo"}
            </button>
          ) : null
        }
      >
        <TableToolbar
          crud={modelos}
          searchFields={["nombre"]}
          searchPlaceholder="Buscar por nombre..."
          sortOptions={[
            { value: "nombre", label: "Nombre" },
            { value: "activo", label: "Estado" },
          ]}
          defaultOrder="nombre"
          extraFilters={{ marcaId: filtroMarcaId || undefined }}
          hasExtraFilters={Boolean(filtroMarcaId)}
          onResetExtraFilters={() => setFiltroMarcaId("")}
        />
        <DataTable
          actionsWidthClass="w-44"
          columns={[
            { key: "nombre", label: "Nombre" },
            { key: "marca", label: "Marca", render: getMarcaNombre },
            {
              key: "categoria",
              label: "Categoría",
              render: getCategoriaNombre,
            },
            {
              key: "codigoFabricante",
              label: "Cód. fabricante",
              render: (r) => r.codigoFabricante || "—",
            },
            { key: "estado", label: "Estado", render: formatEstadoActivo },
          ]}
          rows={modelos.data}
          loading={modelos.loading}
          renderActions={(r) => {
            const id = getEntityId(r);
            const estaActivo = r.activo !== false;
            const canEdit = can(permiso(ACCIONES.EDITAR, RECURSOS.MODELO));
            const canDelete = can(permiso(ACCIONES.BORRAR, RECURSOS.MODELO));
            const menuItems = [
              canEdit &&
                (estaActivo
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
                <button
                  type="button"
                  onClick={() => setSelectedModelo(r)}
                  className={`whitespace-nowrap rounded border px-2 py-1 text-xs ${
                    selectedModelo &&
                    String(getEntityId(selectedModelo)) === String(id)
                      ? "border-primary bg-primary font-semibold text-on-primary"
                      : "border-primary text-primary hover:bg-primary-container"
                  }`}
                >
                  Detalle
                </button>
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
          pagination={modelos.pagination}
          onPageChange={modelos.setPage}
          onLimitChange={modelos.setLimit}
          loading={modelos.loading}
        />
      </SectionCard>

      {selectedModelo && (
        <SectionCard
          title={`Detalle del modelo: ${selectedModelo.nombre}`}
          focusKey={getEntityId(selectedModelo) || selectedModelo.nombre}
          actions={
            <div className="flex items-center gap-2">
              {can(permiso(ACCIONES.EDITAR, RECURSOS.MODELO)) && (
                <button
                  type="button"
                  onClick={() => handleEditar(selectedModelo)}
                  className="inline-flex h-8 min-w-24 items-center justify-center rounded border border-primary px-3 text-xs font-semibold text-primary hover:bg-primary-container"
                >
                  Editar
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedModelo(null)}
                className="inline-flex h-8 min-w-24 items-center justify-center rounded border border-outline bg-surface px-3 text-xs font-semibold text-on-surface hover:bg-surface-container"
              >
                Cerrar
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Marca", getMarcaNombre(selectedModelo)],
                ["Categoría", getCategoriaNombre(selectedModelo)],
                ["Código fabricante", selectedModelo.codigoFabricante || "—"],
                ["Estado", formatEstadoActivo(selectedModelo)],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="rounded border border-outline-variant px-3 py-2"
                >
                  <p className="text-on-surface-variant">{label}</p>
                  <p className="text-sm font-medium">{value}</p>
                </div>
              ))}
            </div>

            {selectedModelo.descripcion && (
              <div className="rounded border border-outline-variant px-3 py-2 text-xs">
                <p className="text-on-surface-variant">Descripción</p>
                <p className="mt-0.5 text-sm">{selectedModelo.descripcion}</p>
              </div>
            )}

            <div className="rounded border border-outline-variant">
              <div className="border-b border-outline-variant bg-surface-container-low px-3 py-2">
                <p className="text-xs font-semibold text-on-surface">
                  Especificaciones base
                </p>
              </div>
              {(() => {
                const specs = parseSpecs(selectedModelo.especificacionesBase);
                const entries = specs ? Object.entries(specs) : [];
                if (entries.length === 0) {
                  return (
                    <p className="p-3 text-xs text-on-surface-variant">
                      Sin especificaciones registradas.
                    </p>
                  );
                }
                return (
                  <dl className="grid divide-y divide-outline-variant sm:grid-cols-2 sm:divide-y-0">
                    {entries.map(([key, val]) => (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-4 border-b border-outline-variant px-3 py-2 text-xs"
                      >
                        <dt className="font-medium text-on-surface-variant">
                          {key}
                        </dt>
                        <dd className="text-right font-semibold text-on-surface">
                          {typeof val === "object" && val !== null
                            ? JSON.stringify(val)
                            : String(val ?? "—")}
                        </dd>
                      </div>
                    ))}
                  </dl>
                );
              })()}
            </div>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
