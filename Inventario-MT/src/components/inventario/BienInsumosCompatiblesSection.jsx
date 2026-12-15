// Gestión de insumos compatibles desde la ficha de un bien patrimonial: vinculación existente y alta rápida.
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useAuth,
  useCategoriaBien,
  useInsumo,
  useMarca,
  useModelo,
} from "@/hooks";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  TIPO_IMPRESION_OPTIONS,
  TIPO_INSUMO_BADGE_CLASSES,
  TIPO_INSUMO_LABELS,
  TIPO_INSUMO_OPTIONS,
} from "@/domain";
import { insumoService } from "@/services/insumos/insumoService";
import { compatibilidadModeloInsumoService } from "@/services/insumos/compatibilidadModeloInsumoService";
import { queryKeys } from "@/lib/queryClient";
import { extractErrorMessage, getEntityId } from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import SearchableSelect from "@/components/base/SearchableSelect";
import { showError, showSuccess } from "@/utils/alerts";

const STATIC_STALE = 1000 * 60 * 15;

const INITIAL_LINK_FORM = {
  insumoId: "",
  observaciones: "",
};

const INITIAL_CREATE_FORM = {
  codigo: "",
  nombre: "",
  descripcion: "",
  categoriaBienId: "",
  marcaId: "",
  modeloId: "",
  unidadMedida: "UNIDAD",
  tipoInsumo: "GENERAL",
  tipoImpresion: "",
  colorToner: "",
  esGenerico: false,
  stockMinimo: 0,
  activo: true,
  observacionesCompatibilidad: "",
};

function extractCreatedId(res) {
  if (!res) return "";
  if (Array.isArray(res)) return getEntityId(res[0]);
  return (
    getEntityId(res) ||
    getEntityId(res?.data) ||
    getEntityId(res?.payload) ||
    getEntityId(res?.payload?.data) ||
    getEntityId(res?.insumo) ||
    ""
  );
}

function extractInsumoList(res) {
  const payload = res?.payload ?? res;
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.rows)) return payload.rows;
  return [];
}

async function resolveCreatedInsumoId(createdRes, codigo) {
  const directId = extractCreatedId(createdRes);
  if (directId) return directId;

  try {
    const byCode = await insumoService.getPorCodigo(codigo);
    const idByCode = extractCreatedId(byCode);
    if (idByCode) return idByCode;
  } catch {
    // Fallback al listado completo si /insumo/codigo/:codigo no está disponible o falla.
  }

  try {
    const listRes = await insumoService.getAll({ noPagination: true });
    const match = extractInsumoList(listRes).find(
      (item) => String(item?.codigo ?? "").trim().toUpperCase() === codigo,
    );
    const idFromList = getEntityId(match);
    if (idFromList) return idFromList;
  } catch {
    // Sin fallback adicional.
  }

  return "";
}

export default function BienInsumosCompatiblesSection({
  modeloId,
  modeloLabel = "",
  insumosCompatibles = [],
  loading = false,
  error = null,
  onUpdated,
}) {
  const { can } = useAuth();
  const queryClient = useQueryClient();

  const canLink = can(
    permiso(ACCIONES.CREAR, RECURSOS.COMPATIBILIDAD_MODELO_INSUMO),
  );
  const canCreateAndLink =
    canLink && can(permiso(ACCIONES.CREAR, RECURSOS.INSUMO));

  // null | "vincular" | "crear"
  const [panelMode, setPanelMode] = useState(null);
  const [linkForm, setLinkForm] = useState(INITIAL_LINK_FORM);
  const [createForm, setCreateForm] = useState(INITIAL_CREATE_FORM);
  const [panelError, setPanelError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const hasModelo = Boolean(modeloId);
  const panelOpen = hasModelo && Boolean(panelMode);

  // Carga diferida del catálogo de insumos activos solo cuando se abre el panel.
  const insumosCatalogo = useInsumo({
    autoFetch: panelOpen,
    initialParams: { activo: true, noPagination: true },
  });

  // Catálogos auxiliares cargados bajo demanda al abrir "Crear y vincular".
  const categorias = useCategoriaBien({
    autoFetch: panelOpen && panelMode === "crear",
    staleTime: STATIC_STALE,
    initialParams: { noPagination: true },
  });
  const marcas = useMarca({
    autoFetch: panelOpen && panelMode === "crear",
    staleTime: STATIC_STALE,
    initialParams: { noPagination: true },
  });
  const modelos = useModelo({
    autoFetch: panelOpen && panelMode === "crear",
    staleTime: STATIC_STALE,
    initialParams: { noPagination: true },
  });

  const linkedInsumoIds = useMemo(() => {
    const ids = new Set();
    for (const item of insumosCompatibles) {
      const directId = getEntityId(item);
      if (directId !== "") ids.add(String(directId));
      if (item?.insumoId != null) ids.add(String(item.insumoId));
      const nestedId = getEntityId(item?.insumo);
      if (nestedId !== "") ids.add(String(nestedId));
    }
    return ids;
  }, [insumosCompatibles]);

  const insumosDisponiblesOptions = useMemo(() => {
    return insumosCatalogo.data
      .filter((ins) => {
        const insId = getEntityId(ins);
        return insId !== "" && !linkedInsumoIds.has(String(insId));
      })
      .map((ins) => {
        const insId = getEntityId(ins);
        const codigo = ins.codigo ? `${ins.codigo} — ` : "";
        const tipoLabel =
          TIPO_INSUMO_LABELS[ins.tipoInsumo] || ins.tipoInsumo || "";
        const marcaLabel = ins.marca?.nombre || "";
        const sublabel = [tipoLabel, marcaLabel].filter(Boolean).join(" · ");
        return {
          value: String(insId),
          label: `${codigo}${ins.nombre || `Insumo #${insId}`}`,
          sublabel,
        };
      });
  }, [insumosCatalogo.data, linkedInsumoIds]);

  const categoriasOptions = useMemo(
    () =>
      categorias.data.map((c) => ({
        value: String(getEntityId(c)),
        label: c.nombre || `Categoría #${getEntityId(c)}`,
      })),
    [categorias.data],
  );

  const marcasOptions = useMemo(
    () =>
      marcas.data.map((m) => ({
        value: String(getEntityId(m)),
        label: m.nombre || `Marca #${getEntityId(m)}`,
      })),
    [marcas.data],
  );

  const modelosFiltradosOptions = useMemo(() => {
    const filtered = createForm.marcaId
      ? modelos.data.filter(
          (m) =>
            String(m.marcaId ?? m.marca?.id ?? "") ===
            String(createForm.marcaId),
        )
      : modelos.data;
    return filtered.map((m) => ({
      value: String(getEntityId(m)),
      label: m.nombre || `Modelo #${getEntityId(m)}`,
    }));
  }, [modelos.data, createForm.marcaId]);

  const esToner = createForm.tipoInsumo === "TONER_CARTUCHO";

  function openMode(mode) {
    setPanelError("");
    setPanelMode((prev) => (prev === mode ? null : mode));
  }

  function closePanel() {
    setPanelMode(null);
    setPanelError("");
    setLinkForm(INITIAL_LINK_FORM);
    setCreateForm(INITIAL_CREATE_FORM);
  }

  function handleMarcaChange(marcaId) {
    setCreateForm((prev) => {
      const modeloActual = modelos.data.find(
        (m) => String(getEntityId(m)) === String(prev.modeloId),
      );
      const pertenece =
        !marcaId ||
        !modeloActual ||
        String(modeloActual.marcaId ?? modeloActual.marca?.id ?? "") ===
          String(marcaId);
      return {
        ...prev,
        marcaId,
        modeloId: pertenece ? prev.modeloId : "",
      };
    });
  }

  function handleTipoInsumoChange(tipoInsumo) {
    setCreateForm((prev) => ({
      ...prev,
      tipoInsumo,
      ...(tipoInsumo !== "TONER_CARTUCHO"
        ? { tipoImpresion: "", colorToner: "" }
        : {}),
    }));
  }

  async function refreshInsumosCatalog() {
    await queryClient.invalidateQueries({ queryKey: queryKeys.all("insumo") });
    await insumosCatalogo.fetchAll().catch(() => {});
  }

  async function handleLinkSubmit(event) {
    event.preventDefault();
    setPanelError("");

    if (!linkForm.insumoId) {
      setPanelError("Debe seleccionar un insumo para vincular.");
      return;
    }

    const payload = {
      insumoId: Number(linkForm.insumoId) || linkForm.insumoId,
      modeloId: Number(modeloId) || modeloId,
      ...(linkForm.observaciones.trim()
        ? { observaciones: linkForm.observaciones.trim() }
        : {}),
    };

    setSubmitting(true);
    try {
      await compatibilidadModeloInsumoService.create(payload);
      showSuccess("Insumo vinculado correctamente al modelo");
      setLinkForm(INITIAL_LINK_FORM);
      setPanelMode(null);
      await onUpdated?.();
    } catch (err) {
      const msg = extractErrorMessage(err);
      setPanelError(msg);
      showError("Error al vincular insumo", msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateAndLinkSubmit(event) {
    event.preventDefault();
    setPanelError("");

    const codigo = createForm.codigo.trim().toUpperCase();
    const nombre = createForm.nombre.trim();
    if (!codigo || !nombre) {
      setPanelError("Código y nombre son obligatorios.");
      return;
    }

    if (!createForm.categoriaBienId) {
      setPanelError("La categoría de bien es obligatoria.");
      return;
    }

    const stockMinimo = Number(createForm.stockMinimo);
    if (Number.isNaN(stockMinimo) || stockMinimo < 0) {
      setPanelError("El stock mínimo debe ser un número mayor o igual a 0.");
      return;
    }

    if (esToner && !createForm.tipoImpresion) {
      setPanelError(
        "El tipo de impresión es obligatorio para insumos de tipo Tóner / Cartucho.",
      );
      return;
    }

    const insumoPayload = {
      codigo,
      nombre,
      ...(createForm.descripcion.trim()
        ? { descripcion: createForm.descripcion.trim() }
        : { descripcion: null }),
      categoriaBienId:
        Number(createForm.categoriaBienId) || createForm.categoriaBienId,
      marcaId: createForm.marcaId
        ? Number(createForm.marcaId) || createForm.marcaId
        : null,
      modeloId: createForm.modeloId
        ? Number(createForm.modeloId) || createForm.modeloId
        : null,
      unidadMedida: createForm.unidadMedida.trim() || "UNIDAD",
      tipoInsumo: createForm.tipoInsumo,
      tipoImpresion: esToner ? createForm.tipoImpresion : null,
      colorToner:
        esToner && createForm.colorToner.trim()
          ? createForm.colorToner.trim()
          : null,
      esGenerico: Boolean(createForm.esGenerico),
      stockMinimo,
      activo: Boolean(createForm.activo),
    };

    const observacionesCompat = createForm.observacionesCompatibilidad.trim();

    setSubmitting(true);
    let createdId;
    try {
      const created = await insumoService.create(insumoPayload);
      createdId = await resolveCreatedInsumoId(created, codigo);
      if (!createdId) {
        const msg = `El insumo "${codigo} — ${nombre}" se creó en el catálogo, pero no se pudo obtener su identificador automáticamente. Seleccionalo en "Vincular existente" para asociarlo al modelo.`;
        setPanelError(msg);
        showError("Insumo creado, falta vincular", msg);
        setCreateForm(INITIAL_CREATE_FORM);
        setLinkForm({ insumoId: "", observaciones: observacionesCompat });
        setPanelMode("vincular");
        await refreshInsumosCatalog();
        setSubmitting(false);
        return;
      }
    } catch (err) {
      const msg = extractErrorMessage(err);
      setPanelError(msg);
      showError("Error al crear insumo", msg);
      setSubmitting(false);
      return;
    }

    try {
      await compatibilidadModeloInsumoService.create({
        insumoId: Number(createdId) || createdId,
        modeloId: Number(modeloId) || modeloId,
        ...(observacionesCompat ? { observaciones: observacionesCompat } : {}),
      });
      showSuccess("Insumo creado y vinculado correctamente al modelo");
      setCreateForm(INITIAL_CREATE_FORM);
      setPanelMode(null);
      await Promise.all([refreshInsumosCatalog(), onUpdated?.()]);
    } catch (linkErr) {
      const detail = extractErrorMessage(linkErr);
      const partialMessage = `El insumo "${codigo} — ${nombre}" se creó en el catálogo, pero falló su vinculación al modelo (${detail || "error desconocido"}). Puede reintentar la vinculación desde el selector sin volver a crearlo.`;
      setPanelError(partialMessage);
      showError("Insumo creado, pero falló la vinculación", partialMessage);
      setCreateForm(INITIAL_CREATE_FORM);
      setLinkForm({
        insumoId: String(createdId),
        observaciones: observacionesCompat,
      });
      setPanelMode("vincular");
      await refreshInsumosCatalog();
    } finally {
      setSubmitting(false);
    }
  }

  const headerActions =
    hasModelo && canLink ? (
      <>
        <button
          type="button"
          onClick={() => openMode("vincular")}
          className={`rounded px-3 py-1.5 text-xs font-semibold ${
            panelMode === "vincular"
              ? "border border-primary bg-primary-container text-primary"
              : "border border-outline bg-surface text-on-surface hover:bg-surface-container-low"
          }`}
        >
          {panelMode === "vincular" ? "Cerrar vinculación" : "+ Vincular insumo"}
        </button>
        {canCreateAndLink && (
          <button
            type="button"
            onClick={() => openMode("crear")}
            className={`rounded px-3 py-1.5 text-xs font-semibold ${
              panelMode === "crear"
                ? "border border-primary bg-primary-container text-primary"
                : "bg-primary text-on-primary"
            }`}
          >
            {panelMode === "crear" ? "Cerrar alta" : "+ Nuevo insumo"}
          </button>
        )}
      </>
    ) : null;

  const subtitle = hasModelo && modeloLabel
    ? `Consumibles compatibles con el modelo ${modeloLabel}`
    : "Consumibles compatibles según el modelo asociado al bien";

  return (
    <SectionCard
      title="Insumos compatibles"
      subtitle={subtitle}
      actions={headerActions}
    >
      {panelOpen && (
        <div className="space-y-3 rounded border border-outline-variant bg-surface-container-low p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-2">
            <div className="flex flex-wrap items-center gap-2">
              {canLink && (
                <button
                  type="button"
                  onClick={() => {
                    setPanelError("");
                    setPanelMode("vincular");
                  }}
                  className={`rounded border px-3 py-1 text-xs font-medium ${
                    panelMode === "vincular"
                      ? "border-primary bg-primary-container text-primary"
                      : "border-outline bg-surface text-on-surface"
                  }`}
                >
                  Vincular existente
                </button>
              )}
              {canCreateAndLink && (
                <button
                  type="button"
                  onClick={() => {
                    setPanelError("");
                    setPanelMode("crear");
                  }}
                  className={`rounded border px-3 py-1 text-xs font-medium ${
                    panelMode === "crear"
                      ? "border-primary bg-primary-container text-primary"
                      : "border-outline bg-surface text-on-surface"
                  }`}
                >
                  Crear y vincular
                </button>
              )}
              {modeloLabel && (
                <span className="text-xs text-on-surface-variant">
                  Modelo destino:{" "}
                  <strong className="text-on-surface">{modeloLabel}</strong>
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={closePanel}
              disabled={submitting}
              className="rounded border border-outline bg-surface px-2.5 py-1 text-xs disabled:opacity-50"
            >
              Cerrar
            </button>
          </div>

          <ErrorMessage
            message={panelError || extractErrorMessage(insumosCatalogo.error)}
          />

          {panelMode === "vincular" && canLink && (
            <form
              onSubmit={handleLinkSubmit}
              className="grid gap-3 md:grid-cols-4"
            >
              <div className="md:col-span-2">
                <SearchableSelect
                  value={linkForm.insumoId}
                  onChange={(val) =>
                    setLinkForm((prev) => ({ ...prev, insumoId: val }))
                  }
                  options={insumosDisponiblesOptions}
                  placeholder={
                    insumosCatalogo.loading
                      ? "Cargando insumos activos..."
                      : "Seleccionar insumo activo *"
                  }
                  emptyMessage={
                    insumosCatalogo.loading
                      ? "Cargando insumos..."
                      : "No hay insumos disponibles sin vincular"
                  }
                  disabled={submitting || insumosCatalogo.loading}
                  required
                />
              </div>
              <input
                placeholder="Observaciones (opcional)"
                value={linkForm.observaciones}
                onChange={(e) =>
                  setLinkForm((prev) => ({
                    ...prev,
                    observaciones: e.target.value,
                  }))
                }
                disabled={submitting}
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              />
              <button
                type="submit"
                disabled={submitting || insumosCatalogo.loading}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                {submitting && <ButtonSpinner />}
                <span>{submitting ? "Vinculando..." : "Vincular insumo"}</span>
              </button>

              {!insumosCatalogo.loading &&
                insumosDisponiblesOptions.length === 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-on-surface-variant md:col-span-4">
                    <span>
                      Todos los insumos activos del catálogo ya están vinculados
                      a este modelo.
                    </span>
                    {canCreateAndLink && (
                      <button
                        type="button"
                        onClick={() => {
                          setPanelError("");
                          setPanelMode("crear");
                        }}
                        className="font-semibold text-primary underline"
                      >
                        Crear y vincular un insumo nuevo
                      </button>
                    )}
                  </div>
                )}
            </form>
          )}

          {panelMode === "crear" && canCreateAndLink && (
            <form
              onSubmit={handleCreateAndLinkSubmit}
              className="grid gap-3 md:grid-cols-4"
            >
              <input
                placeholder="Código *"
                value={createForm.codigo}
                onChange={(e) =>
                  setCreateForm((prev) => ({
                    ...prev,
                    codigo: e.target.value.toUpperCase(),
                  }))
                }
                disabled={submitting}
                className="h-9 rounded border border-outline bg-surface px-2 text-xs uppercase"
                required
              />
              <input
                placeholder="Nombre *"
                value={createForm.nombre}
                onChange={(e) =>
                  setCreateForm((prev) => ({ ...prev, nombre: e.target.value }))
                }
                disabled={submitting}
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                required
              />
              <SearchableSelect
                value={createForm.categoriaBienId}
                onChange={(val) =>
                  setCreateForm((prev) => ({ ...prev, categoriaBienId: val }))
                }
                options={categoriasOptions}
                placeholder="Categoría de bien *"
                emptyMessage="Sin categorías coincidentes"
                disabled={submitting}
                required
              />
              <select
                value={createForm.tipoInsumo}
                onChange={(e) => handleTipoInsumoChange(e.target.value)}
                disabled={submitting}
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                required
              >
                {TIPO_INSUMO_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <SearchableSelect
                value={createForm.marcaId}
                onChange={(val) => handleMarcaChange(val)}
                options={marcasOptions}
                placeholder="Marca (opcional)"
                emptyMessage="Sin marcas coincidentes"
                disabled={submitting}
              />
              <SearchableSelect
                value={createForm.modeloId}
                onChange={(val) =>
                  setCreateForm((prev) => ({ ...prev, modeloId: val }))
                }
                options={modelosFiltradosOptions}
                placeholder="Modelo (opcional)"
                emptyMessage="Sin modelos coincidentes"
                disabled={submitting}
              />
              <input
                placeholder="Unidad de medida"
                value={createForm.unidadMedida}
                onChange={(e) =>
                  setCreateForm((prev) => ({
                    ...prev,
                    unidadMedida: e.target.value,
                  }))
                }
                disabled={submitting}
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              />
              <input
                type="number"
                min={0}
                placeholder="Stock mínimo"
                value={createForm.stockMinimo}
                onChange={(e) =>
                  setCreateForm((prev) => ({
                    ...prev,
                    stockMinimo: e.target.value,
                  }))
                }
                disabled={submitting}
                className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              />

              {esToner && (
                <>
                  <select
                    value={createForm.tipoImpresion}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        tipoImpresion: e.target.value,
                      }))
                    }
                    disabled={submitting}
                    className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                    required
                  >
                    <option value="">Tipo de impresión *</option>
                    {TIPO_IMPRESION_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  <input
                    placeholder="Color de tóner (opcional, ej: Negro, Cian)"
                    value={createForm.colorToner}
                    onChange={(e) =>
                      setCreateForm((prev) => ({
                        ...prev,
                        colorToner: e.target.value,
                      }))
                    }
                    disabled={submitting}
                    className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                  />
                </>
              )}

              <input
                placeholder="Descripción (opcional)"
                value={createForm.descripcion}
                onChange={(e) =>
                  setCreateForm((prev) => ({
                    ...prev,
                    descripcion: e.target.value,
                  }))
                }
                disabled={submitting}
                className="h-9 rounded border border-outline bg-surface px-2 text-xs md:col-span-2"
              />
              <input
                placeholder="Observaciones de compatibilidad (opcional)"
                value={createForm.observacionesCompatibilidad}
                onChange={(e) =>
                  setCreateForm((prev) => ({
                    ...prev,
                    observacionesCompatibilidad: e.target.value,
                  }))
                }
                disabled={submitting}
                className="h-9 rounded border border-outline bg-surface px-2 text-xs md:col-span-2"
              />

              <label className="flex h-9 items-center gap-2 rounded border border-outline bg-surface px-2 text-xs text-on-surface">
                <input
                  type="checkbox"
                  checked={createForm.esGenerico}
                  onChange={(e) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      esGenerico: e.target.checked,
                    }))
                  }
                  disabled={submitting}
                />
                Es genérico
              </label>
              <label className="flex h-9 items-center gap-2 rounded border border-outline bg-surface px-2 text-xs text-on-surface">
                <input
                  type="checkbox"
                  checked={createForm.activo}
                  onChange={(e) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      activo: e.target.checked,
                    }))
                  }
                  disabled={submitting}
                />
                Activo
              </label>

              <div className="flex flex-wrap items-center gap-2 md:col-span-4">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary disabled:opacity-50"
                >
                  {submitting && <ButtonSpinner />}
                  <span>
                    {submitting
                      ? "Creando y vinculando..."
                      : "Crear y vincular insumo"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={closePanel}
                  disabled={submitting}
                  className="h-9 rounded border border-outline bg-surface px-3 text-xs disabled:opacity-50"
                >
                  Cancelar
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {loading && <LoadingSpinner label="Consultando insumos compatibles..." />}
      <ErrorMessage message={extractErrorMessage(error)} />

      {!loading && insumosCompatibles.length === 0 ? (
        !hasModelo ? (
          <p className="text-xs text-on-surface-variant">
            Este bien no tiene un modelo asignado, por lo que no se pueden
            resolver insumos compatibles.
          </p>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-outline-variant bg-surface-container-low p-3">
            <p className="text-xs text-on-surface-variant">
              No se encontraron insumos compatibles registrados para el modelo de
              este bien
              {modeloLabel ? ` (${modeloLabel})` : ""}.
            </p>
            {canLink && !panelOpen && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openMode("vincular")}
                  className="rounded border border-outline bg-surface px-3 py-1.5 text-xs font-semibold text-on-surface hover:bg-surface-container"
                >
                  + Vincular insumo existente
                </button>
                {canCreateAndLink && (
                  <button
                    type="button"
                    onClick={() => openMode("crear")}
                    className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
                  >
                    + Crear y vincular insumo
                  </button>
                )}
              </div>
            )}
          </div>
        )
      ) : (
        <DataTable
          columns={[
            {
              key: "codigo",
              label: "Código",
              render: (r) => (
                <span className="font-mono text-xs font-semibold">
                  {r.codigo || "—"}
                </span>
              ),
            },
            {
              key: "nombre",
              label: "Nombre",
              render: (r) => r.nombre || "—",
            },
            {
              key: "tipoInsumo",
              label: "Tipo de insumo",
              render: (r) =>
                r.tipoInsumo ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      TIPO_INSUMO_BADGE_CLASSES[r.tipoInsumo] ||
                      "border border-outline bg-surface-container text-on-surface"
                    }`}
                  >
                    {TIPO_INSUMO_LABELS[r.tipoInsumo] || r.tipoInsumo}
                  </span>
                ) : (
                  "—"
                ),
            },
            {
              key: "marca",
              label: "Marca",
              render: (r) => r.marca?.nombre || "—",
            },
            {
              key: "stock",
              label: "Stock por ubicación",
              render: (r) => {
                const stocks = Array.isArray(r.stocks)
                  ? r.stocks
                  : Array.isArray(r.stockPorUbicacion)
                    ? r.stockPorUbicacion
                    : [];
                if (stocks.length === 0) return "—";
                return stocks
                  .map((s) => {
                    const ubic =
                      s.ubicacion?.nombre ||
                      (s.ubicacionId ? `Ubic. #${s.ubicacionId}` : "Ubic.");
                    return `${ubic}: ${s.cantidad ?? s.stockActual ?? 0}`;
                  })
                  .join(" · ");
              },
            },
          ]}
          rows={insumosCompatibles}
          loading={loading}
        />
      )}
    </SectionCard>
  );
}
