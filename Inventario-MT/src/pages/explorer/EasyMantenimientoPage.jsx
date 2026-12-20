// Mesa de mantenimiento de Modo Fácil: seguimiento de reparaciones, alta rápida y transiciones en 1 clic.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import {
  keepPreviousData,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { PERMISOS } from "@/domain/permissions";
import { queryKeys } from "@/lib/queryClient";
import {
  extractErrorMessage,
  formatDateValue,
  getEntityId,
} from "@/lib/formatters";
import {
  bienService,
  empleadoService,
  proveedorService,
  reparacionBienService,
} from "@/services";
import { normalizeCollection } from "@/features/ui-mode/easyCatalog";
import ModalBase from "@/features/comprobantes/components/ModalBase";
import ErrorMessage from "@/components/ErrorMessage";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import Pagination from "@/components/base/Pagination";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import SearchableSelect from "@/components/base/SearchableSelect";
import BienQuickModal from "@/components/Explorer/BienQuickModal";
import {
  CardListSkeleton,
  FetchingBadge,
  InlineTextSkeleton,
} from "@/components/Explorer/ExplorerSkeletons";
import {
  formatBienSummary,
  formatEmpleadoDisplay,
  unwrapEntity,
} from "@/components/Explorer/explorerUtils";
import { confirmAction, showError, showSuccess } from "@/utils/alerts";

const PAGE_LIMIT = 12;

const FILTER_TABS = Object.freeze([
  { key: "ABIERTAS", label: "Abiertas" },
  { key: "PENDIENTE", label: "Pendientes" },
  { key: "EN_CURSO", label: "En curso" },
  { key: "FINALIZADA", label: "Finalizadas" },
  { key: "CANCELADA", label: "Canceladas" },
]);

const ESTADO_REPARACION_LABELS = Object.freeze({
  PENDIENTE: "Pendiente",
  EN_CURSO: "En curso",
  FINALIZADA: "Finalizada",
  CANCELADA: "Cancelada",
});

const ESTADO_REPARACION_BADGE_CLASSES = Object.freeze({
  PENDIENTE:
    "border border-warning/30 bg-warning-container text-on-warning-container",
  EN_CURSO: "border border-primary/30 bg-primary-container text-primary",
  FINALIZADA:
    "border border-success/30 bg-success-container text-on-success-container",
  CANCELADA: "border border-error/30 bg-error-container text-error",
});

function invalidateReparacionCaches(queryClient) {
  return Promise.allSettled([
    queryClient.invalidateQueries({
      queryKey: queryKeys.all("reparacionbien"),
    }),
    queryClient.invalidateQueries({ queryKey: queryKeys.all("bien") }),
    queryClient.invalidateQueries({
      queryKey: queryKeys.all("movimientobien"),
    }),
  ]);
}

function formatCosto(value) {
  if (value === null || value === undefined || value === "") return "";
  const num = Number(value);
  if (Number.isNaN(num)) return String(value);
  try {
    return new Intl.NumberFormat("es-AR", {
      style: "currency",
      currency: "ARS",
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    return `$${num}`;
  }
}

function ModalNuevaReparacionBody({
  initialBien = null,
  canVerBien,
  canVerProveedor,
  canVerEmpleado,
  onClose,
  onCreated,
}) {
  const queryClient = useQueryClient();

  const [bienSearch, setBienSearch] = useState("");
  const [debouncedBienSearch, setDebouncedBienSearch] = useState("");
  const [showFirst12, setShowFirst12] = useState(false);
  const [selectedBien, setSelectedBien] = useState(initialBien);

  const [motivo, setMotivo] = useState("");
  const [proveedorId, setProveedorId] = useState("");
  const [proveedor, setProveedor] = useState("");
  const [tecnicoId, setTecnicoId] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedBienSearch(bienSearch.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [bienSearch]);

  const hasBienQuery = debouncedBienSearch.length >= 2;
  const shouldFetchBienes = Boolean(
    canVerBien && (hasBienQuery || showFirst12),
  );

  const bienesParams = useMemo(
    () => ({
      page: 1,
      limit: PAGE_LIMIT,
      ...(hasBienQuery
        ? {
            numeroPatrimonio__contains: debouncedBienSearch,
            mtEquipo__contains: debouncedBienSearch,
            numeroSerie__contains: debouncedBienSearch,
            descripcion__contains: debouncedBienSearch,
          }
        : {}),
    }),
    [hasBienQuery, debouncedBienSearch],
  );

  const bienesQuery = useQuery({
    queryKey: queryKeys.list("bien", bienesParams),
    queryFn: ({ signal }) => bienService.getAll(bienesParams, { signal }),
    enabled: shouldFetchBienes,
    placeholderData: keepPreviousData,
  });

  const bienesList = useMemo(
    () => normalizeCollection(bienesQuery.data).items,
    [bienesQuery.data],
  );

  const proveedoresParams = useMemo(
    () => ({ activo: true, page: 1, limit: 50 }),
    [],
  );

  const proveedoresQuery = useQuery({
    queryKey: queryKeys.list("proveedor", proveedoresParams),
    queryFn: ({ signal }) =>
      proveedorService.getAll(proveedoresParams, { signal }),
    enabled: canVerProveedor,
    staleTime: 1000 * 60 * 5,
  });

  const proveedoresOptions = useMemo(
    () =>
      normalizeCollection(proveedoresQuery.data).items.map((p) => {
        const pId = getEntityId(p);
        return {
          value: String(pId),
          label: p.razonSocial || p.nombre || `Proveedor #${pId}`,
          sublabel: p.cuit ? `CUIT ${p.cuit}` : "",
        };
      }),
    [proveedoresQuery.data],
  );

  const empleadosParams = useMemo(
    () => ({ activo: true, page: 1, limit: 50 }),
    [],
  );

  const empleadosQuery = useQuery({
    queryKey: queryKeys.list("empleado", empleadosParams),
    queryFn: ({ signal }) =>
      empleadoService.getAll(empleadosParams, { signal }),
    enabled: canVerEmpleado,
    staleTime: 1000 * 60 * 5,
  });

  const empleadosOptions = useMemo(
    () =>
      normalizeCollection(empleadosQuery.data).items.map((emp) => {
        const eId = getEntityId(emp);
        const disp = formatEmpleadoDisplay(emp, eId);
        return {
          value: String(eId),
          label: disp.title,
          sublabel: disp.subtitle,
        };
      }),
    [empleadosQuery.data],
  );

  const selectedBienSummary = selectedBien
    ? formatBienSummary(selectedBien)
    : null;

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    const bienId = selectedBien ? getEntityId(selectedBien) : "";
    if (!bienId) {
      setFormError("Seleccioná el bien que ingresa a reparación.");
      return;
    }
    if (!motivo.trim()) {
      setFormError("Indicá el motivo o falla reportada.");
      return;
    }

    const payload = {
      bienId: Number(bienId) || bienId,
      motivo: motivo.trim(),
      proveedorId: proveedorId ? Number(proveedorId) : null,
      ...(proveedor.trim() ? { proveedor: proveedor.trim() } : {}),
      ...(tecnicoId ? { tecnicoId: Number(tecnicoId) || tecnicoId } : {}),
    };

    setSubmitting(true);
    try {
      await reparacionBienService.create(payload);
      await invalidateReparacionCaches(queryClient);
      showSuccess("Orden de reparación registrada correctamente");
      onCreated?.();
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
      maxWidthClass="max-w-2xl"
      title="Nueva orden de reparación"
      subtitle="Registrá el ingreso de un equipo a servicio técnico interno o externo."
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
            form="form-nueva-reparacion"
            disabled={submitting || !selectedBien || !motivo.trim()}
            className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring disabled:opacity-50"
          >
            {submitting ? (
              <ButtonSpinner />
            ) : (
              <i className="bi bi-wrench-adjustable" aria-hidden="true" />
            )}
            <span>Abrir orden</span>
          </button>
        </>
      }
    >
      <form
        id="form-nueva-reparacion"
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        {formError && <ErrorMessage message={formError} />}

        {/* 1. Seleccionar bien */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-on-surface">
            1. Seleccionar bien *
          </label>

          {!canVerBien && !selectedBienSummary ? (
            <p className="rounded border border-outline-variant bg-surface-container-low px-3 py-2 text-xs text-on-surface-variant">
              Tu cuenta no tiene permisos para consultar el padrón de bienes.
            </p>
          ) : (
            <div className="space-y-2 rounded border border-outline bg-surface p-3">
              {selectedBienSummary ? (
                <div className="flex items-center justify-between gap-2 rounded border border-primary/30 bg-primary-container px-3 py-2 text-xs text-on-primary-container">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {selectedBienSummary.descripcion}
                    </p>
                    <p className="truncate text-[11px] opacity-85 tabular-nums">
                      {[
                        selectedBienSummary.mt
                          ? `MT ${selectedBienSummary.mt}`
                          : "",
                        selectedBienSummary.patrimonio
                          ? `Pat. ${selectedBienSummary.patrimonio}`
                          : "",
                        selectedBienSummary.serie
                          ? `Serie ${selectedBienSummary.serie}`
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  {canVerBien && (
                    <button
                      type="button"
                      onClick={() => setSelectedBien(null)}
                      className="shrink-0 rounded border border-primary/40 bg-surface px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-surface-container"
                    >
                      Cambiar
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="search"
                      value={bienSearch}
                      onChange={(e) => {
                        setBienSearch(e.target.value);
                        if (showFirst12) setShowFirst12(false);
                      }}
                      placeholder="Buscar por MT, N.º patrimonio, serie o descripción (mín. 2 caracteres)..."
                      aria-label="Buscar bien para reparación"
                      className="h-9 min-w-0 flex-1 rounded border border-outline bg-surface px-2.5 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring"
                    />
                    {!hasBienQuery && (
                      <button
                        type="button"
                        onClick={() => setShowFirst12((prev) => !prev)}
                        className="h-9 shrink-0 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                      >
                        {showFirst12 ? "Ocultar lista" : "Ver primeros 12"}
                      </button>
                    )}
                  </div>

                  {!shouldFetchBienes ? (
                    <p className="text-[11px] text-on-surface-variant">
                      Escribí al menos 2 caracteres para buscar el equipo o tocá
                      &ldquo;Ver primeros 12&rdquo;.
                    </p>
                  ) : (
                    <div className="max-h-48 overflow-y-auto rounded border border-outline-variant bg-surface-container-low">
                      {bienesQuery.isLoading ? (
                        <div className="p-2">
                          <CardListSkeleton
                            count={2}
                            variant="compact"
                            label="Buscando bienes..."
                          />
                        </div>
                      ) : bienesQuery.error ? (
                        <p className="px-3 py-2 text-xs text-error">
                          {extractErrorMessage(bienesQuery.error)}
                        </p>
                      ) : bienesList.length === 0 ? (
                        <p className="px-3 py-2 text-xs text-on-surface-variant">
                          No se encontraron bienes con ese criterio.
                        </p>
                      ) : (
                        <ul className="divide-y divide-outline-variant">
                          {bienesList.map((bien) => {
                            const bId = String(getEntityId(bien));
                            const summary = formatBienSummary(bien);
                            const isBlocked =
                              summary.estado === "BAJA" ||
                              summary.estado === "EN_REPARACION";
                            const isSelected =
                              selectedBien &&
                              String(getEntityId(selectedBien)) === bId;

                            return (
                              <li key={bId}>
                                <button
                                  type="button"
                                  disabled={isBlocked}
                                  onClick={() => setSelectedBien(bien)}
                                  className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                                    isBlocked
                                      ? "cursor-not-allowed bg-surface-container-low opacity-60"
                                      : isSelected
                                        ? "bg-primary-container font-semibold text-primary"
                                        : "bg-surface text-on-surface hover:bg-surface-container-low"
                                  }`}
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <p className="truncate font-medium">
                                      {summary.descripcion}
                                    </p>
                                    <p className="truncate text-[11px] text-on-surface-variant tabular-nums">
                                      {[
                                        summary.mt ? `MT ${summary.mt}` : "",
                                        summary.patrimonio
                                          ? `Pat. ${summary.patrimonio}`
                                          : "",
                                        summary.serie
                                          ? `Serie ${summary.serie}`
                                          : "",
                                      ]
                                        .filter(Boolean)
                                        .join(" · ") || `Bien #${bId}`}
                                    </p>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    <span
                                      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold ${summary.estadoBadgeClass}`}
                                    >
                                      {summary.estadoLabel}
                                    </span>
                                    {isSelected && (
                                      <i
                                        className="bi bi-check-lg text-primary"
                                        aria-hidden="true"
                                      />
                                    )}
                                  </div>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* 2. Motivo / falla */}
        <div className="space-y-1.5">
          <label
            htmlFor="rep-motivo"
            className="block text-xs font-semibold text-on-surface"
          >
            2. Motivo / falla reportada *
          </label>
          <textarea
            id="rep-motivo"
            rows={3}
            required
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Describí brevemente el problema detectado (ej. No enciende, fuente dañada, pantalla con líneas...)"
            className="w-full rounded border border-outline bg-surface px-3 py-2 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring"
          />
        </div>

        {/* 3. Taller / proveedor */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="rep-proveedor-texto"
              className="block text-xs font-semibold text-on-surface"
            >
              3. Taller / proveedor externo (opcional)
            </label>
            <input
              id="rep-proveedor-texto"
              type="text"
              value={proveedor}
              onChange={(e) => setProveedor(e.target.value)}
              placeholder="Nombre del taller o servicio técnico..."
              className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring"
            />
          </div>

          {canVerProveedor && (
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-on-surface">
                Proveedor registrado (opcional)
              </span>
              <SearchableSelect
                value={proveedorId}
                onChange={setProveedorId}
                options={proveedoresOptions}
                placeholder={
                  proveedoresQuery.isLoading
                    ? "Cargando proveedores..."
                    : "Seleccionar proveedor..."
                }
                emptyMessage="Sin proveedores coincidentes"
              />
            </div>
          )}
        </div>

        {/* 4. Técnico interno */}
        {canVerEmpleado && (
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-on-surface">
              4. Técnico interno responsable (opcional)
            </span>
            <SearchableSelect
              value={tecnicoId}
              onChange={setTecnicoId}
              options={empleadosOptions}
              placeholder={
                empleadosQuery.isLoading
                  ? "Cargando personal..."
                  : "Seleccionar técnico interno..."
              }
              emptyMessage="Sin empleados coincidentes"
            />
          </div>
        )}
      </form>
    </ModalBase>
  );
}

function ModalNuevaReparacion({ open, initialBien = null, ...props }) {
  if (!open) return null;
  const bienKey = initialBien ? String(getEntityId(initialBien)) : "new";
  return (
    <ModalNuevaReparacionBody
      key={bienKey}
      initialBien={initialBien}
      {...props}
    />
  );
}

function ModalFinalizarReparacionBody({
  reparacion,
  bienSummary,
  onClose,
  onFinalized,
}) {
  const queryClient = useQueryClient();
  const [diagnostico, setDiagnostico] = useState(reparacion?.diagnostico ?? "");
  const [observaciones, setObservaciones] = useState(
    reparacion?.observaciones ?? "",
  );
  const [costo, setCosto] = useState(
    reparacion?.costo !== null && reparacion?.costo !== undefined
      ? String(reparacion.costo)
      : "",
  );
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    const repId = getEntityId(reparacion);
    const payload = {};
    if (diagnostico.trim()) payload.diagnostico = diagnostico.trim();
    if (observaciones.trim()) payload.observaciones = observaciones.trim();
    if (costo.trim() !== "") {
      const numericCosto = Number(costo);
      if (Number.isNaN(numericCosto) || numericCosto < 0) {
        setFormError("Ingresá un costo válido mayor o igual a 0.");
        return;
      }
      payload.costo = numericCosto;
    }

    setSubmitting(true);
    try {
      await reparacionBienService.finalizar(repId, payload);
      await invalidateReparacionCaches(queryClient);
      showSuccess("Reparación finalizada correctamente");
      onFinalized?.();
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
      maxWidthClass="max-w-lg"
      title="Finalizar reparación"
      subtitle={
        bienSummary
          ? `${bienSummary.descripcion}${bienSummary.patrimonio ? ` · Pat. ${bienSummary.patrimonio}` : ""}`
          : `Orden #${getEntityId(reparacion)}`
      }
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
            form="form-finalizar-reparacion"
            disabled={submitting}
            className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring disabled:opacity-50"
          >
            {submitting ? (
              <ButtonSpinner />
            ) : (
              <i className="bi bi-check2-circle" aria-hidden="true" />
            )}
            <span>Confirmar cierre</span>
          </button>
        </>
      }
    >
      <form
        id="form-finalizar-reparacion"
        onSubmit={handleSubmit}
        className="space-y-3.5"
      >
        {formError && <ErrorMessage message={formError} />}

        <div className="space-y-1.5">
          <label
            htmlFor="fin-diagnostico"
            className="block text-xs font-semibold text-on-surface"
          >
            Diagnóstico / trabajo realizado (opcional)
          </label>
          <textarea
            id="fin-diagnostico"
            rows={3}
            value={diagnostico}
            onChange={(e) => setDiagnostico(e.target.value)}
            placeholder="Ej. Reemplazo de fuente de alimentación y prueba de carga..."
            className="w-full rounded border border-outline bg-surface px-3 py-2 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="fin-observaciones"
            className="block text-xs font-semibold text-on-surface"
          >
            Observaciones adicionales (opcional)
          </label>
          <textarea
            id="fin-observaciones"
            rows={2}
            value={observaciones}
            onChange={(e) => setObservaciones(e.target.value)}
            placeholder="Garantía del repuesto, recomendaciones de uso..."
            className="w-full rounded border border-outline bg-surface px-3 py-2 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="fin-costo"
            className="block text-xs font-semibold text-on-surface"
          >
            Costo final (opcional)
          </label>
          <input
            id="fin-costo"
            type="number"
            min="0"
            step="0.01"
            value={costo}
            onChange={(e) => setCosto(e.target.value)}
            placeholder="0.00"
            className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface tabular-nums placeholder:text-on-surface-variant/80 focus-ring"
          />
        </div>
      </form>
    </ModalBase>
  );
}

export function Component() {
  const queryClient = useQueryClient();
  const { can } = useAuth();

  const canVerReparacion = can(PERMISOS.REPARACION_BIEN.VER);
  const canCrearReparacion = can(PERMISOS.REPARACION_BIEN.CREAR);
  const canIniciarReparacion = can(PERMISOS.REPARACION_BIEN.INICIAR);
  const canFinalizarReparacion = can(PERMISOS.REPARACION_BIEN.FINALIZAR);
  const canCancelarReparacion = can(PERMISOS.REPARACION_BIEN.CANCELAR);
  const canVerBien = can(PERMISOS.BIEN.VER);
  const canCambiarEstadoBien = can(PERMISOS.BIEN.CAMBIAR_ESTADO);
  const canVerEmpleado = can(PERMISOS.EMPLEADO.VER);
  const canVerProveedor = can(PERMISOS.PROVEEDOR.VER);
  const canVerHistorial =
    can(PERMISOS.MOVIMIENTO_BIEN.VER) ||
    can(PERMISOS.MOVIMIENTO_INSUMO.VER) ||
    can(PERMISOS.ASIGNACION.VER) ||
    can(PERMISOS.AUDITORIA.VER);
  const canVerOperaciones =
    canVerReparacion ||
    can(PERMISOS.ASIGNACION.VER) ||
    can(PERMISOS.AUTORIZACION_USO.VER) ||
    can(PERMISOS.COMPONENTE_BIEN.VER);

  const [activeFilter, setActiveFilter] = useState("ABIERTAS");
  const [quickFilter, setQuickFilter] = useState("");
  const [serverPage, setServerPage] = useState(1);
  const [clientPage, setClientPage] = useState(1);

  const [nuevaModalOpen, setNuevaModalOpen] = useState(false);
  const [nuevaModalInitialBien, setNuevaModalInitialBien] = useState(null);
  const [finalizarTarget, setFinalizarTarget] = useState(null);
  const [quickBien, setQuickBien] = useState(null);
  const [busyRepId, setBusyRepId] = useState("");
  const [busyBienId, setBusyBienId] = useState("");

  function openNuevaModal(initialBien = null) {
    setNuevaModalInitialBien(initialBien);
    setNuevaModalOpen(true);
  }

  function closeNuevaModal() {
    setNuevaModalOpen(false);
    setNuevaModalInitialBien(null);
  }

  const bienesEnReparacionQuery = useQuery({
    queryKey: queryKeys.list("bien", {
      estado: "EN_REPARACION",
      noPagination: true,
    }),
    queryFn: ({ signal }) =>
      bienService.getAll(
        { estado: "EN_REPARACION", noPagination: true },
        { signal },
      ),
    enabled: Boolean(canVerBien),
  });

  const reparacionesAbiertasQuery = useQuery({
    queryKey: queryKeys.custom("reparacionbien", "abiertas"),
    queryFn: ({ signal }) =>
      reparacionBienService.getAbiertas({ noPagination: true }, { signal }),
    enabled: Boolean(canVerReparacion),
  });

  const bienesSinOrdenAbierta = useMemo(() => {
    if (!canVerBien || !canVerReparacion) return [];
    if (
      bienesEnReparacionQuery.isLoading ||
      bienesEnReparacionQuery.error ||
      reparacionesAbiertasQuery.isLoading ||
      reparacionesAbiertasQuery.error
    ) {
      return [];
    }

    const bienesEnReparacion = normalizeCollection(
      bienesEnReparacionQuery.data,
    ).items;
    if (bienesEnReparacion.length === 0) return [];

    const abiertasItems = normalizeCollection(
      reparacionesAbiertasQuery.data,
    ).items;

    const bienIdsConOrdenAbierta = new Set();
    for (const rep of abiertasItems) {
      const estado = String(rep.estado || "").toUpperCase();
      if (estado && estado !== "PENDIENTE" && estado !== "EN_CURSO") continue;
      const rawBienId = rep.bienId ?? rep.bien_id ?? getEntityId(rep.bien);
      if (rawBienId !== "" && rawBienId != null) {
        bienIdsConOrdenAbierta.add(String(rawBienId));
      }
    }

    return bienesEnReparacion.filter((bien) => {
      const bienId = getEntityId(bien);
      if (bienId === "" || bienId == null) return false;
      return !bienIdsConOrdenAbierta.has(String(bienId));
    });
  }, [
    canVerBien,
    canVerReparacion,
    bienesEnReparacionQuery.isLoading,
    bienesEnReparacionQuery.error,
    bienesEnReparacionQuery.data,
    reparacionesAbiertasQuery.isLoading,
    reparacionesAbiertasQuery.error,
    reparacionesAbiertasQuery.data,
  ]);

  const trimmedQuickFilter = quickFilter.trim().toLowerCase();
  const hasQuickFilter = Boolean(trimmedQuickFilter);

  const abiertasParams = useMemo(
    () =>
      hasQuickFilter
        ? { page: 1, limit: 50 }
        : { page: serverPage, limit: PAGE_LIMIT },
    [hasQuickFilter, serverPage],
  );

  const reparacionesQuery = useQuery({
    queryKey:
      activeFilter === "ABIERTAS"
        ? queryKeys.custom("reparacionbien", "abiertas", abiertasParams)
        : queryKeys.custom("reparacionbien", "por-estado", activeFilter),
    queryFn: ({ signal }) => {
      if (activeFilter === "ABIERTAS") {
        return reparacionBienService.getAbiertas(abiertasParams, { signal });
      }
      return reparacionBienService.getPorEstado(activeFilter, { signal });
    },
    enabled: canVerReparacion,
    placeholderData: keepPreviousData,
  });

  const normalized = useMemo(
    () => normalizeCollection(reparacionesQuery.data),
    [reparacionesQuery.data],
  );

  // Usa paginación de servidor solo en "Abiertas" sin filtro rápido cuando el backend envía metadata.
  const hasServerPagination =
    activeFilter === "ABIERTAS" && Boolean(normalized.pagination);
  const useServerPaging = !hasQuickFilter && hasServerPagination;

  // Filtra primero sobre los ítems cargados (incluyendo bienes ya cacheados en memoria) y luego pagina.
  const filteredItems = useMemo(() => {
    if (!hasQuickFilter) return normalized.items;
    return normalized.items.filter((rep) => {
      const rawBienId = rep.bienId ?? rep.bien_id ?? getEntityId(rep.bien);
      const cachedBien =
        rawBienId != null
          ? unwrapEntity(
              queryClient.getQueryData(
                queryKeys.detail("bien", String(rawBienId)),
              ),
            )
          : null;
      const bienObj = rep.bien || cachedBien || null;
      const haystack = [
        rep.motivo,
        rep.descripcion,
        rep.diagnostico,
        rep.observaciones,
        rep.proveedor,
        rep.proveedorRegistrado?.razonSocial,
        rep.proveedorRegistrado?.nombre,
        bienObj?.mtEquipo,
        bienObj?.numeroPatrimonio,
        bienObj?.numeroSerie,
        bienObj?.descripcion,
        bienObj?.nombre,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(trimmedQuickFilter);
    });
  }, [normalized.items, hasQuickFilter, trimmedQuickFilter, queryClient]);

  const visibleItems = useMemo(() => {
    if (useServerPaging) return filteredItems;
    const start = (clientPage - 1) * PAGE_LIMIT;
    return filteredItems.slice(start, start + PAGE_LIMIT);
  }, [useServerPaging, filteredItems, clientPage]);

  // Hidrata bajo demanda SOLO los bienes y técnicos faltantes de la página visible post-filtro (máx. 12).
  const missingBienIds = useMemo(() => {
    if (!canVerBien) return [];
    const ids = new Set();
    for (const rep of visibleItems) {
      if (rep.bien?.descripcion || rep.bien?.nombre) continue;
      const bId = rep.bienId ?? rep.bien_id ?? getEntityId(rep.bien);
      if (bId !== "" && bId != null) ids.add(String(bId));
    }
    return Array.from(ids);
  }, [visibleItems, canVerBien]);

  const missingTecnicoIds = useMemo(() => {
    if (!canVerEmpleado) return [];
    const ids = new Set();
    for (const rep of visibleItems) {
      if (rep.tecnico?.apellido || rep.tecnico?.nombre) continue;
      const tId = rep.tecnicoId ?? rep.tecnico_id ?? getEntityId(rep.tecnico);
      if (tId !== "" && tId != null) ids.add(String(tId));
    }
    return Array.from(ids);
  }, [visibleItems, canVerEmpleado]);

  const bienQueries = useQueries({
    queries: missingBienIds.map((id) => ({
      queryKey: queryKeys.detail("bien", id),
      queryFn: ({ signal }) => bienService.getById(id, { signal }),
      enabled: Boolean(id && canVerBien),
      staleTime: 1000 * 60 * 2,
    })),
  });

  const tecnicoQueries = useQueries({
    queries: missingTecnicoIds.map((id) => ({
      queryKey: queryKeys.detail("empleado", id),
      queryFn: ({ signal }) => empleadoService.getById(id, { signal }),
      enabled: Boolean(id && canVerEmpleado),
      staleTime: 1000 * 60 * 5,
    })),
  });

  const bienMap = useMemo(() => {
    const map = new Map();
    missingBienIds.forEach((id, idx) => {
      const entity = unwrapEntity(bienQueries[idx]?.data);
      if (entity) map.set(id, entity);
    });
    return map;
  }, [missingBienIds, bienQueries]);

  const loadingBienIds = useMemo(() => {
    const set = new Set();
    missingBienIds.forEach((id, idx) => {
      if (bienQueries[idx]?.isLoading) set.add(id);
    });
    return set;
  }, [missingBienIds, bienQueries]);

  const tecnicoMap = useMemo(() => {
    const map = new Map();
    missingTecnicoIds.forEach((id, idx) => {
      const entity = unwrapEntity(tecnicoQueries[idx]?.data);
      if (entity) map.set(id, entity);
    });
    return map;
  }, [missingTecnicoIds, tecnicoQueries]);

  const loadingTecnicoIds = useMemo(() => {
    const set = new Set();
    missingTecnicoIds.forEach((id, idx) => {
      if (tecnicoQueries[idx]?.isLoading) set.add(id);
    });
    return set;
  }, [missingTecnicoIds, tecnicoQueries]);

  const effectivePagination = useMemo(() => {
    if (useServerPaging) return normalized.pagination;
    const total = filteredItems.length;
    const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));
    return {
      page: clientPage,
      limit: PAGE_LIMIT,
      total,
      totalPages,
    };
  }, [
    useServerPaging,
    normalized.pagination,
    filteredItems.length,
    clientPage,
  ]);

  function handleFilterChange(nextFilter) {
    setActiveFilter(nextFilter);
    setServerPage(1);
    setClientPage(1);
  }

  function handlePageChange(nextPage) {
    if (useServerPaging) {
      setServerPage(nextPage);
    } else {
      setClientPage(nextPage);
    }
  }

  async function handleIniciar(rep) {
    const repId = String(getEntityId(rep));
    const ok = await confirmAction({
      title: "¿Iniciar reparación?",
      text: "La orden pasará a estado En curso y el equipo permanecerá en servicio técnico.",
      confirmText: "Sí, iniciar",
    });
    if (!ok) return;

    setBusyRepId(repId);
    try {
      await reparacionBienService.iniciar(repId, {});
      await invalidateReparacionCaches(queryClient);
      showSuccess("Reparación iniciada correctamente");
    } catch (err) {
      showError("Error al iniciar reparación", extractErrorMessage(err));
    } finally {
      setBusyRepId("");
    }
  }

  async function handleCancelar(rep) {
    const repId = String(getEntityId(rep));
    const ok = await confirmAction({
      title: "¿Cancelar orden de reparación?",
      text: "Esta acción cerrará la orden como cancelada.",
      confirmText: "Sí, cancelar",
      icon: "warning",
      danger: true,
    });
    if (!ok) return;

    setBusyRepId(repId);
    try {
      await reparacionBienService.cancelar(repId, {});
      await invalidateReparacionCaches(queryClient);
      showSuccess("Reparación cancelada correctamente");
    } catch (err) {
      showError("Error al cancelar reparación", extractErrorMessage(err));
    } finally {
      setBusyRepId("");
    }
  }

  async function handleMarcarDisponible(bien) {
    const bienId = String(getEntityId(bien));
    if (!bienId) return;
    const ok = await confirmAction({
      title: "¿Marcar bien como Disponible?",
      text: "El bien pasará al estado Disponible y saldrá de la lista de equipos en reparación.",
      confirmText: "Sí, marcar disponible",
    });
    if (!ok) return;

    setBusyBienId(bienId);
    try {
      await bienService.cambiarEstado(bienId, { estado: "DISPONIBLE" });
      await invalidateReparacionCaches(queryClient);
      showSuccess("Bien marcado como disponible correctamente");
    } catch (err) {
      showError(
        "Error al marcar bien como disponible",
        extractErrorMessage(err),
      );
    } finally {
      setBusyBienId("");
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Modo Fácil"
        title="Mantenimiento y reparaciones"
        description="Seguimiento ágil de órdenes abiertas, ingreso de equipos a servicio técnico y cierre o cancelación."
        backTo="/facil"
        backLabel="Volver a Modo Fácil"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canCrearReparacion && (
              <button
                type="button"
                onClick={() => openNuevaModal(null)}
                className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
              >
                <i className="bi bi-plus-lg" aria-hidden="true" />
                <span>Nueva orden de reparación</span>
              </button>
            )}
            {canVerOperaciones && (
              <Link
                to="/inventario/operaciones"
                className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
              >
                <span>Ver operaciones clásicas</span>
                <i
                  className="bi bi-box-arrow-up-right text-[11px]"
                  aria-hidden="true"
                />
              </Link>
            )}
          </div>
        }
      />

      {bienesSinOrdenAbierta.length > 0 && (
        <section
          aria-label="Bienes en reparación sin orden abierta"
          className="space-y-3 rounded-lg border border-warning/40 bg-warning-container/40 p-4"
        >
          <div className="flex items-start gap-2.5">
            <i
              className="bi bi-exclamation-triangle-fill mt-0.5 shrink-0 text-sm text-warning"
              aria-hidden="true"
            />
            <div className="min-w-0 space-y-0.5">
              <h2 className="text-sm font-semibold text-on-surface">
                Bienes en estado &ldquo;En reparación&rdquo; sin orden abierta (
                {bienesSinOrdenAbierta.length})
              </h2>
              <p className="text-xs text-on-surface-variant">
                Estos bienes fueron marcados manualmente En reparación pero
                todavía no tienen una orden de seguimiento registrada.
              </p>
            </div>
          </div>

          <ul className="divide-y divide-outline-variant rounded border border-outline-variant bg-surface">
            {bienesSinOrdenAbierta.map((bien) => {
              const bienId = String(getEntityId(bien));
              const summary = formatBienSummary(bien);
              const isBusyBien = busyBienId === bienId;
              return (
                <li
                  key={bienId}
                  className="flex flex-col justify-between gap-2.5 px-3 py-2.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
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
                    </div>
                    <p className="truncate text-xs font-semibold text-on-surface">
                      {summary.descripcion}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {canCrearReparacion && (
                      <button
                        type="button"
                        onClick={() => openNuevaModal(bien)}
                        className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-2.5 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
                      >
                        <i
                          className="bi bi-wrench-adjustable"
                          aria-hidden="true"
                        />
                        <span>Crear orden</span>
                      </button>
                    )}
                    {canCambiarEstadoBien && (
                      <button
                        type="button"
                        disabled={isBusyBien}
                        onClick={() => handleMarcarDisponible(bien)}
                        className="inline-flex h-8 items-center gap-1.5 rounded border border-success/40 bg-success-container px-2.5 text-xs font-semibold text-on-success-container hover:bg-success-container/80 disabled:opacity-50 focus-ring"
                      >
                        {isBusyBien ? (
                          <ButtonSpinner />
                        ) : (
                          <i
                            className="bi bi-check-circle"
                            aria-hidden="true"
                          />
                        )}
                        <span>Marcar como Disponible</span>
                      </button>
                    )}
                    {canVerBien && (
                      <button
                        type="button"
                        onClick={() => setQuickBien(bien)}
                        className="inline-flex h-8 items-center gap-1.5 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                      >
                        <i className="bi bi-eye" aria-hidden="true" />
                        <span>Detalle</span>
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <SectionCard
        title="Órdenes de servicio técnico"
        subtitle="Filtrá por estado operativo y gestioná el avance de cada reparación sin salir de la mesa."
      >
        <div className="space-y-4">
          {/* Chips de estado + filtro rápido */}
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div
              role="group"
              aria-label="Filtrar órdenes por estado"
              className="flex flex-wrap items-center gap-1.5"
            >
              {FILTER_TABS.map((chip) => {
                const active = activeFilter === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleFilterChange(chip.key)}
                    className={`h-8 rounded border px-3 text-xs font-medium transition-colors focus-ring ${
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

            <div className="relative w-full lg:max-w-sm">
              <i
                className="bi bi-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-on-surface-variant"
                aria-hidden="true"
              />
              <input
                type="search"
                value={quickFilter}
                onChange={(e) => {
                  setQuickFilter(e.target.value);
                  setClientPage(1);
                }}
                placeholder="Filtrar por motivo, taller, MT o patrimonio..."
                aria-label="Filtrar órdenes cargadas"
                className="h-9 w-full rounded border border-outline bg-surface pl-8 pr-3 text-xs text-on-surface placeholder:text-on-surface-variant/80 focus-ring"
              />
            </div>
          </div>

          {reparacionesQuery.isLoading && (
            <CardListSkeleton
              count={4}
              variant="bien"
              label="Consultando órdenes de reparación..."
            />
          )}

          {reparacionesQuery.error && (
            <ErrorMessage
              message={extractErrorMessage(reparacionesQuery.error)}
            />
          )}

          {!reparacionesQuery.isLoading &&
            !reparacionesQuery.error &&
            visibleItems.length === 0 && (
              <div className="flex items-start gap-3 rounded border border-primary/30 bg-primary-container p-4 text-xs text-on-primary-container">
                <i
                  className="bi bi-info-circle mt-0.5 shrink-0 text-sm text-primary"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-semibold">
                    {hasQuickFilter
                      ? "No se encontraron órdenes con ese filtro rápido."
                      : "No hay órdenes de reparación para el estado seleccionado."}
                  </p>
                  <p className="opacity-90">
                    {hasQuickFilter
                      ? "Probá limpiar el texto de búsqueda o cambiar de pestaña de estado."
                      : canCrearReparacion
                        ? "Podés registrar un nuevo ingreso a servicio técnico desde el botón superior."
                        : "Cuando se registren órdenes en este estado aparecerán aquí."}
                  </p>
                </div>
              </div>
            )}

          {!reparacionesQuery.isLoading &&
            !reparacionesQuery.error &&
            visibleItems.length > 0 && (
              <div className="space-y-3">
                {reparacionesQuery.isFetching && (
                  <div className="flex justify-end">
                    <FetchingBadge />
                  </div>
                )}

                <div
                  className={`space-y-2.5 transition-opacity ${
                    reparacionesQuery.isFetching ? "opacity-60" : ""
                  }`}
                >
                  {visibleItems.map((rep) => {
                    const repId = String(getEntityId(rep));
                    const estado = String(
                      rep.estado || "PENDIENTE",
                    ).toUpperCase();
                    const estadoLabel =
                      ESTADO_REPARACION_LABELS[estado] || estado;
                    const estadoBadgeCls =
                      ESTADO_REPARACION_BADGE_CLASSES[estado] ||
                      "border border-outline bg-surface-container text-on-surface-variant";

                    const rawBienId =
                      rep.bienId ?? rep.bien_id ?? getEntityId(rep.bien);
                    const bienIdStr =
                      rawBienId !== "" && rawBienId != null
                        ? String(rawBienId)
                        : "";
                    const bienObj =
                      (bienIdStr && bienMap.get(bienIdStr)) || rep.bien || null;
                    const isLoadingBien = Boolean(
                      bienIdStr && !bienObj && loadingBienIds.has(bienIdStr),
                    );
                    const bienSummary = bienObj
                      ? formatBienSummary(bienObj)
                      : null;

                    const rawTecnicoId =
                      rep.tecnicoId ??
                      rep.tecnico_id ??
                      getEntityId(rep.tecnico);
                    const tecnicoIdStr =
                      rawTecnicoId !== "" && rawTecnicoId != null
                        ? String(rawTecnicoId)
                        : "";
                    const tecnicoObj =
                      (tecnicoIdStr && tecnicoMap.get(tecnicoIdStr)) ||
                      rep.tecnico ||
                      null;
                    const isLoadingTecnico = Boolean(
                      tecnicoIdStr &&
                      !tecnicoObj &&
                      loadingTecnicoIds.has(tecnicoIdStr),
                    );
                    const tecnicoDisplay =
                      tecnicoObj || tecnicoIdStr
                        ? formatEmpleadoDisplay(tecnicoObj, tecnicoIdStr)
                        : null;

                    const proveedorNombre =
                      rep.proveedorRegistrado?.razonSocial ||
                      rep.proveedorRegistrado?.nombre ||
                      rep.proveedor ||
                      "";

                    const fechaIngreso = formatDateValue(
                      rep.fechaInicio ??
                        rep.fechaIngreso ??
                        rep.fecha_inicio ??
                        rep.createdAt,
                    );
                    const fechaFin = formatDateValue(
                      rep.fechaFin ?? rep.fechaCierre ?? rep.fecha_fin,
                    );
                    const costoFormatted = formatCosto(rep.costo);
                    const isBusy = busyRepId === repId;
                    const isAbierta =
                      estado === "PENDIENTE" || estado === "EN_CURSO";

                    return (
                      <article
                        key={repId}
                        className="flex flex-col gap-3 rounded border border-outline-variant bg-surface p-4 transition-colors hover:border-outline"
                      >
                        <div className="min-w-0 flex-1 space-y-2">
                          {/* Fila superior: estado + identificadores del bien */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold ${estadoBadgeCls}`}
                            >
                              {estadoLabel}
                            </span>

                            {bienSummary?.mt && (
                              <span className="rounded border border-outline bg-surface-container-low px-2 py-0.5 text-[11px] font-semibold text-on-surface tabular-nums">
                                MT: {bienSummary.mt}
                              </span>
                            )}

                            {bienSummary?.patrimonio && (
                              <span className="rounded border border-outline bg-surface-container-low px-2 py-0.5 text-[11px] font-medium text-on-surface tabular-nums">
                                Pat.: {bienSummary.patrimonio}
                              </span>
                            )}

                            {costoFormatted && (
                              <span className="rounded border border-outline-variant bg-surface-container px-2 py-0.5 text-[11px] font-medium text-on-surface tabular-nums">
                                Costo: {costoFormatted}
                              </span>
                            )}
                          </div>

                          {/* Título del bien */}
                          <p className="text-sm font-semibold text-on-surface">
                            {isLoadingBien ? (
                              <InlineTextSkeleton widthClass="w-48" />
                            ) : bienSummary ? (
                              bienSummary.descripcion
                            ) : bienIdStr ? (
                              `Bien #${bienIdStr}`
                            ) : (
                              "Bien sin identificar"
                            )}
                          </p>

                          {/* Motivo / falla */}
                          <p className="text-xs text-on-surface">
                            <span className="font-semibold text-on-surface-variant">
                              Motivo:{" "}
                            </span>
                            {rep.motivo || rep.descripcion || "Sin detalle"}
                          </p>

                          {/* Diagnóstico / observaciones si existen */}
                          {(rep.diagnostico || rep.observaciones) && (
                            <div className="rounded border border-outline-variant bg-surface-container-low px-3 py-2 text-xs text-on-surface-variant space-y-1">
                              {rep.diagnostico && (
                                <p>
                                  <strong className="font-semibold text-on-surface">
                                    Diagnóstico:{" "}
                                  </strong>
                                  {rep.diagnostico}
                                </p>
                              )}
                              {rep.observaciones && (
                                <p>
                                  <strong className="font-semibold text-on-surface">
                                    Observaciones:{" "}
                                  </strong>
                                  {rep.observaciones}
                                </p>
                              )}
                            </div>
                          )}

                          {/* Metadatos: proveedor, técnico, fechas */}
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-on-surface-variant">
                            {proveedorNombre && (
                              <span className="inline-flex items-center gap-1">
                                <i
                                  className="bi bi-building text-primary"
                                  aria-hidden="true"
                                />
                                <span>
                                  Taller / Proveedor:{" "}
                                  <strong className="font-medium text-on-surface">
                                    {proveedorNombre}
                                  </strong>
                                </span>
                              </span>
                            )}

                            {(tecnicoDisplay || isLoadingTecnico) && (
                              <span className="inline-flex items-center gap-1">
                                <i
                                  className="bi bi-person-gear text-primary"
                                  aria-hidden="true"
                                />
                                <span>
                                  Técnico:{" "}
                                  {isLoadingTecnico ? (
                                    <InlineTextSkeleton widthClass="w-28" />
                                  ) : (
                                    <strong className="font-medium text-on-surface">
                                      {tecnicoDisplay?.title}
                                    </strong>
                                  )}
                                </span>
                              </span>
                            )}

                            {fechaIngreso && (
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <i
                                  className="bi bi-calendar-event text-primary"
                                  aria-hidden="true"
                                />
                                <span>Ingreso: {fechaIngreso}</span>
                              </span>
                            )}

                            {fechaFin && (
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <i
                                  className="bi bi-calendar-check text-success"
                                  aria-hidden="true"
                                />
                                <span>Cierre: {fechaFin}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Barra inferior de acciones ordenada por jerarquía */}
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant/70 pt-3">
                          {/* Izquierda: acciones de consulta */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            {canVerBien && bienIdStr && (
                              <button
                                type="button"
                                onClick={() =>
                                  setQuickBien(bienObj || { id: bienIdStr })
                                }
                                className="inline-flex h-8 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface transition-colors hover:bg-surface-container focus-ring"
                              >
                                <i className="bi bi-eye" aria-hidden="true" />
                                <span>Detalle bien</span>
                              </button>
                            )}

                            {canVerHistorial && bienIdStr && (
                              <Link
                                to={`/facil/historial?tipo=BIEN&id=${encodeURIComponent(bienIdStr)}`}
                                className="inline-flex h-8 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface transition-colors hover:bg-surface-container focus-ring"
                              >
                                <i
                                  className="bi bi-clock-history"
                                  aria-hidden="true"
                                />
                                <span>Historia</span>
                              </Link>
                            )}
                          </div>

                          {/* Derecha: acciones de estado (1 primaria + secundarias sobrias) */}
                          {isAbierta &&
                            (canIniciarReparacion ||
                              canFinalizarReparacion ||
                              canCancelarReparacion) && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {canCancelarReparacion && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleCancelar(rep)}
                                    className="inline-flex h-8 items-center gap-1.5 rounded border border-outline-variant bg-surface px-3 text-xs font-medium text-on-surface-variant transition-colors hover:border-error/40 hover:bg-error-container hover:text-error focus-ring disabled:opacity-50"
                                  >
                                    <i
                                      className="bi bi-x-circle"
                                      aria-hidden="true"
                                    />
                                    <span>Cancelar</span>
                                  </button>
                                )}

                                {estado === "PENDIENTE" ? (
                                  <>
                                    {canFinalizarReparacion && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() =>
                                          setFinalizarTarget({
                                            reparacion: rep,
                                            bienSummary,
                                          })
                                        }
                                        className="inline-flex h-8 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface transition-colors hover:border-success/40 hover:bg-success-container hover:text-on-success-container focus-ring disabled:opacity-50"
                                      >
                                        <i
                                          className="bi bi-check2-circle text-success"
                                          aria-hidden="true"
                                        />
                                        <span>Finalizar</span>
                                      </button>
                                    )}

                                    {canIniciarReparacion && (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => handleIniciar(rep)}
                                        className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-3 text-xs font-semibold text-on-primary transition-colors hover:bg-primary-hover focus-ring disabled:opacity-50"
                                      >
                                        {isBusy ? (
                                          <ButtonSpinner />
                                        ) : (
                                          <i
                                            className="bi bi-play-fill"
                                            aria-hidden="true"
                                          />
                                        )}
                                        <span>Iniciar reparación</span>
                                      </button>
                                    )}
                                  </>
                                ) : (
                                  canFinalizarReparacion && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        setFinalizarTarget({
                                          reparacion: rep,
                                          bienSummary,
                                        })
                                      }
                                      className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-3 text-xs font-semibold text-on-primary transition-colors hover:bg-primary-hover focus-ring disabled:opacity-50"
                                    >
                                      <i
                                        className="bi bi-check2-circle"
                                        aria-hidden="true"
                                      />
                                      <span>Finalizar reparación</span>
                                    </button>
                                  )
                                )}
                              </div>
                            )}
                        </div>
                      </article>
                    );
                  })}
                </div>

                <Pagination
                  size="small"
                  pagination={effectivePagination}
                  onPageChange={handlePageChange}
                  loading={reparacionesQuery.isFetching}
                  hideIfSinglePage
                />
              </div>
            )}
        </div>
      </SectionCard>

      <ModalNuevaReparacion
        open={nuevaModalOpen}
        initialBien={nuevaModalInitialBien}
        canVerBien={canVerBien}
        canVerProveedor={canVerProveedor}
        canVerEmpleado={canVerEmpleado}
        onClose={closeNuevaModal}
        onCreated={() => {
          setServerPage(1);
          setClientPage(1);
        }}
      />

      {finalizarTarget && (
        <ModalFinalizarReparacionBody
          reparacion={finalizarTarget.reparacion}
          bienSummary={finalizarTarget.bienSummary}
          onClose={() => setFinalizarTarget(null)}
        />
      )}

      <BienQuickModal
        open={Boolean(quickBien)}
        bienId={quickBien ? getEntityId(quickBien) : null}
        initialBien={quickBien}
        onClose={() => setQuickBien(null)}
      />
    </div>
  );
}
