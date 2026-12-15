// Espacio operativo de Modo Fácil: remitos PDF, bienes disponibles y custodias vigentes bajo demanda.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { keepPreviousData, useQueries, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { queryKeys } from "@/lib/queryClient";
import {
  extractErrorMessage,
  formatDateValue,
  getEntityId,
} from "@/lib/formatters";
import {
  asignacionService,
  bienService,
  categoriaBienService,
  direccionService,
  empleadoService,
  oficinaService,
  remitoDetalleService,
  remitoService,
} from "@/services";
import {
  ModalComprobantePdf,
  ModalDevolucionPatrimonial,
  ModalEntregaPatrimonial,
} from "@/features/comprobantes";
import { normalizeCollection } from "@/features/ui-mode/easyCatalog";
import ErrorMessage from "@/components/ErrorMessage";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import TabBar from "@/components/base/TabBar";
import Pagination from "@/components/base/Pagination";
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
import BienResultCard from "@/components/Explorer/BienResultCard";
import {
  CardListSkeleton,
  FetchingBadge,
  InlineTextSkeleton,
} from "@/components/Explorer/ExplorerSkeletons";
import {
  describeAsignacionCustodia,
  formatBienSummary,
  formatEmpleadoDisplay,
} from "@/components/Explorer/explorerUtils";
import {
  MOVIMIENTO_TIPO_BADGE_CLASSES,
  MOVIMIENTO_TIPO_LABELS,
  REMITO_ESTADO_BADGE_CLASSES,
  REMITO_ESTADO_LABELS,
  unwrapEntity,
} from "@/components/Explorer/timelineUtils";

const REMITO_STATUS_CHIPS = Object.freeze([
  { value: "", label: "Todos" },
  { value: "CONFIRMADO", label: "Confirmados" },
  { value: "PENDIENTE", label: "Pendientes" },
  { value: "ANULADO", label: "Anulados" },
]);

const DESTINATARIO_CHIPS = Object.freeze([
  { value: "TODOS", label: "Todas" },
  { value: "EMPLEADO", label: "A empleados" },
  { value: "OFICINA", label: "A oficinas" },
  { value: "DIRECCION", label: "A direcciones" },
]);

const PAGE_LIMIT = 12;

function RemitoDetallesPanel({ remitoId, canVerBien, onQuickViewBien }) {
  const strId = String(remitoId);

  const detallesQuery = useQuery({
    queryKey: queryKeys.custom("remitodetalle", "por-remito", strId),
    queryFn: ({ signal }) => remitoDetalleService.getPorRemito(strId, { signal }),
    enabled: Boolean(strId),
  });

  const detalles = useMemo(
    () => normalizeCollection(detallesQuery.data).items,
    [detallesQuery.data],
  );

  const missingBienIds = useMemo(() => {
    if (!canVerBien) return [];
    const ids = new Set();
    for (const det of detalles) {
      if (det.bien?.descripcion || det.bien?.nombre) continue;
      const bId = det.bienId ?? det.bien_id ?? getEntityId(det.bien);
      if (bId !== "" && bId != null) ids.add(String(bId));
    }
    return Array.from(ids);
  }, [detalles, canVerBien]);

  const bienQueries = useQueries({
    queries: missingBienIds.map((bId) => ({
      queryKey: queryKeys.detail("bien", bId),
      queryFn: ({ signal }) => bienService.getById(bId, { signal }),
      enabled: Boolean(bId && canVerBien),
      staleTime: 1000 * 60 * 2,
    })),
  });

  const hydratedBienMap = useMemo(() => {
    const map = new Map();
    missingBienIds.forEach((bId, index) => {
      const entity = unwrapEntity(bienQueries[index]?.data);
      if (entity) map.set(bId, entity);
    });
    return map;
  }, [missingBienIds, bienQueries]);

  const loadingBienIds = useMemo(() => {
    const set = new Set();
    missingBienIds.forEach((bId, index) => {
      if (bienQueries[index]?.isLoading) {
        set.add(bId);
      }
    });
    return set;
  }, [missingBienIds, bienQueries]);

  if (detallesQuery.isLoading) {
    return (
      <div className="mt-2.5 border-t border-outline-variant pt-2.5">
        <CardListSkeleton
          count={2}
          variant="compact"
          label="Cargando bienes incluidos en el remito..."
        />
      </div>
    );
  }

  if (detallesQuery.error) {
    return (
      <div className="mt-2.5 border-t border-outline-variant pt-2.5">
        <ErrorMessage message={extractErrorMessage(detallesQuery.error)} />
      </div>
    );
  }

  if (detalles.length === 0) {
    return (
      <div className="mt-2.5 border-t border-outline-variant pt-2.5 text-xs text-on-surface-variant">
        Este remito no tiene bienes detallados registrados.
      </div>
    );
  }

  return (
    <div className="mt-2.5 space-y-2 border-t border-outline-variant pt-2.5">
      <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
        Bienes del remito ({detalles.length})
      </p>
      <ul className="divide-y divide-outline-variant rounded border border-outline-variant bg-surface-container-low">
        {detalles.map((det) => {
          const detId = getEntityId(det);
          const rawBienId = det.bienId ?? det.bien_id ?? getEntityId(det.bien);
          const bienIdStr =
            rawBienId !== "" && rawBienId != null ? String(rawBienId) : "";
          const bienObj =
            (bienIdStr && hydratedBienMap.get(bienIdStr)) || det.bien || null;
          const isLoadingBien = Boolean(
            bienIdStr && !bienObj && loadingBienIds.has(bienIdStr),
          );
          const summary = bienObj ? formatBienSummary(bienObj) : null;
          const tipoOp = String(
            det.tipoOperacion ?? det.tipo_operacion ?? "",
          ).toUpperCase();
          const tipoLabel = MOVIMIENTO_TIPO_LABELS[tipoOp] || tipoOp;
          const tipoCls =
            MOVIMIENTO_TIPO_BADGE_CLASSES[tipoOp] ||
            "border border-outline bg-surface-container text-on-surface-variant";

          return (
            <li
              key={detId || `${strId}-${bienIdStr}`}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {tipoLabel && (
                    <span
                      className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold ${tipoCls}`}
                    >
                      {tipoLabel}
                    </span>
                  )}
                  <span className="font-semibold text-on-surface">
                    {isLoadingBien ? (
                      <InlineTextSkeleton widthClass="w-36" />
                    ) : summary ? (
                      summary.descripcion
                    ) : bienIdStr ? (
                      `Bien #${bienIdStr}`
                    ) : (
                      "Bien sin identificar"
                    )}
                  </span>
                </div>
                {summary && (
                  <p className="text-[11px] text-on-surface-variant tabular-nums">
                    {[
                      summary.mt ? `MT ${summary.mt}` : "",
                      summary.patrimonio ? `Pat. ${summary.patrimonio}` : "",
                      summary.serie ? `Serie ${summary.serie}` : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </div>

              {bienIdStr && canVerBien && (
                <button
                  type="button"
                  onClick={() =>
                    onQuickViewBien(bienObj || { id: bienIdStr })
                  }
                  className="inline-flex h-7 items-center gap-1 rounded border border-outline bg-surface px-2 text-[11px] font-medium text-on-surface hover:bg-surface-container focus-ring"
                >
                  <i className="bi bi-eye" aria-hidden="true" />
                  <span>Detalle</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function RemitosTab({
  canVerRemitoDetalle,
  canVerBien,
  canVerEmpleado,
  onOpenPdf,
  onQuickViewBien,
}) {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [estadoFilter, setEstadoFilter] = useState("");
  const [page, setPage] = useState(1);
  const [expandedRemitoId, setExpandedRemitoId] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const queryParams = useMemo(
    () => ({
      page,
      limit: PAGE_LIMIT,
      order: "createdAt",
      direction: "DESC",
      ...(estadoFilter ? { estado: estadoFilter } : {}),
      ...(debouncedSearch
        ? {
            numero__contains: debouncedSearch,
            observaciones__contains: debouncedSearch,
          }
        : {}),
    }),
    [page, estadoFilter, debouncedSearch],
  );

  const remitosQuery = useQuery({
    queryKey: queryKeys.list("remito", queryParams),
    queryFn: ({ signal }) => remitoService.getAll(queryParams, { signal }),
    placeholderData: keepPreviousData,
  });

  const remitosResult = useMemo(
    () => normalizeCollection(remitosQuery.data),
    [remitosQuery.data],
  );

  // Hidrata únicamente los empleados emisor/receptor presentes en la página actual si no vienen embebidos.
  const missingEmpleadoIds = useMemo(() => {
    if (!canVerEmpleado) return [];
    const ids = new Set();
    for (const rem of remitosResult.items) {
      const emisorId =
        rem.empleadoEmisorId ??
        rem.empleado_emisor_id ??
        getEntityId(rem.empleadoEmisor);
      if (
        emisorId !== "" &&
        emisorId != null &&
        !(rem.empleadoEmisor?.apellido || rem.empleadoEmisor?.nombre)
      ) {
        ids.add(String(emisorId));
      }
      const receptorId =
        rem.empleadoReceptorId ??
        rem.empleado_receptor_id ??
        getEntityId(rem.empleadoReceptor);
      if (
        receptorId !== "" &&
        receptorId != null &&
        !(rem.empleadoReceptor?.apellido || rem.empleadoReceptor?.nombre)
      ) {
        ids.add(String(receptorId));
      }
    }
    return Array.from(ids);
  }, [remitosResult.items, canVerEmpleado]);

  const empleadoQueries = useQueries({
    queries: missingEmpleadoIds.map((empId) => ({
      queryKey: queryKeys.detail("empleado", empId),
      queryFn: ({ signal }) => empleadoService.getById(empId, { signal }),
      enabled: Boolean(empId && canVerEmpleado),
      staleTime: 1000 * 60 * 5,
    })),
  });

  const empleadoMap = useMemo(() => {
    const map = new Map();
    missingEmpleadoIds.forEach((empId, index) => {
      const entity = unwrapEntity(empleadoQueries[index]?.data);
      if (entity) map.set(empId, entity);
    });
    return map;
  }, [missingEmpleadoIds, empleadoQueries]);

  const loadingEmpleadoIds = useMemo(() => {
    const set = new Set();
    missingEmpleadoIds.forEach((empId, index) => {
      if (empleadoQueries[index]?.isLoading) {
        set.add(empId);
      }
    });
    return set;
  }, [missingEmpleadoIds, empleadoQueries]);

  function handleEstadoChange(nextEstado) {
    setEstadoFilter(nextEstado);
    setPage(1);
    setExpandedRemitoId("");
  }

  function handleSearchChange(value) {
    setSearchInput(value);
    setPage(1);
  }

  return (
    <SectionCard
      title="Documentos y remitos patrimoniales"
      subtitle="Consultá comprobantes emitidos, revisá sus bienes asociados o descargá el acta PDF en un clic."
    >
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <i
              className="bi bi-search pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-on-surface-variant"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Buscar por N.º de remito u observaciones..."
              aria-label="Buscar remitos por número u observaciones"
              className="h-10 w-full rounded border border-outline bg-surface pl-8 pr-3 text-sm text-on-surface placeholder:text-on-surface-variant focus-ring"
            />
          </div>

          <div
            role="group"
            aria-label="Filtrar remitos por estado"
            className="flex flex-wrap items-center gap-1.5"
          >
            {REMITO_STATUS_CHIPS.map((chip) => {
              const active = estadoFilter === chip.value;
              return (
                <button
                  key={chip.value || "TODOS"}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleEstadoChange(chip.value)}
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
        </div>

        {remitosQuery.isLoading && (
          <CardListSkeleton
            count={4}
            variant="compact"
            label="Cargando remitos..."
          />
        )}

        {remitosQuery.error && (
          <ErrorMessage message={extractErrorMessage(remitosQuery.error)} />
        )}

        {!remitosQuery.isLoading &&
          !remitosQuery.error &&
          remitosResult.items.length === 0 && (
            <div className="rounded border border-dashed border-outline bg-surface-container-low p-6 text-center text-xs text-on-surface-variant">
              No se encontraron remitos con los filtros aplicados.
            </div>
          )}

        {!remitosQuery.isLoading &&
          !remitosQuery.error &&
          remitosResult.items.length > 0 && (
            <div className="space-y-2.5">
              {remitosQuery.isFetching && (
                <div className="flex justify-end">
                  <FetchingBadge />
                </div>
              )}
              <div
                className={`space-y-2.5 transition-opacity ${
                  remitosQuery.isFetching ? "opacity-60" : ""
                }`}
              >
              {remitosResult.items.map((remito) => {
                const remitoId = getEntityId(remito);
                const remitoIdStr = String(remitoId ?? "");
                const estado = String(remito.estado || "PENDIENTE").toUpperCase();
                const estadoLabel = REMITO_ESTADO_LABELS[estado] || estado;
                const estadoCls =
                  REMITO_ESTADO_BADGE_CLASSES[estado] ||
                  "border border-outline bg-surface-container text-on-surface-variant";

                const emisorId =
                  remito.empleadoEmisorId ??
                  remito.empleado_emisor_id ??
                  getEntityId(remito.empleadoEmisor);
                const receptorId =
                  remito.empleadoReceptorId ??
                  remito.empleado_receptor_id ??
                  getEntityId(remito.empleadoReceptor);

                const emisorObj =
                  remito.empleadoEmisor?.apellido || remito.empleadoEmisor?.nombre
                    ? remito.empleadoEmisor
                    : emisorId != null
                      ? empleadoMap.get(String(emisorId))
                      : null;
                const receptorObj =
                  remito.empleadoReceptor?.apellido ||
                  remito.empleadoReceptor?.nombre
                    ? remito.empleadoReceptor
                    : receptorId != null
                      ? empleadoMap.get(String(receptorId))
                      : null;

                const isLoadingEmisor = Boolean(
                  emisorId != null &&
                    !emisorObj &&
                    loadingEmpleadoIds.has(String(emisorId)),
                );
                const isLoadingReceptor = Boolean(
                  receptorId != null &&
                    !receptorObj &&
                    loadingEmpleadoIds.has(String(receptorId)),
                );

                const emisorDisplay =
                  emisorObj || emisorId
                    ? formatEmpleadoDisplay(emisorObj, emisorId).title
                    : "Patrimonio / Sin emisor";
                const receptorDisplay =
                  receptorObj || receptorId
                    ? formatEmpleadoDisplay(receptorObj, receptorId).title
                    : "Sin receptor especificado";

                const isExpanded = expandedRemitoId === remitoIdStr;

                return (
                  <article
                    key={remitoIdStr}
                    className="rounded border border-outline-variant bg-surface p-3.5 transition-colors hover:border-outline"
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-on-surface tabular-nums">
                            {remito.numero || `Remito #${remitoIdStr}`}
                          </span>
                          <span
                            className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold ${estadoCls}`}
                          >
                            {estadoLabel}
                          </span>
                          <span className="text-xs text-on-surface-variant tabular-nums">
                            <i
                              className="bi bi-calendar3 mr-1"
                              aria-hidden="true"
                            />
                            {formatDateValue(remito.fecha ?? remito.createdAt)}
                          </span>
                        </div>

                        <p className="text-xs text-on-surface">
                          <span className="font-medium">
                            {isLoadingEmisor ? (
                              <InlineTextSkeleton widthClass="w-36" />
                            ) : (
                              emisorDisplay
                            )}
                          </span>
                          <span className="mx-1.5 text-on-surface-variant">→</span>
                          <span className="font-medium">
                            {isLoadingReceptor ? (
                              <InlineTextSkeleton widthClass="w-36" />
                            ) : (
                              receptorDisplay
                            )}
                          </span>
                        </p>

                        {remito.observaciones && (
                          <p className="truncate text-xs text-on-surface-variant">
                            {remito.observaciones}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {canVerRemitoDetalle && (
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() =>
                              setExpandedRemitoId(isExpanded ? "" : remitoIdStr)
                            }
                            className={`inline-flex h-8 items-center gap-1.5 rounded border px-2.5 text-xs font-medium focus-ring ${
                              isExpanded
                                ? "border-primary bg-primary-container text-primary"
                                : "border-outline bg-surface text-on-surface hover:bg-surface-container"
                            }`}
                          >
                            <i
                              className={`bi ${isExpanded ? "bi-chevron-up" : "bi-list-ul"}`}
                              aria-hidden="true"
                            />
                            <span>
                              {isExpanded
                                ? "Ocultar bienes"
                                : "Ver bienes del remito"}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            onOpenPdf({
                              remito,
                              remitoId,
                            })
                          }
                          className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
                        >
                          <i
                            className="bi bi-file-earmark-pdf"
                            aria-hidden="true"
                          />
                          <span>Ver / Imprimir PDF</span>
                        </button>

                        <Link
                          to={`/trazabilidad/remitos/${remitoIdStr}`}
                          className="inline-flex h-8 items-center gap-1 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                        >
                          <span>Abrir detalle</span>
                          <i
                            className="bi bi-box-arrow-up-right text-[11px]"
                            aria-hidden="true"
                          />
                        </Link>
                      </div>
                    </div>

                    {isExpanded && canVerRemitoDetalle && (
                      <RemitoDetallesPanel
                        remitoId={remitoIdStr}
                        canVerBien={canVerBien}
                        onQuickViewBien={onQuickViewBien}
                      />
                    )}
                  </article>
                );
              })}
              </div>

              <Pagination
                size="small"
                pagination={remitosResult.pagination}
                onPageChange={(nextPage) => {
                  setPage(nextPage);
                  setExpandedRemitoId("");
                }}
                loading={remitosQuery.isFetching}
                hideIfSinglePage
              />
            </div>
          )}
      </div>
    </SectionCard>
  );
}

function DisponiblesTab({
  canVerCategoria,
  canCrearAsignacion,
  onAssign,
  onQuickViewBien,
}) {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [categoriaFilter, setCategoriaFilter] = useState({
    categoriaId: "",
    subcategoriaId: "",
  });
  const [order, setOrder] = useState("numeroPatrimonio");
  const [direction, setDirection] = useState("ASC");
  const [page, setPage] = useState(1);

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

  const queryParams = useMemo(
    () => ({
      estado: "DISPONIBLE",
      page,
      limit: PAGE_LIMIT,
      order,
      direction,
      ...buildCategoriaFilterParams(categoriaFilter, categoriasList),
      ...(debouncedSearch
        ? {
            numeroPatrimonio__contains: debouncedSearch,
            mtEquipo__contains: debouncedSearch,
            numeroSerie__contains: debouncedSearch,
            descripcion__contains: debouncedSearch,
          }
        : {}),
    }),
    [page, order, direction, categoriaFilter, categoriasList, debouncedSearch],
  );

  const disponiblesQuery = useQuery({
    queryKey: queryKeys.list("bien", queryParams),
    queryFn: ({ signal }) => bienService.getAll(queryParams, { signal }),
    placeholderData: keepPreviousData,
  });

  const disponiblesResult = useMemo(
    () => normalizeCollection(disponiblesQuery.data),
    [disponiblesQuery.data],
  );

  const hasActiveFilters = Boolean(
    searchInput.trim() || categoriaFilter.categoriaId,
  );

  return (
    <SectionCard
      title="Bienes disponibles para asignar"
      subtitle="Consultá equipos listos para entrega y verificá su ubicación física actual."
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-60 flex-1">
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
              }}
              placeholder="Filtrar disponibles por MT, N.º patrimonio, serie o descripción..."
              aria-label="Filtrar bienes disponibles"
              className="h-10 w-full rounded border border-outline bg-surface pl-8 pr-3 text-sm text-on-surface placeholder:text-on-surface-variant focus-ring"
            />
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setDebouncedSearch("");
                setCategoriaFilter({ categoriaId: "", subcategoriaId: "" });
                setPage(1);
              }}
              className="h-10 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface-variant hover:bg-surface-container focus-ring"
            >
              Limpiar
            </button>
          )}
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

        {disponiblesQuery.isLoading && (
          <CardListSkeleton
            count={4}
            variant="bien"
            label="Consultando bienes disponibles..."
          />
        )}

        {disponiblesQuery.error && (
          <ErrorMessage message={extractErrorMessage(disponiblesQuery.error)} />
        )}

        {!disponiblesQuery.isLoading &&
          !disponiblesQuery.error &&
          disponiblesResult.items.length === 0 && (
            <div className="rounded border border-dashed border-outline bg-surface-container-low p-6 text-center text-xs text-on-surface-variant">
              No hay bienes disponibles que coincidan con el filtro actual.
            </div>
          )}

        {!disponiblesQuery.isLoading &&
          !disponiblesQuery.error &&
          disponiblesResult.items.length > 0 && (
            <div className="space-y-2.5">
              {disponiblesQuery.isFetching && (
                <div className="flex justify-end">
                  <FetchingBadge />
                </div>
              )}
              <div
                className={`space-y-2.5 transition-opacity ${
                  disponiblesQuery.isFetching ? "opacity-60" : ""
                }`}
              >
                {disponiblesResult.items.map((bien) => (
                  <BienResultCard
                    key={getEntityId(bien)}
                    bien={bien}
                    categoriaLabel={formatCategoriaLabel(bien, categoriaMap)}
                    canAssign={canCrearAsignacion}
                    onAssign={onAssign}
                    onQuickView={onQuickViewBien}
                  />
                ))}
              </div>

              <Pagination
                size="small"
                pagination={disponiblesResult.pagination}
                onPageChange={setPage}
                loading={disponiblesQuery.isFetching}
                hideIfSinglePage
              />
            </div>
          )}
      </div>
    </SectionCard>
  );
}

function getAsignacionRecipientType(asig) {
  if (
    asig.empleado ||
    asig.empleadoId != null ||
    asig.empleado_id != null
  ) {
    return "EMPLEADO";
  }
  if (asig.oficina || asig.oficinaId != null || asig.oficina_id != null) {
    return "OFICINA";
  }
  if (
    asig.direccion ||
    asig.direccionId != null ||
    asig.direccion_id != null
  ) {
    return "DIRECCION";
  }
  return "OTRO";
}

function AsignacionesVigentesTab({
  canVerBien,
  canVerEmpleado,
  canVerOficina,
  canVerDireccion,
  canEditarAsignacion,
  onOpenPdf,
  onReturn,
  onQuickViewBien,
}) {
  const [recipientFilter, setRecipientFilter] = useState("TODOS");
  const [serverPage, setServerPage] = useState(1);
  const [clientPage, setClientPage] = useState(1);

  const isFiltered = recipientFilter !== "TODOS";

  const queryParams = useMemo(
    () =>
      isFiltered
        ? {
            page: 1,
            limit: 50,
            order: "fechaDesde",
            direction: "DESC",
          }
        : {
            page: serverPage,
            limit: PAGE_LIMIT,
            order: "fechaDesde",
            direction: "DESC",
          },
    [isFiltered, serverPage],
  );

  const vigentesQuery = useQuery({
    queryKey: queryKeys.custom("asignacion", "vigentes", queryParams),
    queryFn: ({ signal }) =>
      asignacionService.getVigentes(queryParams, { signal }),
    placeholderData: keepPreviousData,
  });

  const normalized = useMemo(
    () => normalizeCollection(vigentesQuery.data),
    [vigentesQuery.data],
  );

  const filteredItems = useMemo(() => {
    if (!isFiltered) return normalized.items;
    return normalized.items.filter(
      (item) => getAsignacionRecipientType(item) === recipientFilter,
    );
  }, [normalized.items, isFiltered, recipientFilter]);

  // Usa paginación de servidor solo cuando no hay filtro cliente y el endpoint devolvió metadata de paginación.
  const hasServerPagination = Boolean(normalized.pagination);
  const useServerPaging = !isFiltered && hasServerPagination;

  const visibleItems = useMemo(() => {
    if (useServerPaging) return filteredItems;
    const start = (clientPage - 1) * PAGE_LIMIT;
    return filteredItems.slice(start, start + PAGE_LIMIT);
  }, [useServerPaging, filteredItems, clientPage]);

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
  }, [useServerPaging, normalized.pagination, filteredItems.length, clientPage]);

  const showFilterCapNote =
    isFiltered && (normalized.pagination?.total ?? 0) > 50;

  function handlePageChange(nextPage) {
    if (useServerPaging) {
      setServerPage(nextPage);
    } else {
      setClientPage(nextPage);
    }
  }

  // Hidrata bajo demanda SOLO los IDs faltantes visibles en la página actual.
  const missingBienIds = useMemo(() => {
    if (!canVerBien) return [];
    const ids = new Set();
    for (const asig of visibleItems) {
      if (asig.bien?.descripcion || asig.bien?.nombre) continue;
      const bId = asig.bienId ?? asig.bien_id ?? getEntityId(asig.bien);
      if (bId !== "" && bId != null) ids.add(String(bId));
    }
    return Array.from(ids);
  }, [visibleItems, canVerBien]);

  const missingEmpleadoIds = useMemo(() => {
    if (!canVerEmpleado) return [];
    const ids = new Set();
    for (const asig of visibleItems) {
      if (asig.empleado?.apellido || asig.empleado?.nombre) continue;
      const eId =
        asig.empleadoId ?? asig.empleado_id ?? getEntityId(asig.empleado);
      if (eId !== "" && eId != null) ids.add(String(eId));
    }
    return Array.from(ids);
  }, [visibleItems, canVerEmpleado]);

  const missingOficinaIds = useMemo(() => {
    if (!canVerOficina) return [];
    const ids = new Set();
    for (const asig of visibleItems) {
      if (asig.oficina?.nombre) continue;
      const oId =
        asig.oficinaId ?? asig.oficina_id ?? getEntityId(asig.oficina);
      if (oId !== "" && oId != null) ids.add(String(oId));
    }
    return Array.from(ids);
  }, [visibleItems, canVerOficina]);

  const missingDireccionIds = useMemo(() => {
    if (!canVerDireccion) return [];
    const ids = new Set();
    for (const asig of visibleItems) {
      if (asig.direccion?.nombre) continue;
      const dId =
        asig.direccionId ?? asig.direccion_id ?? getEntityId(asig.direccion);
      if (dId !== "" && dId != null) ids.add(String(dId));
    }
    return Array.from(ids);
  }, [visibleItems, canVerDireccion]);

  const bienQueries = useQueries({
    queries: missingBienIds.map((id) => ({
      queryKey: queryKeys.detail("bien", id),
      queryFn: ({ signal }) => bienService.getById(id, { signal }),
      enabled: Boolean(id && canVerBien),
      staleTime: 1000 * 60 * 2,
    })),
  });

  const empleadoQueries = useQueries({
    queries: missingEmpleadoIds.map((id) => ({
      queryKey: queryKeys.detail("empleado", id),
      queryFn: ({ signal }) => empleadoService.getById(id, { signal }),
      enabled: Boolean(id && canVerEmpleado),
      staleTime: 1000 * 60 * 5,
    })),
  });

  const oficinaQueries = useQueries({
    queries: missingOficinaIds.map((id) => ({
      queryKey: queryKeys.detail("oficina", id),
      queryFn: ({ signal }) => oficinaService.getById(id, { signal }),
      enabled: Boolean(id && canVerOficina),
      staleTime: 1000 * 60 * 5,
    })),
  });

  const direccionQueries = useQueries({
    queries: missingDireccionIds.map((id) => ({
      queryKey: queryKeys.detail("direccion", id),
      queryFn: ({ signal }) => direccionService.getById(id, { signal }),
      enabled: Boolean(id && canVerDireccion),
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

  const empleadoMap = useMemo(() => {
    const map = new Map();
    missingEmpleadoIds.forEach((id, idx) => {
      const entity = unwrapEntity(empleadoQueries[idx]?.data);
      if (entity) map.set(id, entity);
    });
    return map;
  }, [missingEmpleadoIds, empleadoQueries]);

  const oficinaMap = useMemo(() => {
    const map = new Map();
    missingOficinaIds.forEach((id, idx) => {
      const entity = unwrapEntity(oficinaQueries[idx]?.data);
      if (entity) map.set(id, entity);
    });
    return map;
  }, [missingOficinaIds, oficinaQueries]);

  const direccionMap = useMemo(() => {
    const map = new Map();
    missingDireccionIds.forEach((id, idx) => {
      const entity = unwrapEntity(direccionQueries[idx]?.data);
      if (entity) map.set(id, entity);
    });
    return map;
  }, [missingDireccionIds, direccionQueries]);

  return (
    <SectionCard
      title="Custodias y asignaciones vigentes"
      subtitle="Visualizá qué bienes se encuentran entregados actualmente, emití el acta PDF o registrá una devolución."
    >
      <div className="space-y-4">
        <div
          role="group"
          aria-label="Filtrar custodias por tipo de destinatario"
          className="flex flex-wrap items-center gap-1.5"
        >
          {DESTINATARIO_CHIPS.map((chip) => {
            const active = recipientFilter === chip.value;
            return (
              <button
                key={chip.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setRecipientFilter(chip.value);
                  setServerPage(1);
                  setClientPage(1);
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

        {showFilterCapNote && (
          <p className="text-[11px] text-on-surface-variant">
            Mostrando coincidencias dentro de las 50 custodias vigentes más
            recientes.
          </p>
        )}

        {vigentesQuery.isLoading && (
          <CardListSkeleton
            count={4}
            variant="compact"
            label="Cargando custodias vigentes..."
          />
        )}

        {vigentesQuery.error && (
          <ErrorMessage message={extractErrorMessage(vigentesQuery.error)} />
        )}

        {!vigentesQuery.isLoading &&
          !vigentesQuery.error &&
          visibleItems.length === 0 && (
            <div className="rounded border border-dashed border-outline bg-surface-container-low p-6 text-center text-xs text-on-surface-variant">
              No se registran custodias vigentes para el filtro seleccionado.
            </div>
          )}

        {!vigentesQuery.isLoading &&
          !vigentesQuery.error &&
          visibleItems.length > 0 && (
            <div className="space-y-2.5">
              {vigentesQuery.isFetching && (
                <div className="flex justify-end">
                  <FetchingBadge />
                </div>
              )}
              <div
                className={`space-y-2.5 transition-opacity ${
                  vigentesQuery.isFetching ? "opacity-60" : ""
                }`}
              >
              {visibleItems.map((asig) => {
                const asigId = getEntityId(asig);
                const rawBienId =
                  asig.bienId ?? asig.bien_id ?? getEntityId(asig.bien);
                const bienIdStr =
                  rawBienId !== "" && rawBienId != null ? String(rawBienId) : "";
                const bienObj =
                  (bienIdStr && bienMap.get(bienIdStr)) || asig.bien || null;
                const bienSummary = bienObj ? formatBienSummary(bienObj) : null;

                const eId =
                  asig.empleadoId ??
                  asig.empleado_id ??
                  getEntityId(asig.empleado);
                const oId =
                  asig.oficinaId ??
                  asig.oficina_id ??
                  getEntityId(asig.oficina);
                const dId =
                  asig.direccionId ??
                  asig.direccion_id ??
                  getEntityId(asig.direccion);

                const hydratedAsig = {
                  ...asig,
                  empleado:
                    asig.empleado?.apellido || asig.empleado?.nombre
                      ? asig.empleado
                      : eId != null
                        ? empleadoMap.get(String(eId)) || asig.empleado
                        : asig.empleado,
                  oficina: asig.oficina?.nombre
                    ? asig.oficina
                    : oId != null
                      ? oficinaMap.get(String(oId)) || asig.oficina
                      : asig.oficina,
                  direccion: asig.direccion?.nombre
                    ? asig.direccion
                    : dId != null
                      ? direccionMap.get(String(dId)) || asig.direccion
                      : asig.direccion,
                };

                const custodia = describeAsignacionCustodia(hydratedAsig);
                const remitoId =
                  asig.remitoId ??
                  asig.remito_id ??
                  getEntityId(asig.remito) ??
                  null;

                return (
                  <article
                    key={asigId || `${bienIdStr}-${asig.fechaDesde}`}
                    className="flex flex-col justify-between gap-3 rounded border border-outline-variant bg-surface p-3.5 transition-colors hover:border-outline sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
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
                        <span className="text-[11px] text-on-surface-variant tabular-nums">
                          Desde: {custodia?.fechaDesde || formatDateValue(asig.fechaDesde)}
                        </span>
                      </div>

                      <p className="text-sm font-semibold text-on-surface">
                        {bienSummary
                          ? bienSummary.descripcion
                          : bienIdStr
                            ? `Bien #${bienIdStr}`
                            : "Bien patrimonial"}
                      </p>

                      {custodia && (
                        <p className="flex flex-wrap items-center gap-1.5 text-xs text-on-surface-variant">
                          <i
                            className={`bi ${custodia.icon} text-primary`}
                            aria-hidden="true"
                          />
                          <strong className="font-medium text-on-surface">
                            {custodia.title}
                          </strong>
                          <span>· {custodia.tipoLabel}</span>
                          {custodia.subtitle && <span>· {custodia.subtitle}</span>}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenPdf({
                            asignacion: hydratedAsig,
                            remitoId,
                            bien: bienObj,
                            tipoOperacion: "ASIGNACION",
                          })
                        }
                        className="inline-flex h-8 items-center gap-1.5 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                      >
                        <i
                          className="bi bi-file-earmark-pdf text-error"
                          aria-hidden="true"
                        />
                        <span>Ver PDF</span>
                      </button>

                      {canEditarAsignacion && (
                        <button
                          type="button"
                          onClick={() =>
                            onReturn({
                              asignacion: hydratedAsig,
                              bien: bienObj,
                            })
                          }
                          className="inline-flex h-8 items-center gap-1.5 rounded border border-warning/40 bg-warning-container px-2.5 text-xs font-semibold text-on-warning-container hover:opacity-90 focus-ring"
                        >
                          <i
                            className="bi bi-box-arrow-in-left"
                            aria-hidden="true"
                          />
                          <span>Retirar / Devolver</span>
                        </button>
                      )}

                      {bienIdStr && canVerBien && (
                        <button
                          type="button"
                          onClick={() =>
                            onQuickViewBien(bienObj || { id: bienIdStr })
                          }
                          className="inline-flex h-8 items-center gap-1.5 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                        >
                          <i className="bi bi-eye" aria-hidden="true" />
                          <span>Detalle bien</span>
                        </button>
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
                loading={vigentesQuery.isFetching}
                hideIfSinglePage
              />
            </div>
          )}
      </div>
    </SectionCard>
  );
}

export function Component() {
  const { can } = useAuth();

  const canVerRemito = can(permiso(ACCIONES.VER, RECURSOS.REMITO));
  const canVerRemitoDetalle = can(
    permiso(ACCIONES.VER, RECURSOS.REMITO_DETALLE),
  );
  const canVerBien = can(permiso(ACCIONES.VER, RECURSOS.BIEN));
  const canVerCategoria = can(permiso(ACCIONES.VER, RECURSOS.CATEGORIA_BIEN));
  const canVerAsignacion = can(permiso(ACCIONES.VER, RECURSOS.ASIGNACION));
  const canCrearAsignacion = can(permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION));
  const canEditarAsignacion = can(
    permiso(ACCIONES.EDITAR, RECURSOS.ASIGNACION),
  );
  const canVerEmpleado = can(permiso(ACCIONES.VER, RECURSOS.EMPLEADO));
  const canVerOficina = can(permiso(ACCIONES.VER, RECURSOS.OFICINA));
  const canVerDireccion = can(permiso(ACCIONES.VER, RECURSOS.DIRECCION));

  const tabs = useMemo(() => {
    const list = [];
    if (canVerRemito) {
      list.push({ key: "remitos", label: "Documentos y Remitos" });
    }
    if (canVerBien) {
      list.push({ key: "disponibles", label: "Bienes disponibles" });
    }
    if (canVerAsignacion) {
      list.push({ key: "asignaciones", label: "Custodias vigentes" });
    }
    return list;
  }, [canVerRemito, canVerBien, canVerAsignacion]);

  const [selectedTab, setSelectedTab] = useState("");
  const activeTab = useMemo(() => {
    if (tabs.some((t) => t.key === selectedTab)) return selectedTab;
    return tabs[0]?.key ?? "";
  }, [tabs, selectedTab]);

  // Modales operativos montados bajo demanda.
  const [entregaModalState, setEntregaModalState] = useState(null);
  const [devolucionModalState, setDevolucionModalState] = useState(null);
  const [pdfModalState, setPdfModalState] = useState(null);
  const [quickBienTarget, setQuickBienTarget] = useState(null);

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Modo Fácil"
        title="Asignaciones, disponibles y documentos"
        description="Gestioná entregas y devoluciones, consultá bienes disponibles para asignar y descargá remitos o actas PDF."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canCrearAsignacion && (
              <button
                type="button"
                onClick={() => setEntregaModalState({})}
                className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
              >
                <i className="bi bi-plus-lg" aria-hidden="true" />
                <span>Nueva entrega / asignación</span>
              </button>
            )}

            {canVerRemito && (
              <Link
                to="/trazabilidad/remitos"
                className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
              >
                <span>Ver gestión avanzada de remitos</span>
                <i
                  className="bi bi-box-arrow-up-right text-[11px]"
                  aria-hidden="true"
                />
              </Link>
            )}
          </div>
        }
      />

      {tabs.length === 0 ? (
        <SectionCard title="Sin secciones disponibles">
          <p className="text-xs text-on-surface-variant">
            Tu perfil no cuenta con permisos para consultar remitos, bienes
            disponibles ni custodias vigentes.
          </p>
        </SectionCard>
      ) : (
        <div className="space-y-4">
          <TabBar
            tabs={tabs}
            activeTab={activeTab}
            onSelect={setSelectedTab}
            ariaLabel="Secciones de asignaciones y documentos"
          />

          {activeTab === "remitos" && canVerRemito && (
            <RemitosTab
              canVerRemitoDetalle={canVerRemitoDetalle}
              canVerBien={canVerBien}
              canVerEmpleado={canVerEmpleado}
              onOpenPdf={setPdfModalState}
              onQuickViewBien={setQuickBienTarget}
            />
          )}

          {activeTab === "disponibles" && canVerBien && (
            <DisponiblesTab
              canVerCategoria={canVerCategoria}
              canCrearAsignacion={canCrearAsignacion}
              onAssign={(bien) =>
                setEntregaModalState({ bienPreseleccionado: bien })
              }
              onQuickViewBien={setQuickBienTarget}
            />
          )}

          {activeTab === "asignaciones" && canVerAsignacion && (
            <AsignacionesVigentesTab
              canVerBien={canVerBien}
              canVerEmpleado={canVerEmpleado}
              canVerOficina={canVerOficina}
              canVerDireccion={canVerDireccion}
              canEditarAsignacion={canEditarAsignacion}
              onOpenPdf={setPdfModalState}
              onReturn={({ asignacion, bien }) =>
                setDevolucionModalState({ asignacion, bien })
              }
              onQuickViewBien={setQuickBienTarget}
            />
          )}
        </div>
      )}

      <BienQuickModal
        open={Boolean(quickBienTarget)}
        bienId={quickBienTarget ? getEntityId(quickBienTarget) : null}
        initialBien={quickBienTarget}
        onClose={() => setQuickBienTarget(null)}
        onAssign={(bien) => {
          setQuickBienTarget(null);
          setEntregaModalState({ bienPreseleccionado: bien });
        }}
        onReturn={({ asignacion, bien }) => {
          setQuickBienTarget(null);
          setDevolucionModalState({ asignacion, bien });
        }}
        onOpenPdf={(payload) => {
          setQuickBienTarget(null);
          setPdfModalState(payload);
        }}
      />

      <ModalEntregaPatrimonial
        open={Boolean(entregaModalState)}
        onClose={() => setEntregaModalState(null)}
        bienPreseleccionado={entregaModalState?.bienPreseleccionado ?? null}
      />

      <ModalDevolucionPatrimonial
        open={Boolean(devolucionModalState?.asignacion)}
        onClose={() => setDevolucionModalState(null)}
        asignacion={devolucionModalState?.asignacion ?? null}
        bien={devolucionModalState?.bien ?? null}
      />

      <ModalComprobantePdf
        open={Boolean(pdfModalState)}
        onClose={() => setPdfModalState(null)}
        remito={pdfModalState?.remito ?? null}
        remitoId={pdfModalState?.remitoId ?? null}
        asignacion={pdfModalState?.asignacion ?? null}
        movimiento={pdfModalState?.movimiento ?? null}
        bien={pdfModalState?.bien ?? null}
        tipoOperacion={pdfModalState?.tipoOperacion ?? ""}
      />
    </div>
  );
}
