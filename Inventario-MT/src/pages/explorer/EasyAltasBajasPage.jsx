// Espacio de Altas, carga por lotes, modificaciones rápidas y bajas patrimoniales en Modo Fácil.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { queryKeys } from "@/lib/queryClient";
import { extractErrorMessage, getEntityId } from "@/lib/formatters";
import {
  bienService,
  categoriaBienService,
  marcaService,
  modeloService,
  ordenCompraService,
  ubicacionService,
} from "@/services";
import { normalizeCollection } from "@/features/ui-mode/easyCatalog";
import { ModalEntregaPatrimonial } from "@/features/comprobantes";
import ModalBase from "@/features/comprobantes/components/ModalBase";
import UbicacionFisicaPicker from "@/features/comprobantes/components/UbicacionFisicaPicker";
import ErrorMessage from "@/components/ErrorMessage";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import TabBar from "@/components/base/TabBar";
import Pagination from "@/components/base/Pagination";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import SearchableSelect from "@/components/base/SearchableSelect";
import CategoriaSubcategoriaFilter from "@/components/base/CategoriaSubcategoriaFilter";
import SortControl from "@/components/base/SortControl";
import {
  BIEN_SORT_OPTIONS,
  NATURALEZAS_BIEN,
  buildCategoriaFilterParams,
  buildCategoriaMap,
  formatCategoriaLabel,
} from "@/components/base/categoriaFilterUtils";
import BienQuickModal from "@/components/Explorer/BienQuickModal";
import QuickCatalogCreateModal from "@/components/Explorer/QuickCatalogCreateModal";
import {
  CardListSkeleton,
  FetchingBadge,
} from "@/components/Explorer/ExplorerSkeletons";
import {
  formatBienSummary,
  formatUbicacionEstructura,
  unwrapEntity,
} from "@/components/Explorer/explorerUtils";
import {
  confirmBajaDefinitiva,
  showError,
  showSuccess,
  showWarning,
} from "@/utils/alerts";

const PAGE_LIMIT = 12;

const ESTADO_CHIPS = Object.freeze([
  { value: "", label: "Todos" },
  { value: "DISPONIBLE", label: "Disponibles" },
  { value: "ASIGNADO", label: "Asignados" },
  { value: "EN_REPARACION", label: "En reparación" },
  { value: "BAJA", label: "Baja" },
]);

const INITIAL_INDIVIDUAL_FORM = Object.freeze({
  numeroPatrimonio: "",
  mtEquipo: "",
  descripcion: "",
  numeroSerie: "",
  categoriaGeneralId: "",
  categoriaBienId: "",
  marcaId: "",
  modeloId: "",
  ubicacionId: "",
  remitoProveedor: "",
  ordenCompraId: "",
});

const INITIAL_LOTE_COMMON = Object.freeze({
  descripcion: "",
  categoriaGeneralId: "",
  categoriaBienId: "",
  marcaId: "",
  modeloId: "",
  ubicacionId: "",
  remitoProveedor: "",
});

function invalidateBienCaches(queryClient) {
  return Promise.allSettled([
    queryClient.invalidateQueries({ queryKey: queryKeys.all("bien") }),
    queryClient.invalidateQueries({
      queryKey: queryKeys.all("movimientobien"),
    }),
  ]);
}

let batchRowSeed = 1;
function createBatchRow(overrides = {}) {
  const uid = `row-${batchRowSeed++}`;
  return {
    uid,
    numeroPatrimonio: "",
    mtEquipo: "",
    numeroSerie: "",
    descripcion: "",
    status: "PENDING", // PENDING | RUNNING | SUCCESS | ERROR
    errorMessage: "",
    ...overrides,
  };
}

function useCatalogosAlta(
  selectedMarcaId,
  { canVerCategoria, canVerMarca, canVerModelo },
) {
  const categoriasQuery = useQuery({
    queryKey: queryKeys.list("categoriabien", { noPagination: true }),
    queryFn: ({ signal }) =>
      categoriaBienService.getAll({ noPagination: true }, { signal }),
    enabled: canVerCategoria,
    staleTime: 1000 * 60 * 10,
  });

  const marcasQuery = useQuery({
    queryKey: queryKeys.list("marca", { noPagination: true }),
    queryFn: ({ signal }) =>
      marcaService.getAll({ noPagination: true }, { signal }),
    enabled: canVerMarca,
    staleTime: 1000 * 60 * 10,
  });

  const modelosParams = useMemo(
    () => ({ marcaId: selectedMarcaId, noPagination: true }),
    [selectedMarcaId],
  );

  const modelosQuery = useQuery({
    queryKey: queryKeys.list("modelo", modelosParams),
    queryFn: ({ signal }) => modeloService.getAll(modelosParams, { signal }),
    enabled: Boolean(canVerModelo && selectedMarcaId),
    staleTime: 1000 * 60 * 10,
  });

  const categorias = useMemo(
    () => normalizeCollection(categoriasQuery.data).items,
    [categoriasQuery.data],
  );

  const marcas = useMemo(
    () => normalizeCollection(marcasQuery.data).items,
    [marcasQuery.data],
  );

  const modelos = useMemo(
    () => normalizeCollection(modelosQuery.data).items,
    [modelosQuery.data],
  );

  const categoriasGeneralesOptions = useMemo(
    () =>
      categorias
        .filter((c) => !c.categoriaPadreId)
        .map((c) => ({
          value: String(getEntityId(c)),
          label: c.nombre || `Categoría #${getEntityId(c)}`,
          sublabel: [c.codigo, c.descripcion].filter(Boolean).join(" · "),
        })),
    [categorias],
  );

  const marcasOptions = useMemo(
    () =>
      marcas.map((m) => ({
        value: String(getEntityId(m)),
        label: m.nombre || `Marca #${getEntityId(m)}`,
      })),
    [marcas],
  );

  const modelosOptions = useMemo(
    () =>
      modelos.map((m) => ({
        value: String(getEntityId(m)),
        label: m.nombre || `Modelo #${getEntityId(m)}`,
      })),
    [modelos],
  );

  return {
    categorias,
    marcas,
    categoriasGeneralesOptions,
    marcasOptions,
    modelosOptions,
    loadingCategorias: categoriasQuery.isLoading,
    loadingMarcas: marcasQuery.isLoading,
    loadingModelos: modelosQuery.isLoading,
  };
}

function AltaIndividualTab({
  canVerCategoria,
  canVerMarca,
  canVerModelo,
  canCrearCategoria,
  canCrearMarca,
  canCrearModelo,
  canVerOrdenCompra,
  canCrearAsignacion,
  onAssignCreated,
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(() => ({ ...INITIAL_INDIVIDUAL_FORM }));
  const [pickerKey, setPickerKey] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [lastCreatedBien, setLastCreatedBien] = useState(null);
  const [quickCatalogMode, setQuickCatalogMode] = useState(null);

  const catalogos = useCatalogosAlta(form.marcaId, {
    canVerCategoria,
    canVerMarca,
    canVerModelo,
  });

  const ordenesParams = useMemo(() => ({ page: 1, limit: 50 }), []);
  const ordenesQuery = useQuery({
    queryKey: queryKeys.list("ordencompra", ordenesParams),
    queryFn: ({ signal }) =>
      ordenCompraService.getAll(ordenesParams, { signal }),
    enabled: canVerOrdenCompra,
    staleTime: 1000 * 60 * 5,
  });

  const ordenesCompraOptions = useMemo(
    () =>
      normalizeCollection(ordenesQuery.data).items.map((oc) => {
        const ocId = getEntityId(oc);
        return {
          value: String(ocId),
          label: oc.numero || `OC #${ocId}`,
          sublabel: [oc.proveedor?.razonSocial, oc.estado]
            .filter(Boolean)
            .join(" · "),
        };
      }),
    [ordenesQuery.data],
  );

  const subcategoriasOptions = useMemo(() => {
    if (!form.categoriaGeneralId) return [];
    return catalogos.categorias
      .filter(
        (c) =>
          String(c.categoriaPadreId ?? "") === String(form.categoriaGeneralId),
      )
      .map((c) => ({
        value: String(getEntityId(c)),
        label: c.nombre || `Subcategoría #${getEntityId(c)}`,
        sublabel: [c.codigo, c.descripcion].filter(Boolean).join(" · "),
      }));
  }, [catalogos.categorias, form.categoriaGeneralId]);

  const selectedCategoriaGeneral = useMemo(() => {
    if (!form.categoriaGeneralId) return null;
    const found = catalogos.categorias.find(
      (c) => String(getEntityId(c)) === String(form.categoriaGeneralId),
    );
    return found
      ? {
          id: getEntityId(found),
          nombre: found.nombre || `Categoría #${getEntityId(found)}`,
          naturaleza: found.naturaleza || "PATRIMONIAL",
        }
      : null;
  }, [catalogos.categorias, form.categoriaGeneralId]);

  const selectedMarca = useMemo(() => {
    if (!form.marcaId) return null;
    const found = catalogos.marcas.find(
      (m) => String(getEntityId(m)) === String(form.marcaId),
    );
    return found
      ? {
          id: getEntityId(found),
          nombre: found.nombre || `Marca #${getEntityId(found)}`,
        }
      : null;
  }, [catalogos.marcas, form.marcaId]);

  function handleQuickCatalogCreated(created, mode) {
    const createdId = getEntityId(created);
    if (!createdId) return;
    const idStr = String(createdId);
    if (mode === "categoriaGeneral") {
      setForm((prev) => ({
        ...prev,
        categoriaGeneralId: idStr,
        categoriaBienId: "",
      }));
    } else if (mode === "subcategoria") {
      setForm((prev) => ({ ...prev, categoriaBienId: idStr }));
    } else if (mode === "marca") {
      setForm((prev) => ({ ...prev, marcaId: idStr, modeloId: "" }));
    } else if (mode === "modelo") {
      setForm((prev) => ({ ...prev, modeloId: idStr }));
    }
  }

  function handleReset() {
    setForm({ ...INITIAL_INDIVIDUAL_FORM });
    setPickerKey((prev) => prev + 1);
    setFormError("");
    setLastCreatedBien(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    if (!form.numeroPatrimonio.trim()) {
      setFormError("El número de patrimonio es obligatorio.");
      return;
    }
    if (!form.descripcion.trim()) {
      setFormError("La descripción del bien es obligatoria.");
      return;
    }

    const resolvedCategoriaId =
      subcategoriasOptions.length > 0
        ? form.categoriaBienId
        : form.categoriaBienId || form.categoriaGeneralId;

    if (!resolvedCategoriaId) {
      setFormError(
        subcategoriasOptions.length > 0
          ? "Seleccioná la subcategoría del bien."
          : "Seleccioná la categoría del bien.",
      );
      return;
    }

    if (!form.ubicacionId) {
      setFormError("La ubicación física inicial es obligatoria.");
      return;
    }

    const payload = {
      numeroPatrimonio: form.numeroPatrimonio.trim(),
      descripcion: form.descripcion.trim(),
      ...(form.mtEquipo.trim() ? { mtEquipo: form.mtEquipo.trim() } : {}),
      marcaId: form.marcaId ? Number(form.marcaId) : null,
      modeloId: form.modeloId ? Number(form.modeloId) : null,
      ...(form.numeroSerie.trim()
        ? { numeroSerie: form.numeroSerie.trim() }
        : {}),
      categoriaBienId: Number(resolvedCategoriaId) || resolvedCategoriaId,
      ubicacionId: Number(form.ubicacionId) || form.ubicacionId,
      ordenCompraId: form.ordenCompraId ? Number(form.ordenCompraId) : null,
      remitoProveedor: form.remitoProveedor.trim() || null,
    };

    setSubmitting(true);
    try {
      const response = await bienService.create(payload);
      const createdEntity = unwrapEntity(response) || payload;
      await invalidateBienCaches(queryClient);
      showSuccess("Bien registrado correctamente");
      setLastCreatedBien(createdEntity);
      setForm({ ...INITIAL_INDIVIDUAL_FORM });
      setPickerKey((prev) => prev + 1);
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  const createdSummary = lastCreatedBien
    ? formatBienSummary(lastCreatedBien)
    : null;

  return (
    <SectionCard
      title="Registrar un bien individual"
      subtitle="Completá los datos de identificación, clasificación y ubicación física inicial."
    >
      <div className="space-y-4">
        {createdSummary && (
          <div className="flex flex-col justify-between gap-3 rounded border border-success/40 bg-success-container p-3.5 text-xs text-on-success-container sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5">
              <i
                className="bi bi-check-circle-fill mt-0.5 shrink-0 text-sm text-success"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                <p className="font-semibold">Bien registrado en el padrón</p>
                <p className="opacity-90">
                  {createdSummary.descripcion}
                  {createdSummary.patrimonio
                    ? ` · Pat. ${createdSummary.patrimonio}`
                    : ""}
                  {createdSummary.mt ? ` · MT ${createdSummary.mt}` : ""}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {canCrearAsignacion && createdSummary.id && (
                <button
                  type="button"
                  onClick={() => onAssignCreated(lastCreatedBien)}
                  className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
                >
                  <i className="bi bi-arrow-right-circle" aria-hidden="true" />
                  <span>Asignar ahora</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setLastCreatedBien(null)}
                className="inline-flex h-8 items-center rounded border border-success/40 bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
              >
                Cargar otro
              </button>
            </div>
          </div>
        )}

        {formError && <ErrorMessage message={formError} />}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Identificación */}
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <label
                htmlFor="ind-patrimonio"
                className="block text-xs font-medium text-on-surface-variant"
              >
                N.º de patrimonio *
              </label>
              <input
                id="ind-patrimonio"
                type="text"
                required
                value={form.numeroPatrimonio}
                onChange={(e) =>
                  setForm({ ...form, numeroPatrimonio: e.target.value })
                }
                placeholder="Ej. PAT-2026-001"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="ind-mt"
                className="block text-xs font-medium text-on-surface-variant"
              >
                MT Equipo (opcional)
              </label>
              <input
                id="ind-mt"
                type="text"
                value={form.mtEquipo}
                onChange={(e) => setForm({ ...form, mtEquipo: e.target.value })}
                placeholder="Ej. MT-1045"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="ind-serie"
                className="block text-xs font-medium text-on-surface-variant"
              >
                N.º de serie (opcional)
              </label>
              <input
                id="ind-serie"
                type="text"
                value={form.numeroSerie}
                onChange={(e) =>
                  setForm({ ...form, numeroSerie: e.target.value })
                }
                placeholder="Ej. SN-9981203"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="ind-remito"
                className="block text-xs font-medium text-on-surface-variant"
              >
                Remito de proveedor (opcional)
              </label>
              <input
                id="ind-remito"
                type="text"
                value={form.remitoProveedor}
                onChange={(e) =>
                  setForm({ ...form, remitoProveedor: e.target.value })
                }
                placeholder="Ej. R-0001-00004512"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="ind-descripcion"
              className="block text-xs font-medium text-on-surface-variant"
            >
              Descripción del bien *
            </label>
            <input
              id="ind-descripcion"
              type="text"
              required
              value={form.descripcion}
              onChange={(e) =>
                setForm({ ...form, descripcion: e.target.value })
              }
              placeholder="Ej. Notebook Lenovo ThinkPad E14 Gen 5 16GB RAM 512GB SSD"
              className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring"
            />
          </div>

          {/* Clasificación y Marca/Modelo */}
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="block text-xs font-medium text-on-surface-variant">
                  Categoría general *
                </span>
                {canCrearCategoria && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setQuickCatalogMode("categoriaGeneral")}
                    className="text-[11px] font-semibold text-primary hover:underline focus-ring disabled:opacity-50"
                  >
                    + Nueva
                  </button>
                )}
              </div>
              <SearchableSelect
                value={form.categoriaGeneralId}
                onChange={(val) =>
                  setForm({
                    ...form,
                    categoriaGeneralId: val,
                    categoriaBienId: "",
                  })
                }
                options={catalogos.categoriasGeneralesOptions}
                disabled={!canVerCategoria || catalogos.loadingCategorias}
                placeholder={
                  catalogos.loadingCategorias
                    ? "Cargando categorías..."
                    : "Seleccionar categoría..."
                }
                emptyMessage="Sin categorías"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="block text-xs font-medium text-on-surface-variant">
                  Subcategoría {subcategoriasOptions.length > 0 ? "*" : ""}
                </span>
                {canCrearCategoria && form.categoriaGeneralId && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setQuickCatalogMode("subcategoria")}
                    className="text-[11px] font-semibold text-primary hover:underline focus-ring disabled:opacity-50"
                  >
                    + Nueva
                  </button>
                )}
              </div>
              <SearchableSelect
                value={form.categoriaBienId}
                onChange={(val) => setForm({ ...form, categoriaBienId: val })}
                options={subcategoriasOptions}
                disabled={
                  !form.categoriaGeneralId || subcategoriasOptions.length === 0
                }
                placeholder={
                  !form.categoriaGeneralId
                    ? "Elegí categoría general..."
                    : subcategoriasOptions.length === 0
                      ? "Sin subcategorías"
                      : "Seleccionar subcategoría..."
                }
                emptyMessage="Sin subcategorías"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="block text-xs font-medium text-on-surface-variant">
                  Marca (opcional)
                </span>
                {canCrearMarca && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setQuickCatalogMode("marca")}
                    className="text-[11px] font-semibold text-primary hover:underline focus-ring disabled:opacity-50"
                  >
                    + Nueva
                  </button>
                )}
              </div>
              <SearchableSelect
                value={form.marcaId}
                onChange={(val) =>
                  setForm({ ...form, marcaId: val, modeloId: "" })
                }
                options={catalogos.marcasOptions}
                disabled={!canVerMarca || catalogos.loadingMarcas}
                placeholder={
                  catalogos.loadingMarcas
                    ? "Cargando marcas..."
                    : "Seleccionar marca..."
                }
                emptyMessage="Sin marcas"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="block text-xs font-medium text-on-surface-variant">
                  Modelo (opcional)
                </span>
                {canCrearModelo && form.marcaId && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setQuickCatalogMode("modelo")}
                    className="text-[11px] font-semibold text-primary hover:underline focus-ring disabled:opacity-50"
                  >
                    + Nuevo
                  </button>
                )}
              </div>
              <SearchableSelect
                value={form.modeloId}
                onChange={(val) => setForm({ ...form, modeloId: val })}
                options={catalogos.modelosOptions}
                disabled={
                  !canVerModelo || !form.marcaId || catalogos.loadingModelos
                }
                placeholder={
                  !form.marcaId
                    ? "Elegí una marca primero..."
                    : catalogos.loadingModelos
                      ? "Cargando modelos..."
                      : "Seleccionar modelo..."
                }
                emptyMessage="Sin modelos para esta marca"
              />
            </div>
          </div>

          {/* Ubicación física + Orden de compra opcional */}
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <UbicacionFisicaPicker
                key={pickerKey}
                required
                defaultTipo="OFICINA"
                label="Ubicación física inicial (Oficina o Depósito)"
                value={form.ubicacionId}
                onChange={(nextId) => setForm({ ...form, ubicacionId: nextId })}
              />
            </div>

            {canVerOrdenCompra && (
              <div className="space-y-1">
                <span className="block text-xs font-medium text-on-surface-variant">
                  Orden de compra (opcional)
                </span>
                <SearchableSelect
                  value={form.ordenCompraId}
                  onChange={(val) => setForm({ ...form, ordenCompraId: val })}
                  options={ordenesCompraOptions}
                  disabled={ordenesQuery.isLoading}
                  placeholder={
                    ordenesQuery.isLoading
                      ? "Cargando órdenes..."
                      : "Asociar orden de compra..."
                  }
                  emptyMessage="Sin órdenes de compra"
                />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-outline-variant pt-4">
            <button
              type="button"
              disabled={submitting}
              onClick={handleReset}
              className="inline-flex h-9 items-center rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring disabled:opacity-50"
            >
              Limpiar formulario
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring disabled:opacity-50"
            >
              {submitting ? (
                <ButtonSpinner />
              ) : (
                <i className="bi bi-plus-circle" aria-hidden="true" />
              )}
              <span>Registrar bien</span>
            </button>
          </div>
        </form>
      </div>

      <QuickCatalogCreateModal
        open={Boolean(quickCatalogMode)}
        mode={quickCatalogMode}
        onClose={() => setQuickCatalogMode(null)}
        onCreated={handleQuickCatalogCreated}
        parentMarca={selectedMarca}
        parentCategoriaGeneral={selectedCategoriaGeneral}
        defaultCategoriaBienId={form.categoriaBienId || form.categoriaGeneralId}
        categorias={catalogos.categorias}
      />
    </SectionCard>
  );
}

function AltaLoteTab({
  canVerCategoria,
  canVerMarca,
  canVerModelo,
  canCrearCategoria,
  canCrearMarca,
  canCrearModelo,
  onRunningChange,
}) {
  const queryClient = useQueryClient();
  const cancelledRef = useRef(false);

  useEffect(() => {
    cancelledRef.current = false;
    return () => {
      cancelledRef.current = true;
      onRunningChange?.(false);
    };
  }, [onRunningChange]);

  const [common, setCommon] = useState(() => ({ ...INITIAL_LOTE_COMMON }));
  const [pickerKey, setPickerKey] = useState(1);
  const [rows, setRows] = useState(() => [
    createBatchRow(),
    createBatchRow(),
    createBatchRow(),
  ]);

  // Helper de numeración correlativa
  const [showCorrelativo, setShowCorrelativo] = useState(false);
  const [corrPrefix, setCorrPrefix] = useState("PAT-2026-");
  const [corrStart, setCorrStart] = useState("1");
  const [corrPad, setCorrPad] = useState("3");
  const [corrCount, setCorrCount] = useState("5");
  const [corrMtPrefix, setCorrMtPrefix] = useState("");

  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [validationError, setValidationError] = useState("");
  const [runSummary, setRunSummary] = useState(null);
  const [quickCatalogMode, setQuickCatalogMode] = useState(null);

  const catalogos = useCatalogosAlta(common.marcaId, {
    canVerCategoria,
    canVerMarca,
    canVerModelo,
  });

  const subcategoriasOptions = useMemo(() => {
    if (!common.categoriaGeneralId) return [];
    return catalogos.categorias
      .filter(
        (c) =>
          String(c.categoriaPadreId ?? "") ===
          String(common.categoriaGeneralId),
      )
      .map((c) => ({
        value: String(getEntityId(c)),
        label: c.nombre || `Subcategoría #${getEntityId(c)}`,
        sublabel: [c.codigo, c.descripcion].filter(Boolean).join(" · "),
      }));
  }, [catalogos.categorias, common.categoriaGeneralId]);

  const selectedCategoriaGeneral = useMemo(() => {
    if (!common.categoriaGeneralId) return null;
    const found = catalogos.categorias.find(
      (c) => String(getEntityId(c)) === String(common.categoriaGeneralId),
    );
    return found
      ? {
          id: getEntityId(found),
          nombre: found.nombre || `Categoría #${getEntityId(found)}`,
          naturaleza: found.naturaleza || "PATRIMONIAL",
        }
      : null;
  }, [catalogos.categorias, common.categoriaGeneralId]);

  const selectedMarca = useMemo(() => {
    if (!common.marcaId) return null;
    const found = catalogos.marcas.find(
      (m) => String(getEntityId(m)) === String(common.marcaId),
    );
    return found
      ? {
          id: getEntityId(found),
          nombre: found.nombre || `Marca #${getEntityId(found)}`,
        }
      : null;
  }, [catalogos.marcas, common.marcaId]);

  function handleQuickCatalogCreated(created, mode) {
    const createdId = getEntityId(created);
    if (!createdId) return;
    const idStr = String(createdId);
    if (mode === "categoriaGeneral") {
      setCommon((prev) => ({
        ...prev,
        categoriaGeneralId: idStr,
        categoriaBienId: "",
      }));
    } else if (mode === "subcategoria") {
      setCommon((prev) => ({ ...prev, categoriaBienId: idStr }));
    } else if (mode === "marca") {
      setCommon((prev) => ({ ...prev, marcaId: idStr, modeloId: "" }));
    } else if (mode === "modelo") {
      setCommon((prev) => ({ ...prev, modeloId: idStr }));
    }
  }

  const duplicateWarnings = useMemo(() => {
    const patCounts = new Map();
    const mtCounts = new Map();
    for (const r of rows) {
      const p = r.numeroPatrimonio.trim().toLowerCase();
      if (p) patCounts.set(p, (patCounts.get(p) || 0) + 1);
      const m = r.mtEquipo.trim().toLowerCase();
      if (m) mtCounts.set(m, (mtCounts.get(m) || 0) + 1);
    }
    const dupPat = Array.from(patCounts.entries())
      .filter(([, count]) => count > 1)
      .map(([val]) => val);
    const dupMt = Array.from(mtCounts.entries())
      .filter(([, count]) => count > 1)
      .map(([val]) => val);
    return { dupPat, dupMt };
  }, [rows]);

  const pendingOrErrorRows = useMemo(
    () => rows.filter((r) => r.status !== "SUCCESS"),
    [rows],
  );
  const successCount = rows.length - pendingOrErrorRows.length;

  function addEmptyRows(count) {
    setRows((prev) => [
      ...prev,
      ...Array.from({ length: count }, () => createBatchRow()),
    ]);
  }

  function handleGenerateCorrelativo() {
    const startNum = Number.parseInt(corrStart, 10);
    const countNum = Number.parseInt(corrCount, 10);
    const padNum = Math.max(0, Math.min(8, Number.parseInt(corrPad, 10) || 0));

    if (Number.isNaN(startNum) || startNum < 0) {
      setValidationError("El número inicial debe ser un entero válido.");
      return;
    }
    if (Number.isNaN(countNum) || countNum < 1 || countNum > 50) {
      setValidationError(
        "La cantidad correlativa debe estar entre 1 y 50 unidades por lote.",
      );
      return;
    }

    setValidationError("");
    const generated = Array.from({ length: countNum }, (_, index) => {
      const numStr = String(startNum + index).padStart(padNum, "0");
      return createBatchRow({
        numeroPatrimonio: `${corrPrefix}${numStr}`,
        mtEquipo: corrMtPrefix.trim() ? `${corrMtPrefix.trim()}${numStr}` : "",
      });
    });

    // Reemplaza filas completamente vacías si todas estaban vacías; si no, agrega al final.
    setRows((prev) => {
      const allEmpty = prev.every(
        (r) =>
          r.status === "PENDING" &&
          !r.numeroPatrimonio.trim() &&
          !r.mtEquipo.trim() &&
          !r.numeroSerie.trim() &&
          !r.descripcion.trim(),
      );
      return allEmpty ? generated : [...prev, ...generated];
    });
    setShowCorrelativo(false);
  }

  function updateRowField(uid, field, value) {
    setRows((prev) =>
      prev.map((row) =>
        row.uid === uid
          ? {
              ...row,
              [field]: value,
              status: row.status === "ERROR" ? "PENDING" : row.status,
              errorMessage: row.status === "ERROR" ? "" : row.errorMessage,
            }
          : row,
      ),
    );
  }

  function removeRow(uid) {
    setRows((prev) => prev.filter((row) => row.uid !== uid));
  }

  function handleResetLote() {
    setCommon({ ...INITIAL_LOTE_COMMON });
    setPickerKey((prev) => prev + 1);
    setRows([createBatchRow(), createBatchRow(), createBatchRow()]);
    setValidationError("");
    setRunSummary(null);
    setProgress({ current: 0, total: 0 });
  }

  async function handleExecuteBatch() {
    setValidationError("");
    setRunSummary(null);

    if (!common.descripcion.trim()) {
      setValidationError("Ingresá la descripción base del lote.");
      return;
    }

    const resolvedCategoriaId =
      subcategoriasOptions.length > 0
        ? common.categoriaBienId
        : common.categoriaBienId || common.categoriaGeneralId;

    if (!resolvedCategoriaId) {
      setValidationError(
        subcategoriasOptions.length > 0
          ? "Seleccioná la subcategoría común del lote."
          : "Seleccioná la categoría común del lote.",
      );
      return;
    }

    if (!common.ubicacionId) {
      setValidationError("Seleccioná la ubicación física destino del lote.");
      return;
    }

    const targets = rows.filter((r) => r.status !== "SUCCESS");
    if (targets.length === 0) {
      setValidationError("No hay filas pendientes para procesar.");
      return;
    }

    const emptyPatIndex = targets.findIndex((r) => !r.numeroPatrimonio.trim());
    if (emptyPatIndex !== -1) {
      setValidationError(
        "Todas las filas pendientes deben tener un número de patrimonio antes de iniciar.",
      );
      return;
    }

    if (duplicateWarnings.dupPat.length > 0) {
      setValidationError(
        `Hay números de patrimonio duplicados dentro del lote (${duplicateWarnings.dupPat.join(", ")}). Corregilos antes de procesar.`,
      );
      return;
    }

    setRunning(true);
    onRunningChange?.(true);
    setProgress({ current: 0, total: targets.length });

    let created = 0;
    let failed = 0;

    try {
      for (let i = 0; i < targets.length; i += 1) {
        if (cancelledRef.current) break;

        const row = targets[i];
        setProgress({ current: i + 1, total: targets.length });

        setRows((prev) =>
          prev.map((item) =>
            item.uid === row.uid
              ? { ...item, status: "RUNNING", errorMessage: "" }
              : item,
          ),
        );

        const payload = {
          numeroPatrimonio: row.numeroPatrimonio.trim(),
          descripcion: row.descripcion.trim() || common.descripcion.trim(),
          ...(row.mtEquipo.trim() ? { mtEquipo: row.mtEquipo.trim() } : {}),
          ...(row.numeroSerie.trim()
            ? { numeroSerie: row.numeroSerie.trim() }
            : {}),
          marcaId: common.marcaId ? Number(common.marcaId) : null,
          modeloId: common.modeloId ? Number(common.modeloId) : null,
          categoriaBienId: Number(resolvedCategoriaId) || resolvedCategoriaId,
          ubicacionId: Number(common.ubicacionId) || common.ubicacionId,
          ordenCompraId: null,
          remitoProveedor: common.remitoProveedor.trim() || null,
        };

        try {
          await bienService.create(payload);
          created += 1;
          if (!cancelledRef.current) {
            setRows((prev) =>
              prev.map((item) =>
                item.uid === row.uid
                  ? { ...item, status: "SUCCESS", errorMessage: "" }
                  : item,
              ),
            );
          }
        } catch (err) {
          failed += 1;
          const msg = extractErrorMessage(err);
          if (!cancelledRef.current) {
            setRows((prev) =>
              prev.map((item) =>
                item.uid === row.uid
                  ? { ...item, status: "ERROR", errorMessage: msg }
                  : item,
              ),
            );
          }
        }
      }

      await invalidateBienCaches(queryClient);

      if (!cancelledRef.current) {
        setRunSummary({ created, failed });

        if (failed === 0 && created > 0) {
          showSuccess(`Lote completado: ${created} bienes registrados`);
        } else if (failed > 0 && created > 0) {
          showWarning(
            "Lote procesado con observaciones",
            `${created} creados y ${failed} con error. Podés corregir las filas con error y reintentar.`,
          );
        } else if (failed > 0) {
          showError(
            "No se pudieron registrar las unidades",
            `${failed} filas devolvieron error. Revisá el detalle en la grilla.`,
          );
        }
      }
    } finally {
      if (!cancelledRef.current) {
        setRunning(false);
      }
      onRunningChange?.(false);
    }
  }

  const progressPct =
    progress.total > 0
      ? Math.round((progress.current / progress.total) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {/* Paso 1: Datos comunes */}
      <SectionCard
        title="Paso 1 — Datos comunes del lote"
        subtitle="Estos valores se aplican automáticamente a todas las unidades que cargues en la grilla."
      >
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="space-y-1 md:col-span-2">
              <label
                htmlFor="lote-descripcion"
                className="block text-xs font-medium text-on-surface-variant"
              >
                Descripción base *
              </label>
              <input
                id="lote-descripcion"
                type="text"
                disabled={running}
                value={common.descripcion}
                onChange={(e) =>
                  setCommon({ ...common, descripcion: e.target.value })
                }
                placeholder="Ej. Monitor LED 24 pulgadas Full HD"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring disabled:opacity-60"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="lote-remito"
                className="block text-xs font-medium text-on-surface-variant"
              >
                Remito de proveedor (opcional)
              </label>
              <input
                id="lote-remito"
                type="text"
                disabled={running}
                value={common.remitoProveedor}
                onChange={(e) =>
                  setCommon({ ...common, remitoProveedor: e.target.value })
                }
                placeholder="Ej. R-0001-00004512"
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring disabled:opacity-60"
              />
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="block text-xs font-medium text-on-surface-variant">
                  Categoría general *
                </span>
                {canCrearCategoria && (
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => setQuickCatalogMode("categoriaGeneral")}
                    className="text-[11px] font-semibold text-primary hover:underline focus-ring disabled:opacity-50"
                  >
                    + Nueva
                  </button>
                )}
              </div>
              <SearchableSelect
                value={common.categoriaGeneralId}
                onChange={(val) =>
                  setCommon({
                    ...common,
                    categoriaGeneralId: val,
                    categoriaBienId: "",
                  })
                }
                options={catalogos.categoriasGeneralesOptions}
                disabled={
                  running || !canVerCategoria || catalogos.loadingCategorias
                }
                placeholder={
                  catalogos.loadingCategorias
                    ? "Cargando categorías..."
                    : "Seleccionar categoría..."
                }
                emptyMessage="Sin categorías"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="block text-xs font-medium text-on-surface-variant">
                  Subcategoría {subcategoriasOptions.length > 0 ? "*" : ""}
                </span>
                {canCrearCategoria && common.categoriaGeneralId && (
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => setQuickCatalogMode("subcategoria")}
                    className="text-[11px] font-semibold text-primary hover:underline focus-ring disabled:opacity-50"
                  >
                    + Nueva
                  </button>
                )}
              </div>
              <SearchableSelect
                value={common.categoriaBienId}
                onChange={(val) =>
                  setCommon({ ...common, categoriaBienId: val })
                }
                options={subcategoriasOptions}
                disabled={
                  running ||
                  !common.categoriaGeneralId ||
                  subcategoriasOptions.length === 0
                }
                placeholder={
                  !common.categoriaGeneralId
                    ? "Elegí categoría general..."
                    : subcategoriasOptions.length === 0
                      ? "Sin subcategorías"
                      : "Seleccionar subcategoría..."
                }
                emptyMessage="Sin subcategorías"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="block text-xs font-medium text-on-surface-variant">
                  Marca (opcional)
                </span>
                {canCrearMarca && (
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => setQuickCatalogMode("marca")}
                    className="text-[11px] font-semibold text-primary hover:underline focus-ring disabled:opacity-50"
                  >
                    + Nueva
                  </button>
                )}
              </div>
              <SearchableSelect
                value={common.marcaId}
                onChange={(val) =>
                  setCommon({ ...common, marcaId: val, modeloId: "" })
                }
                options={catalogos.marcasOptions}
                disabled={running || !canVerMarca || catalogos.loadingMarcas}
                placeholder={
                  catalogos.loadingMarcas
                    ? "Cargando marcas..."
                    : "Seleccionar marca..."
                }
                emptyMessage="Sin marcas"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="block text-xs font-medium text-on-surface-variant">
                  Modelo (opcional)
                </span>
                {canCrearModelo && common.marcaId && (
                  <button
                    type="button"
                    disabled={running}
                    onClick={() => setQuickCatalogMode("modelo")}
                    className="text-[11px] font-semibold text-primary hover:underline focus-ring disabled:opacity-50"
                  >
                    + Nuevo
                  </button>
                )}
              </div>
              <SearchableSelect
                value={common.modeloId}
                onChange={(val) => setCommon({ ...common, modeloId: val })}
                options={catalogos.modelosOptions}
                disabled={
                  running ||
                  !canVerModelo ||
                  !common.marcaId ||
                  catalogos.loadingModelos
                }
                placeholder={
                  !common.marcaId
                    ? "Elegí una marca primero..."
                    : catalogos.loadingModelos
                      ? "Cargando modelos..."
                      : "Seleccionar modelo..."
                }
                emptyMessage="Sin modelos para esta marca"
              />
            </div>
          </div>

          <div
            className={running ? "pointer-events-none opacity-60" : ""}
            aria-disabled={running}
          >
            <UbicacionFisicaPicker
              key={pickerKey}
              required
              defaultTipo="DEPOSITO"
              label="Ubicación física destino del lote (Depósito u Oficina)"
              value={common.ubicacionId}
              onChange={(nextId) =>
                setCommon({ ...common, ubicacionId: nextId })
              }
            />
          </div>
        </div>
      </SectionCard>

      <QuickCatalogCreateModal
        open={Boolean(quickCatalogMode)}
        mode={quickCatalogMode}
        onClose={() => setQuickCatalogMode(null)}
        onCreated={handleQuickCatalogCreated}
        parentMarca={selectedMarca}
        parentCategoriaGeneral={selectedCategoriaGeneral}
        defaultCategoriaBienId={
          common.categoriaBienId || common.categoriaGeneralId
        }
        categorias={catalogos.categorias}
      />

      {/* Paso 2: Grilla de unidades */}
      <SectionCard
        title={`Paso 2 — Unidades a cargar (${rows.length})`}
        subtitle="Completá el patrimonio, MT y serie de cada unidad o generá numeración correlativa en un clic."
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={running}
              onClick={() => addEmptyRows(1)}
              className="h-8 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring disabled:opacity-50"
            >
              + 1 fila
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() => addEmptyRows(5)}
              className="h-8 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring disabled:opacity-50"
            >
              + 5 filas
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() => addEmptyRows(10)}
              className="h-8 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring disabled:opacity-50"
            >
              + 10 filas
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() => setShowCorrelativo((prev) => !prev)}
              className="inline-flex h-8 items-center gap-1 rounded border border-primary/40 bg-primary-container px-2.5 text-xs font-semibold text-primary hover:opacity-90 focus-ring disabled:opacity-50"
            >
              <i className="bi bi-123" aria-hidden="true" />
              <span>Numeración correlativa</span>
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          {showCorrelativo && (
            <div className="space-y-3 rounded border border-primary/30 bg-primary-container/50 p-3.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="font-semibold text-on-surface">
                  Generar numeración correlativa
                </p>
                <button
                  type="button"
                  onClick={() => setShowCorrelativo(false)}
                  className="text-[11px] font-medium text-on-surface-variant hover:underline"
                >
                  Ocultar
                </button>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                <label className="space-y-1">
                  <span className="block text-[11px] text-on-surface-variant">
                    Prefijo patrimonio
                  </span>
                  <input
                    type="text"
                    disabled={running}
                    value={corrPrefix}
                    onChange={(e) => setCorrPrefix(e.target.value)}
                    placeholder="PAT-2026-"
                    className="h-8 w-full rounded border border-outline bg-surface px-2 text-xs text-on-surface focus-ring disabled:opacity-60"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] text-on-surface-variant">
                    Número inicial
                  </span>
                  <input
                    type="number"
                    min="0"
                    disabled={running}
                    value={corrStart}
                    onChange={(e) => setCorrStart(e.target.value)}
                    className="h-8 w-full rounded border border-outline bg-surface px-2 text-xs text-on-surface tabular-nums focus-ring disabled:opacity-60"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] text-on-surface-variant">
                    Dígitos (relleno)
                  </span>
                  <input
                    type="number"
                    min="0"
                    max="8"
                    disabled={running}
                    value={corrPad}
                    onChange={(e) => setCorrPad(e.target.value)}
                    className="h-8 w-full rounded border border-outline bg-surface px-2 text-xs text-on-surface tabular-nums focus-ring disabled:opacity-60"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] text-on-surface-variant">
                    Cantidad (máx. 50)
                  </span>
                  <input
                    type="number"
                    min="1"
                    max="50"
                    disabled={running}
                    value={corrCount}
                    onChange={(e) => setCorrCount(e.target.value)}
                    className="h-8 w-full rounded border border-outline bg-surface px-2 text-xs text-on-surface tabular-nums focus-ring disabled:opacity-60"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] text-on-surface-variant">
                    Prefijo MT (opcional)
                  </span>
                  <input
                    type="text"
                    disabled={running}
                    value={corrMtPrefix}
                    onChange={(e) => setCorrMtPrefix(e.target.value)}
                    placeholder="MT-"
                    className="h-8 w-full rounded border border-outline bg-surface px-2 text-xs text-on-surface focus-ring disabled:opacity-60"
                  />
                </label>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={running}
                  onClick={handleGenerateCorrelativo}
                  className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring disabled:opacity-50"
                >
                  <i className="bi bi-magic" aria-hidden="true" />
                  <span>Generar filas</span>
                </button>
              </div>
            </div>
          )}

          {(duplicateWarnings.dupPat.length > 0 ||
            duplicateWarnings.dupMt.length > 0) && (
            <div className="flex items-start gap-2.5 rounded border border-warning/40 bg-warning-container p-3 text-xs text-on-warning-container">
              <i
                className="bi bi-exclamation-triangle mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <div className="space-y-0.5">
                {duplicateWarnings.dupPat.length > 0 && (
                  <p>
                    <strong>Patrimonios repetidos en el lote:</strong>{" "}
                    {duplicateWarnings.dupPat.join(", ")}
                  </p>
                )}
                {duplicateWarnings.dupMt.length > 0 && (
                  <p>
                    <strong>MT repetidos en el lote:</strong>{" "}
                    {duplicateWarnings.dupMt.join(", ")}
                  </p>
                )}
              </div>
            </div>
          )}

          {validationError && <ErrorMessage message={validationError} />}

          {/* Barra de progreso en ejecución */}
          {running && (
            <div className="space-y-1.5 rounded border border-primary/30 bg-primary-container p-3 text-xs text-on-primary-container">
              <div className="flex items-center justify-between gap-2 font-semibold">
                <span className="inline-flex items-center gap-2">
                  <ButtonSpinner className="text-primary" />
                  <span>
                    Procesando {progress.current} de {progress.total}...
                  </span>
                </span>
                <span className="tabular-nums">{progressPct}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded bg-surface">
                <div
                  className="h-full bg-primary transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Resumen post-ejecución */}
          {!running && runSummary && (
            <div
              className={`flex flex-wrap items-center justify-between gap-2 rounded border p-3 text-xs ${
                runSummary.failed === 0
                  ? "border-success/40 bg-success-container text-on-success-container"
                  : "border-warning/40 bg-warning-container text-on-warning-container"
              }`}
            >
              <p className="font-semibold">
                Resultado del lote: {runSummary.created} creados
                {runSummary.failed > 0
                  ? `, ${runSummary.failed} con error (podés corregirlos y reintentar).`
                  : "."}
              </p>
              {runSummary.failed === 0 && (
                <button
                  type="button"
                  onClick={handleResetLote}
                  className="rounded border border-success/40 bg-surface px-2.5 py-1 text-xs font-medium text-on-surface hover:bg-surface-container"
                >
                  Iniciar nuevo lote
                </button>
              )}
            </div>
          )}

          {/* Tabla editable */}
          <div className="overflow-x-auto rounded border border-outline-variant">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead className="bg-surface-container-low text-[11px] uppercase tracking-wider text-on-surface-variant">
                <tr>
                  <th className="w-10 px-2.5 py-2">#</th>
                  <th className="px-2.5 py-2">N.º Patrimonio *</th>
                  <th className="px-2.5 py-2">MT Equipo</th>
                  <th className="px-2.5 py-2">N.º Serie</th>
                  <th className="px-2.5 py-2">Descripción (opcional)</th>
                  <th className="w-44 px-2.5 py-2">Estado</th>
                  <th className="w-12 px-2.5 py-2 text-right">Quitar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant bg-surface">
                {rows.map((row, idx) => {
                  const locked = running || row.status === "SUCCESS";
                  return (
                    <tr
                      key={row.uid}
                      className={
                        row.status === "SUCCESS"
                          ? "bg-success-container/30"
                          : row.status === "ERROR"
                            ? "bg-error-container/25"
                            : ""
                      }
                    >
                      <td className="px-2.5 py-2 font-medium text-on-surface-variant tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-2.5 py-1.5">
                        <input
                          type="text"
                          disabled={locked}
                          value={row.numeroPatrimonio}
                          onChange={(e) =>
                            updateRowField(
                              row.uid,
                              "numeroPatrimonio",
                              e.target.value,
                            )
                          }
                          placeholder="PAT-..."
                          aria-label={`Patrimonio fila ${idx + 1}`}
                          className="h-8 w-full rounded border border-outline bg-surface px-2 text-xs text-on-surface focus-ring disabled:opacity-60"
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <input
                          type="text"
                          disabled={locked}
                          value={row.mtEquipo}
                          onChange={(e) =>
                            updateRowField(row.uid, "mtEquipo", e.target.value)
                          }
                          placeholder="MT-..."
                          aria-label={`MT fila ${idx + 1}`}
                          className="h-8 w-full rounded border border-outline bg-surface px-2 text-xs text-on-surface focus-ring disabled:opacity-60"
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <input
                          type="text"
                          disabled={locked}
                          value={row.numeroSerie}
                          onChange={(e) =>
                            updateRowField(
                              row.uid,
                              "numeroSerie",
                              e.target.value,
                            )
                          }
                          placeholder="Serie..."
                          aria-label={`Serie fila ${idx + 1}`}
                          className="h-8 w-full rounded border border-outline bg-surface px-2 text-xs text-on-surface focus-ring disabled:opacity-60"
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        <input
                          type="text"
                          disabled={locked}
                          value={row.descripcion}
                          onChange={(e) =>
                            updateRowField(
                              row.uid,
                              "descripcion",
                              e.target.value,
                            )
                          }
                          placeholder={
                            common.descripcion.trim() || "Usa descripción base"
                          }
                          aria-label={`Descripción fila ${idx + 1}`}
                          className="h-8 w-full rounded border border-outline bg-surface px-2 text-xs text-on-surface focus-ring disabled:opacity-60"
                        />
                      </td>
                      <td className="px-2.5 py-1.5">
                        {row.status === "PENDING" && (
                          <span className="inline-flex items-center rounded border border-outline bg-surface-container-low px-2 py-0.5 text-[11px] font-medium text-on-surface-variant">
                            Pendiente
                          </span>
                        )}
                        {row.status === "RUNNING" && (
                          <span className="inline-flex items-center gap-1 rounded border border-primary/30 bg-primary-container px-2 py-0.5 text-[11px] font-semibold text-primary">
                            <ButtonSpinner className="text-primary" />
                            <span>Creando...</span>
                          </span>
                        )}
                        {row.status === "SUCCESS" && (
                          <span className="inline-flex items-center gap-1 rounded border border-success/30 bg-success-container px-2 py-0.5 text-[11px] font-semibold text-on-success-container">
                            <i className="bi bi-check-lg" aria-hidden="true" />
                            <span>Creado</span>
                          </span>
                        )}
                        {row.status === "ERROR" && (
                          <span
                            title={row.errorMessage}
                            className="inline-block max-w-[160px] truncate rounded border border-error/30 bg-error-container px-2 py-0.5 text-[11px] font-semibold text-error"
                          >
                            Error: {row.errorMessage}
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-1.5 text-right">
                        <button
                          type="button"
                          disabled={locked || rows.length <= 1}
                          onClick={() => removeRow(row.uid)}
                          aria-label={`Quitar fila ${idx + 1}`}
                          className="inline-flex h-7 w-7 items-center justify-center rounded border border-outline bg-surface text-on-surface-variant hover:bg-surface-container hover:text-error focus-ring disabled:opacity-40"
                        >
                          <i className="bi bi-trash" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-4">
            <p className="text-xs text-on-surface-variant tabular-nums">
              {pendingOrErrorRows.length} pendientes · {successCount} creadas
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={running}
                onClick={handleResetLote}
                className="inline-flex h-9 items-center rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring disabled:opacity-50"
              >
                Reiniciar lote
              </button>
              <button
                type="button"
                disabled={running || pendingOrErrorRows.length === 0}
                onClick={handleExecuteBatch}
                className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring disabled:opacity-50"
              >
                {running ? (
                  <ButtonSpinner />
                ) : (
                  <i className="bi bi-cloud-upload" aria-hidden="true" />
                )}
                <span>
                  {successCount > 0 && pendingOrErrorRows.length > 0
                    ? `Reintentar ${pendingOrErrorRows.length} pendientes`
                    : `Registrar ${pendingOrErrorRows.length} unidades`}
                </span>
              </button>
            </div>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}

function ModalEditarBienRapidoBody({ bien, onClose }) {
  const { can } = useAuth();
  const queryClient = useQueryClient();
  const canVerUbicacion = can(permiso(ACCIONES.VER, RECURSOS.UBICACION));
  const [form, setForm] = useState(() => ({
    descripcion: bien?.descripcion ?? bien?.nombre ?? "",
    numeroPatrimonio: bien?.numeroPatrimonio ?? "",
    mtEquipo: bien?.mtEquipo ?? "",
    numeroSerie: bien?.numeroSerie ?? "",
    remitoProveedor: bien?.remitoProveedor ?? "",
    ubicacionId: "",
  }));
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const bienUbicacionId =
    bien?.ubicacionId ?? bien?.ubicacion_id ?? getEntityId(bien?.ubicacion);
  const bienUbicacionIdStr =
    bienUbicacionId !== "" && bienUbicacionId != null
      ? String(bienUbicacionId)
      : "";

  const ubicacionActualQuery = useQuery({
    queryKey: queryKeys.custom("ubicacion", "estructura", bienUbicacionIdStr),
    queryFn: ({ signal }) =>
      ubicacionService.getEstructura(bienUbicacionIdStr, { signal }),
    enabled: Boolean(
      bienUbicacionIdStr && !bien?.ubicacion?.nombre && canVerUbicacion,
    ),
    staleTime: 1000 * 60 * 5,
  });

  const currentUbicacionLabel = useMemo(() => {
    const summary = formatBienSummary(bien);
    if (summary.ubicacionNombre) {
      return `Mantener actual: ${summary.ubicacionNombre}${summary.edificioNombre ? ` (${summary.edificioNombre})` : ""}`;
    }
    const hydrated = unwrapEntity(ubicacionActualQuery.data);
    if (hydrated) {
      const formatted = formatUbicacionEstructura(hydrated);
      const nombre =
        hydrated?.oficina?.nombre ||
        hydrated?.deposito?.nombre ||
        hydrated?.nombre ||
        formatted?.title ||
        "";
      const edificio =
        hydrated?.edificio?.nombre ||
        hydrated?.ubicacion?.edificio?.nombre ||
        "";
      if (nombre) {
        return `Mantener actual: ${nombre}${edificio ? ` (${edificio})` : ""}`;
      }
    }
    return "Mantener ubicación actual";
  }, [bien, ubicacionActualQuery.data]);

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    if (!form.numeroPatrimonio.trim()) {
      setFormError("El número de patrimonio es obligatorio.");
      return;
    }
    if (!form.descripcion.trim()) {
      setFormError("La descripción es obligatoria.");
      return;
    }

    const bienId = getEntityId(bien);
    const resolvedUbicacionId =
      form.ubicacionId || bien?.ubicacionId || getEntityId(bien?.ubicacion);

    const payload = {
      numeroPatrimonio: form.numeroPatrimonio.trim(),
      descripcion: form.descripcion.trim(),
      ...(form.mtEquipo.trim() ? { mtEquipo: form.mtEquipo.trim() } : {}),
      ...(form.numeroSerie.trim()
        ? { numeroSerie: form.numeroSerie.trim() }
        : {}),
      remitoProveedor: form.remitoProveedor.trim() || null,
      ...(resolvedUbicacionId
        ? { ubicacionId: Number(resolvedUbicacionId) || resolvedUbicacionId }
        : {}),
    };

    setSubmitting(true);
    try {
      await bienService.update(bienId, payload);
      await invalidateBienCaches(queryClient);
      showSuccess("Datos del bien actualizados correctamente");
      onClose?.();
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalBase
      open
      onClose={onClose}
      busy={submitting}
      maxWidthClass="max-w-xl"
      title="Editar datos básicos del bien"
      subtitle={`Bien #${getEntityId(bien)}${bien?.numeroPatrimonio ? ` · Pat. ${bien.numeroPatrimonio}` : ""}`}
      footer={
        <>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="inline-flex h-9 items-center rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="form-editar-bien-rapido"
            disabled={submitting}
            className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring disabled:opacity-50"
          >
            {submitting ? (
              <ButtonSpinner />
            ) : (
              <i className="bi bi-check-lg" aria-hidden="true" />
            )}
            <span>Guardar cambios</span>
          </button>
        </>
      }
    >
      <form
        id="form-editar-bien-rapido"
        onSubmit={handleSubmit}
        className="space-y-3.5"
      >
        {formError && <ErrorMessage message={formError} />}

        <div className="space-y-1">
          <label
            htmlFor="edit-descripcion"
            className="block text-xs font-semibold text-on-surface"
          >
            Descripción *
          </label>
          <input
            id="edit-descripcion"
            type="text"
            required
            value={form.descripcion}
            onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
            className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface focus-ring"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label
              htmlFor="edit-patrimonio"
              className="block text-xs font-semibold text-on-surface"
            >
              N.º de patrimonio *
            </label>
            <input
              id="edit-patrimonio"
              type="text"
              required
              value={form.numeroPatrimonio}
              onChange={(e) =>
                setForm({ ...form, numeroPatrimonio: e.target.value })
              }
              className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface focus-ring"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="edit-mt"
              className="block text-xs font-semibold text-on-surface"
            >
              MT Equipo
            </label>
            <input
              id="edit-mt"
              type="text"
              value={form.mtEquipo}
              onChange={(e) => setForm({ ...form, mtEquipo: e.target.value })}
              className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface focus-ring"
            />
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label
              htmlFor="edit-serie"
              className="block text-xs font-semibold text-on-surface"
            >
              N.º de serie
            </label>
            <input
              id="edit-serie"
              type="text"
              value={form.numeroSerie}
              onChange={(e) =>
                setForm({ ...form, numeroSerie: e.target.value })
              }
              className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface focus-ring"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="edit-remito"
              className="block text-xs font-semibold text-on-surface"
            >
              Remito de proveedor
            </label>
            <input
              id="edit-remito"
              type="text"
              value={form.remitoProveedor}
              onChange={(e) =>
                setForm({ ...form, remitoProveedor: e.target.value })
              }
              className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface focus-ring"
            />
          </div>
        </div>

        <UbicacionFisicaPicker
          required={false}
          defaultTipo="OFICINA"
          label="Cambiar ubicación física (opcional)"
          optionalSummary={currentUbicacionLabel}
          toggleOpenLabel="Cambiar oficina o depósito"
          value={form.ubicacionId}
          onChange={(nextId) => setForm({ ...form, ubicacionId: nextId })}
        />
      </form>
    </ModalBase>
  );
}

function ModalBajaBienBody({ bien, onClose }) {
  const queryClient = useQueryClient();
  const [motivo, setMotivo] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const summary = formatBienSummary(bien);

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    if (!motivo.trim()) {
      setFormError("Indicá el motivo de la baja patrimonial.");
      return;
    }

    let ok;
    setConfirming(true);
    try {
      ok = await confirmBajaDefinitiva({
        numeroPatrimonio: summary.patrimonio,
        mtEquipo: summary.mt,
        descripcion: summary.descripcion,
        motivo: motivo.trim(),
      });
    } finally {
      setConfirming(false);
    }
    if (!ok) return;

    const bienId = getEntityId(bien);
    setSubmitting(true);
    try {
      await bienService.darDeBaja(bienId, { motivo: motivo.trim() });
      await invalidateBienCaches(queryClient);
      showSuccess("Bien dado de baja correctamente");
      onClose?.();
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalBase
      open
      onClose={onClose}
      busy={submitting || confirming}
      maxWidthClass="max-w-lg"
      title="Dar de baja patrimonial"
      subtitle={`${summary.descripcion}${summary.patrimonio ? ` · Pat. ${summary.patrimonio}` : ""}`}
      footer={
        <>
          <button
            type="button"
            disabled={submitting || confirming}
            onClick={onClose}
            className="inline-flex h-9 items-center rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="form-baja-bien"
            disabled={submitting || confirming || !motivo.trim()}
            className="inline-flex h-9 items-center gap-1.5 rounded bg-error px-4 text-xs font-semibold text-on-error hover:opacity-90 focus-ring disabled:opacity-50"
          >
            {submitting ? (
              <ButtonSpinner />
            ) : (
              <i className="bi bi-archive" aria-hidden="true" />
            )}
            <span>Confirmar baja</span>
          </button>
        </>
      }
    >
      <form id="form-baja-bien" onSubmit={handleSubmit} className="space-y-3.5">
        <div className="flex items-start gap-2.5 rounded border border-error/40 bg-error-container p-3 text-xs text-error">
          <i
            className="bi bi-exclamation-octagon-fill mt-0.5 shrink-0"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="font-semibold">
              Acción definitiva e irreversible (solo lectura permanente)
            </p>
            <p>
              El bien pasará permanentemente a estado <strong>BAJA</strong> y{" "}
              <strong>no podrá volver a DISPONIBLE</strong>, editarse,
              asignarse, repararse ni recibir nuevas autorizaciones o vínculos.
            </p>
          </div>
        </div>

        {formError && <ErrorMessage message={formError} />}

        <div className="space-y-1.5">
          <label
            htmlFor="baja-motivo"
            className="block text-xs font-semibold text-on-surface"
          >
            Motivo de la baja *
          </label>
          <textarea
            id="baja-motivo"
            rows={3}
            required
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej. Obsolescencia técnica, rotura irreparable según informe técnico N.º ..."
            className="w-full rounded border border-outline bg-surface px-3 py-2 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring"
          />
        </div>
      </form>
    </ModalBase>
  );
}

function GestionBienesTab({
  canVerBien,
  canVerCategoria,
  canEditarBien,
  canBorrarBien,
  onQuickViewBien,
}) {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [estadoFilter, setEstadoFilter] = useState("");
  const [categoriaFilter, setCategoriaFilter] = useState({
    categoriaId: "",
    subcategoriaId: "",
  });
  const [order, setOrder] = useState("numeroPatrimonio");
  const [direction, setDirection] = useState("ASC");
  const [showFirst12, setShowFirst12] = useState(false);
  const [page, setPage] = useState(1);

  const [editTarget, setEditTarget] = useState(null);
  const [bajaTarget, setBajaTarget] = useState(null);

  const categoriasQuery = useQuery({
    queryKey: queryKeys.list("categoriabien", { noPagination: true }),
    queryFn: ({ signal }) =>
      categoriaBienService.getAll({ noPagination: true }, { signal }),
    enabled: Boolean(canVerCategoria),
    staleTime: 1000 * 60 * 10,
  });

  const categoriasList = useMemo(
    () => normalizeCollection(categoriasQuery.data).items,
    [categoriasQuery.data],
  );
  const categoriaMap = useMemo(
    () => buildCategoriaMap(categoriasList),
    [categoriasList],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const hasSearch = debouncedSearch.length >= 2;
  const hasCategoriaFilter = Boolean(categoriaFilter.categoriaId);
  const shouldFetch = Boolean(
    canVerBien &&
      (hasSearch || Boolean(estadoFilter) || hasCategoriaFilter || showFirst12),
  );

  const queryParams = useMemo(
    () => ({
      page,
      limit: PAGE_LIMIT,
      order,
      direction,
      ...(estadoFilter ? { estado: estadoFilter } : {}),
      ...buildCategoriaFilterParams(categoriaFilter, categoriasList),
      ...(hasSearch
        ? {
            numeroPatrimonio__contains: debouncedSearch,
            mtEquipo__contains: debouncedSearch,
            numeroSerie__contains: debouncedSearch,
            descripcion__contains: debouncedSearch,
          }
        : {}),
    }),
    [
      page,
      order,
      direction,
      estadoFilter,
      categoriaFilter,
      categoriasList,
      hasSearch,
      debouncedSearch,
    ],
  );

  const bienesQuery = useQuery({
    queryKey: queryKeys.list("bien", queryParams),
    queryFn: ({ signal }) => bienService.getAll(queryParams, { signal }),
    enabled: shouldFetch,
    placeholderData: keepPreviousData,
  });

  const normalized = useMemo(
    () => normalizeCollection(bienesQuery.data),
    [bienesQuery.data],
  );

  return (
    <SectionCard
      title="Modificar o dar de baja bienes"
      subtitle="Buscá un equipo puntual o filtrá por estado para editar sus datos básicos o registrar su baja patrimonial."
    >
      <div className="space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <i
              className="bi bi-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-on-surface-variant"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1);
                if (showFirst12) setShowFirst12(false);
              }}
              placeholder="Buscar por MT, N.º patrimonio, serie o descripción (mín. 2 caracteres)..."
              aria-label="Buscar bienes para modificar o dar de baja"
              className="h-10 w-full rounded border border-outline bg-surface pl-8 pr-3 text-sm text-on-surface placeholder:text-on-surface-variant focus-ring"
            />
          </div>

          {!hasSearch && !estadoFilter && !hasCategoriaFilter && (
            <button
              type="button"
              onClick={() => {
                setShowFirst12((prev) => !prev);
                setPage(1);
              }}
              className="h-10 shrink-0 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
            >
              {showFirst12 ? "Ocultar listado" : "Ver primeros 12"}
            </button>
          )}
          {(searchInput || estadoFilter || hasCategoriaFilter) && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setDebouncedSearch("");
                setEstadoFilter("");
                setCategoriaFilter({ categoriaId: "", subcategoriaId: "" });
                setShowFirst12(false);
                setPage(1);
              }}
              className="h-10 shrink-0 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface-variant hover:bg-surface-container focus-ring"
            >
              Limpiar
            </button>
          )}
        </div>

        {/* Chips de estado */}
        <div
          role="group"
          aria-label="Filtrar bienes por estado"
          className="flex flex-wrap items-center gap-1.5"
        >
          {ESTADO_CHIPS.map((chip) => {
            const active = estadoFilter === chip.value;
            return (
              <button
                key={chip.value || "ALL"}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setEstadoFilter(chip.value);
                  setPage(1);
                  if (!chip.value && !hasSearch && !hasCategoriaFilter) {
                    setShowFirst12(false);
                  }
                }}
                className={`h-8 rounded border px-2.5 text-xs font-medium transition-colors focus-ring ${
                  active
                    ? "border-primary bg-primary-container text-primary"
                    : "border-outline bg-surface text-on-surface-variant hover:bg-surface-container"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {canVerCategoria && (
            <CategoriaSubcategoriaFilter
              compact
              categorias={categoriasList}
              naturalezas={NATURALEZAS_BIEN}
              categoriaId={categoriaFilter.categoriaId}
              subcategoriaId={categoriaFilter.subcategoriaId}
              onChange={(next) => {
                setCategoriaFilter(next);
                setPage(1);
              }}
            />
          )}
          <SortControl
            compact
            options={BIEN_SORT_OPTIONS}
            order={order}
            direction={direction}
            onOrderChange={(nextOrder) => {
              setOrder(nextOrder);
              setPage(1);
            }}
            onDirectionToggle={() => {
              setDirection((prev) => (prev === "ASC" ? "DESC" : "ASC"));
              setPage(1);
            }}
          />
        </div>

        {!shouldFetch && (
          <div className="flex items-start gap-3 rounded border border-primary/30 bg-primary-container p-4 text-xs text-on-primary-container">
            <i
              className="bi bi-info-circle mt-0.5 shrink-0 text-sm text-primary"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold">
                Búsqueda bajo demanda para mantener la vista ágil.
              </p>
              <p className="opacity-90">
                Escribí al menos 2 caracteres (MT, patrimonio, serie o
                descripción), elegí un chip de estado, filtrá por categoría o
                tocá &ldquo;Ver primeros 12&rdquo;.
              </p>
            </div>
          </div>
        )}

        {shouldFetch && bienesQuery.isLoading && (
          <CardListSkeleton
            count={4}
            variant="bien"
            label="Consultando bienes..."
          />
        )}

        {shouldFetch && bienesQuery.error && (
          <ErrorMessage message={extractErrorMessage(bienesQuery.error)} />
        )}

        {shouldFetch &&
          !bienesQuery.isLoading &&
          !bienesQuery.error &&
          normalized.items.length === 0 && (
            <div className="flex items-start gap-3 rounded border border-primary/30 bg-primary-container p-4 text-xs text-on-primary-container">
              <i
                className="bi bi-info-circle mt-0.5 shrink-0 text-sm text-primary"
                aria-hidden="true"
              />
              <p>No se encontraron bienes que coincidan con ese criterio.</p>
            </div>
          )}

        {shouldFetch &&
          !bienesQuery.isLoading &&
          !bienesQuery.error &&
          normalized.items.length > 0 && (
            <div className="space-y-3">
              {bienesQuery.isFetching && (
                <div className="flex justify-end">
                  <FetchingBadge />
                </div>
              )}

              <div
                className={`space-y-2.5 transition-opacity ${
                  bienesQuery.isFetching ? "opacity-60" : ""
                }`}
              >
                {normalized.items.map((bien) => {
                  const summary = formatBienSummary(bien);
                  const categoriaLabel = formatCategoriaLabel(
                    bien,
                    categoriaMap,
                  );
                  const canEdit = canEditarBien && summary.estado !== "BAJA";
                  const canDelete = canBorrarBien && summary.estado !== "BAJA";

                  return (
                    <article
                      key={summary.id}
                      className="flex flex-col justify-between gap-3 rounded border border-outline-variant bg-surface p-3.5 transition-colors hover:border-outline sm:flex-row sm:items-center"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold ${summary.estadoBadgeClass}`}
                          >
                            {summary.estadoLabel}
                          </span>
                          {summary.mt && (
                            <span className="rounded border border-outline bg-surface-container-low px-2 py-0.5 text-[11px] font-semibold text-on-surface tabular-nums">
                              MT: {summary.mt}
                            </span>
                          )}
                          {summary.patrimonio && (
                            <span className="rounded border border-outline bg-surface-container-low px-2 py-0.5 text-[11px] font-medium text-on-surface tabular-nums">
                              Pat.: {summary.patrimonio}
                            </span>
                          )}
                          {summary.serie && (
                            <span className="text-[11px] text-on-surface-variant tabular-nums">
                              Serie: {summary.serie}
                            </span>
                          )}
                          {(categoriaLabel || summary.categoria) && (
                            <span className="inline-flex items-center gap-1 rounded border border-outline-variant bg-surface-container px-2 py-0.5 text-[10px] font-medium text-on-surface-variant">
                              <i
                                className="bi bi-tag text-primary"
                                aria-hidden="true"
                              />
                              <span>{categoriaLabel || summary.categoria}</span>
                            </span>
                          )}
                        </div>

                        <p className="text-sm font-semibold text-on-surface">
                          {summary.descripcion}
                        </p>

                        {summary.ubicacionNombre && (
                          <p className="inline-flex items-center gap-1 text-xs text-on-surface-variant">
                            <i
                              className="bi bi-geo-alt text-primary"
                              aria-hidden="true"
                            />
                            <span>
                              {summary.ubicacionNombre}
                              {summary.edificioNombre
                                ? ` (${summary.edificioNombre})`
                                : ""}
                            </span>
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => setEditTarget(bien)}
                            className="inline-flex h-8 items-center gap-1.5 rounded border border-primary/40 bg-primary-container px-2.5 text-xs font-semibold text-primary hover:opacity-90 focus-ring"
                          >
                            <i className="bi bi-pencil" aria-hidden="true" />
                            <span>Editar datos básicos</span>
                          </button>
                        )}

                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setBajaTarget(bien)}
                            title="Acción definitiva e irreversible: dará de baja permanente al bien"
                            className="inline-flex h-8 items-center gap-1.5 rounded border border-error/40 bg-error-container px-2.5 text-xs font-semibold text-error hover:opacity-90 focus-ring"
                          >
                            <i className="bi bi-archive" aria-hidden="true" />
                            <span>Dar de baja</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onQuickViewBien(bien)}
                          className="inline-flex h-8 items-center gap-1.5 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                        >
                          <i className="bi bi-eye" aria-hidden="true" />
                          <span>Detalle rápido</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>

              <Pagination
                size="small"
                pagination={normalized.pagination}
                onPageChange={setPage}
                loading={bienesQuery.isFetching}
                hideIfSinglePage
              />
            </div>
          )}
      </div>

      {editTarget && (
        <ModalEditarBienRapidoBody
          bien={editTarget}
          onClose={() => setEditTarget(null)}
        />
      )}

      {bajaTarget && (
        <ModalBajaBienBody
          bien={bajaTarget}
          onClose={() => setBajaTarget(null)}
        />
      )}
    </SectionCard>
  );
}

export function Component() {
  const { can } = useAuth();

  const canVerBien = can(permiso(ACCIONES.VER, RECURSOS.BIEN));
  const canCrearBien = can(permiso(ACCIONES.CREAR, RECURSOS.BIEN));
  const canEditarBien = can(permiso(ACCIONES.EDITAR, RECURSOS.BIEN));
  const canBorrarBien = can(permiso(ACCIONES.BORRAR, RECURSOS.BIEN));
  const canVerCategoria = can(permiso(ACCIONES.VER, RECURSOS.CATEGORIA_BIEN));
  const canCrearCategoria = can(
    permiso(ACCIONES.CREAR, RECURSOS.CATEGORIA_BIEN),
  );
  const canVerMarca = can(permiso(ACCIONES.VER, RECURSOS.MARCA));
  const canCrearMarca = can(permiso(ACCIONES.CREAR, RECURSOS.MARCA));
  const canVerModelo = can(permiso(ACCIONES.VER, RECURSOS.MODELO));
  const canCrearModelo = can(permiso(ACCIONES.CREAR, RECURSOS.MODELO));
  const canVerOrdenCompra = can(permiso(ACCIONES.VER, RECURSOS.ORDEN_COMPRA));
  const canCrearAsignacion = can(permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION));

  const tabs = useMemo(() => {
    const list = [];
    if (canCrearBien) {
      list.push({ key: "individual", label: "Alta individual" });
      list.push({ key: "lote", label: "Alta por lotes" });
    }
    if (canVerBien) {
      list.push({ key: "gestion", label: "Modificaciones y bajas" });
    }
    return list;
  }, [canCrearBien, canVerBien]);

  const [selectedTab, setSelectedTab] = useState("");
  const [batchRunning, setBatchRunning] = useState(false);
  const activeTab = useMemo(() => {
    if (tabs.some((t) => t.key === selectedTab)) return selectedTab;
    return tabs[0]?.key ?? "";
  }, [tabs, selectedTab]);

  const [quickBien, setQuickBien] = useState(null);
  const [entregaBien, setEntregaBien] = useState(null);

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Modo Fácil"
        title="Altas, carga por lotes y bajas"
        description="Registrá bienes individuales o por lote con datos compartidos, editá información básica o gestioná bajas patrimoniales."
        backTo="/facil"
        backLabel="Volver a Modo Fácil"
        actions={
          canVerBien ? (
            <Link
              to="/inventario/bienes"
              className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
            >
              <span>Abrir padrón clásico</span>
              <i
                className="bi bi-box-arrow-up-right text-[11px]"
                aria-hidden="true"
              />
            </Link>
          ) : null
        }
      />

      {tabs.length === 0 ? (
        <div className="flex items-start gap-3 rounded border border-primary/30 bg-primary-container p-4 text-xs text-on-primary-container">
          <i
            className="bi bi-info-circle mt-0.5 shrink-0 text-sm text-primary"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="font-semibold">
              No hay pestañas operativas disponibles para tu perfil.
            </p>
            <p className="opacity-90">
              Para registrar, consultar o gestionar bienes en este módulo
              necesitás contar con los permisos{" "}
              <code className="rounded bg-surface/60 px-1 py-0.5 font-mono text-[11px]">
                crear bien
              </code>{" "}
              o{" "}
              <code className="rounded bg-surface/60 px-1 py-0.5 font-mono text-[11px]">
                ver bien
              </code>
              .
            </p>
          </div>
        </div>
      ) : (
        <div
          className={batchRunning ? "pointer-events-none opacity-60" : ""}
          aria-busy={batchRunning}
        >
          <TabBar
            tabs={tabs}
            activeTab={activeTab}
            onSelect={(nextKey) => {
              if (!batchRunning) setSelectedTab(nextKey);
            }}
            ariaLabel="Operaciones de altas y bajas"
          />
        </div>
      )}

      {activeTab === "individual" && canCrearBien && (
        <AltaIndividualTab
          canVerCategoria={canVerCategoria}
          canVerMarca={canVerMarca}
          canVerModelo={canVerModelo}
          canCrearCategoria={canCrearCategoria}
          canCrearMarca={canCrearMarca}
          canCrearModelo={canCrearModelo}
          canVerOrdenCompra={canVerOrdenCompra}
          canCrearAsignacion={canCrearAsignacion}
          onAssignCreated={(bien) => setEntregaBien(bien)}
        />
      )}

      {activeTab === "lote" && canCrearBien && (
        <AltaLoteTab
          canVerCategoria={canVerCategoria}
          canVerMarca={canVerMarca}
          canVerModelo={canVerModelo}
          canCrearCategoria={canCrearCategoria}
          canCrearMarca={canCrearMarca}
          canCrearModelo={canCrearModelo}
          onRunningChange={setBatchRunning}
        />
      )}

      {activeTab === "gestion" && canVerBien && (
        <GestionBienesTab
          canVerBien={canVerBien}
          canVerCategoria={canVerCategoria}
          canEditarBien={canEditarBien}
          canBorrarBien={canBorrarBien}
          onQuickViewBien={(bien) => setQuickBien(bien)}
        />
      )}

      <BienQuickModal
        open={Boolean(quickBien)}
        bienId={getEntityId(quickBien)}
        initialBien={quickBien}
        onClose={() => setQuickBien(null)}
      />

      <ModalEntregaPatrimonial
        open={Boolean(entregaBien)}
        bienPreseleccionado={entregaBien}
        onClose={() => setEntregaBien(null)}
      />
    </div>
  );
}
