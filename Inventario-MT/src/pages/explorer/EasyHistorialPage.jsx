// Historia de Modo Fácil: línea de tiempo unificada bajo demanda para Bien, Empleado, Oficina o Dirección.
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { keepPreviousData, useQueries, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { useAutoFocusSection } from "@/hooks/useAutoFocusSection";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { queryKeys } from "@/lib/queryClient";
import {
  extractErrorMessage,
  formatDateValue,
  getEntityId,
} from "@/lib/formatters";
import {
  adscripcionEmpleadoService,
  asignacionService,
  auditoriaService,
  bienService,
  direccionService,
  edificioService,
  empleadoService,
  empresaService,
  insumoService,
  movimientoBienService,
  movimientoInsumoService,
  oficinaService,
  proveedorService,
  remitoDetalleService,
  remitoService,
  reparacionBienService,
  responsabilidadOficinaService,
  ubicacionService,
  usuarioService,
} from "@/services";
import {
  ModalComprobantePdf,
  ModalDevolucionPatrimonial,
  ModalEntregaPatrimonial,
} from "@/features/comprobantes";
import { AuditoriaRetentionBanner } from "@/features/auditoria";
import { normalizeCollection } from "@/features/ui-mode/easyCatalog";
import ErrorMessage from "@/components/ErrorMessage";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import BienQuickModal from "@/components/Explorer/BienQuickModal";
import {
  CardListSkeleton,
  FetchingBadge,
  QuickModalBodySkeleton,
} from "@/components/Explorer/ExplorerSkeletons";
import {
  formatBienSummary,
  formatEmpleadoDisplay,
  formatUbicacionEstructura,
  isVigenteRecord,
  selectReferenteDireccion,
} from "@/components/Explorer/explorerUtils";
import {
  extractEntityId,
  formatEmpleadoLabel,
  mergeBienTimeline,
  mergeEntidadTimeline,
  resolveCustodia,
  resolveDireccionObj,
  resolveOficinaObj,
  unwrapEntity,
} from "@/components/Explorer/timelineUtils";

const ENTITY_CONFIG = Object.freeze({
  BIEN: {
    id: "BIEN",
    label: "Bien",
    icon: "bi-laptop",
    placeholder: "Buscá por MT, N.º patrimonio, serie o descripción...",
  },
  EMPLEADO: {
    id: "EMPLEADO",
    label: "Empleado",
    icon: "bi-person-badge",
    placeholder: "Buscá por apellido, nombre, legajo o DNI...",
  },
  OFICINA: {
    id: "OFICINA",
    label: "Oficina",
    icon: "bi-door-open",
    placeholder: "Buscá por nombre o código de oficina...",
  },
  DIRECCION: {
    id: "DIRECCION",
    label: "Dirección",
    icon: "bi-diagram-3",
    placeholder: "Buscá por nombre o sigla de dirección...",
  },
});

const TIMELINE_WINDOW_STEP = 20;

function useHydratedEntityMap(
  ids,
  resourceName,
  fetcher,
  enabled,
  staleTime = 1000 * 60 * 5,
) {
  const queries = useQueries({
    queries: ids.map((id) => ({
      queryKey: queryKeys.detail(resourceName, id),
      queryFn: ({ signal }) => fetcher(id, { signal }),
      enabled: Boolean(id && enabled),
      staleTime,
    })),
  });

  return useMemo(() => {
    const map = new Map();
    ids.forEach((id, idx) => {
      const entity = unwrapEntity(queries[idx]?.data);
      if (entity) map.set(id, entity);
    });
    return map;
  }, [ids, queries]);
}

function useHydratedUbicacionEstructuraMap(ids, enabled) {
  const queries = useQueries({
    queries: ids.map((uId) => ({
      queryKey: queryKeys.custom("ubicacion", "estructura", uId),
      queryFn: ({ signal }) => ubicacionService.getEstructura(uId, { signal }),
      enabled: Boolean(uId && enabled),
      staleTime: 1000 * 60 * 5,
    })),
  });

  return useMemo(() => {
    const map = new Map();
    ids.forEach((uId, idx) => {
      const entity = unwrapEntity(queries[idx]?.data);
      if (entity) map.set(uId, entity);
    });
    return map;
  }, [ids, queries]);
}

function useHydratedBienMap(
  asignaciones,
  canVerBien,
  maxHydrate = TIMELINE_WINDOW_STEP,
) {
  const missingBienIds = useMemo(() => {
    if (!canVerBien) return [];
    const sorted = [...asignaciones].sort((a, b) => {
      const dateA = String(a.fechaDesde ?? a.fecha_desde ?? a.createdAt ?? "");
      const dateB = String(b.fechaDesde ?? b.fecha_desde ?? b.createdAt ?? "");
      return dateB.localeCompare(dateA);
    });
    const ids = new Set();
    for (const asig of sorted) {
      if (ids.size >= maxHydrate) break;
      if (asig.bien?.descripcion || asig.bien?.nombre) continue;
      const bId = extractEntityId(asig, "bienId", "bien_id", "bien");
      if (bId) ids.add(bId);
    }
    return Array.from(ids);
  }, [asignaciones, canVerBien, maxHydrate]);

  return useHydratedEntityMap(
    missingBienIds,
    "bien",
    bienService.getById,
    canVerBien,
    1000 * 60 * 2,
  );
}

function useHydratedUsuarioMap(auditorias, canVerUsuario) {
  const missingUserIds = useMemo(() => {
    if (!canVerUsuario || !Array.isArray(auditorias)) return [];
    const ids = new Set();
    for (const aud of auditorias) {
      if (
        aud?.usuario?.nombre ||
        aud?.usuario?.nombreCompleto ||
        aud?.usuario?.username ||
        aud?.usuario?.empleado
      ) {
        continue;
      }
      const uId = extractEntityId(aud, "usuarioId", "usuario_id", "usuario");
      if (uId) ids.add(uId);
    }
    return Array.from(ids).slice(0, 15);
  }, [auditorias, canVerUsuario]);

  return useHydratedEntityMap(
    missingUserIds,
    "usuario",
    usuarioService.getById,
    canVerUsuario,
  );
}

const INSUMOS_MOV_PARAMS = Object.freeze({
  noPagination: true,
  order: "createdAt",
  direction: "DESC",
});

function useInsumoMovimientosEntidad({
  tipoEntidad,
  entityId,
  oficinaIds = [],
  perms,
}) {
  const strId = String(entityId ?? "");
  const enabledMov = Boolean(strId && perms.canVerMovimientoInsumo);

  const movInsumoQuery = useQuery({
    queryKey: queryKeys.list("movimientoinsumo", INSUMOS_MOV_PARAMS),
    queryFn: ({ signal }) =>
      movimientoInsumoService.getAll(INSUMOS_MOV_PARAMS, { signal }),
    enabled: enabledMov,
    staleTime: 1000 * 30,
  });

  const insumoCatalogQuery = useQuery({
    queryKey: queryKeys.list("insumo", { noPagination: true }),
    queryFn: ({ signal }) =>
      insumoService.getAll({ noPagination: true }, { signal }),
    enabled: Boolean(enabledMov && perms.canVerInsumo),
    staleTime: 1000 * 60 * 5,
  });

  const insumoMap = useMemo(() => {
    const map = new Map();
    for (const ins of normalizeCollection(insumoCatalogQuery.data).items) {
      const id = getEntityId(ins);
      if (id !== "" && id != null) map.set(String(id), ins);
    }
    return map;
  }, [insumoCatalogQuery.data]);

  const oficinaIdSet = useMemo(
    () => new Set(oficinaIds.map((id) => String(id))),
    [oficinaIds],
  );

  const movimientosInsumo = useMemo(() => {
    if (!enabledMov) return [];
    const items = normalizeCollection(movInsumoQuery.data).items;
    return items.filter((mov) => {
      if (!mov || typeof mov !== "object") return false;
      if (tipoEntidad === "EMPLEADO") {
        const empDestId = extractEntityId(
          mov,
          "empleadoDestinoId",
          "empleado_destino_id",
          "empleadoDestino",
        );
        return empDestId === strId;
      }
      if (tipoEntidad === "OFICINA") {
        const ofiDestId = extractEntityId(
          mov,
          "oficinaDestinoId",
          "oficina_destino_id",
          "oficinaDestino",
        );
        return ofiDestId === strId;
      }
      if (tipoEntidad === "DIRECCION") {
        const dirDestId = extractEntityId(
          mov,
          "direccionDestinoId",
          "direccion_destino_id",
          "direccionDestino",
        );
        if (dirDestId === strId) return true;
        const ofiDestId = extractEntityId(
          mov,
          "oficinaDestinoId",
          "oficina_destino_id",
          "oficinaDestino",
        );
        return Boolean(ofiDestId && oficinaIdSet.has(ofiDestId));
      }
      return false;
    });
  }, [enabledMov, movInsumoQuery.data, tipoEntidad, strId, oficinaIdSet]);

  return {
    movimientosInsumo,
    insumoMap,
    isLoading: movInsumoQuery.isLoading,
  };
}

function TimelineList({
  events,
  filterChips,
  loading,
  errorMessage,
  canVerBien,
  onOpenPdf,
  onQuickViewBien,
  visibleLimit: controlledLimit,
  onShowMore,
}) {
  const [selectedFilter, setSelectedFilter] = useState("TODO");
  const [internalLimit, setInternalLimit] = useState(TIMELINE_WINDOW_STEP);

  const visibleLimit = controlledLimit ?? internalLimit;
  const handleShowMore =
    onShowMore ??
    (() => setInternalLimit((prev) => prev + TIMELINE_WINDOW_STEP));

  const activeFilter = useMemo(() => {
    if (filterChips.some((c) => c.value === selectedFilter)) {
      return selectedFilter;
    }
    return "TODO";
  }, [filterChips, selectedFilter]);

  const filteredEvents = useMemo(() => {
    if (activeFilter === "TODO") return events;
    return events.filter((ev) => ev.category === activeFilter);
  }, [events, activeFilter]);

  const visibleEvents = useMemo(
    () => filteredEvents.slice(0, visibleLimit),
    [filteredEvents, visibleLimit],
  );
  const remainingCount = Math.max(
    0,
    filteredEvents.length - visibleEvents.length,
  );

  return (
    <SectionCard
      title="Línea de tiempo cronológica"
      subtitle="Eventos ordenados del más reciente al más antiguo."
    >
      <div className="space-y-4">
        <div
          role="group"
          aria-label="Filtrar eventos de la línea de tiempo"
          className="flex flex-wrap items-center gap-1.5"
        >
          {filterChips.map((chip) => {
            const active = activeFilter === chip.value;
            const count =
              chip.value === "TODO"
                ? events.length
                : events.filter((e) => e.category === chip.value).length;
            return (
              <button
                key={chip.value}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedFilter(chip.value)}
                className={`h-8 rounded border px-2.5 text-xs font-medium transition-colors focus-ring ${
                  active
                    ? "border-primary bg-primary-container text-primary"
                    : "border-outline bg-surface text-on-surface-variant hover:bg-surface-container"
                }`}
              >
                {chip.label} ({count})
              </button>
            );
          })}
        </div>

        {loading && (
          <CardListSkeleton
            count={4}
            variant="timeline"
            label="Construyendo línea de tiempo..."
          />
        )}

        {errorMessage && <ErrorMessage message={errorMessage} />}

        {!loading && visibleEvents.length === 0 && (
          <div className="rounded border border-dashed border-outline bg-surface-container-low p-6 text-center text-xs text-on-surface-variant">
            No se registran eventos en esta categoría.
          </div>
        )}

        {visibleEvents.length > 0 && (
          <ol className="relative space-y-3 border-l-2 border-outline-variant pl-4">
            {visibleEvents.map((ev) => {
              const hasPdf = Boolean(ev.remitoId || ev.asignacion);
              const hasBien = Boolean(ev.bienId && canVerBien);

              return (
                <li
                  key={ev.id}
                  className="relative rounded border border-outline-variant bg-surface p-3.5"
                >
                  <span
                    aria-hidden="true"
                    className="absolute -left-5.5 top-4 h-2.5 w-2.5 rounded-full border-2 border-surface bg-primary"
                  />

                  <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold ${ev.badgeClass}`}
                        >
                          {ev.badgeLabel}
                        </span>
                        <span className="text-xs text-on-surface-variant tabular-nums">
                          {formatDateValue(ev.fecha)}
                        </span>
                      </div>

                      <p className="text-sm font-semibold text-on-surface">
                        {ev.titulo}
                      </p>

                      {ev.subtitulo && (
                        <p className="text-xs text-on-surface-variant">
                          {ev.subtitulo}
                        </p>
                      )}

                      {ev.detalle && (
                        <p className="text-xs text-on-surface">{ev.detalle}</p>
                      )}
                    </div>

                    {(hasPdf || hasBien) && (
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {hasPdf && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenPdf({
                                remitoId: ev.remitoId ?? null,
                                asignacion: ev.asignacion ?? null,
                                movimiento: ev.movimiento ?? null,
                                bien: ev.bienObj ?? null,
                                tipoOperacion: ev.tipo || "",
                              })
                            }
                            className="inline-flex h-7 items-center gap-1 rounded border border-outline bg-surface px-2.5 text-[11px] font-medium text-on-surface hover:bg-surface-container focus-ring"
                          >
                            <i
                              className="bi bi-file-earmark-pdf text-error"
                              aria-hidden="true"
                            />
                            <span>Ver PDF</span>
                          </button>
                        )}

                        {hasBien && (
                          <button
                            type="button"
                            onClick={() =>
                              onQuickViewBien(ev.bienObj || { id: ev.bienId })
                            }
                            className="inline-flex h-7 items-center gap-1 rounded border border-outline bg-surface px-2.5 text-[11px] font-medium text-on-surface hover:bg-surface-container focus-ring"
                          >
                            <i className="bi bi-eye" aria-hidden="true" />
                            <span>Detalle bien</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {remainingCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-xs text-on-surface-variant tabular-nums">
              Mostrando {visibleEvents.length} de {filteredEvents.length}{" "}
              eventos
            </p>
            <button
              type="button"
              onClick={handleShowMore}
              className="inline-flex h-8 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
            >
              <i className="bi bi-chevron-down" aria-hidden="true" />
              <span>
                Mostrar {Math.min(TIMELINE_WINDOW_STEP, remainingCount)} más
              </span>
            </button>
          </div>
        )}
      </div>
    </SectionCard>
  );
}

function BienHistorialPanel({
  entityId,
  perms,
  onAssign,
  onReturn,
  onOpenPdf,
  onQuickViewBien,
}) {
  const strId = String(entityId);

  const bienQuery = useQuery({
    queryKey: queryKeys.detail("bien", strId),
    queryFn: ({ signal }) => bienService.getById(strId, { signal }),
    enabled: Boolean(strId && perms.canVerBien),
  });

  const movQuery = useQuery({
    queryKey: queryKeys.custom("movimientobien", "por-bien", strId),
    queryFn: ({ signal }) =>
      movimientoBienService.getPorBien(strId, { signal }),
    enabled: Boolean(strId && perms.canVerMovimientos),
  });

  const asigQuery = useQuery({
    queryKey: queryKeys.custom("asignacion", "por-bien", strId),
    queryFn: ({ signal }) => asignacionService.getPorBien(strId, { signal }),
    enabled: Boolean(strId && perms.canVerAsignacion),
  });

  const remDetQuery = useQuery({
    queryKey: queryKeys.custom("remitodetalle", "por-bien", strId),
    queryFn: ({ signal }) => remitoDetalleService.getPorBien(strId, { signal }),
    enabled: Boolean(strId && perms.canVerRemitoDetalle),
  });

  const repQuery = useQuery({
    queryKey: queryKeys.custom("reparacionbien", "por-bien", strId),
    queryFn: ({ signal }) =>
      reparacionBienService.getPorBien(strId, { signal }),
    enabled: Boolean(strId && perms.canVerReparacion),
  });

  const audParams = useMemo(
    () => ({
      entidadTipo: "Bien",
      entidadId: strId,
      page: 1,
      limit: 25,
      order: "createdAt",
      direction: "DESC",
    }),
    [strId],
  );
  const audQuery = useQuery({
    queryKey: queryKeys.list("auditoria", audParams),
    queryFn: ({ signal }) => auditoriaService.getAll(audParams, { signal }),
    enabled: Boolean(strId && perms.canVerAuditoria),
  });

  const bien = useMemo(() => unwrapEntity(bienQuery.data), [bienQuery.data]);
  const summary = useMemo(() => formatBienSummary(bien), [bien]);
  const bienUbicacionId = useMemo(() => {
    if (!bien) return "";
    const uId =
      bien.ubicacionId ?? bien.ubicacion_id ?? getEntityId(bien.ubicacion);
    return uId !== "" && uId != null ? String(uId) : "";
  }, [bien]);

  const asignaciones = useMemo(
    () => normalizeCollection(asigQuery.data).items,
    [asigQuery.data],
  );
  const movimientosList = useMemo(
    () => normalizeCollection(movQuery.data).items,
    [movQuery.data],
  );
  const remitoDetallesList = useMemo(
    () => normalizeCollection(remDetQuery.data).items,
    [remDetQuery.data],
  );
  const reparacionesList = useMemo(
    () => normalizeCollection(repQuery.data).items,
    [repQuery.data],
  );

  // Hidrata bajo demanda empleados, oficinas, direcciones, remitos, proveedores y ubicaciones de este bien.
  const missingEmpIds = useMemo(() => {
    if (!perms.canVerEmpleado) return [];
    const ids = new Set();
    for (const a of asignaciones) {
      if (a.empleado?.apellido || a.empleado?.nombre) continue;
      const eId = extractEntityId(a, "empleadoId", "empleado_id", "empleado");
      if (eId) ids.add(eId);
    }
    for (const m of movimientosList) {
      if (m.empleado?.apellido || m.empleado?.nombre) continue;
      const eId = extractEntityId(m, "empleadoId", "empleado_id", "empleado");
      if (eId) ids.add(eId);
    }
    for (const r of reparacionesList) {
      if (r.tecnico?.apellido || r.tecnico?.nombre || r.empleado?.apellido || r.empleado?.nombre) {
        continue;
      }
      const eId = extractEntityId(
        r,
        "tecnicoId",
        "tecnico_id",
        "tecnico",
        "empleadoId",
        "empleado_id",
        "empleado",
      );
      if (eId) ids.add(eId);
    }
    return Array.from(ids).slice(0, 25);
  }, [asignaciones, movimientosList, reparacionesList, perms.canVerEmpleado]);

  const missingOfiIds = useMemo(() => {
    if (!perms.canVerOficina) return [];
    const ids = new Set();
    for (const a of asignaciones) {
      if (a.oficina?.nombre) continue;
      const oId = extractEntityId(a, "oficinaId", "oficina_id", "oficina");
      if (oId) ids.add(oId);
    }
    return Array.from(ids).slice(0, 20);
  }, [asignaciones, perms.canVerOficina]);

  const empleadoMap = useHydratedEntityMap(
    missingEmpIds,
    "empleado",
    empleadoService.getById,
    perms.canVerEmpleado,
  );
  const oficinaMap = useHydratedEntityMap(
    missingOfiIds,
    "oficina",
    oficinaService.getById,
    perms.canVerOficina,
  );

  const missingDirIds = useMemo(() => {
    if (!perms.canVerDireccion) return [];
    const ids = new Set();
    for (const a of asignaciones) {
      if (!a.direccion?.nombre) {
        const dId = extractEntityId(a, "direccionId", "direccion_id", "direccion");
        if (dId) ids.add(dId);
      }
    }
    for (const ofi of oficinaMap.values()) {
      if (!ofi?.direccion?.nombre) {
        const dId = extractEntityId(ofi, "direccionId", "direccion_id", "direccion");
        if (dId) ids.add(dId);
      }
    }
    return Array.from(ids).slice(0, 20);
  }, [asignaciones, oficinaMap, perms.canVerDireccion]);

  const direccionMap = useHydratedEntityMap(
    missingDirIds,
    "direccion",
    direccionService.getById,
    perms.canVerDireccion,
  );

  const ubicacionIdsToHydrate = useMemo(() => {
    if (!perms.canVerUbicacion) return [];
    const ids = new Set();
    if (bienUbicacionId) ids.add(bienUbicacionId);
    for (const item of [...movimientosList, ...remitoDetallesList]) {
      const antId = extractEntityId(
        item,
        "ubicacionAnteriorId",
        "ubicacion_anterior_id",
        "ubicacionOrigenId",
        "ubicacionAnterior",
        "ubicacionOrigen",
      );
      const nueId = extractEntityId(
        item,
        "ubicacionNuevaId",
        "ubicacion_nueva_id",
        "ubicacionDestinoId",
        "ubicacionNueva",
        "ubicacionDestino",
      );
      if (antId) ids.add(antId);
      if (nueId) ids.add(nueId);
    }
    return Array.from(ids).slice(0, 20);
  }, [
    bienUbicacionId,
    movimientosList,
    remitoDetallesList,
    perms.canVerUbicacion,
  ]);

  const ubicacionEstructuraMap = useHydratedUbicacionEstructuraMap(
    ubicacionIdsToHydrate,
    perms.canVerUbicacion,
  );

  const missingRemitoIds = useMemo(() => {
    if (!perms.canVerRemito) return [];
    const knownWithNumero = new Set();
    for (const item of [...movimientosList, ...remitoDetallesList]) {
      if (item?.remito?.numero) {
        const rId = extractEntityId(item, "remitoId", "remito_id", "remito");
        if (rId) knownWithNumero.add(rId);
      }
    }
    const ids = new Set();
    for (const item of [...movimientosList, ...remitoDetallesList]) {
      const rId = extractEntityId(item, "remitoId", "remito_id", "remito");
      if (rId && !knownWithNumero.has(rId)) ids.add(rId);
    }
    return Array.from(ids).slice(0, 15);
  }, [movimientosList, remitoDetallesList, perms.canVerRemito]);

  const remitoMap = useHydratedEntityMap(
    missingRemitoIds,
    "remito",
    remitoService.getById,
    perms.canVerRemito,
  );

  const missingProvIds = useMemo(() => {
    if (!perms.canVerProveedor) return [];
    const ids = new Set();
    for (const rep of reparacionesList) {
      if (rep?.proveedor?.razonSocial || rep?.proveedor?.nombre) continue;
      const pId = extractEntityId(rep, "proveedorId", "proveedor_id", "proveedor");
      if (pId) ids.add(pId);
    }
    return Array.from(ids).slice(0, 10);
  }, [reparacionesList, perms.canVerProveedor]);

  const proveedorMap = useHydratedEntityMap(
    missingProvIds,
    "proveedor",
    proveedorService.getById,
    perms.canVerProveedor,
  );

  const ubicacionActual = useMemo(() => {
    const hydrated = bienUbicacionId
      ? ubicacionEstructuraMap.get(bienUbicacionId)
      : null;
    const formatted = formatUbicacionEstructura(hydrated, bien);
    const nombre = formatted.title || summary.ubicacionNombre || "";
    const subtitulo =
      formatted.subtitle ||
      [summary.edificioNombre, summary.piso].filter(Boolean).join(" · ");
    return {
      nombre,
      subtitulo,
    };
  }, [bien, bienUbicacionId, ubicacionEstructuraMap, summary]);

  const asignacionVigenteRaw = useMemo(
    () => asignaciones.find((a) => isVigenteRecord(a)) ?? null,
    [asignaciones],
  );
  const { custodia, hydratedAsig: asignacionVigente } = useMemo(
    () =>
      resolveCustodia(asignacionVigenteRaw, {
        empleadoMap,
        oficinaMap,
        direccionMap,
      }),
    [asignacionVigenteRaw, empleadoMap, oficinaMap, direccionMap],
  );

  const auditoriasList = useMemo(
    () => normalizeCollection(audQuery.data).items,
    [audQuery.data],
  );
  const usuarioMap = useHydratedUsuarioMap(
    auditoriasList,
    perms.canVerUsuario,
  );
  const bienEntidadLabel = useMemo(() => {
    if (!bien) return "";
    const codes = [
      summary.mt ? `MT ${summary.mt}` : "",
      summary.patrimonio ? `Pat. ${summary.patrimonio}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return codes ? `${summary.descripcion} (${codes})` : summary.descripcion;
  }, [bien, summary]);

  const timelineEvents = useMemo(
    () =>
      mergeBienTimeline({
        movimientos: movimientosList,
        asignaciones,
        remitoDetalles: remitoDetallesList,
        reparaciones: reparacionesList,
        auditorias: auditoriasList,
        usuarioMap,
        empleadoMap,
        oficinaMap,
        direccionMap,
        ubicacionEstructuraMap,
        remitoMap,
        proveedorMap,
        entidadLabel: bienEntidadLabel,
      }),
    [
      movimientosList,
      asignaciones,
      remitoDetallesList,
      reparacionesList,
      auditoriasList,
      usuarioMap,
      empleadoMap,
      oficinaMap,
      direccionMap,
      ubicacionEstructuraMap,
      remitoMap,
      proveedorMap,
      bienEntidadLabel,
    ],
  );

  const filterChips = useMemo(() => {
    const chips = [
      { value: "TODO", label: "Todo" },
      { value: "ASIGNACION", label: "Asignaciones / Custodia" },
      { value: "MOVIMIENTO", label: "Movimientos / Remitos" },
    ];
    if (perms.canVerAuditoria) {
      chips.push({ value: "AUDITORIA", label: "Auditoría" });
    }
    return chips;
  }, [perms.canVerAuditoria]);

  const puedeAsignar =
    perms.canCrearAsignacion &&
    summary.estado === "DISPONIBLE" &&
    !asignacionVigente;
  const puedeDevolver = perms.canEditarAsignacion && Boolean(asignacionVigente);

  const isLoadingTimeline =
    movQuery.isLoading ||
    asigQuery.isLoading ||
    remDetQuery.isLoading ||
    repQuery.isLoading ||
    audQuery.isLoading;

  const firstError =
    bienQuery.error || movQuery.error || asigQuery.error || null;

  return (
    <div className="space-y-4">
      <SectionCard
        title={
          bien
            ? summary.descripcion
            : bienQuery.isLoading
              ? "Cargando bien..."
              : "Bien patrimonial"
        }
        subtitle="Resumen patrimonial actual y acciones rápidas."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {puedeAsignar && bien && (
              <button
                type="button"
                onClick={() => onAssign(bien)}
                className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
              >
                <i className="bi bi-arrow-right-circle" aria-hidden="true" />
                <span>Asignar</span>
              </button>
            )}

            {puedeDevolver && bien && (
              <button
                type="button"
                onClick={() =>
                  onReturn({ asignacion: asignacionVigente, bien })
                }
                className="inline-flex h-8 items-center gap-1.5 rounded border border-warning/40 bg-warning-container px-3 text-xs font-semibold text-on-warning-container hover:opacity-90 focus-ring"
              >
                <i className="bi bi-box-arrow-in-left" aria-hidden="true" />
                <span>Retirar / Devolver</span>
              </button>
            )}

            {perms.canVerBien && (
              <Link
                to={`/inventario/bienes/${strId}`}
                className="inline-flex h-8 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
              >
                <span>Abrir ficha técnica</span>
                <i
                  className="bi bi-box-arrow-up-right text-[11px]"
                  aria-hidden="true"
                />
              </Link>
            )}
          </div>
        }
      >
        {bienQuery.isLoading ? (
          <QuickModalBodySkeleton label="Cargando ficha del bien..." />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold ${summary.estadoBadgeClass}`}
              >
                {summary.estadoLabel}
              </span>
              {summary.mt && (
                <span className="rounded border border-outline bg-surface-container-low px-2 py-0.5 text-xs font-semibold text-on-surface tabular-nums">
                  MT: {summary.mt}
                </span>
              )}
              {summary.patrimonio && (
                <span className="rounded border border-outline bg-surface-container-low px-2 py-0.5 text-xs font-medium text-on-surface tabular-nums">
                  Patrimonio: {summary.patrimonio}
                </span>
              )}
              {summary.serie && (
                <span className="text-xs text-on-surface-variant tabular-nums">
                  Serie: {summary.serie}
                </span>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded border border-outline-variant bg-surface-container-low p-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                  Ubicación física actual
                </p>
                <p className="mt-1 text-sm font-semibold text-on-surface">
                  {ubicacionActual.nombre || "Sin ubicación física registrada"}
                </p>
                <p className="text-xs text-on-surface-variant">
                  {ubicacionActual.subtitulo || "—"}
                </p>
              </div>

              <div className="rounded border border-outline-variant bg-surface-container-low p-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                  Custodia vigente
                </p>
                {custodia ? (
                  <>
                    <p className="mt-1 text-sm font-semibold text-on-surface">
                      {custodia.title}
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {custodia.tipoLabel} · Desde {custodia.fechaDesde}
                    </p>
                  </>
                ) : (
                  <p className="mt-1 text-sm font-medium text-on-surface-variant">
                    Sin asignación vigente
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </SectionCard>

      <TimelineList
        events={timelineEvents}
        filterChips={filterChips}
        loading={isLoadingTimeline}
        errorMessage={firstError ? extractErrorMessage(firstError) : ""}
        canVerBien={perms.canVerBien}
        onOpenPdf={(payload) =>
          onOpenPdf({ ...payload, bien: payload.bien || bien })
        }
        onQuickViewBien={onQuickViewBien}
      />
    </div>
  );
}

function EmpleadoHistorialPanel({
  entityId,
  perms,
  onOpenPdf,
  onQuickViewBien,
}) {
  const strId = String(entityId);

  const empQuery = useQuery({
    queryKey: queryKeys.detail("empleado", strId),
    queryFn: ({ signal }) => empleadoService.getById(strId, { signal }),
    enabled: Boolean(strId && perms.canVerEmpleado),
  });

  const asigQuery = useQuery({
    queryKey: queryKeys.custom("asignacion", "por-empleado", strId),
    queryFn: ({ signal }) =>
      asignacionService.getPorEmpleado(strId, { signal }),
    enabled: Boolean(strId && perms.canVerAsignacion),
  });

  const adsQuery = useQuery({
    queryKey: queryKeys.custom("adscripcionempleado", "por-empleado", strId),
    queryFn: ({ signal }) =>
      adscripcionEmpleadoService.getPorEmpleado(strId, { signal }),
    enabled: Boolean(strId && perms.canVerAdscripcion),
  });

  const respQuery = useQuery({
    queryKey: queryKeys.custom("responsabilidadoficina", "por-empleado", strId),
    queryFn: ({ signal }) =>
      responsabilidadOficinaService.getPorEmpleado(strId, { signal }),
    enabled: Boolean(strId && perms.canVerResponsabilidad),
  });

  const [visibleLimit, setVisibleLimit] = useState(TIMELINE_WINDOW_STEP);

  const audParams = useMemo(
    () => ({
      entidadTipo: "Empleado",
      entidadId: strId,
      page: 1,
      limit: 25,
      order: "createdAt",
      direction: "DESC",
    }),
    [strId],
  );
  const audQuery = useQuery({
    queryKey: queryKeys.list("auditoria", audParams),
    queryFn: ({ signal }) => auditoriaService.getAll(audParams, { signal }),
    enabled: Boolean(strId && perms.canVerAuditoria),
  });

  const empleado = useMemo(() => unwrapEntity(empQuery.data), [empQuery.data]);
  const empDisplay = useMemo(
    () => formatEmpleadoLabel(empleado, strId, null, "Empleado"),
    [empleado, strId],
  );

  const asignaciones = useMemo(
    () => normalizeCollection(asigQuery.data).items,
    [asigQuery.data],
  );
  const adscripciones = useMemo(
    () => normalizeCollection(adsQuery.data).items,
    [adsQuery.data],
  );
  const responsabilidades = useMemo(
    () => normalizeCollection(respQuery.data).items,
    [respQuery.data],
  );

  const bienMap = useHydratedBienMap(
    asignaciones,
    perms.canVerBien,
    visibleLimit,
  );

  const missingOfiIds = useMemo(() => {
    if (!perms.canVerOficina) return [];
    const ids = new Set();
    for (const item of [...adscripciones, ...responsabilidades, ...asignaciones]) {
      if (item?.oficina?.nombre) continue;
      const oId = extractEntityId(item, "oficinaId", "oficina_id", "oficina");
      if (oId) ids.add(oId);
    }
    return Array.from(ids).slice(0, 25);
  }, [adscripciones, responsabilidades, asignaciones, perms.canVerOficina]);

  const oficinaMap = useHydratedEntityMap(
    missingOfiIds,
    "oficina",
    oficinaService.getById,
    perms.canVerOficina,
  );

  const missingDirIds = useMemo(() => {
    if (!perms.canVerDireccion) return [];
    const ids = new Set();
    for (const item of [...adscripciones, ...asignaciones]) {
      if (item?.direccion?.nombre) continue;
      const dId = extractEntityId(item, "direccionId", "direccion_id", "direccion");
      if (dId) ids.add(dId);
    }
    for (const ofi of oficinaMap.values()) {
      if (ofi?.direccion?.nombre) continue;
      const dId = extractEntityId(ofi, "direccionId", "direccion_id", "direccion");
      if (dId) ids.add(dId);
    }
    return Array.from(ids).slice(0, 25);
  }, [adscripciones, asignaciones, oficinaMap, perms.canVerDireccion]);

  const direccionMap = useHydratedEntityMap(
    missingDirIds,
    "direccion",
    direccionService.getById,
    perms.canVerDireccion,
  );

  const vigentesCount = useMemo(
    () => asignaciones.filter((a) => isVigenteRecord(a)).length,
    [asignaciones],
  );
  const adscripcionVigente = useMemo(
    () => adscripciones.find((a) => isVigenteRecord(a)) ?? null,
    [adscripciones],
  );
  const jefaturasVigentes = useMemo(
    () => responsabilidades.filter((r) => isVigenteRecord(r)),
    [responsabilidades],
  );

  const adscripcionVigenteLabel = useMemo(() => {
    if (!adscripcionVigente) return "";
    const ofiId = extractEntityId(
      adscripcionVigente,
      "oficinaId",
      "oficina_id",
      "oficina",
    );
    const dirId = extractEntityId(
      adscripcionVigente,
      "direccionId",
      "direccion_id",
      "direccion",
    );
    const resolvedOfi = resolveOficinaObj(
      adscripcionVigente.oficina,
      ofiId,
      oficinaMap,
    );
    const ofiDirId = resolvedOfi
      ? extractEntityId(resolvedOfi, "direccionId", "direccion_id", "direccion")
      : "";
    const resolvedDir = resolveDireccionObj(
      adscripcionVigente.direccion || resolvedOfi?.direccion,
      dirId || ofiDirId,
      direccionMap,
    );
    const parts = [];
    if (resolvedOfi?.nombre) parts.push(resolvedOfi.nombre);
    if (resolvedDir?.nombre && resolvedDir.nombre !== resolvedOfi?.nombre) {
      parts.push(resolvedDir.nombre);
    }
    return parts.join(" · ") || "Adscripción vigente";
  }, [adscripcionVigente, oficinaMap, direccionMap]);

  const jefaturasVigentesLabel = useMemo(() => {
    if (jefaturasVigentes.length === 0) return "";
    return jefaturasVigentes
      .map((r) => {
        const ofiId = extractEntityId(r, "oficinaId", "oficina_id", "oficina");
        const resolvedOfi = resolveOficinaObj(r.oficina, ofiId, oficinaMap);
        return resolvedOfi?.nombre || "Oficina asignada";
      })
      .join(", ");
  }, [jefaturasVigentes, oficinaMap]);

  const auditoriasList = useMemo(
    () => normalizeCollection(audQuery.data).items,
    [audQuery.data],
  );
  const usuarioMap = useHydratedUsuarioMap(
    auditoriasList,
    perms.canVerUsuario,
  );

  const insumosEntidad = useInsumoMovimientosEntidad({
    tipoEntidad: "EMPLEADO",
    entityId: strId,
    perms,
  });

  const timelineEvents = useMemo(
    () =>
      mergeEntidadTimeline({
        tipoEntidad: "EMPLEADO",
        asignaciones,
        adscripciones,
        responsabilidades,
        auditorias: auditoriasList,
        movimientosInsumo: insumosEntidad.movimientosInsumo,
        bienMap,
        insumoMap: insumosEntidad.insumoMap,
        oficinaMap,
        direccionMap,
        usuarioMap,
        entidadLabel: empleado ? empDisplay.title : "",
      }),
    [
      asignaciones,
      adscripciones,
      responsabilidades,
      auditoriasList,
      insumosEntidad.movimientosInsumo,
      bienMap,
      insumosEntidad.insumoMap,
      oficinaMap,
      direccionMap,
      usuarioMap,
      empleado,
      empDisplay.title,
    ],
  );

  const filterChips = useMemo(() => {
    const chips = [
      { value: "TODO", label: "Todo" },
      { value: "ASIGNACION", label: "Asignaciones / Custodia" },
      { value: "ESTRUCTURA", label: "Estructura / Adscripciones" },
    ];
    if (perms.canVerMovimientoInsumo) {
      chips.push({ value: "INSUMOS", label: "Insumos" });
    }
    if (perms.canVerAuditoria) {
      chips.push({ value: "AUDITORIA", label: "Auditoría" });
    }
    return chips;
  }, [perms.canVerMovimientoInsumo, perms.canVerAuditoria]);

  const isLoadingTimeline =
    asigQuery.isLoading ||
    adsQuery.isLoading ||
    respQuery.isLoading ||
    audQuery.isLoading ||
    insumosEntidad.isLoading;
  const firstError = empQuery.error || asigQuery.error || null;

  return (
    <div className="space-y-4">
      <SectionCard
        title={
          empleado
            ? empDisplay.title
            : empQuery.isLoading
              ? "Cargando empleado..."
              : "Empleado"
        }
        subtitle={
          [empDisplay.subtitle, empleado?.cargo].filter(Boolean).join(" · ") ||
          "Resumen institucional del empleado."
        }
        actions={
          perms.canVerEmpleado ? (
            <Link
              to={`/organizacion/empleados/${strId}`}
              className="inline-flex h-8 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
            >
              <span>Abrir legajo completo</span>
              <i
                className="bi bi-box-arrow-up-right text-[11px]"
                aria-hidden="true"
              />
            </Link>
          ) : null
        }
      >
        {empQuery.isLoading ? (
          <QuickModalBodySkeleton label="Cargando perfil del empleado..." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded border border-outline-variant bg-surface-container-low p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                Ubicación de referencia (Adscripción)
              </p>
              {adscripcionVigente ? (
                <p className="mt-1 text-sm font-semibold text-on-surface">
                  {adscripcionVigenteLabel}
                </p>
              ) : (
                <p className="mt-1 text-xs text-on-surface-variant">
                  Sin adscripción vigente registrada
                </p>
              )}
            </div>

            <div className="rounded border border-outline-variant bg-surface-container-low p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                Jefaturas de oficina (Responsabilidad)
              </p>
              {jefaturasVigentes.length > 0 ? (
                <p className="mt-1 text-sm font-semibold text-on-surface">
                  {jefaturasVigentesLabel}
                </p>
              ) : (
                <p className="mt-1 text-xs text-on-surface-variant">
                  Sin jefaturas de oficina vigentes
                </p>
              )}
            </div>

            <div className="rounded border border-outline-variant bg-surface-container-low p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                Bienes bajo custodia vigente
              </p>
              <p className="mt-1 text-xl font-semibold text-primary tabular-nums">
                {vigentesCount}
              </p>
            </div>
          </div>
        )}
      </SectionCard>

      <TimelineList
        events={timelineEvents}
        filterChips={filterChips}
        loading={isLoadingTimeline}
        errorMessage={firstError ? extractErrorMessage(firstError) : ""}
        canVerBien={perms.canVerBien}
        onOpenPdf={onOpenPdf}
        onQuickViewBien={onQuickViewBien}
        visibleLimit={visibleLimit}
        onShowMore={() =>
          setVisibleLimit((prev) => prev + TIMELINE_WINDOW_STEP)
        }
      />
    </div>
  );
}

function OficinaHistorialPanel({
  entityId,
  perms,
  onOpenPdf,
  onQuickViewBien,
}) {
  const strId = String(entityId);

  const ofiQuery = useQuery({
    queryKey: queryKeys.detail("oficina", strId),
    queryFn: ({ signal }) => oficinaService.getById(strId, { signal }),
    enabled: Boolean(strId && perms.canVerOficina),
  });

  const asigParams = useMemo(
    () => ({ oficinaId: strId, noPagination: true }),
    [strId],
  );
  const asigQuery = useQuery({
    queryKey: queryKeys.list("asignacion", asigParams),
    queryFn: ({ signal }) => asignacionService.getAll(asigParams, { signal }),
    enabled: Boolean(strId && perms.canVerAsignacion),
  });

  const respQuery = useQuery({
    queryKey: queryKeys.custom("responsabilidadoficina", "por-oficina", strId),
    queryFn: ({ signal }) =>
      responsabilidadOficinaService.getPorOficina(strId, { signal }),
    enabled: Boolean(strId && perms.canVerResponsabilidad),
  });

  const adsParams = useMemo(
    () => ({ oficinaId: strId, noPagination: true }),
    [strId],
  );
  const adsQuery = useQuery({
    queryKey: queryKeys.list("adscripcionempleado", adsParams),
    queryFn: ({ signal }) =>
      adscripcionEmpleadoService.getAll(adsParams, { signal }),
    enabled: Boolean(strId && perms.canVerAdscripcion),
  });

  const [visibleLimit, setVisibleLimit] = useState(TIMELINE_WINDOW_STEP);

  const audParams = useMemo(
    () => ({
      entidadTipo: "Oficina",
      entidadId: strId,
      page: 1,
      limit: 25,
      order: "createdAt",
      direction: "DESC",
    }),
    [strId],
  );
  const audQuery = useQuery({
    queryKey: queryKeys.list("auditoria", audParams),
    queryFn: ({ signal }) => auditoriaService.getAll(audParams, { signal }),
    enabled: Boolean(strId && perms.canVerAuditoria),
  });

  const oficina = useMemo(() => unwrapEntity(ofiQuery.data), [ofiQuery.data]);
  const asignaciones = useMemo(
    () => normalizeCollection(asigQuery.data).items,
    [asigQuery.data],
  );
  const responsabilidades = useMemo(
    () => normalizeCollection(respQuery.data).items,
    [respQuery.data],
  );
  const adscripciones = useMemo(() => {
    const items = normalizeCollection(adsQuery.data).items;
    return items.filter((a) => {
      const targetOfiId = extractEntityId(a, "oficinaId", "oficina_id", "oficina");
      return targetOfiId === strId;
    });
  }, [adsQuery.data, strId]);

  const responsableVigente = useMemo(
    () => responsabilidades.find((r) => isVigenteRecord(r)) ?? null,
    [responsabilidades],
  );

  const oficinaDireccionId = useMemo(() => {
    if (!oficina) return "";
    return extractEntityId(oficina, "direccionId", "direccion_id", "direccion");
  }, [oficina]);

  const shouldFetchDireccionReferente = Boolean(
    oficinaDireccionId &&
      perms.canVerAdscripcion &&
      !respQuery.isLoading &&
      !responsableVigente,
  );

  const adscriptosDireccionQuery = useQuery({
    queryKey: queryKeys.custom("adscripcionempleado", "vigentes", {
      direccionId: oficinaDireccionId,
    }),
    queryFn: ({ signal }) =>
      adscripcionEmpleadoService.getVigentes(
        { direccionId: oficinaDireccionId },
        { signal },
      ),
    enabled: shouldFetchDireccionReferente,
    staleTime: 1000 * 60 * 2,
  });

  const referenteDireccion = useMemo(() => {
    if (!shouldFetchDireccionReferente) return null;
    const { items } = normalizeCollection(adscriptosDireccionQuery.data);
    return selectReferenteDireccion(items, oficinaDireccionId);
  }, [
    shouldFetchDireccionReferente,
    adscriptosDireccionQuery.data,
    oficinaDireccionId,
  ]);

  const bienMap = useHydratedBienMap(
    asignaciones,
    perms.canVerBien,
    visibleLimit,
  );

  const oficinaUbicacionIds = useMemo(() => {
    if (!perms.canVerUbicacion || !oficina) return [];
    const uId = extractEntityId(oficina, "ubicacionId", "ubicacion_id", "ubicacion");
    return uId ? [uId] : [];
  }, [oficina, perms.canVerUbicacion]);

  const ubicacionEstructuraMap = useHydratedUbicacionEstructuraMap(
    oficinaUbicacionIds,
    perms.canVerUbicacion,
  );

  const missingEdificioIds = useMemo(() => {
    if (!perms.canVerEdificio || !oficina) return [];
    if (oficina.edificio?.nombre || oficina.ubicacion?.edificio?.nombre) {
      return [];
    }
    const edId = extractEntityId(oficina, "edificioId", "edificio_id", "edificio");
    return edId ? [edId] : [];
  }, [oficina, perms.canVerEdificio]);

  const edificioMap = useHydratedEntityMap(
    missingEdificioIds,
    "edificio",
    edificioService.getById,
    perms.canVerEdificio,
  );

  const missingDirIds = useMemo(() => {
    if (!perms.canVerDireccion) return [];
    const ids = new Set();
    if (oficina && !oficina.direccion?.nombre) {
      const dId = extractEntityId(
        oficina,
        "direccionId",
        "direccion_id",
        "direccion",
      );
      if (dId) ids.add(dId);
    }
    for (const item of [...adscripciones, ...asignaciones]) {
      if (item?.direccion?.nombre) continue;
      const dId = extractEntityId(item, "direccionId", "direccion_id", "direccion");
      if (dId) ids.add(dId);
    }
    return Array.from(ids).slice(0, 20);
  }, [oficina, adscripciones, asignaciones, perms.canVerDireccion]);

  const direccionMap = useHydratedEntityMap(
    missingDirIds,
    "direccion",
    direccionService.getById,
    perms.canVerDireccion,
  );

  const missingEmpIds = useMemo(() => {
    if (!perms.canVerEmpleado) return [];
    const ids = new Set();
    const sources = [
      ...responsabilidades,
      ...adscripciones,
      ...asignaciones,
      ...(referenteDireccion ? [referenteDireccion] : []),
    ];
    for (const item of sources) {
      if (item?.empleado?.apellido || item?.empleado?.nombre) continue;
      const eId = extractEntityId(item, "empleadoId", "empleado_id", "empleado");
      if (eId) ids.add(eId);
    }
    return Array.from(ids).slice(0, 25);
  }, [
    responsabilidades,
    adscripciones,
    asignaciones,
    referenteDireccion,
    perms.canVerEmpleado,
  ]);

  const empleadoMap = useHydratedEntityMap(
    missingEmpIds,
    "empleado",
    empleadoService.getById,
    perms.canVerEmpleado,
  );

  const oficinaUbicacionInfo = useMemo(() => {
    if (!oficina) {
      return { edificioNombre: "", ubicacionNombre: "", direccionNombre: "" };
    }
    const uId = extractEntityId(oficina, "ubicacionId", "ubicacion_id", "ubicacion");
    const estructura = uId ? ubicacionEstructuraMap.get(uId) : null;
    const formattedUb = estructura
      ? formatUbicacionEstructura(estructura, oficina)
      : null;

    const edId = extractEntityId(oficina, "edificioId", "edificio_id", "edificio");
    const hydratedEd = edId ? edificioMap.get(edId) : null;
    const edificioNombre =
      estructura?.edificio?.nombre ||
      estructura?.ubicacion?.edificio?.nombre ||
      oficina.ubicacion?.edificio?.nombre ||
      oficina.edificio?.nombre ||
      hydratedEd?.nombre ||
      "";

    const ubicacionNombre =
      estructura?.ubicacion?.nombre ||
      oficina.ubicacion?.nombre ||
      (formattedUb?.title && formattedUb.title !== oficina.nombre
        ? formattedUb.title
        : "") ||
      "";

    const pisoRaw = estructura?.ubicacion?.piso ?? oficina.ubicacion?.piso ?? oficina.piso ?? "";
    const pisoText =
      pisoRaw !== "" && pisoRaw != null
        ? /^piso\b/i.test(String(pisoRaw).trim())
          ? String(pisoRaw).trim()
          : `Piso ${String(pisoRaw).trim()}`
        : "";

    const dirId = extractEntityId(
      oficina,
      "direccionId",
      "direccion_id",
      "direccion",
    );
    const resolvedDir = resolveDireccionObj(oficina.direccion, dirId, direccionMap);
    const direccionNombre = resolvedDir?.nombre || "";

    const ubicacionDisplay = [edificioNombre, ubicacionNombre, pisoText]
      .filter((val, idx, arr) => Boolean(val) && arr.indexOf(val) === idx)
      .join(" · ");

    return {
      edificioNombre,
      ubicacionNombre,
      direccionNombre,
      ubicacionDisplay,
    };
  }, [oficina, ubicacionEstructuraMap, edificioMap, direccionMap]);

  const vigentesCount = useMemo(
    () => asignaciones.filter((a) => isVigenteRecord(a)).length,
    [asignaciones],
  );

  const auditoriasList = useMemo(
    () => normalizeCollection(audQuery.data).items,
    [audQuery.data],
  );
  const usuarioMap = useHydratedUsuarioMap(
    auditoriasList,
    perms.canVerUsuario,
  );

  const insumosEntidad = useInsumoMovimientosEntidad({
    tipoEntidad: "OFICINA",
    entityId: strId,
    perms,
  });

  const timelineEvents = useMemo(
    () =>
      mergeEntidadTimeline({
        tipoEntidad: "OFICINA",
        asignaciones,
        adscripciones,
        responsabilidades,
        auditorias: auditoriasList,
        movimientosInsumo: insumosEntidad.movimientosInsumo,
        bienMap,
        insumoMap: insumosEntidad.insumoMap,
        empleadoMap,
        direccionMap,
        usuarioMap,
        entidadLabel: oficina?.nombre || "",
      }),
    [
      asignaciones,
      adscripciones,
      responsabilidades,
      auditoriasList,
      insumosEntidad.movimientosInsumo,
      bienMap,
      insumosEntidad.insumoMap,
      empleadoMap,
      direccionMap,
      usuarioMap,
      oficina?.nombre,
    ],
  );

  const filterChips = useMemo(() => {
    const chips = [
      { value: "TODO", label: "Todo" },
      { value: "ASIGNACION", label: "Asignaciones / Custodia" },
      { value: "ESTRUCTURA", label: "Jefaturas / Adscripciones" },
    ];
    if (perms.canVerMovimientoInsumo) {
      chips.push({ value: "INSUMOS", label: "Insumos" });
    }
    if (perms.canVerAuditoria) {
      chips.push({ value: "AUDITORIA", label: "Auditoría" });
    }
    return chips;
  }, [perms.canVerMovimientoInsumo, perms.canVerAuditoria]);

  const isLoadingTimeline =
    asigQuery.isLoading ||
    respQuery.isLoading ||
    adsQuery.isLoading ||
    audQuery.isLoading ||
    insumosEntidad.isLoading;
  const firstError = ofiQuery.error || asigQuery.error || null;

  const responsableInfo = useMemo(() => {
    if (responsableVigente) {
      const empId = extractEntityId(
        responsableVigente,
        "empleadoId",
        "empleado_id",
        "empleado",
      );
      return {
        title: formatEmpleadoLabel(
          responsableVigente.empleado,
          empId,
          empleadoMap,
          "Responsable asignado",
        ).title,
        esHeredadoDireccion: false,
      };
    }
    if (referenteDireccion) {
      const empId = extractEntityId(
        referenteDireccion,
        "empleadoId",
        "empleado_id",
        "empleado",
      );
      return {
        title: formatEmpleadoLabel(
          referenteDireccion.empleado,
          empId,
          empleadoMap,
          "Responsable de Dirección",
        ).title,
        esHeredadoDireccion: true,
      };
    }
    return { title: "", esHeredadoDireccion: false };
  }, [responsableVigente, referenteDireccion, empleadoMap]);

  return (
    <div className="space-y-4">
      <SectionCard
        title={
          oficina?.nombre ||
          (ofiQuery.isLoading ? "Cargando oficina..." : "Oficina")
        }
        subtitle={
          [
            oficinaUbicacionInfo.ubicacionDisplay,
            oficinaUbicacionInfo.direccionNombre,
          ]
            .filter(Boolean)
            .join(" · ") || "Resumen patrimonial de la oficina."
        }
      >
        {ofiQuery.isLoading ? (
          <QuickModalBodySkeleton label="Cargando datos de la oficina..." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded border border-outline-variant bg-surface-container-low p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                Edificio / Ubicación
              </p>
              <p className="mt-1 text-sm font-semibold text-on-surface">
                {oficinaUbicacionInfo.ubicacionDisplay ||
                  "Sin ubicación asociada"}
              </p>
              {oficinaUbicacionInfo.direccionNombre && (
                <p className="text-xs text-on-surface-variant">
                  {oficinaUbicacionInfo.direccionNombre}
                </p>
              )}
            </div>

            <div className="rounded border border-outline-variant bg-surface-container-low p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                Responsable vigente (Jefatura)
              </p>
              <p className="mt-1 text-sm font-semibold text-on-surface">
                {responsableInfo.title ||
                  (shouldFetchDireccionReferente &&
                  adscriptosDireccionQuery.isLoading
                    ? "Verificando responsable..."
                    : "Sin responsable vigente")}
              </p>
              {responsableInfo.esHeredadoDireccion && (
                <p className="text-xs text-on-surface-variant">
                  (Responsable de Dirección)
                </p>
              )}
            </div>

            <div className="rounded border border-outline-variant bg-surface-container-low p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                Bienes bajo custodia vigente
              </p>
              <p className="mt-1 text-xl font-semibold text-primary tabular-nums">
                {vigentesCount}
              </p>
            </div>
          </div>
        )}
      </SectionCard>

      <TimelineList
        events={timelineEvents}
        filterChips={filterChips}
        loading={isLoadingTimeline}
        errorMessage={firstError ? extractErrorMessage(firstError) : ""}
        canVerBien={perms.canVerBien}
        onOpenPdf={onOpenPdf}
        onQuickViewBien={onQuickViewBien}
        visibleLimit={visibleLimit}
        onShowMore={() =>
          setVisibleLimit((prev) => prev + TIMELINE_WINDOW_STEP)
        }
      />
    </div>
  );
}

function DireccionHistorialPanel({
  entityId,
  perms,
  onOpenPdf,
  onQuickViewBien,
}) {
  const strId = String(entityId);

  const dirQuery = useQuery({
    queryKey: queryKeys.detail("direccion", strId),
    queryFn: ({ signal }) => direccionService.getById(strId, { signal }),
    enabled: Boolean(strId && perms.canVerDireccion),
  });

  const asigParams = useMemo(
    () => ({ direccionId: strId, noPagination: true }),
    [strId],
  );
  const asigQuery = useQuery({
    queryKey: queryKeys.list("asignacion", asigParams),
    queryFn: ({ signal }) => asignacionService.getAll(asigParams, { signal }),
    enabled: Boolean(strId && perms.canVerAsignacion),
  });

  const adsParams = useMemo(
    () => ({ direccionId: strId, noPagination: true }),
    [strId],
  );
  const adsQuery = useQuery({
    queryKey: queryKeys.list("adscripcionempleado", adsParams),
    queryFn: ({ signal }) =>
      adscripcionEmpleadoService.getAll(adsParams, { signal }),
    enabled: Boolean(strId && perms.canVerAdscripcion),
  });

  const ofiDirParams = useMemo(
    () => ({ direccionId: strId, noPagination: true }),
    [strId],
  );
  const ofiDirQuery = useQuery({
    queryKey: queryKeys.list("oficina", ofiDirParams),
    queryFn: ({ signal }) => oficinaService.getAll(ofiDirParams, { signal }),
    enabled: Boolean(strId && perms.canVerOficina),
  });

  const [visibleLimit, setVisibleLimit] = useState(TIMELINE_WINDOW_STEP);

  const audParams = useMemo(
    () => ({
      entidadTipo: "Direccion",
      entidadId: strId,
      page: 1,
      limit: 25,
      order: "createdAt",
      direction: "DESC",
    }),
    [strId],
  );
  const audQuery = useQuery({
    queryKey: queryKeys.list("auditoria", audParams),
    queryFn: ({ signal }) => auditoriaService.getAll(audParams, { signal }),
    enabled: Boolean(strId && perms.canVerAuditoria),
  });

  const direccion = useMemo(() => unwrapEntity(dirQuery.data), [dirQuery.data]);
  const asignacionesDirectas = useMemo(() => {
    const items = normalizeCollection(asigQuery.data).items;
    return items.filter((a) => {
      const targetDirId = extractEntityId(
        a,
        "direccionId",
        "direccion_id",
        "direccion",
      );
      return !targetDirId || targetDirId === strId;
    });
  }, [asigQuery.data, strId]);

  const adscripciones = useMemo(() => {
    const items = normalizeCollection(adsQuery.data).items;
    return items.filter((a) => {
      const targetDirId = extractEntityId(
        a,
        "direccionId",
        "direccion_id",
        "direccion",
      );
      return targetDirId === strId;
    });
  }, [adsQuery.data, strId]);

  const adscripcionesVigentes = useMemo(
    () => adscripciones.filter((a) => isVigenteRecord(a)),
    [adscripciones],
  );

  const oficinasDependientes = useMemo(() => {
    const items = normalizeCollection(ofiDirQuery.data).items;
    return items.filter((o) => {
      const targetDirId = extractEntityId(
        o,
        "direccionId",
        "direccion_id",
        "direccion",
      );
      return targetDirId === strId;
    });
  }, [ofiDirQuery.data, strId]);

  const oficinasDependientesMap = useMemo(() => {
    const map = new Map();
    for (const ofi of oficinasDependientes) {
      const oId = getEntityId(ofi);
      if (oId !== "" && oId != null) map.set(String(oId), ofi);
    }
    return map;
  }, [oficinasDependientes]);

  const oficinaIdsDependientes = useMemo(
    () => Array.from(oficinasDependientesMap.keys()).slice(0, 40),
    [oficinasDependientesMap],
  );

  const adscriptoEmpIdsVigentes = useMemo(() => {
    const ids = new Set();
    for (const ads of adscripcionesVigentes) {
      const empId = extractEntityId(ads, "empleadoId", "empleado_id", "empleado");
      if (empId) ids.add(empId);
    }
    return Array.from(ids).slice(0, 50);
  }, [adscripcionesVigentes]);

  const ofiAsigQueries = useQueries({
    queries: oficinaIdsDependientes.map((oId) => ({
      queryKey: queryKeys.list("asignacion", {
        oficinaId: oId,
        noPagination: true,
      }),
      queryFn: ({ signal }) =>
        asignacionService.getAll(
          { oficinaId: oId, noPagination: true },
          { signal },
        ),
      enabled: Boolean(oId && perms.canVerAsignacion),
      staleTime: 1000 * 60 * 2,
    })),
  });

  const empAsigQueries = useQueries({
    queries: adscriptoEmpIdsVigentes.map((eId) => ({
      queryKey: queryKeys.custom("asignacion", "por-empleado", eId),
      queryFn: ({ signal }) =>
        asignacionService.getPorEmpleado(eId, { signal }),
      enabled: Boolean(eId && perms.canVerAsignacion),
      staleTime: 1000 * 60 * 2,
    })),
  });

  const asignacionesConsolidadas = useMemo(() => {
    const byId = new Map();
    const register = (item, fallbackScope, fallbackIdx) => {
      if (!item || typeof item !== "object") return;
      const rawId = getEntityId(item);
      const key =
        rawId !== "" && rawId != null
          ? String(rawId)
          : `${fallbackScope}-${fallbackIdx}`;
      if (byId.has(key)) return;
      const empId = extractEntityId(item, "empleadoId", "empleado_id", "empleado");
      const ofiId = extractEntityId(item, "oficinaId", "oficina_id", "oficina");
      const scope = empId
        ? "PERSONAL"
        : ofiId
          ? "OFICINA"
          : fallbackScope;
      byId.set(key, { ...item, _direccionScope: scope });
    };

    asignacionesDirectas.forEach((a, idx) => register(a, "DIRECTA", idx));

    oficinaIdsDependientes.forEach((oId, qIdx) => {
      const items = normalizeCollection(ofiAsigQueries[qIdx]?.data).items;
      items.forEach((a, idx) => {
        const targetOfiId = extractEntityId(
          a,
          "oficinaId",
          "oficina_id",
          "oficina",
        );
        if (!targetOfiId || targetOfiId === oId) {
          register(a, "OFICINA", `${oId}-${idx}`);
        }
      });
    });

    adscriptoEmpIdsVigentes.forEach((eId, qIdx) => {
      const items = normalizeCollection(empAsigQueries[qIdx]?.data).items;
      items.forEach((a, idx) => {
        const targetEmpId = extractEntityId(
          a,
          "empleadoId",
          "empleado_id",
          "empleado",
        );
        if (!targetEmpId || targetEmpId === eId) {
          register(a, "PERSONAL", `${eId}-${idx}`);
        }
      });
    });

    return Array.from(byId.values());
  }, [
    asignacionesDirectas,
    oficinaIdsDependientes,
    ofiAsigQueries,
    adscriptoEmpIdsVigentes,
    empAsigQueries,
  ]);

  const bienMap = useHydratedBienMap(
    asignacionesConsolidadas,
    perms.canVerBien,
    visibleLimit,
  );

  const missingPadreIds = useMemo(() => {
    if (!perms.canVerDireccion || !direccion) return [];
    if (direccion.direccionPadre?.nombre) return [];
    const pId = extractEntityId(
      direccion,
      "direccionPadreId",
      "direccion_padre_id",
      "direccionPadre",
    );
    return pId && pId !== strId ? [pId] : [];
  }, [direccion, strId, perms.canVerDireccion]);

  const padreDireccionMap = useHydratedEntityMap(
    missingPadreIds,
    "direccion",
    direccionService.getById,
    perms.canVerDireccion,
  );

  const missingEmpresaIds = useMemo(() => {
    if (!perms.canVerEmpresa || !direccion) return [];
    if (direccion.empresa?.nombre || direccion.empresa?.razonSocial) return [];
    const empId = extractEntityId(direccion, "empresaId", "empresa_id", "empresa");
    return empId ? [empId] : [];
  }, [direccion, perms.canVerEmpresa]);

  const empresaMap = useHydratedEntityMap(
    missingEmpresaIds,
    "empresa",
    empresaService.getById,
    perms.canVerEmpresa,
  );

  const missingEmpIds = useMemo(() => {
    if (!perms.canVerEmpleado) return [];
    const ids = new Set();
    for (const item of [...adscripciones, ...asignacionesConsolidadas]) {
      if (item?.empleado?.apellido || item?.empleado?.nombre) continue;
      const eId = extractEntityId(item, "empleadoId", "empleado_id", "empleado");
      if (eId) ids.add(eId);
    }
    return Array.from(ids).slice(0, 35);
  }, [adscripciones, asignacionesConsolidadas, perms.canVerEmpleado]);

  const empleadoMap = useHydratedEntityMap(
    missingEmpIds,
    "empleado",
    empleadoService.getById,
    perms.canVerEmpleado,
  );

  const missingOfiIds = useMemo(() => {
    if (!perms.canVerOficina) return [];
    const ids = new Set();
    for (const item of [...adscripciones, ...asignacionesConsolidadas]) {
      if (item?.oficina?.nombre) continue;
      const oId = extractEntityId(item, "oficinaId", "oficina_id", "oficina");
      if (oId && !oficinasDependientesMap.has(oId)) ids.add(oId);
    }
    return Array.from(ids).slice(0, 25);
  }, [
    adscripciones,
    asignacionesConsolidadas,
    oficinasDependientesMap,
    perms.canVerOficina,
  ]);

  const hydratedOficinaMap = useHydratedEntityMap(
    missingOfiIds,
    "oficina",
    oficinaService.getById,
    perms.canVerOficina,
  );

  const oficinaMap = useMemo(() => {
    const merged = new Map(oficinasDependientesMap);
    for (const [k, v] of hydratedOficinaMap.entries()) {
      merged.set(k, v);
    }
    return merged;
  }, [oficinasDependientesMap, hydratedOficinaMap]);

  const direccionMeta = useMemo(() => {
    if (!direccion) return { padreNombre: "", empresaNombre: "" };
    const pId = extractEntityId(
      direccion,
      "direccionPadreId",
      "direccion_padre_id",
      "direccionPadre",
    );
    const resolvedPadre = resolveDireccionObj(
      direccion.direccionPadre,
      pId,
      padreDireccionMap,
    );
    const empId = extractEntityId(direccion, "empresaId", "empresa_id", "empresa");
    const hydratedEmpresa = empId ? empresaMap.get(empId) : null;
    const empresaNombre =
      direccion.empresa?.nombre ||
      direccion.empresa?.razonSocial ||
      hydratedEmpresa?.nombre ||
      hydratedEmpresa?.razonSocial ||
      "";
    return {
      padreNombre: resolvedPadre?.nombre || "",
      empresaNombre,
    };
  }, [direccion, padreDireccionMap, empresaMap]);

  const bienesResumen = useMemo(() => {
    const seenBienes = new Map();
    const priority = { DIRECTA: 3, OFICINA: 2, PERSONAL: 1 };
    for (const asig of asignacionesConsolidadas) {
      if (!isVigenteRecord(asig)) continue;
      const bId =
        extractEntityId(asig, "bienId", "bien_id", "bien") ||
        `asig-${getEntityId(asig)}`;
      const scope = asig._direccionScope || "DIRECTA";
      const existing = seenBienes.get(bId);
      if (!existing || (priority[scope] || 0) > (priority[existing] || 0)) {
        seenBienes.set(bId, scope);
      }
    }
    let directos = 0;
    let enOficinas = 0;
    let enPersonal = 0;
    for (const scope of seenBienes.values()) {
      if (scope === "DIRECTA") directos += 1;
      else if (scope === "OFICINA") enOficinas += 1;
      else enPersonal += 1;
    }
    return {
      total: seenBienes.size,
      directos,
      enOficinas,
      enPersonal,
    };
  }, [asignacionesConsolidadas]);

  const adscriptosVigentesCount = adscripcionesVigentes.length;

  const auditoriasList = useMemo(
    () => normalizeCollection(audQuery.data).items,
    [audQuery.data],
  );
  const usuarioMap = useHydratedUsuarioMap(
    auditoriasList,
    perms.canVerUsuario,
  );

  const insumosEntidad = useInsumoMovimientosEntidad({
    tipoEntidad: "DIRECCION",
    entityId: strId,
    oficinaIds: oficinaIdsDependientes,
    perms,
  });

  const timelineEvents = useMemo(
    () =>
      mergeEntidadTimeline({
        tipoEntidad: "DIRECCION",
        asignaciones: asignacionesConsolidadas,
        adscripciones,
        auditorias: auditoriasList,
        movimientosInsumo: insumosEntidad.movimientosInsumo,
        bienMap,
        insumoMap: insumosEntidad.insumoMap,
        empleadoMap,
        oficinaMap,
        usuarioMap,
        entidadLabel: direccion?.nombre || "",
      }),
    [
      asignacionesConsolidadas,
      adscripciones,
      auditoriasList,
      insumosEntidad.movimientosInsumo,
      bienMap,
      insumosEntidad.insumoMap,
      empleadoMap,
      oficinaMap,
      usuarioMap,
      direccion?.nombre,
    ],
  );

  const filterChips = useMemo(() => {
    const chips = [
      { value: "TODO", label: "Todo" },
      { value: "ASIGNACION", label: "Asignaciones / Custodia" },
    ];
    if (perms.canVerAdscripcion) {
      chips.push({ value: "ESTRUCTURA", label: "Personal adscripto" });
    }
    if (perms.canVerMovimientoInsumo) {
      chips.push({ value: "INSUMOS", label: "Insumos" });
    }
    if (perms.canVerAuditoria) {
      chips.push({ value: "AUDITORIA", label: "Auditoría" });
    }
    return chips;
  }, [
    perms.canVerAdscripcion,
    perms.canVerMovimientoInsumo,
    perms.canVerAuditoria,
  ]);

  const isLoadingTimeline =
    asigQuery.isLoading ||
    adsQuery.isLoading ||
    ofiDirQuery.isLoading ||
    audQuery.isLoading ||
    insumosEntidad.isLoading ||
    ofiAsigQueries.some((q) => q.isLoading) ||
    empAsigQueries.some((q) => q.isLoading);
  const firstError = dirQuery.error || asigQuery.error || null;

  return (
    <div className="space-y-4">
      <SectionCard
        title={
          direccion?.nombre ||
          (dirQuery.isLoading ? "Cargando dirección..." : "Dirección")
        }
        subtitle={
          [
            direccion?.sigla,
            direccion?.codigo,
            direccionMeta.padreNombre
              ? `Depende de ${direccionMeta.padreNombre}`
              : "",
            direccionMeta.empresaNombre,
          ]
            .filter(Boolean)
            .join(" · ") || "Resumen patrimonial de la dirección."
        }
      >
        {dirQuery.isLoading ? (
          <QuickModalBodySkeleton label="Cargando datos de la dirección..." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded border border-outline-variant bg-surface-container-low p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                Dirección
              </p>
              <p className="mt-1 text-sm font-semibold text-on-surface">
                {direccion?.nombre || "Dirección"}
              </p>
              {(direccionMeta.padreNombre ||
                direccionMeta.empresaNombre ||
                oficinasDependientes.length > 0) && (
                <p className="text-xs text-on-surface-variant">
                  {[
                    direccionMeta.padreNombre
                      ? `Depende de ${direccionMeta.padreNombre}`
                      : "",
                    direccionMeta.empresaNombre,
                    oficinasDependientes.length > 0
                      ? `${oficinasDependientes.length} ${oficinasDependientes.length === 1 ? "oficina dependiente" : "oficinas dependientes"}`
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </div>
            <div className="rounded border border-outline-variant bg-surface-container-low p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                Personal adscripto vigente
              </p>
              <p className="mt-1 text-xl font-semibold text-on-surface tabular-nums">
                {adscriptosVigentesCount}
              </p>
            </div>
            <div className="rounded border border-outline-variant bg-surface-container-low p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                Bienes bajo el área (vigentes)
              </p>
              <p className="mt-1 text-xl font-semibold text-primary tabular-nums">
                {bienesResumen.total}
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-on-surface-variant tabular-nums">
                <span>
                  {bienesResumen.directos}{" "}
                  {bienesResumen.directos === 1 ? "directo" : "directos"}
                </span>
                <span aria-hidden="true">·</span>
                <span>{bienesResumen.enOficinas} en oficinas</span>
                <span aria-hidden="true">·</span>
                <span>{bienesResumen.enPersonal} en personal</span>
              </p>
            </div>
          </div>
        )}
      </SectionCard>

      <TimelineList
        events={timelineEvents}
        filterChips={filterChips}
        loading={isLoadingTimeline}
        errorMessage={firstError ? extractErrorMessage(firstError) : ""}
        canVerBien={perms.canVerBien}
        onOpenPdf={onOpenPdf}
        onQuickViewBien={onQuickViewBien}
        visibleLimit={visibleLimit}
        onShowMore={() =>
          setVisibleLimit((prev) => prev + TIMELINE_WINDOW_STEP)
        }
      />
    </div>
  );
}

export function Component() {
  const { can } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const perms = useMemo(
    () => ({
      canVerBien: can(permiso(ACCIONES.VER, RECURSOS.BIEN)),
      canVerEmpleado: can(permiso(ACCIONES.VER, RECURSOS.EMPLEADO)),
      canVerOficina: can(permiso(ACCIONES.VER, RECURSOS.OFICINA)),
      canVerDireccion: can(permiso(ACCIONES.VER, RECURSOS.DIRECCION)),
      canVerAsignacion: can(permiso(ACCIONES.VER, RECURSOS.ASIGNACION)),
      canCrearAsignacion: can(permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION)),
      canEditarAsignacion: can(permiso(ACCIONES.EDITAR, RECURSOS.ASIGNACION)),
      canVerMovimientos: can(permiso(ACCIONES.VER, RECURSOS.MOVIMIENTO_BIEN)),
      canVerMovimientoInsumo: can(
        permiso(ACCIONES.VER, RECURSOS.MOVIMIENTO_INSUMO),
      ),
      canVerInsumo: can(permiso(ACCIONES.VER, RECURSOS.INSUMO)),
      canVerRemitoDetalle: can(permiso(ACCIONES.VER, RECURSOS.REMITO_DETALLE)),
      canVerReparacion: can(permiso(ACCIONES.VER, RECURSOS.REPARACION_BIEN)),
      canVerAdscripcion: can(
        permiso(ACCIONES.VER, RECURSOS.ADSCRIPCION_EMPLEADO),
      ),
      canVerResponsabilidad: can(
        permiso(ACCIONES.VER, RECURSOS.RESPONSABILIDAD_OFICINA),
      ),
      canVerAuditoria: can(permiso(ACCIONES.VER, RECURSOS.AUDITORIA)),
      canVerUsuario: can(permiso(ACCIONES.VER, RECURSOS.USUARIO)),
      canVerUbicacion: can(permiso(ACCIONES.VER, RECURSOS.UBICACION)),
      canVerEdificio: can(permiso(ACCIONES.VER, RECURSOS.EDIFICIO)),
      canVerEmpresa: can(permiso(ACCIONES.VER, RECURSOS.EMPRESA)),
      canVerProveedor: can(permiso(ACCIONES.VER, RECURSOS.PROVEEDOR)),
      canVerRemito: can(permiso(ACCIONES.VER, RECURSOS.REMITO)),
    }),
    [can],
  );

  const permittedEntities = useMemo(() => {
    const list = [];
    if (perms.canVerBien) list.push(ENTITY_CONFIG.BIEN);
    if (perms.canVerEmpleado) list.push(ENTITY_CONFIG.EMPLEADO);
    if (perms.canVerOficina) list.push(ENTITY_CONFIG.OFICINA);
    if (perms.canVerDireccion) list.push(ENTITY_CONFIG.DIRECCION);
    return list;
  }, [
    perms.canVerBien,
    perms.canVerEmpleado,
    perms.canVerOficina,
    perms.canVerDireccion,
  ]);

  const urlTipo = String(searchParams.get("tipo") || "").toUpperCase();
  const urlId = String(searchParams.get("id") || "").trim();

  const activeTipo = useMemo(() => {
    if (permittedEntities.some((e) => e.id === urlTipo)) return urlTipo;
    return permittedEntities[0]?.id ?? "";
  }, [permittedEntities, urlTipo]);

  const selectedId = permittedEntities.some((e) => e.id === urlTipo)
    ? urlId
    : "";

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [showFirstTen, setShowFirstTen] = useState(false);

  // Modales operativos
  const [entregaModalState, setEntregaModalState] = useState(null);
  const [devolucionModalState, setDevolucionModalState] = useState(null);
  const [pdfModalState, setPdfModalState] = useState(null);
  const [quickBienTarget, setQuickBienTarget] = useState(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const shouldSearch =
    Boolean(activeTipo) && (debouncedSearch.length >= 2 || showFirstTen);

  const searchQueryParams = useMemo(() => {
    const q = debouncedSearch;
    if (activeTipo === "BIEN") {
      return {
        page: 1,
        limit: 10,
        ...(q.length >= 2
          ? {
              numeroPatrimonio__contains: q,
              mtEquipo__contains: q,
              numeroSerie__contains: q,
              descripcion__contains: q,
            }
          : {}),
      };
    }
    if (activeTipo === "EMPLEADO") {
      return {
        page: 1,
        limit: 10,
        order: "apellido",
        direction: "ASC",
        ...(q.length >= 2
          ? {
              apellido__contains: q,
              nombre__contains: q,
              legajo__contains: q,
              dni__contains: q,
            }
          : {}),
      };
    }
    if (activeTipo === "OFICINA") {
      return {
        page: 1,
        limit: 10,
        order: "nombre",
        direction: "ASC",
        ...(q.length >= 2 ? { nombre__contains: q } : {}),
      };
    }
    return {
      page: 1,
      limit: 10,
      order: "nombre",
      direction: "ASC",
      ...(q.length >= 2 ? { nombre__contains: q } : {}),
    };
  }, [activeTipo, debouncedSearch]);

  const resourceName =
    activeTipo === "BIEN"
      ? "bien"
      : activeTipo === "EMPLEADO"
        ? "empleado"
        : activeTipo === "OFICINA"
          ? "oficina"
          : "direccion";

  const selectorQuery = useQuery({
    queryKey: queryKeys.list(resourceName, searchQueryParams),
    queryFn: ({ signal }) => {
      if (activeTipo === "BIEN") {
        return bienService.getAll(searchQueryParams, { signal });
      }
      if (activeTipo === "EMPLEADO") {
        return empleadoService.getAll(searchQueryParams, { signal });
      }
      if (activeTipo === "OFICINA") {
        return oficinaService.getAll(searchQueryParams, { signal });
      }
      return direccionService.getAll(searchQueryParams, { signal });
    },
    enabled: shouldSearch,
    placeholderData: keepPreviousData,
  });

  const selectorItems = useMemo(
    () => normalizeCollection(selectorQuery.data).items,
    [selectorQuery.data],
  );

  const [selectTick, setSelectTick] = useState(0);

  const detailFocusKey =
    selectedId && selectTick > 0
      ? `${activeTipo}:${selectedId}:${selectTick}`
      : undefined;
  const { ref: detailPanelRef, isHighlighted: isDetailHighlighted } =
    useAutoFocusSection(detailFocusKey, { block: "start" });

  function handleChangeTipo(nextTipo) {
    setSearchInput("");
    setDebouncedSearch("");
    setShowFirstTen(false);
    setSelectTick(0);
    setSearchParams({ tipo: nextTipo }, { replace: true });
  }

  function handleSelectEntity(id) {
    if (!id) return;
    setSelectTick((prev) => prev + 1);
    setSearchParams({ tipo: activeTipo, id: String(id) });
  }

  function handleClearSelection() {
    setSearchParams(activeTipo ? { tipo: activeTipo } : {}, { replace: true });
  }

  const activeConfig = ENTITY_CONFIG[activeTipo] ?? null;

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Modo Fácil"
        title="Historia Completa"
        description="Consultá la línea de tiempo completa de un bien, empleado, oficina o dirección con acceso directo a comprobantes PDF."
        actions={
          perms.canVerMovimientos ? (
            <Link
              to="/trazabilidad/movimientos"
              className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
            >
              <span>Ver tabla completa de movimientos</span>
              <i
                className="bi bi-box-arrow-up-right text-[11px]"
                aria-hidden="true"
              />
            </Link>
          ) : null
        }
      />

      {perms.canVerAuditoria && <AuditoriaRetentionBanner />}

      {permittedEntities.length === 0 ? (
        <SectionCard title="Sin permisos de consulta">
          <p className="text-xs text-on-surface-variant">
            Tu perfil no cuenta con permisos para consultar bienes, empleados,
            oficinas ni direcciones.
          </p>
        </SectionCard>
      ) : (
        <>
          <SectionCard
            title="Seleccioná qué querés auditar"
            subtitle="Elegí el tipo de entidad y buscá un registro para cargar su historial bajo demanda."
            actions={
              selectedId ? (
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="inline-flex h-8 items-center gap-1 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                >
                  <i className="bi bi-x-lg text-[10px]" aria-hidden="true" />
                  <span>Limpiar selección</span>
                </button>
              ) : null
            }
          >
            <div className="space-y-3">
              <div
                role="tablist"
                aria-label="Tipo de entidad para historial"
                className="flex flex-wrap items-center gap-1.5"
              >
                {permittedEntities.map((ent) => {
                  const isActive = ent.id === activeTipo;
                  return (
                    <button
                      key={ent.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleChangeTipo(ent.id)}
                      className={`inline-flex h-9 items-center gap-1.5 rounded border px-3 text-xs font-semibold transition-colors focus-ring ${
                        isActive
                          ? "border-primary bg-primary-container text-primary"
                          : "border-outline bg-surface text-on-surface-variant hover:bg-surface-container"
                      }`}
                    >
                      <i className={`bi ${ent.icon}`} aria-hidden="true" />
                      <span>{ent.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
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
                      if (e.target.value.trim().length >= 2) {
                        setShowFirstTen(false);
                      }
                    }}
                    placeholder={activeConfig?.placeholder || "Buscar..."}
                    aria-label={`Buscar ${activeConfig?.label || "entidad"}`}
                    className="h-10 w-full rounded border border-outline bg-surface pl-8 pr-3 text-sm text-on-surface placeholder:text-on-surface-variant focus-ring"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setShowFirstTen((prev) => !prev)}
                  className={`inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded border px-3 text-xs font-medium focus-ring ${
                    showFirstTen
                      ? "border-primary bg-primary-container text-primary"
                      : "border-outline bg-surface text-on-surface hover:bg-surface-container"
                  }`}
                >
                  <i className="bi bi-list-ol" aria-hidden="true" />
                  <span>Ver primeros 10</span>
                </button>
              </div>

              {shouldSearch && (
                <div className="space-y-2">
                  {selectorQuery.isLoading && (
                    <CardListSkeleton
                      count={3}
                      variant="compact"
                      label="Buscando coincidencias..."
                    />
                  )}

                  {selectorQuery.error && (
                    <ErrorMessage
                      message={extractErrorMessage(selectorQuery.error)}
                    />
                  )}

                  {!selectorQuery.isLoading &&
                    !selectorQuery.error &&
                    selectorItems.length === 0 && (
                      <p className="rounded border border-dashed border-outline bg-surface-container-low p-3 text-xs text-on-surface-variant">
                        No se encontraron resultados para tu búsqueda.
                      </p>
                    )}

                  {!selectorQuery.isLoading &&
                    !selectorQuery.error &&
                    selectorItems.length > 0 && (
                      <>
                        {selectorQuery.isFetching && (
                          <div className="flex justify-end">
                            <FetchingBadge />
                          </div>
                        )}
                        <ul
                          className={`divide-y divide-outline-variant rounded border border-outline-variant bg-surface-container-low transition-opacity ${
                            selectorQuery.isFetching ? "opacity-60" : ""
                          }`}
                        >
                        {selectorItems.map((item) => {
                          const itemId = String(getEntityId(item) ?? "");
                          const isSelected = itemId === selectedId;

                          let primaryText;
                          let secondaryText;

                          if (activeTipo === "BIEN") {
                            const s = formatBienSummary(item);
                            primaryText = s.descripcion;
                            secondaryText = [
                              s.mt ? `MT ${s.mt}` : "",
                              s.patrimonio ? `Pat. ${s.patrimonio}` : "",
                              s.estadoLabel,
                            ]
                              .filter(Boolean)
                              .join(" · ");
                          } else if (activeTipo === "EMPLEADO") {
                            const emp = formatEmpleadoDisplay(item, itemId);
                            primaryText = emp.title;
                            secondaryText = [emp.subtitle, item.cargo]
                              .filter(Boolean)
                              .join(" · ");
                          } else if (activeTipo === "OFICINA") {
                            primaryText = item.nombre || "Oficina sin nombre";
                            secondaryText = [
                              item.ubicacion?.edificio?.nombre ||
                                item.edificio?.nombre,
                              item.direccion?.nombre,
                            ]
                              .filter(Boolean)
                              .join(" · ");
                          } else {
                            primaryText = item.nombre || "Dirección sin nombre";
                            secondaryText = [item.sigla, item.codigo]
                              .filter(Boolean)
                              .join(" · ");
                          }

                          return (
                            <li key={itemId}>
                              <button
                                type="button"
                                onClick={() => handleSelectEntity(itemId)}
                                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors focus-ring ${
                                  isSelected
                                    ? "bg-primary-container text-primary"
                                    : "hover:bg-surface-container text-on-surface"
                                }`}
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-semibold">
                                    {primaryText}
                                  </p>
                                  {secondaryText && (
                                    <p className="truncate text-[11px] text-on-surface-variant">
                                      {secondaryText}
                                    </p>
                                  )}
                                </div>
                                <span className="shrink-0 text-[11px] font-medium text-primary">
                                  {isSelected
                                    ? "Seleccionado"
                                    : "Ver historia →"}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                        </ul>
                      </>
                    )}
                </div>
              )}
            </div>
          </SectionCard>

          {!selectedId && (
            <div className="rounded border border-dashed border-outline bg-surface-container-low p-8 text-center">
              <i
                className="bi bi-clock-history text-2xl text-primary"
                aria-hidden="true"
              />
              <p className="mt-2 text-sm font-semibold text-on-surface">
                Buscá y seleccioná un registro para ver su Historia
              </p>
              <p className="mt-1 text-xs text-on-surface-variant">
                Escribí al menos 2 caracteres arriba o presioná &ldquo;Ver
                primeros 10&rdquo; para comenzar sin cargar datos innecesarios.
              </p>
            </div>
          )}

          {selectedId && (
            <div
              ref={detailPanelRef}
              tabIndex={-1}
              className={`scroll-mt-4 rounded outline-none transition-shadow ${
                isDetailHighlighted
                  ? "ring-2 ring-primary/40 ring-offset-2 ring-offset-surface"
                  : ""
              }`}
            >
              {activeTipo === "BIEN" && (
                <BienHistorialPanel
                  key={selectedId}
                  entityId={selectedId}
                  perms={perms}
                  onAssign={(bien) =>
                    setEntregaModalState({ bienPreseleccionado: bien })
                  }
                  onReturn={({ asignacion, bien }) =>
                    setDevolucionModalState({ asignacion, bien })
                  }
                  onOpenPdf={setPdfModalState}
                  onQuickViewBien={setQuickBienTarget}
                />
              )}

              {activeTipo === "EMPLEADO" && (
                <EmpleadoHistorialPanel
                  key={selectedId}
                  entityId={selectedId}
                  perms={perms}
                  onOpenPdf={setPdfModalState}
                  onQuickViewBien={setQuickBienTarget}
                />
              )}

              {activeTipo === "OFICINA" && (
                <OficinaHistorialPanel
                  key={selectedId}
                  entityId={selectedId}
                  perms={perms}
                  onOpenPdf={setPdfModalState}
                  onQuickViewBien={setQuickBienTarget}
                />
              )}

              {activeTipo === "DIRECCION" && (
                <DireccionHistorialPanel
                  key={selectedId}
                  entityId={selectedId}
                  perms={perms}
                  onOpenPdf={setPdfModalState}
                  onQuickViewBien={setQuickBienTarget}
                />
              )}
            </div>
          )}
        </>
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
