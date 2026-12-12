// Vista rápida bajo demanda de un empleado: datos personales, adscripción laboral, jefatura de oficina y bienes a cargo.
import { useMemo } from "react";
import { Link } from "react-router";
import { useQueries, useQuery } from "@tanstack/react-query";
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
  bienService,
  direccionService,
  empleadoService,
  oficinaService,
  responsabilidadOficinaService,
} from "@/services";
import ErrorMessage from "@/components/ErrorMessage";
import ModalBase from "@/features/comprobantes/components/ModalBase";
import { normalizeCollection } from "@/features/ui-mode/easyCatalog";
import {
  CardListSkeleton,
  InlineTextSkeleton,
  QuickModalBodySkeleton,
} from "@/components/Explorer/ExplorerSkeletons";
import {
  describeAdscripcion,
  formatBienSummary,
  formatEmpleadoDisplay,
  isVigenteRecord,
  unwrapEntity,
} from "@/components/Explorer/explorerUtils";

const MAX_VISIBLE_BIENES = 20;
const MAX_HYDRATED_RESPONSABILIDADES = 10;

function EmpleadoQuickModalBody({
  empleadoId,
  initialEmpleado = null,
  onClose,
  onAssign,
  onReturnAsignacion,
  onOpenPdf,
  onQuickViewBien,
}) {
  const { can } = useAuth();
  const strId = String(empleadoId);

  const canVerEmpleado = can(permiso(ACCIONES.VER, RECURSOS.EMPLEADO));
  const canVerAdscripcion = can(
    permiso(ACCIONES.VER, RECURSOS.ADSCRIPCION_EMPLEADO),
  );
  const canVerResponsabilidad = can(
    permiso(ACCIONES.VER, RECURSOS.RESPONSABILIDAD_OFICINA),
  );
  const canVerAsignacion = can(permiso(ACCIONES.VER, RECURSOS.ASIGNACION));
  const canCrearAsignacion = can(permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION));
  const canEditarAsignacion = can(
    permiso(ACCIONES.EDITAR, RECURSOS.ASIGNACION),
  );
  const canVerBien = can(permiso(ACCIONES.VER, RECURSOS.BIEN));
  const canVerOficina = can(permiso(ACCIONES.VER, RECURSOS.OFICINA));
  const canVerDireccion = can(permiso(ACCIONES.VER, RECURSOS.DIRECCION));
  const canVerMovimientos = can(
    permiso(ACCIONES.VER, RECURSOS.MOVIMIENTO_BIEN),
  );
  const canVerAuditoria = can(permiso(ACCIONES.VER, RECURSOS.AUDITORIA));

  const empleadoQuery = useQuery({
    queryKey: queryKeys.detail("empleado", strId),
    queryFn: ({ signal }) => empleadoService.getById(strId, { signal }),
    enabled: Boolean(strId && canVerEmpleado),
  });

  const adscripcionesQuery = useQuery({
    queryKey: queryKeys.custom("adscripcionempleado", "por-empleado", strId),
    queryFn: ({ signal }) =>
      adscripcionEmpleadoService.getPorEmpleado(strId, { signal }),
    enabled: Boolean(strId && canVerAdscripcion),
  });

  const responsabilidadesQuery = useQuery({
    queryKey: queryKeys.custom("responsabilidadoficina", "por-empleado", strId),
    queryFn: ({ signal }) =>
      responsabilidadOficinaService.getPorEmpleado(strId, { signal }),
    enabled: Boolean(strId && canVerResponsabilidad),
  });

  const asignacionesQuery = useQuery({
    queryKey: queryKeys.custom("asignacion", "por-empleado", strId),
    queryFn: ({ signal }) =>
      asignacionService.getPorEmpleado(strId, { signal }),
    enabled: Boolean(strId && canVerAsignacion),
  });

  const empleadoEfectivo = useMemo(
    () => unwrapEntity(empleadoQuery.data) || initialEmpleado,
    [empleadoQuery.data, initialEmpleado],
  );

  const display = useMemo(
    () => formatEmpleadoDisplay(empleadoEfectivo, strId),
    [empleadoEfectivo, strId],
  );

  const adscripcionVigente = useMemo(() => {
    const { items } = normalizeCollection(adscripcionesQuery.data);
    return items.find((item) => isVigenteRecord(item)) ?? null;
  }, [adscripcionesQuery.data]);

  const adscripcionOfiId = !adscripcionVigente?.oficina
    ? (adscripcionVigente?.oficinaId ?? adscripcionVigente?.oficina_id ?? null)
    : null;
  const adscripcionOfiIdStr =
    adscripcionOfiId !== "" && adscripcionOfiId != null
      ? String(adscripcionOfiId)
      : "";

  const adscripcionDirId =
    !adscripcionVigente?.direccion && !adscripcionVigente?.oficina?.direccion
      ? (adscripcionVigente?.direccionId ??
        adscripcionVigente?.direccion_id ??
        null)
      : null;
  const adscripcionDirIdStr =
    adscripcionDirId !== "" && adscripcionDirId != null
      ? String(adscripcionDirId)
      : "";

  const adscripcionOfiQuery = useQuery({
    queryKey: queryKeys.detail("oficina", adscripcionOfiIdStr),
    queryFn: ({ signal }) =>
      oficinaService.getById(adscripcionOfiIdStr, { signal }),
    enabled: Boolean(adscripcionOfiIdStr && canVerOficina),
  });

  const adscripcionDirQuery = useQuery({
    queryKey: queryKeys.detail("direccion", adscripcionDirIdStr),
    queryFn: ({ signal }) =>
      direccionService.getById(adscripcionDirIdStr, { signal }),
    enabled: Boolean(adscripcionDirIdStr && canVerDireccion),
  });

  const adscripcionHidratada = useMemo(() => {
    if (!adscripcionVigente) return null;
    const hydratedOfi = unwrapEntity(adscripcionOfiQuery.data);
    const hydratedDir = unwrapEntity(adscripcionDirQuery.data);
    return {
      ...adscripcionVigente,
      ...(hydratedOfi && !adscripcionVigente.oficina
        ? { oficina: hydratedOfi }
        : {}),
      ...(hydratedDir && !adscripcionVigente.direccion
        ? { direccion: hydratedDir }
        : {}),
    };
  }, [adscripcionVigente, adscripcionOfiQuery.data, adscripcionDirQuery.data]);

  const adscripcionInfo = useMemo(
    () => describeAdscripcion(adscripcionHidratada),
    [adscripcionHidratada],
  );

  const responsabilidadesVigentes = useMemo(() => {
    const { items } = normalizeCollection(responsabilidadesQuery.data);
    return items.filter((item) => isVigenteRecord(item));
  }, [responsabilidadesQuery.data]);

  const missingRespOfiIds = useMemo(() => {
    if (!canVerOficina) return [];
    const ids = new Set();
    for (const resp of responsabilidadesVigentes.slice(
      0,
      MAX_HYDRATED_RESPONSABILIDADES,
    )) {
      if (resp.oficina?.nombre) continue;
      const ofiId =
        resp.oficinaId ?? resp.oficina_id ?? getEntityId(resp.oficina);
      if (ofiId !== "" && ofiId != null) ids.add(String(ofiId));
    }
    return Array.from(ids);
  }, [responsabilidadesVigentes, canVerOficina]);

  const hydratedRespOficinasQueries = useQueries({
    queries: missingRespOfiIds.map((ofiId) => ({
      queryKey: queryKeys.detail("oficina", ofiId),
      queryFn: ({ signal }) => oficinaService.getById(ofiId, { signal }),
      enabled: Boolean(ofiId && canVerOficina),
      staleTime: 1000 * 60 * 2,
    })),
  });

  const hydratedRespOfiMap = useMemo(() => {
    const map = new Map();
    missingRespOfiIds.forEach((ofiId, idx) => {
      const entity = unwrapEntity(hydratedRespOficinasQueries[idx]?.data);
      if (entity) map.set(ofiId, entity);
    });
    return map;
  }, [missingRespOfiIds, hydratedRespOficinasQueries]);

  const asignacionesVigentes = useMemo(() => {
    const { items } = normalizeCollection(asignacionesQuery.data);
    return items.filter((item) => isVigenteRecord(item));
  }, [asignacionesQuery.data]);

  const visibleAsignaciones = useMemo(
    () => asignacionesVigentes.slice(0, MAX_VISIBLE_BIENES),
    [asignacionesVigentes],
  );

  const missingBienIds = useMemo(() => {
    if (!canVerBien) return [];
    const ids = new Set();
    for (const asig of visibleAsignaciones) {
      if (asig.bien?.descripcion || asig.bien?.nombre) continue;
      const bId = asig.bienId ?? asig.bien_id ?? getEntityId(asig.bien);
      if (bId !== "" && bId != null) ids.add(String(bId));
    }
    return Array.from(ids);
  }, [visibleAsignaciones, canVerBien]);

  const hydratedBienesQueries = useQueries({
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
      const entity = unwrapEntity(hydratedBienesQueries[index]?.data);
      if (entity) map.set(bId, entity);
    });
    return map;
  }, [missingBienIds, hydratedBienesQueries]);

  const loadingHydratedBienIds = useMemo(() => {
    const set = new Set();
    missingBienIds.forEach((bId, index) => {
      if (hydratedBienesQueries[index]?.isLoading) {
        set.add(bId);
      }
    });
    return set;
  }, [missingBienIds, hydratedBienesQueries]);

  const datosEmpleado = useMemo(() => {
    if (!empleadoEfectivo) return [];
    const apellido = String(empleadoEfectivo.apellido ?? "").trim();
    const nombre = String(empleadoEfectivo.nombre ?? "").trim();
    const fullName =
      apellido && nombre ? `${apellido}, ${nombre}` : apellido || nombre || "";
    const legajo = String(empleadoEfectivo.legajo ?? "").trim();
    const dni = String(
      empleadoEfectivo.dni ?? empleadoEfectivo.documento ?? "",
    ).trim();
    const cargo = String(
      empleadoEfectivo.cargo ?? empleadoEfectivo.puesto ?? "",
    ).trim();
    const email = String(empleadoEfectivo.email ?? "").trim();
    const telefono = String(
      empleadoEfectivo.telefono ??
        empleadoEfectivo.celular ??
        empleadoEfectivo.interno ??
        "",
    ).trim();

    return [
      { label: "Apellido y Nombre", value: fullName },
      { label: "Legajo", value: legajo, tabular: true },
      { label: "DNI", value: dni, tabular: true },
      { label: "Cargo", value: cargo },
      { label: "Email", value: email },
      { label: "Teléfono", value: telefono, tabular: true },
    ].filter((field) => Boolean(field.value));
  }, [empleadoEfectivo]);

  const canVerHistoria =
    canVerAsignacion || canVerMovimientos || canVerAuditoria;
  const isActivo = empleadoEfectivo?.activo !== false;
  const errorMsg = empleadoQuery.error
    ? extractErrorMessage(empleadoQuery.error)
    : "";

  return (
    <ModalBase
      open
      onClose={onClose}
      title={display.title}
      subtitle="Vista rápida del empleado: datos de legajo, adscripción laboral, jefaturas vigentes y bienes bajo custodia."
      maxWidthClass="max-w-3xl"
      badge={
        empleadoEfectivo ? (
          <span
            className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold ${
              isActivo
                ? "border border-success/30 bg-success-container text-on-success-container"
                : "border border-outline bg-surface-container text-on-surface-variant"
            }`}
          >
            {isActivo ? "Activo" : "Inactivo"}
          </span>
        ) : null
      }
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {canVerEmpleado && (
              <Link
                to={`/organizacion/empleados/${strId}`}
                onClick={onClose}
                className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
              >
                <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
                <span>Abrir legajo completo</span>
              </Link>
            )}

            {canVerHistoria && (
              <Link
                to={`/facil/historial?tipo=EMPLEADO&id=${strId}`}
                onClick={onClose}
                className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-primary hover:bg-primary-container focus-ring"
              >
                <i className="bi bi-clock-history" aria-hidden="true" />
                <span>Historia</span>
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canCrearAsignacion && onAssign && empleadoEfectivo && (
              <button
                type="button"
                onClick={() => onAssign(empleadoEfectivo)}
                className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
              >
                <i className="bi bi-plus-circle" aria-hidden="true" />
                <span>Asignar bien</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
            >
              Cerrar
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {empleadoQuery.isLoading && !empleadoEfectivo && (
          <QuickModalBodySkeleton
            showList
            label="Cargando información del empleado..."
          />
        )}

        {errorMsg && <ErrorMessage message={errorMsg} />}

        {empleadoEfectivo && (
          <>
            {datosEmpleado.length > 0 && (
              <section className="rounded border border-outline-variant bg-surface-container-low p-3.5">
                <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-primary">
                  Datos del empleado
                </p>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
                  {datosEmpleado.map((field) => (
                    <div key={field.label}>
                      <dt className="text-on-surface-variant">{field.label}</dt>
                      <dd
                        className={`font-semibold text-on-surface wrap-break-words ${
                          field.tabular ? "tabular-nums" : ""
                        }`}
                      >
                        {field.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <section className="rounded border border-outline bg-surface p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                  <i
                    className="bi bi-building text-primary"
                    aria-hidden="true"
                  />
                  <span>Ubicación de trabajo (Adscripción vigente)</span>
                </div>

                {!canVerAdscripcion ? (
                  <p className="mt-1.5 text-xs text-on-surface-variant">
                    Sin permisos para consultar adscripciones.
                  </p>
                ) : adscripcionesQuery.isLoading ||
                  adscripcionOfiQuery.isLoading ||
                  adscripcionDirQuery.isLoading ? (
                  <div
                    role="status"
                    aria-label="Consultando adscripción..."
                    className="mt-2 space-y-1.5"
                  >
                    <InlineTextSkeleton
                      widthClass="w-40"
                      className="block h-4"
                    />
                    <InlineTextSkeleton
                      widthClass="w-32"
                      className="block h-3 bg-surface-container-high"
                    />
                  </div>
                ) : adscripcionInfo ? (
                  <div className="mt-1.5 space-y-0.5">
                    <p className="text-sm font-semibold text-on-surface">
                      {adscripcionInfo.title}
                    </p>
                    {adscripcionInfo.subtitle && (
                      <p className="text-xs text-on-surface-variant">
                        {adscripcionInfo.subtitle}
                      </p>
                    )}
                    <p className="text-[11px] text-on-surface-variant tabular-nums">
                      Vigente desde: {adscripcionInfo.fechaDesde}
                    </p>
                  </div>
                ) : (
                  <div className="mt-1.5">
                    <p className="text-sm font-medium text-on-surface">
                      Sin adscripción vigente
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      No registra pertenencia laboral activa a una oficina o
                      dirección.
                    </p>
                  </div>
                )}
              </section>

              <section className="rounded border border-outline bg-surface p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                  <i
                    className="bi bi-person-badge text-primary"
                    aria-hidden="true"
                  />
                  <span>Jefatura a cargo (Responsabilidad vigente)</span>
                </div>

                {!canVerResponsabilidad ? (
                  <p className="mt-1.5 text-xs text-on-surface-variant">
                    Sin permisos para consultar responsabilidades de oficina.
                  </p>
                ) : responsabilidadesQuery.isLoading ? (
                  <div
                    role="status"
                    aria-label="Consultando jefaturas..."
                    className="mt-2 space-y-1.5"
                  >
                    <InlineTextSkeleton
                      widthClass="w-40"
                      className="block h-4"
                    />
                    <InlineTextSkeleton
                      widthClass="w-32"
                      className="block h-3 bg-surface-container-high"
                    />
                  </div>
                ) : responsabilidadesVigentes.length > 0 ? (
                  <ul className="mt-1.5 space-y-2">
                    {responsabilidadesVigentes.map((resp) => {
                      const respId = getEntityId(resp);
                      const rawOfiId =
                        resp.oficinaId ??
                        resp.oficina_id ??
                        getEntityId(resp.oficina);
                      const ofiIdStr =
                        rawOfiId !== "" && rawOfiId != null
                          ? String(rawOfiId)
                          : "";
                      const ofiObj =
                        resp.oficina ||
                        (ofiIdStr ? hydratedRespOfiMap.get(ofiIdStr) : null) ||
                        null;
                      const ofiNombre =
                        ofiObj?.nombre ||
                        (ofiIdStr ? `Oficina #${ofiIdStr}` : "Oficina");
                      const ofiMeta = [
                        ofiObj?.direccion?.nombre || "",
                        ofiObj?.edificio?.nombre ||
                          ofiObj?.ubicacion?.edificio?.nombre ||
                          "",
                        resp.rol || resp.tipoResponsabilidad || "",
                      ]
                        .filter(Boolean)
                        .join(" · ");

                      return (
                        <li
                          key={respId || ofiIdStr}
                          className="space-y-0.5 text-xs"
                        >
                          <p className="text-sm font-semibold text-on-surface">
                            {ofiNombre}
                          </p>
                          {ofiMeta && (
                            <p className="text-xs text-on-surface-variant">
                              {ofiMeta}
                            </p>
                          )}
                          <p className="text-[11px] text-on-surface-variant tabular-nums">
                            Vigente desde:{" "}
                            {formatDateValue(
                              resp.fechaDesde ??
                                resp.fecha_desde ??
                                resp.createdAt,
                            )}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <div className="mt-1.5">
                    <p className="text-sm font-medium text-on-surface">
                      Sin jefatura vigente
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      No figura como responsable titular de ninguna oficina.
                    </p>
                  </div>
                )}
              </section>
            </div>

            {canVerAsignacion && (
              <section className="space-y-2 rounded border border-outline bg-surface p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                    Bienes bajo custodia vigente ({asignacionesVigentes.length})
                  </p>
                  {asignacionesVigentes.length > MAX_VISIBLE_BIENES && (
                    <span className="text-[11px] text-on-surface-variant">
                      Mostrando los primeros {MAX_VISIBLE_BIENES}
                    </span>
                  )}
                </div>

                {asignacionesQuery.isLoading ? (
                  <CardListSkeleton
                    count={2}
                    variant="compact"
                    label="Consultando bienes bajo custodia..."
                  />
                ) : asignacionesQuery.error ? (
                  <ErrorMessage
                    message={extractErrorMessage(asignacionesQuery.error)}
                  />
                ) : visibleAsignaciones.length === 0 ? (
                  <p className="text-xs text-on-surface-variant">
                    Este empleado no registra bienes con asignación vigente en
                    este momento.
                  </p>
                ) : (
                  <ul className="divide-y divide-outline-variant rounded border border-outline-variant bg-surface-container-low">
                    {visibleAsignaciones.map((asig) => {
                      const asigId = getEntityId(asig);
                      const rawBienId =
                        asig.bienId ?? asig.bien_id ?? getEntityId(asig.bien);
                      const bienIdStr =
                        rawBienId !== "" && rawBienId != null
                          ? String(rawBienId)
                          : "";
                      const bienObj =
                        (bienIdStr && hydratedBienMap.get(bienIdStr)) ||
                        asig.bien ||
                        null;
                      const isLoadingBien = Boolean(
                        bienIdStr &&
                        !bienObj &&
                        loadingHydratedBienIds.has(bienIdStr),
                      );
                      const summary = formatBienSummary(
                        bienObj || { id: rawBienId, estado: "ASIGNADO" },
                      );
                      const asigConEmpleado = asig.empleado
                        ? asig
                        : { ...asig, empleado: empleadoEfectivo };

                      return (
                        <li
                          key={asigId || bienIdStr}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-on-surface">
                              {isLoadingBien ? (
                                <InlineTextSkeleton widthClass="w-48" />
                              ) : (
                                [
                                  summary.mt ? `MT ${summary.mt}` : "",
                                  summary.patrimonio
                                    ? `Pat. ${summary.patrimonio}`
                                    : "",
                                  summary.descripcion,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")
                              )}
                            </p>
                            <p className="text-[11px] text-on-surface-variant tabular-nums">
                              {[
                                summary.marcaModelo,
                                `Asignado desde: ${formatDateValue(asig.fechaDesde ?? asig.fecha_desde ?? asig.createdAt)}`,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {onOpenPdf && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenPdf({
                                    asignacion: asigConEmpleado,
                                    remitoId:
                                      asig.remitoId ?? asig.remito_id ?? null,
                                    bien: bienObj,
                                    tipoOperacion: "ASIGNACION",
                                  })
                                }
                                className="inline-flex h-7 items-center gap-1 rounded border border-outline bg-surface px-2 text-[11px] font-medium text-on-surface hover:bg-surface-container focus-ring"
                              >
                                <i
                                  className="bi bi-file-earmark-pdf text-error"
                                  aria-hidden="true"
                                />
                                <span>PDF</span>
                              </button>
                            )}

                            {canEditarAsignacion && onReturnAsignacion && (
                              <button
                                type="button"
                                onClick={() =>
                                  onReturnAsignacion({
                                    asignacion: asigConEmpleado,
                                    bien: bienObj,
                                  })
                                }
                                className="inline-flex h-7 items-center gap-1 rounded border border-warning/40 bg-warning-container px-2 text-[11px] font-semibold text-on-warning-container hover:opacity-90 focus-ring"
                              >
                                <i
                                  className="bi bi-box-arrow-in-left"
                                  aria-hidden="true"
                                />
                                <span>Retirar</span>
                              </button>
                            )}

                            {rawBienId && onQuickViewBien && (
                              <button
                                type="button"
                                onClick={() =>
                                  onQuickViewBien(bienObj || { id: rawBienId })
                                }
                                className="inline-flex h-7 items-center gap-1 rounded border border-outline bg-surface px-2 text-[11px] font-medium text-on-surface hover:bg-surface-container focus-ring"
                              >
                                <i className="bi bi-eye" aria-hidden="true" />
                                <span>Detalle bien</span>
                              </button>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </ModalBase>
  );
}

export default function EmpleadoQuickModal(props) {
  if (!props.open || !props.empleadoId) return null;
  return <EmpleadoQuickModalBody {...props} />;
}
