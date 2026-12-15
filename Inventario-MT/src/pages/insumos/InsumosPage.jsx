// Catálogo de insumos y consumibles: gestión de alta, edición, tóners y compatibilidad con modelos.
import { useMemo, useState } from "react";
import {
  useCategoriaBien,
  useCompatibilidadModeloInsumo,
  useInsumo,
  useMarca,
  useModelo,
} from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  TIPO_IMPRESION_BADGE_CLASSES,
  TIPO_IMPRESION_LABELS,
  TIPO_INSUMO_BADGE_CLASSES,
  TIPO_INSUMO_LABELS,
} from "@/domain";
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
import SearchableSelect from "@/components/base/SearchableSelect";
import RowActionMenu from "@/components/base/RowActionMenu";
import TableToolbar from "@/components/base/TableToolbar";
import CategoriaSubcategoriaFilter from "@/components/base/CategoriaSubcategoriaFilter";
import {
  INSUMO_SORT_OPTIONS,
  NATURALEZAS_INSUMO,
  buildCategoriaFilterParams,
  buildCategoriaMap,
  resolveCategoriaDisplay,
} from "@/components/base/categoriaFilterUtils";
import InsumoFormFields from "@/components/insumos/InsumoFormFields";
import {
  INITIAL_INSUMO_FORM,
  validateAndBuildInsumoPayload,
} from "@/components/insumos/insumoFormUtils";
import {
  confirmAction,
  confirmDelete,
  showError,
  showSuccess,
} from "@/utils/alerts";

const INITIAL_COMPAT_FORM = {
  modeloId: "",
  observaciones: "",
};

export function Component() {
  const { can } = useAuth();
  const insumos = useInsumo({
    autoFetch: true,
    initialParams: { activo: true, page: 1, limit: 10 },
  });
  const categorias = useCategoriaBien({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const marcas = useMarca({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const modelos = useModelo({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const compatibilidades = useCompatibilidadModeloInsumo({ autoFetch: false });

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
  const [editingTarget, setEditingTarget] = useState(null);
  const [form, setForm] = useState(INITIAL_INSUMO_FORM);
  const [formError, setFormError] = useState("");
  const [filtroVista, setFiltroVista] = useState("activos");
  const [categoriaFilter, setCategoriaFilter] = useState({
    categoriaId: "",
    subcategoriaId: "",
  });

  const categoriaMap = useMemo(
    () => buildCategoriaMap(categorias.data),
    [categorias.data],
  );

  const categoriaFilterParams = useMemo(
    () =>
      buildCategoriaFilterParams(categoriaFilter, categorias.data, {
        includeUndefined: true,
      }),
    [categoriaFilter, categorias.data],
  );

  function handleCategoriaFilterChange(next) {
    setCategoriaFilter(next);
    insumos
      .setFilters(
        buildCategoriaFilterParams(next, categorias.data, {
          includeUndefined: true,
        }),
      )
      .catch(() => {});
  }

  const [selectedInsumo, setSelectedInsumo] = useState(null);
  const [compatForm, setCompatForm] = useState(INITIAL_COMPAT_FORM);
  const [compatError, setCompatError] = useState("");

  const modelosCompatOptions = useMemo(
    () =>
      modelos.data.map((m) => {
        const mId = getEntityId(m);
        const marcaNombre =
          m.marca?.nombre ||
          marcas.data.find(
            (ma) => String(getEntityId(ma)) === String(m.marcaId),
          )?.nombre;
        return {
          value: String(mId),
          label: marcaNombre ? `${marcaNombre} ${m.nombre}` : m.nombre || `#${mId}`,
        };
      }),
    [modelos.data, marcas.data],
  );

  const editingLabel = [
    editingTarget?.codigo || form.codigo.trim(),
    editingTarget?.nombre || form.nombre.trim(),
  ]
    .filter(Boolean)
    .join(" — ");

  function handleLimpiar() {
    setEditId(null);
    setEditingTarget(null);
    setForm(INITIAL_INSUMO_FORM);
    setFormError("");
    setShowForm(false);
  }

  function handleNuevoInsumo() {
    if (showForm && !editId) {
      handleLimpiar();
      return;
    }
    setEditId(null);
    setEditingTarget(null);
    setForm(INITIAL_INSUMO_FORM);
    setFormError("");
    setShowForm(true);
  }

  function handleEditar(row) {
    setEditId(getEntityId(row));
    setEditingTarget({
      codigo: row.codigo ?? "",
      nombre: row.nombre ?? "",
    });
    setForm({
      codigo: row.codigo ?? "",
      nombre: row.nombre ?? "",
      descripcion: row.descripcion ?? "",
      categoriaBienId: String(row.categoriaBienId ?? ""),
      marcaId: String(row.marcaId ?? row.modelo?.marcaId ?? ""),
      modeloId: String(row.modeloId ?? ""),
      unidadMedida: row.unidadMedida || "UNIDAD",
      tipoInsumo: row.tipoInsumo || "GENERAL",
      tipoImpresion: row.tipoImpresion ?? "",
      colorToner: row.colorToner ?? "",
      esGenerico: Boolean(row.esGenerico),
      stockMinimo: Number(row.stockMinimo ?? 0),
      activo: row.activo !== false,
    });
    setFormError("");
    setShowForm(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    const result = validateAndBuildInsumoPayload(form);
    if (result.error) {
      setFormError(result.error);
      return;
    }

    try {
      if (editId) await insumos.update(editId, result.payload);
      else await insumos.create(result.payload);
      showSuccess(
        editId
          ? "Insumo actualizado correctamente"
          : "Insumo creado correctamente",
      );
      handleLimpiar();
    } catch (err) {
      showError("Error al guardar insumo", extractErrorMessage(err));
    }
  }

  function handleFiltroVista(vista) {
    setFiltroVista(vista);
    if (vista === "todos") {
      insumos
        .setFilters({ activo: undefined, tipoInsumo: undefined })
        .catch(() => {});
    } else if (vista === "toners") {
      insumos
        .setFilters({ activo: undefined, tipoInsumo: "TONER_CARTUCHO" })
        .catch(() => {});
    } else {
      insumos
        .setFilters({ activo: true, tipoInsumo: undefined })
        .catch(() => {});
    }
  }

  async function handleActivar(id) {
    const ok = await confirmAction({
      title: "¿Activar insumo?",
      text: "Se habilitará este insumo en el catálogo operativo.",
      confirmText: "Sí, activar",
    });
    if (!ok) return;
    try {
      await insumos.activar(id);
      showSuccess("Insumo activado correctamente");
    } catch (err) {
      showError("Error al activar insumo", extractErrorMessage(err));
    }
  }

  async function handleDesactivar(id) {
    const ok = await confirmAction({
      title: "¿Desactivar insumo?",
      text: "Se deshabilitará este insumo del catálogo activo.",
      confirmText: "Sí, desactivar",
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await insumos.desactivar(id);
      showSuccess("Insumo desactivado correctamente");
    } catch (err) {
      showError("Error al desactivar insumo", extractErrorMessage(err));
    }
  }

  async function handleEliminar(id) {
    const ok = await confirmDelete("este insumo");
    if (!ok) return;
    try {
      await insumos.remove(id);
      if (selectedInsumo && String(getEntityId(selectedInsumo)) === String(id)) {
        setSelectedInsumo(null);
      }
      showSuccess("Insumo eliminado correctamente");
    } catch (err) {
      showError("Error al eliminar insumo", extractErrorMessage(err));
    }
  }

  async function handleVerCompatibilidades(row) {
    setSelectedInsumo(row);
    setCompatForm(INITIAL_COMPAT_FORM);
    setCompatError("");
    try {
      await compatibilidades.fetchPorInsumo(getEntityId(row));
    } catch (err) {
      setCompatError(extractErrorMessage(err));
    }
  }

  async function handleAgregarCompatibilidad(event) {
    event.preventDefault();
    if (!selectedInsumo) return;
    setCompatError("");

    if (!compatForm.modeloId) {
      setCompatError("Debe seleccionar un modelo compatible.");
      return;
    }

    const insumoId = getEntityId(selectedInsumo);
    const payload = {
      insumoId: Number(insumoId) || insumoId,
      modeloId: Number(compatForm.modeloId) || compatForm.modeloId,
      ...(compatForm.observaciones.trim()
        ? { observaciones: compatForm.observaciones.trim() }
        : {}),
    };

    try {
      await compatibilidades.create(payload);
      showSuccess("Compatibilidad agregada correctamente");
      setCompatForm(INITIAL_COMPAT_FORM);
      await compatibilidades.fetchPorInsumo(insumoId);
    } catch (err) {
      showError("Error al agregar compatibilidad", extractErrorMessage(err));
    }
  }

  async function handleEliminarCompatibilidad(id) {
    const ok = await confirmDelete("esta compatibilidad");
    if (!ok) return;
    try {
      await compatibilidades.remove(id);
      showSuccess("Compatibilidad eliminada correctamente");
    } catch (err) {
      showError("Error al eliminar compatibilidad", extractErrorMessage(err));
    }
  }

  function renderCategoriaCell(row) {
    const cat = resolveCategoriaDisplay(row, categoriaMap);
    if (!cat.label) return "—";
    if (cat.categoriaGeneral && cat.subcategoria) {
      return (
        <div>
          <div className="font-medium">{cat.subcategoria}</div>
          <div className="text-[11px] text-on-surface-variant">
            {cat.categoriaGeneral}
          </div>
        </div>
      );
    }
    return cat.label;
  }

  function getModeloLabel(modeloId, modeloObj) {
    if (modeloObj?.nombre) {
      const marcaNombre = modeloObj.marca?.nombre;
      return marcaNombre ? `${marcaNombre} ${modeloObj.nombre}` : modeloObj.nombre;
    }
    const found = modelos.data.find(
      (m) => String(getEntityId(m)) === String(modeloId),
    );
    if (!found) return modeloId ? `#${modeloId}` : "—";
    const marca = marcas.data.find(
      (ma) => String(getEntityId(ma)) === String(found.marcaId),
    );
    return marca?.nombre ? `${marca.nombre} ${found.nombre}` : found.nombre;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Insumos"
        title="Insumos y Consumibles"
        description="Catálogo de insumos, tóners y consumibles con control de stock mínimo y compatibilidad con modelos."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            <button
              type="button"
              onClick={() => handleFiltroVista("todos")}
              className={`rounded border px-3 py-1.5 text-xs ${
                filtroVista === "todos"
                  ? "border-primary bg-primary-container text-primary font-semibold"
                  : "border-outline bg-surface"
              }`}
            >
              Todos
            </button>
            <button
              type="button"
              onClick={() => handleFiltroVista("activos")}
              className={`rounded border px-3 py-1.5 text-xs ${
                filtroVista === "activos"
                  ? "border-primary bg-primary-container text-primary font-semibold"
                  : "border-outline bg-surface"
              }`}
            >
              Solo activos
            </button>
            <button
              type="button"
              onClick={() => handleFiltroVista("toners")}
              className={`rounded border px-3 py-1.5 text-xs ${
                filtroVista === "toners"
                  ? "border-primary bg-primary-container text-primary font-semibold"
                  : "border-outline bg-surface"
              }`}
            >
              Solo tóners
            </button>
          </>
        }
      />

      <ErrorMessage message={formError || extractErrorMessage(insumos.error)} />
      {insumos.mutating && <LoadingSpinner label="Actualizando insumos..." />}

      {showForm &&
        (editId
          ? can(permiso(ACCIONES.EDITAR, RECURSOS.INSUMO))
          : can(permiso(ACCIONES.CREAR, RECURSOS.INSUMO))) && (
        <SectionCard
          title={
            editId
              ? editingLabel
                ? `Editar insumo: ${editingLabel}`
                : "Editar insumo"
              : "Nuevo insumo"
          }
          focusKey={editId || "nuevo-insumo"}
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
            <InsumoFormFields
              key={editId || "nuevo"}
              form={form}
              setForm={setForm}
              categorias={categorias}
              marcas={marcas}
              modelos={modelos}
              disabled={insumos.mutating}
              showActivo
            />

            <div className="flex items-center gap-2 md:col-span-4">
              <button
                type="submit"
                disabled={insumos.mutating}
                className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                {insumos.mutating && <ButtonSpinner />}
                <span>
                  {insumos.mutating
                    ? "Guardando..."
                    : editId
                      ? "Guardar cambios"
                      : "Crear insumo"}
                </span>
              </button>
              <button
                type="button"
                onClick={handleLimpiar}
                className="h-9 rounded border border-outline bg-surface px-3 text-xs"
              >
                Cancelar
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      <SectionCard
        title="Listado de insumos"
        subtitle={`${insumos.pagination?.total ?? insumos.data.length} registros`}
        actions={
          can(permiso(ACCIONES.CREAR, RECURSOS.INSUMO)) ? (
            <button
              type="button"
              onClick={handleNuevoInsumo}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              {showForm && !editId ? "Cerrar formulario" : "+ Nuevo insumo"}
            </button>
          ) : null
        }
      >
        <TableToolbar
          crud={insumos}
          searchFields={["codigo", "nombre", "descripcion"]}
          searchPlaceholder="Buscar por código, nombre o descripción..."
          sortOptions={INSUMO_SORT_OPTIONS}
          defaultOrder="nombre"
          extraFilters={categoriaFilterParams}
          hasExtraFilters={Boolean(categoriaFilter.categoriaId)}
          onResetExtraFilters={() =>
            setCategoriaFilter({ categoriaId: "", subcategoriaId: "" })
          }
        >
          <CategoriaSubcategoriaFilter
            categorias={categorias.data}
            naturalezas={NATURALEZAS_INSUMO}
            categoriaId={categoriaFilter.categoriaId}
            subcategoriaId={categoriaFilter.subcategoriaId}
            onChange={handleCategoriaFilterChange}
          />
        </TableToolbar>
        <DataTable
          rows={insumos.data}
          loading={insumos.loading}
          emptyMessage="No hay insumos registrados para el filtro seleccionado."
          columns={[
            {
              key: "codigo",
              header: "Código",
              render: (r) => (
                <span className="font-mono text-xs font-semibold">
                  {r.codigo || "—"}
                </span>
              ),
            },
            {
              key: "nombre",
              header: "Insumo",
              render: (r) => (
                <div>
                  <div className="font-medium">{r.nombre || "—"}</div>
                  {r.descripcion && (
                    <div className="text-[11px] text-on-surface-variant">
                      {r.descripcion}
                    </div>
                  )}
                </div>
              ),
            },
            {
              key: "tipoInsumo",
              header: "Tipo",
              render: (r) => (
                <div className="flex flex-wrap items-center gap-1">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      TIPO_INSUMO_BADGE_CLASSES[r.tipoInsumo] ||
                      "border border-outline bg-surface-container text-on-surface"
                    }`}
                  >
                    {TIPO_INSUMO_LABELS[r.tipoInsumo] || r.tipoInsumo || "—"}
                  </span>
                  {r.tipoImpresion && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        TIPO_IMPRESION_BADGE_CLASSES[r.tipoImpresion] ||
                        "border border-outline bg-surface-container text-on-surface"
                      }`}
                    >
                      {TIPO_IMPRESION_LABELS[r.tipoImpresion] || r.tipoImpresion}
                    </span>
                  )}
                </div>
              ),
            },
            {
              key: "categoriaBienId",
              header: "Categoría / Subcategoría",
              render: (r) => renderCategoriaCell(r),
            },
            {
              key: "stockMinimo",
              header: "Stock mín.",
              render: (r) =>
                `${r.stockMinimo ?? 0} ${r.unidadMedida || "UNIDAD"}`,
            },
            {
              key: "activo",
              header: "Estado",
              render: (r) => formatEstadoActivo(r),
            },
          ]}
          actionsWidthClass="w-52"
          renderActions={(r) => {
            const id = getEntityId(r);
            const canEdit = can(permiso(ACCIONES.EDITAR, RECURSOS.INSUMO));
            const canDelete = can(permiso(ACCIONES.BORRAR, RECURSOS.INSUMO));
            return (
              <>
                <button
                  type="button"
                  onClick={() => handleVerCompatibilidades(r)}
                  className="rounded border border-primary px-2 py-1 text-xs text-primary hover:bg-primary-container"
                >
                  Compatibilidades
                </button>
                <RowActionMenu
                  items={[
                    canEdit && {
                      label: "Editar",
                      onClick: () => handleEditar(r),
                    },
                    canEdit &&
                      (r.activo === false
                        ? {
                            label: "Activar",
                            onClick: () => handleActivar(id),
                          }
                        : {
                            label: "Desactivar",
                            onClick: () => handleDesactivar(id),
                          }),
                    canDelete && {
                      label: "Eliminar",
                      variant: "danger",
                      onClick: () => handleEliminar(id),
                    },
                  ]}
                />
              </>
            );
          }}
        />
        <Pagination
          pagination={insumos.pagination}
          onPageChange={insumos.setPage}
          onLimitChange={insumos.setLimit}
          loading={insumos.loading}
        />
      </SectionCard>

      {selectedInsumo && (
        <SectionCard
          title={`Compatibilidades de ${selectedInsumo.codigo} — ${selectedInsumo.nombre}`}
          subtitle={`${compatibilidades.data.length} modelos compatibles`}
          focusKey={selectedInsumo.id ?? selectedInsumo.codigo}
          actions={
            <button
              type="button"
              onClick={() => setSelectedInsumo(null)}
              className="rounded border border-outline bg-surface px-3 py-1 text-xs"
            >
              Cerrar panel
            </button>
          }
        >
          <div className="space-y-4">
            <ErrorMessage
              message={compatError || extractErrorMessage(compatibilidades.error)}
            />
            {compatibilidades.loading && (
              <LoadingSpinner label="Cargando compatibilidades..." />
            )}

            {can(permiso(ACCIONES.CREAR, RECURSOS.COMPATIBILIDAD_MODELO_INSUMO)) && (
              <form
                onSubmit={handleAgregarCompatibilidad}
                className="grid gap-3 md:grid-cols-4"
              >
                <SearchableSelect
                  value={compatForm.modeloId}
                  onChange={(val) =>
                    setCompatForm({ ...compatForm, modeloId: val })
                  }
                  options={modelosCompatOptions}
                  placeholder="Seleccionar modelo *"
                  emptyMessage="Sin modelos coincidentes"
                  required
                />
                <input
                  placeholder="Observaciones (opcional)"
                  value={compatForm.observaciones}
                  onChange={(e) =>
                    setCompatForm({
                      ...compatForm,
                      observaciones: e.target.value,
                    })
                  }
                  className="h-9 rounded border border-outline bg-surface px-2 text-xs md:col-span-2"
                />
                <button
                  type="submit"
                  className="h-9 rounded bg-primary px-4 text-xs font-semibold text-on-primary"
                >
                  Agregar compatibilidad
                </button>
              </form>
            )}

            <DataTable
              rows={compatibilidades.data}
            loading={compatibilidades.loading}
              emptyMessage="Este insumo aún no tiene modelos compatibles asociados."
              columns={[
                {
                  key: "modeloId",
                  header: "Modelo compatible",
                  render: (c) => getModeloLabel(c.modeloId, c.modelo),
                },
                {
                  key: "observaciones",
                  header: "Observaciones",
                  render: (c) => c.observaciones || "—",
                },
              ]}
              renderActions={(c) =>
                can(
                  permiso(
                    ACCIONES.BORRAR,
                    RECURSOS.COMPATIBILIDAD_MODELO_INSUMO,
                  ),
                ) ? (
                  <button
                    type="button"
                    onClick={() =>
                      handleEliminarCompatibilidad(getEntityId(c))
                    }
                    className="rounded border border-error px-2 py-1 text-xs text-error hover:bg-error-container"
                  >
                    Quitar
                  </button>
                ) : null
              }
            />
            <Pagination
              size="small"
              pagination={compatibilidades.pagination}
              onPageChange={compatibilidades.setPage}
              loading={compatibilidades.loading}
            />
          </div>
        </SectionCard>
      )}
    </div>
  );
}
