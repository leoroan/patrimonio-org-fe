// Historia de Modo Fácil: línea de tiempo unificada bajo demanda para Bien, Empleado, Oficina o Dirección.
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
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
  adscripcionEmpleadoService,
  asignacionService,
  auditoriaService,
  bienService,
  direccionService,
  empleadoService,
  movimientoBienService,
  oficinaService,
  remitoDetalleService,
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
  describeAsignacionCustodia,
  formatBienSummary,
  formatEmpleadoDisplay,
  isVigenteRecord,
} from "@/components/Explorer/explorerUtils";
import {
  mergeBienTimeline,
  mergeEntidadTimeline,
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
      const bId = asig.bienId ?? asig.bien_id ?? getEntityId(asig.bien);
      if (bId !== "" && bId != null) ids.add(String(bId));
    }
    return Array.from(ids);
  }, [asignaciones, canVerBien, maxHydrate]);

  const bienQueries = useQueries({
    queries: missingBienIds.map((bId) => ({
      queryKey: queryKeys.detail("bien", bId),
      queryFn: ({ signal }) => bienService.getById(bId, { signal }),
      enabled: Boolean(bId && canVerBien),
      staleTime: 1000 * 60 * 2,
    })),
  });

  return useMemo(() => {
    const map = new Map();
    missingBienIds.forEach((bId, idx) => {
      const entity = unwrapEntity(bienQueries[idx]?.data);
      if (entity) map.set(bId, entity);
    });
    return map;
  }, [missingBienIds, bienQueries]);
}

function useHydratedUsuarioMap(auditorias, canVerUsuario) {
  const missingUserIds = useMemo(() => {
    if (!canVerUsuario || !Array.isArray(auditorias)) return [];
    const ids = new Set();
    for (const aud of auditorias) {
      if (aud?.usuario?.nombre || aud?.usuario?.username || aud?.usuario?.empleado) {
        continue;
      }
      const uId = aud?.usuarioId ?? aud?.usuario_id ?? getEntityId(aud?.usuario);
      if (uId !== "" && uId != null) ids.add(String(uId));
    }
    return Array.from(ids).slice(0, 15);
  }, [auditorias, canVerUsuario]);

  const userQueries = useQueries({
    queries: missingUserIds.map((uId) => ({
      queryKey: queryKeys.detail("usuario", uId),
      queryFn: ({ signal }) => usuarioService.getById(uId, { signal }),
      enabled: Boolean(uId && canVerUsuario),
      staleTime: 1000 * 60 * 5,
    })),
  });

  return useMemo(() => {
    const map = new Map();
    missingUserIds.forEach((uId, idx) => {
      const entity = unwrapEntity(userQueries[idx]?.data);
      if (entity) map.set(uId, entity);
    });
    return map;
  }, [missingUserIds, userQueries]);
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

  const asignaciones = useMemo(
    () => normalizeCollection(asigQuery.data).items,
    [asigQuery.data],
  );
  const movimientosList = useMemo(
    () => normalizeCollection(movQuery.data).items,
    [movQuery.data],
  );

  // Hidrata bajo demanda empleados, oficinas, direcciones y estructuras de ubicación solo para los registros de este bien.
  const missingEmpIds = useMemo(() => {
    if (!perms.canVerEmpleado) return [];
    const ids = new Set();
    for (const a of asignaciones) {
      if (a.empleado?.apellido || a.empleado?.nombre) continue;
      const eId = a.empleadoId ?? a.empleado_id ?? getEntityId(a.empleado);
      if (eId !== "" && eId != null) ids.add(String(eId));
    }
    return Array.from(ids).slice(0, 20);
  }, [asignaciones, perms.canVerEmpleado]);

  const missingOfiIds = useMemo(() => {
    if (!perms.canVerOficina) return [];
    const ids = new Set();
    for (const a of asignaciones) {
      if (a.oficina?.nombre) continue;
      const oId = a.oficinaId ?? a.oficina_id ?? getEntityId(a.oficina);
      if (oId !== "" && oId != null) ids.add(String(oId));
    }
    return Array.from(ids).slice(0, 20);
  }, [asignaciones, perms.canVerOficina]);

  const missingDirIds = useMemo(() => {
    if (!perms.canVerDireccion) return [];
    const ids = new Set();
    for (const a of asignaciones) {
      if (a.direccion?.nombre) continue;
      const dId = a.direccionId ?? a.direccion_id ?? getEntityId(a.direccion);
      if (dId !== "" && dId != null) ids.add(String(dId));
    }
    return Array.from(ids).slice(0, 20);
  }, [asignaciones, perms.canVerDireccion]);

  const ubicacionIdsToHydrate = useMemo(() => {
    if (!perms.canVerUbicacion) return [];
    const ids = new Set();
    for (const m of movimientosList) {
      const antId =
        m.ubicacionAnteriorId ??
        m.ubicacion_anterior_id ??
        m.ubicacionOrigenId ??
        getEntityId(m.ubicacionAnterior ?? m.ubicacionOrigen);
      const nueId =
        m.ubicacionNuevaId ??
        m.ubicacion_nueva_id ??
        m.ubicacionDestinoId ??
        getEntityId(m.ubicacionNueva ?? m.ubicacionDestino);
      if (antId !== "" && antId != null) ids.add(String(antId));
      if (nueId !== "" && nueId != null) ids.add(String(nueId));
    }
    return Array.from(ids).slice(0, 15);
  }, [movimientosList, perms.canVerUbicacion]);

  const empQueries = useQueries({
    queries: missingEmpIds.map((eId) => ({
      queryKey: queryKeys.detail("empleado", eId),
      queryFn: ({ signal }) => empleadoService.getById(eId, { signal }),
      enabled: Boolean(eId && perms.canVerEmpleado),
      staleTime: 1000 * 60 * 5,
    })),
  });
  const ofiQueries = useQueries({
    queries: missingOfiIds.map((oId) => ({
      queryKey: queryKeys.detail("oficina", oId),
      queryFn: ({ signal }) => oficinaService.getById(oId, { signal }),
      enabled: Boolean(oId && perms.canVerOficina),
      staleTime: 1000 * 60 * 5,
    })),
  });
  const dirQueries = useQueries({
    queries: missingDirIds.map((dId) => ({
      queryKey: queryKeys.detail("direccion", dId),
      queryFn: ({ signal }) => direccionService.getById(dId, { signal }),
      enabled: Boolean(dId && perms.canVerDireccion),
      staleTime: 1000 * 60 * 5,
    })),
  });
  const ubicEstructuraQueries = useQueries({
    queries: ubicacionIdsToHydrate.map((uId) => ({
      queryKey: queryKeys.custom("ubicacion", "estructura", uId),
      queryFn: ({ signal }) => ubicacionService.getEstructura(uId, { signal }),
      enabled: Boolean(uId && perms.canVerUbicacion),
      staleTime: 1000 * 60 * 5,
    })),
  });

  const empleadoMap = useMemo(() => {
    const map = new Map();
    missingEmpIds.forEach((eId, idx) => {
      const entity = unwrapEntity(empQueries[idx]?.data);
      if (entity) map.set(eId, entity);
    });
    return map;
  }, [missingEmpIds, empQueries]);

  const oficinaMap = useMemo(() => {
    const map = new Map();
    missingOfiIds.forEach((oId, idx) => {
      const entity = unwrapEntity(ofiQueries[idx]?.data);
      if (entity) map.set(oId, entity);
    });
    return map;
  }, [missingOfiIds, ofiQueries]);

  const direccionMap = useMemo(() => {
    const map = new Map();
    missingDirIds.forEach((dId, idx) => {
      const entity = unwrapEntity(dirQueries[idx]?.data);
      if (entity) map.set(dId, entity);
    });
    return map;
  }, [missingDirIds, dirQueries]);

  const ubicacionEstructuraMap = useMemo(() => {
    const map = new Map();
    ubicacionIdsToHydrate.forEach((uId, idx) => {
      const entity = unwrapEntity(ubicEstructuraQueries[idx]?.data);
      if (entity) map.set(uId, entity);
    });
    return map;
  }, [ubicacionIdsToHydrate, ubicEstructuraQueries]);

  const asignacionVigenteRaw = useMemo(
    () => asignaciones.find((a) => isVigenteRecord(a)) ?? null,
    [asignaciones],
  );
  const asignacionVigente = useMemo(() => {
    if (!asignacionVigenteRaw) return null;
    const eId =
      asignacionVigenteRaw.empleadoId ??
      asignacionVigenteRaw.empleado_id ??
      getEntityId(asignacionVigenteRaw.empleado);
    const oId =
      asignacionVigenteRaw.oficinaId ??
      asignacionVigenteRaw.oficina_id ??
      getEntityId(asignacionVigenteRaw.oficina);
    const dId =
      asignacionVigenteRaw.direccionId ??
      asignacionVigenteRaw.direccion_id ??
      getEntityId(asignacionVigenteRaw.direccion);
    const hydratedEmp =
      !asignacionVigenteRaw.empleado && eId != null
        ? empleadoMap.get(String(eId))
        : null;
    const hydratedOfi =
      !asignacionVigenteRaw.oficina && oId != null
        ? oficinaMap.get(String(oId))
        : null;
    const hydratedDir =
      !asignacionVigenteRaw.direccion && dId != null
        ? direccionMap.get(String(dId))
        : null;
    return hydratedEmp || hydratedOfi || hydratedDir
      ? {
          ...asignacionVigenteRaw,
          ...(hydratedEmp ? { empleado: hydratedEmp } : {}),
          ...(hydratedOfi ? { oficina: hydratedOfi } : {}),
          ...(hydratedDir ? { direccion: hydratedDir } : {}),
        }
      : asignacionVigenteRaw;
  }, [asignacionVigenteRaw, empleadoMap, oficinaMap, direccionMap]);

  const custodia = useMemo(
    () => describeAsignacionCustodia(asignacionVigente),
    [asignacionVigente],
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
        remitoDetalles: normalizeCollection(remDetQuery.data).items,
        reparaciones: normalizeCollection(repQuery.data).items,
        auditorias: auditoriasList,
        usuarioMap,
        empleadoMap,
        oficinaMap,
        direccionMap,
        ubicacionEstructuraMap,
        entidadLabel: bienEntidadLabel,
      }),
    [
      movimientosList,
      asignaciones,
      remDetQuery.data,
      repQuery.data,
      auditoriasList,
      usuarioMap,
      empleadoMap,
      oficinaMap,
      direccionMap,
      ubicacionEstructuraMap,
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
        title={bien ? summary.descripcion : `Bien #${strId}`}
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
                  {summary.ubicacionNombre || "Sin ubicación física registrada"}
                </p>
                <p className="text-xs text-on-surface-variant">
                  {[summary.edificioNombre, summary.piso]
                    .filter(Boolean)
                    .join(" · ") || "—"}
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
    () => formatEmpleadoDisplay(empleado, strId),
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

  const auditoriasList = useMemo(
    () => normalizeCollection(audQuery.data).items,
    [audQuery.data],
  );
  const usuarioMap = useHydratedUsuarioMap(
    auditoriasList,
    perms.canVerUsuario,
  );

  const timelineEvents = useMemo(
    () =>
      mergeEntidadTimeline({
        tipoEntidad: "EMPLEADO",
        asignaciones,
        adscripciones,
        responsabilidades,
        auditorias: auditoriasList,
        bienMap,
        usuarioMap,
        entidadLabel: empDisplay.title,
      }),
    [
      asignaciones,
      adscripciones,
      responsabilidades,
      auditoriasList,
      bienMap,
      usuarioMap,
      empDisplay.title,
    ],
  );

  const filterChips = useMemo(() => {
    const chips = [
      { value: "TODO", label: "Todo" },
      { value: "ASIGNACION", label: "Asignaciones / Custodia" },
      { value: "ESTRUCTURA", label: "Estructura / Adscripciones" },
    ];
    if (perms.canVerAuditoria) {
      chips.push({ value: "AUDITORIA", label: "Auditoría" });
    }
    return chips;
  }, [perms.canVerAuditoria]);

  const isLoadingTimeline =
    asigQuery.isLoading ||
    adsQuery.isLoading ||
    respQuery.isLoading ||
    audQuery.isLoading;
  const firstError = empQuery.error || asigQuery.error || null;

  return (
    <div className="space-y-4">
      <SectionCard
        title={empDisplay.title}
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
                  {[
                    adscripcionVigente.oficina?.nombre ||
                      (adscripcionVigente.oficinaId
                        ? `Oficina #${adscripcionVigente.oficinaId}`
                        : ""),
                    adscripcionVigente.direccion?.nombre ||
                      (adscripcionVigente.direccionId
                        ? `Dirección #${adscripcionVigente.direccionId}`
                        : ""),
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Adscripción vigente"}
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
                  {jefaturasVigentes
                    .map(
                      (r) =>
                        r.oficina?.nombre ||
                        (r.oficinaId ? `Oficina #${r.oficinaId}` : "Oficina"),
                    )
                    .join(", ")}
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

  const bienMap = useHydratedBienMap(
    asignaciones,
    perms.canVerBien,
    visibleLimit,
  );

  const vigentesCount = useMemo(
    () => asignaciones.filter((a) => isVigenteRecord(a)).length,
    [asignaciones],
  );
  const responsableVigente = useMemo(
    () => responsabilidades.find((r) => isVigenteRecord(r)) ?? null,
    [responsabilidades],
  );

  const auditoriasList = useMemo(
    () => normalizeCollection(audQuery.data).items,
    [audQuery.data],
  );
  const usuarioMap = useHydratedUsuarioMap(
    auditoriasList,
    perms.canVerUsuario,
  );

  const timelineEvents = useMemo(
    () =>
      mergeEntidadTimeline({
        tipoEntidad: "OFICINA",
        asignaciones,
        responsabilidades,
        auditorias: auditoriasList,
        bienMap,
        usuarioMap,
        entidadLabel: oficina?.nombre || "",
      }),
    [
      asignaciones,
      responsabilidades,
      auditoriasList,
      bienMap,
      usuarioMap,
      oficina?.nombre,
    ],
  );

  const filterChips = useMemo(() => {
    const chips = [
      { value: "TODO", label: "Todo" },
      { value: "ASIGNACION", label: "Asignaciones / Custodia" },
      { value: "ESTRUCTURA", label: "Jefaturas / Responsables" },
    ];
    if (perms.canVerAuditoria) {
      chips.push({ value: "AUDITORIA", label: "Auditoría" });
    }
    return chips;
  }, [perms.canVerAuditoria]);

  const isLoadingTimeline =
    asigQuery.isLoading || respQuery.isLoading || audQuery.isLoading;
  const firstError = ofiQuery.error || asigQuery.error || null;

  const responsableDisplay = responsableVigente
    ? formatEmpleadoDisplay(
        responsableVigente.empleado,
        responsableVigente.empleadoId ?? responsableVigente.empleado_id,
      ).title
    : "";

  return (
    <div className="space-y-4">
      <SectionCard
        title={oficina?.nombre || `Oficina #${strId}`}
        subtitle={
          [
            oficina?.ubicacion?.edificio?.nombre || oficina?.edificio?.nombre,
            oficina?.ubicacion?.nombre,
            oficina?.direccion?.nombre,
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
                {[
                  oficina?.ubicacion?.edificio?.nombre ||
                    oficina?.edificio?.nombre,
                  oficina?.ubicacion?.nombre,
                ]
                  .filter(Boolean)
                  .join(" · ") || "Sin ubicación asociada"}
              </p>
            </div>

            <div className="rounded border border-outline-variant bg-surface-container-low p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                Responsable vigente (Jefatura)
              </p>
              <p className="mt-1 text-sm font-semibold text-on-surface">
                {responsableDisplay || "Sin responsable vigente"}
              </p>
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
  const asignaciones = useMemo(
    () => normalizeCollection(asigQuery.data).items,
    [asigQuery.data],
  );
  const bienMap = useHydratedBienMap(
    asignaciones,
    perms.canVerBien,
    visibleLimit,
  );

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

  const timelineEvents = useMemo(
    () =>
      mergeEntidadTimeline({
        tipoEntidad: "DIRECCION",
        asignaciones,
        auditorias: auditoriasList,
        bienMap,
        usuarioMap,
        entidadLabel: direccion?.nombre || "",
      }),
    [asignaciones, auditoriasList, bienMap, usuarioMap, direccion?.nombre],
  );

  const filterChips = useMemo(() => {
    const chips = [
      { value: "TODO", label: "Todo" },
      { value: "ASIGNACION", label: "Asignaciones / Custodia" },
    ];
    if (perms.canVerAuditoria) {
      chips.push({ value: "AUDITORIA", label: "Auditoría" });
    }
    return chips;
  }, [perms.canVerAuditoria]);

  const isLoadingTimeline = asigQuery.isLoading || audQuery.isLoading;
  const firstError = dirQuery.error || asigQuery.error || null;

  return (
    <div className="space-y-4">
      <SectionCard
        title={direccion?.nombre || `Dirección #${strId}`}
        subtitle={
          [direccion?.sigla, direccion?.codigo].filter(Boolean).join(" · ") ||
          "Resumen patrimonial de la dirección."
        }
      >
        {dirQuery.isLoading ? (
          <QuickModalBodySkeleton label="Cargando datos de la dirección..." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded border border-outline-variant bg-surface-container-low p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                Dirección
              </p>
              <p className="mt-1 text-sm font-semibold text-on-surface">
                {direccion?.nombre || `Dirección #${strId}`}
              </p>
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

  function handleChangeTipo(nextTipo) {
    setSearchInput("");
    setDebouncedSearch("");
    setShowFirstTen(false);
    setSearchParams({ tipo: nextTipo }, { replace: true });
  }

  function handleSelectEntity(id) {
    if (!id) return;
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
                            primaryText = item.nombre || `Oficina #${itemId}`;
                            secondaryText = [
                              item.ubicacion?.edificio?.nombre ||
                                item.edificio?.nombre,
                              item.direccion?.nombre,
                            ]
                              .filter(Boolean)
                              .join(" · ");
                          } else {
                            primaryText = item.nombre || `Dirección #${itemId}`;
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

          {selectedId && activeTipo === "BIEN" && (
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

          {selectedId && activeTipo === "EMPLEADO" && (
            <EmpleadoHistorialPanel
              key={selectedId}
              entityId={selectedId}
              perms={perms}
              onOpenPdf={setPdfModalState}
              onQuickViewBien={setQuickBienTarget}
            />
          )}

          {selectedId && activeTipo === "OFICINA" && (
            <OficinaHistorialPanel
              key={selectedId}
              entityId={selectedId}
              perms={perms}
              onOpenPdf={setPdfModalState}
              onQuickViewBien={setQuickBienTarget}
            />
          )}

          {selectedId && activeTipo === "DIRECCION" && (
            <DireccionHistorialPanel
              key={selectedId}
              entityId={selectedId}
              perms={perms}
              onOpenPdf={setPdfModalState}
              onQuickViewBien={setQuickBienTarget}
            />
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
