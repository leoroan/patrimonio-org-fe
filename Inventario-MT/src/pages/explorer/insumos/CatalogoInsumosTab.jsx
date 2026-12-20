// Pestaña de Catálogo de Insumos en Modo Fácil: alta/edición con InsumoFormFields y listado filtrable.
import { useMemo, useState } from "react";
import {
  useCategoriaBien,
  useInsumo,
  useMarca,
  useModelo,
} from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { PERMISOS } from "@/domain/permissions";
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
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
import Pagination from "@/components/base/Pagination";
import ButtonSpinner from "@/components/base/ButtonSpinner";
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
import { confirmAction, showError, showSuccess } from "@/utils/alerts";

export default function CatalogoInsumosTab({
  canCrearInsumo,
  canEditarInsumo,
  canCambiarEstadoInsumo,
}) {
  const { can } = useAuth();
  const canVerCategoria = can(PERMISOS.CATEGORIA_BIEN.VER);
  const canVerMarca = can(PERMISOS.MARCA.VER);
  const canVerModelo = can(PERMISOS.MODELO.VER);

  const insumos = useInsumo({
    autoFetch: true,
    initialParams: { activo: true, page: 1, limit: 10 },
  });
  const categorias = useCategoriaBien({
    autoFetch: canVerCategoria,
    initialParams: { noPagination: true },
  });
  const marcas = useMarca({
    autoFetch: canVerMarca,
    initialParams: { noPagination: true },
  });
  const modelos = useModelo({
    autoFetch: canVerModelo,
    initialParams: { noPagination: true },
  });

  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState(null);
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

  function handleLimpiar() {
    setEditId(null);
    setForm(INITIAL_INSUMO_FORM);
    setFormError("");
    setShowForm(false);
  }

  function handleNuevo() {
    if (showForm && !editId) {
      handleLimpiar();
      return;
    }
    setEditId(null);
    setForm(INITIAL_INSUMO_FORM);
    setFormError("");
    setShowForm(true);
  }

  function handleEditar(row) {
    setEditId(getEntityId(row));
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

  async function handleToggleActivo(row) {
    const id = getEntityId(row);
    const estaActivo = row.activo !== false;
    const ok = await confirmAction({
      title: estaActivo ? "¿Desactivar insumo?" : "¿Activar insumo?",
      text: estaActivo
        ? "Se deshabilitará este insumo del catálogo activo."
        : "Se habilitará este insumo en el catálogo operativo.",
      confirmText: estaActivo ? "Sí, desactivar" : "Sí, activar",
      icon: estaActivo ? "warning" : "question",
      danger: estaActivo,
    });
    if (!ok) return;

    try {
      if (estaActivo) await insumos.desactivar(id);
      else await insumos.activar(id);
      showSuccess(
        estaActivo
          ? "Insumo desactivado correctamente"
          : "Insumo activado correctamente",
      );
    } catch (err) {
      showError("Error al cambiar estado del insumo", extractErrorMessage(err));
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

  return (
    <div className="space-y-4">
      <ErrorMessage message={formError || extractErrorMessage(insumos.error)} />

      {showForm && (editId ? canEditarInsumo : canCrearInsumo) && (
        <SectionCard
          title={editId ? "Editar insumo" : "Nuevo insumo"}
          subtitle="Podés crear marcas y modelos en línea sin salir del formulario."
          focusKey={editId || "easy-nuevo-insumo"}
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
        title="Catálogo de insumos y consumibles"
        subtitle={`${insumos.pagination?.total ?? insumos.data.length} registros`}
        actions={
          canCrearInsumo ? (
            <button
              type="button"
              onClick={handleNuevo}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              {showForm && !editId ? "Cerrar formulario" : "+ Nuevo insumo"}
            </button>
          ) : null
        }
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleFiltroVista("activos")}
            className={`h-8 rounded border px-3 text-xs ${
              filtroVista === "activos"
                ? "border-primary bg-primary-container font-semibold text-primary"
                : "border-outline bg-surface"
            }`}
          >
            Solo activos
          </button>
          <button
            type="button"
            onClick={() => handleFiltroVista("todos")}
            className={`h-8 rounded border px-3 text-xs ${
              filtroVista === "todos"
                ? "border-primary bg-primary-container font-semibold text-primary"
                : "border-outline bg-surface"
            }`}
          >
            Todos
          </button>
          <button
            type="button"
            onClick={() => handleFiltroVista("toners")}
            className={`h-8 rounded border px-3 text-xs ${
              filtroVista === "toners"
                ? "border-primary bg-primary-container font-semibold text-primary"
                : "border-outline bg-surface"
            }`}
          >
            Solo tóners
          </button>
        </div>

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
          {canVerCategoria && (
            <CategoriaSubcategoriaFilter
              categorias={categorias.data}
              naturalezas={NATURALEZAS_INSUMO}
              categoriaId={categoriaFilter.categoriaId}
              subcategoriaId={categoriaFilter.subcategoriaId}
              onChange={handleCategoriaFilterChange}
            />
          )}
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
          renderActions={
            canEditarInsumo || canCambiarEstadoInsumo
              ? (r) => (
                  <>
                    {canEditarInsumo && (
                      <button
                        type="button"
                        onClick={() => handleEditar(r)}
                        className="rounded border border-outline px-2 py-1 text-xs hover:bg-surface-container"
                      >
                        Editar
                      </button>
                    )}
                    {canCambiarEstadoInsumo && (
                      <button
                        type="button"
                        onClick={() => handleToggleActivo(r)}
                        className="rounded border border-outline px-2 py-1 text-xs hover:bg-surface-container"
                      >
                        {r.activo === false ? "Activar" : "Desactivar"}
                      </button>
                    )}
                  </>
                )
              : undefined
          }
        />

        <Pagination
          pagination={insumos.pagination}
          onPageChange={insumos.setPage}
          onLimitChange={insumos.setLimit}
          loading={insumos.loading}
        />
      </SectionCard>
    </div>
  );
}
