// Vista rápida bajo demanda de un bien patrimonial: distingue ubicación física, custodia vigente e historial con PDF.
import { useMemo } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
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
  categoriaBienService,
  direccionService,
  empleadoService,
  marcaService,
  modeloService,
  oficinaService,
  reparacionBienService,
  ubicacionService,
} from "@/services";
import ErrorMessage from "@/components/ErrorMessage";
import ModalBase from "@/features/comprobantes/components/ModalBase";
import { normalizeCollection } from "@/features/ui-mode/easyCatalog";
import {
  InlineTextSkeleton,
  QuickModalBodySkeleton,
} from "@/components/Explorer/ExplorerSkeletons";
import {
  describeAdscripcion,
  describeAsignacionCustodia,
  formatBienSummary,
  formatUbicacionEstructura,
  isReparacionAbierta,
  isVigenteRecord,
  unwrapEntity,
} from "@/components/Explorer/explorerUtils";

function BienQuickModalBody({
  bienId,
  initialBien = null,
  onClose,
  onAssign,
  onReturn,
  onOpenPdf,
}) {
  const { can } = useAuth();
  const strId = String(bienId);

  const canVerBien = can(permiso(ACCIONES.VER, RECURSOS.BIEN));
  const canVerAsignacion = can(permiso(ACCIONES.VER, RECURSOS.ASIGNACION));
  const canCrearAsignacion = can(permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION));
  const canEditarAsignacion = can(
    permiso(ACCIONES.EDITAR, RECURSOS.ASIGNACION),
  );
  const canVerReparacion = can(permiso(ACCIONES.VER, RECURSOS.REPARACION_BIEN));
  const canVerMovimientos = can(
    permiso(ACCIONES.VER, RECURSOS.MOVIMIENTO_BIEN),
  );
  const canVerAuditoria = can(permiso(ACCIONES.VER, RECURSOS.AUDITORIA));
  const canVerUbicacion = can(permiso(ACCIONES.VER, RECURSOS.UBICACION));
  const canVerEmpleado = can(permiso(ACCIONES.VER, RECURSOS.EMPLEADO));
  const canVerAdscripcion = can(
    permiso(ACCIONES.VER, RECURSOS.ADSCRIPCION_EMPLEADO),
  );
  const canVerOficina = can(permiso(ACCIONES.VER, RECURSOS.OFICINA));
  const canVerDireccion = can(permiso(ACCIONES.VER, RECURSOS.DIRECCION));
  const canVerMarca = can(permiso(ACCIONES.VER, RECURSOS.MARCA));
  const canVerModelo = can(permiso(ACCIONES.VER, RECURSOS.MODELO));
  const canVerCategoria = can(permiso(ACCIONES.VER, RECURSOS.CATEGORIA_BIEN));

  const bienQuery = useQuery({
    queryKey: queryKeys.detail("bien", strId),
    queryFn: ({ signal }) => bienService.getById(strId, { signal }),
    enabled: Boolean(strId && canVerBien),
  });

  const asignacionesQuery = useQuery({
    queryKey: queryKeys.custom("asignacion", "por-bien", strId),
    queryFn: ({ signal }) => asignacionService.getPorBien(strId, { signal }),
    enabled: Boolean(strId && canVerAsignacion),
  });

  const reparacionesQuery = useQuery({
    queryKey: queryKeys.custom("reparacionbien", "por-bien", strId),
    queryFn: ({ signal }) =>
      reparacionBienService.getPorBien(strId, { signal }),
    enabled: Boolean(strId && canVerReparacion),
  });

  const bienBase = useMemo(
    () => unwrapEntity(bienQuery.data) || initialBien,
    [bienQuery.data, initialBien],
  );

  const marcaId =
    !bienBase?.marca?.nombre && typeof bienBase?.marca !== "string"
      ? (bienBase?.marcaId ?? bienBase?.marca_id ?? null)
      : null;
  const marcaIdStr = marcaId !== "" && marcaId != null ? String(marcaId) : "";

  const modeloId =
    !bienBase?.modelo?.nombre && typeof bienBase?.modelo !== "string"
      ? (bienBase?.modeloId ?? bienBase?.modelo_id ?? null)
      : null;
  const modeloIdStr =
    modeloId !== "" && modeloId != null ? String(modeloId) : "";

  const categoriaId =
    !bienBase?.categoriaBien?.nombre &&
    !bienBase?.categoria?.nombre &&
    typeof bienBase?.categoriaBien !== "string"
      ? (bienBase?.categoriaBienId ?? bienBase?.categoria_bien_id ?? null)
      : null;
  const categoriaIdStr =
    categoriaId !== "" && categoriaId != null ? String(categoriaId) : "";

  const marcaQuery = useQuery({
    queryKey: queryKeys.detail("marca", marcaIdStr),
    queryFn: ({ signal }) => marcaService.getById(marcaIdStr, { signal }),
    enabled: Boolean(marcaIdStr && canVerMarca),
    staleTime: 1000 * 60 * 5,
  });

  const modeloQuery = useQuery({
    queryKey: queryKeys.detail("modelo", modeloIdStr),
    queryFn: ({ signal }) => modeloService.getById(modeloIdStr, { signal }),
    enabled: Boolean(modeloIdStr && canVerModelo),
    staleTime: 1000 * 60 * 5,
  });

  const categoriaQuery = useQuery({
    queryKey: queryKeys.detail("categoriabien", categoriaIdStr),
    queryFn: ({ signal }) =>
      categoriaBienService.getById(categoriaIdStr, { signal }),
    enabled: Boolean(categoriaIdStr && canVerCategoria),
    staleTime: 1000 * 60 * 5,
  });

  const bienEfectivo = useMemo(() => {
    if (!bienBase) return null;
    const hydratedMarca = unwrapEntity(marcaQuery.data);
    const hydratedModelo = unwrapEntity(modeloQuery.data);
    const hydratedCategoria = unwrapEntity(categoriaQuery.data);
    return {
      ...bienBase,
      ...(hydratedMarca && !bienBase.marca?.nombre
        ? { marca: hydratedMarca }
        : {}),
      ...(hydratedModelo && !bienBase.modelo?.nombre
        ? { modelo: hydratedModelo }
        : {}),
      ...(hydratedCategoria && !bienBase.categoriaBien?.nombre
        ? { categoriaBien: hydratedCategoria }
        : {}),
    };
  }, [bienBase, marcaQuery.data, modeloQuery.data, categoriaQuery.data]);

  const summary = useMemo(
    () => formatBienSummary(bienEfectivo),
    [bienEfectivo],
  );

  const ubicacionId =
    bienEfectivo?.ubicacionId ??
    bienEfectivo?.ubicacion_id ??
    getEntityId(bienEfectivo?.ubicacion) ??
    null;
  const ubicacionIdStr =
    ubicacionId !== "" && ubicacionId != null ? String(ubicacionId) : "";

  const ubicacionQuery = useQuery({
    queryKey: queryKeys.custom("ubicacion", "estructura", ubicacionIdStr),
    queryFn: ({ signal }) =>
      ubicacionService.getEstructura(ubicacionIdStr, { signal }),
    enabled: Boolean(ubicacionIdStr && canVerUbicacion),
  });

  const ubicacionInfo = useMemo(
    () => formatUbicacionEstructura(ubicacionQuery.data, bienEfectivo),
    [ubicacionQuery.data, bienEfectivo],
  );

  const asignacionVigente = useMemo(() => {
    const { items } = normalizeCollection(asignacionesQuery.data);
    return items.find((item) => isVigenteRecord(item)) ?? null;
  }, [asignacionesQuery.data]);

  const custodiaEmpId =
    asignacionVigente?.empleadoId ??
    asignacionVigente?.empleado_id ??
    getEntityId(asignacionVigente?.empleado) ??
    null;
  const custodiaEmpIdStr =
    custodiaEmpId !== "" && custodiaEmpId != null ? String(custodiaEmpId) : "";

  const custodiaOfiId =
    asignacionVigente?.oficinaId ??
    asignacionVigente?.oficina_id ??
    getEntityId(asignacionVigente?.oficina) ??
    null;
  const custodiaOfiIdStr =
    custodiaOfiId !== "" && custodiaOfiId != null ? String(custodiaOfiId) : "";

  const custodiaDirId =
    asignacionVigente?.direccionId ??
    asignacionVigente?.direccion_id ??
    getEntityId(asignacionVigente?.direccion) ??
    null;
  const custodiaDirIdStr =
    custodiaDirId !== "" && custodiaDirId != null ? String(custodiaDirId) : "";

  const empleadoCustodiaQuery = useQuery({
    queryKey: queryKeys.detail("empleado", custodiaEmpIdStr),
    queryFn: ({ signal }) =>
      empleadoService.getById(custodiaEmpIdStr, { signal }),
    enabled: Boolean(
      custodiaEmpIdStr && !asignacionVigente?.empleado && canVerEmpleado,
    ),
  });

  const oficinaCustodiaQuery = useQuery({
    queryKey: queryKeys.detail("oficina", custodiaOfiIdStr),
    queryFn: ({ signal }) =>
      oficinaService.getById(custodiaOfiIdStr, { signal }),
    enabled: Boolean(
      custodiaOfiIdStr && !asignacionVigente?.oficina && canVerOficina,
    ),
  });

  const direccionCustodiaQuery = useQuery({
    queryKey: queryKeys.detail("direccion", custodiaDirIdStr),
    queryFn: ({ signal }) =>
      direccionService.getById(custodiaDirIdStr, { signal }),
    enabled: Boolean(
      custodiaDirIdStr && !asignacionVigente?.direccion && canVerDireccion,
    ),
  });

  const adscripcionesCustodioQuery = useQuery({
    queryKey: queryKeys.custom(
      "adscripcionempleado",
      "por-empleado",
      custodiaEmpIdStr,
    ),
    queryFn: ({ signal }) =>
      adscripcionEmpleadoService.getPorEmpleado(custodiaEmpIdStr, { signal }),
    enabled: Boolean(custodiaEmpIdStr && canVerAdscripcion),
  });

  const adscripcionVigente = useMemo(() => {
    const { items } = normalizeCollection(adscripcionesCustodioQuery.data);
    return items.find((item) => isVigenteRecord(item)) ?? null;
  }, [adscripcionesCustodioQuery.data]);

  const adscripcionOfiId =
    !adscripcionVigente?.oficina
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
  }, [
    adscripcionVigente,
    adscripcionOfiQuery.data,
    adscripcionDirQuery.data,
  ]);

  const adscripcionInfo = useMemo(
    () => describeAdscripcion(adscripcionHidratada),
    [adscripcionHidratada],
  );

  const asignacionHidratada = useMemo(() => {
    if (!asignacionVigente) return null;
    const hydratedEmp = unwrapEntity(empleadoCustodiaQuery.data);
    const hydratedOfi = unwrapEntity(oficinaCustodiaQuery.data);
    const hydratedDir = unwrapEntity(direccionCustodiaQuery.data);
    return {
      ...asignacionVigente,
      ...(hydratedEmp && !asignacionVigente.empleado
        ? { empleado: hydratedEmp }
        : {}),
      ...(hydratedOfi && !asignacionVigente.oficina
        ? { oficina: hydratedOfi }
        : {}),
      ...(hydratedDir && !asignacionVigente.direccion
        ? { direccion: hydratedDir }
        : {}),
    };
  }, [
    asignacionVigente,
    empleadoCustodiaQuery.data,
    oficinaCustodiaQuery.data,
    direccionCustodiaQuery.data,
  ]);

  const custodiaInfo = useMemo(
    () => describeAsignacionCustodia(asignacionHidratada),
    [asignacionHidratada],
  );

  const reparacionAbierta = useMemo(() => {
    const { items } = normalizeCollection(reparacionesQuery.data);
    return items.find((item) => isReparacionAbierta(item)) ?? null;
  }, [reparacionesQuery.data]);

  const puedeAsignar =
    canCrearAsignacion && summary.estado === "DISPONIBLE" && !asignacionVigente;

  const puedeDevolver = canEditarAsignacion && Boolean(asignacionVigente);
  const canVerHistoria =
    canVerMovimientos || canVerAsignacion || canVerAuditoria;

  const errorMsg = bienQuery.error ? extractErrorMessage(bienQuery.error) : "";

  return (
    <ModalBase
      open
      onClose={onClose}
      title={summary.descripcion}
      subtitle="Vista rápida patrimonial: identificación, ubicación física y custodia vigente."
      maxWidthClass="max-w-3xl"
      badge={
        <span
          className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold ${summary.estadoBadgeClass}`}
        >
          {summary.estadoLabel}
        </span>
      }
      footer={
        <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            {canVerHistoria && (
              <Link
                to={`/facil/historial?tipo=BIEN&id=${strId}`}
                onClick={onClose}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline focus-ring"
              >
                <i className="bi bi-clock-history" aria-hidden="true" />
                <span>Ver Historia 360°</span>
              </Link>
            )}

            {canVerBien && (
              <Link
                to={`/inventario/bienes/${strId}`}
                onClick={onClose}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant hover:text-on-surface hover:underline focus-ring"
              >
                <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
                <span>Ficha técnica</span>
              </Link>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {asignacionHidratada && onOpenPdf && (
              <button
                type="button"
                onClick={() =>
                  onOpenPdf({
                    asignacion: asignacionHidratada,
                    remitoId:
                      asignacionHidratada.remitoId ??
                      asignacionHidratada.remito_id ??
                      null,
                    bien: bienEfectivo,
                    tipoOperacion: "ASIGNACION",
                  })
                }
                className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
              >
                <i
                  className="bi bi-file-earmark-pdf text-error"
                  aria-hidden="true"
                />
                <span>PDF</span>
              </button>
            )}

            {puedeDevolver && onReturn && (
              <button
                type="button"
                onClick={() =>
                  onReturn({
                    asignacion: asignacionHidratada,
                    bien: bienEfectivo,
                  })
                }
                className="inline-flex h-9 items-center gap-1.5 rounded border border-warning/40 bg-warning-container px-3.5 text-xs font-semibold text-on-warning-container hover:opacity-90 focus-ring"
              >
                <i className="bi bi-box-arrow-in-left" aria-hidden="true" />
                <span>Retirar / Devolver</span>
              </button>
            )}

            {puedeAsignar && onAssign && (
              <button
                type="button"
                onClick={() => onAssign(bienEfectivo)}
                className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
              >
                <i className="bi bi-arrow-right-circle" aria-hidden="true" />
                <span>Asignar bien</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded border border-outline bg-surface px-3.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
            >
              Cerrar
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {bienQuery.isLoading && !bienEfectivo && (
          <QuickModalBodySkeleton label="Cargando información del bien..." />
        )}

        {errorMsg && <ErrorMessage message={errorMsg} />}

        {bienEfectivo && (
          <>
            <section className="rounded border border-outline-variant bg-surface-container-low p-3.5">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-primary">
                Identificación patrimonial
              </p>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
                <div>
                  <dt className="text-on-surface-variant">N.º Patrimonio</dt>
                  <dd className="font-semibold text-on-surface tabular-nums">
                    {summary.patrimonio || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-on-surface-variant">MT Equipo</dt>
                  <dd className="font-semibold text-on-surface tabular-nums">
                    {summary.mt || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-on-surface-variant">N.º Serie</dt>
                  <dd className="font-semibold text-on-surface tabular-nums">
                    {summary.serie || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-on-surface-variant">Marca / Modelo</dt>
                  <dd className="font-medium text-on-surface">
                    {marcaQuery.isLoading || modeloQuery.isLoading ? (
                      <InlineTextSkeleton widthClass="w-28" />
                    ) : (
                      summary.marcaModelo || "—"
                    )}
                  </dd>
                </div>
                <div className="col-span-2 sm:col-span-2">
                  <dt className="text-on-surface-variant">Categoría</dt>
                  <dd className="font-medium text-on-surface">
                    {categoriaQuery.isLoading ? (
                      <InlineTextSkeleton widthClass="w-32" />
                    ) : (
                      summary.categoria || "—"
                    )}
                  </dd>
                </div>
              </dl>
            </section>

            <div className="grid gap-3 sm:grid-cols-2">
              <section className="rounded border border-outline bg-surface p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                  <i
                    className="bi bi-geo-alt text-primary"
                    aria-hidden="true"
                  />
                  <span>Ubicación física actual</span>
                </div>

                {ubicacionQuery.isLoading && !ubicacionInfo.title ? (
                  <div
                    role="status"
                    aria-label="Resolviendo ubicación..."
                    className="mt-2 space-y-1.5"
                  >
                    <InlineTextSkeleton
                      widthClass="w-40"
                      className="block h-4"
                    />
                    <InlineTextSkeleton
                      widthClass="w-52"
                      className="block h-3 bg-surface-container-high"
                    />
                  </div>
                ) : (
                  <>
                    <p className="mt-1.5 text-sm font-semibold text-on-surface">
                      {ubicacionInfo.title || "Sin ubicación física registrada"}
                    </p>
                    <p className="mt-0.5 text-xs text-on-surface-variant">
                      {ubicacionInfo.subtitle ||
                        "Espacio físico donde se encuentra radicado el activo."}
                    </p>
                  </>
                )}

                {Boolean(custodiaEmpIdStr) && adscripcionInfo?.label && (
                  <div className="mt-2.5 rounded border border-primary/25 bg-primary-container/50 px-2.5 py-1.5 text-[11px] text-on-surface">
                    <span className="font-semibold text-primary">
                      Oficina del custodio (adscripción):{" "}
                    </span>
                    <span className="font-medium">
                      {adscripcionInfo.label}
                      {adscripcionInfo.edificioNombre
                        ? ` · ${adscripcionInfo.edificioNombre}`
                        : ""}
                    </span>
                  </div>
                )}
              </section>

              <section className="rounded border border-outline bg-surface p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                  <i
                    className="bi bi-shield-check text-primary"
                    aria-hidden="true"
                  />
                  <span>Custodia / Asignación vigente</span>
                </div>

                {asignacionesQuery.isLoading ||
                (Boolean(custodiaEmpIdStr) &&
                  empleadoCustodiaQuery.isLoading &&
                  !asignacionVigente?.empleado) ||
                (Boolean(custodiaOfiIdStr) &&
                  oficinaCustodiaQuery.isLoading &&
                  !asignacionVigente?.oficina) ||
                (Boolean(custodiaDirIdStr) &&
                  direccionCustodiaQuery.isLoading &&
                  !asignacionVigente?.direccion) ? (
                  <div
                    role="status"
                    aria-label="Verificando custodia..."
                    className="mt-2 space-y-1.5"
                  >
                    <InlineTextSkeleton
                      widthClass="w-44"
                      className="block h-4"
                    />
                    <InlineTextSkeleton
                      widthClass="w-36"
                      className="block h-3 bg-surface-container-high"
                    />
                    <InlineTextSkeleton
                      widthClass="w-28"
                      className="block h-3 bg-surface-container-high"
                    />
                  </div>
                ) : custodiaInfo ? (
                  <div className="mt-2 space-y-2.5">
                    <div className="space-y-0.5">
                      <p className="flex items-center gap-1.5 text-sm font-semibold text-on-surface">
                        <i
                          className={`bi ${custodiaInfo.icon} text-primary`}
                          aria-hidden="true"
                        />
                        <span>{custodiaInfo.title}</span>
                      </p>
                      <p className="text-xs text-on-surface-variant">
                        {custodiaInfo.tipoLabel}
                        {custodiaInfo.subtitle
                          ? ` · ${custodiaInfo.subtitle}`
                          : ""}
                      </p>
                    </div>

                    {custodiaInfo.tipo === "EMPLEADO" &&
                      adscripcionInfo?.label && (
                        <div className="rounded border border-outline-variant bg-surface-container-low px-2.5 py-1.5 text-xs text-on-surface-variant">
                          <i
                            className="bi bi-building mr-1.5 text-primary"
                            aria-hidden="true"
                          />
                          <span>
                            Trabaja en:{" "}
                            <strong className="font-medium text-on-surface">
                              {adscripcionInfo.label}
                            </strong>
                          </span>
                        </div>
                      )}

                    <p className="border-t border-outline-variant pt-2 text-[11px] text-on-surface-variant tabular-nums">
                      <i
                        className="bi bi-calendar-event mr-1 text-primary"
                        aria-hidden="true"
                      />
                      Vigente desde: {custodiaInfo.fechaDesde}
                    </p>
                  </div>
                ) : (
                  <div className="mt-1.5">
                    <p className="text-sm font-medium text-on-surface">
                      Sin asignación vigente
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {summary.estado === "DISPONIBLE"
                        ? "Disponible para entregar a un empleado, oficina o dirección."
                        : `Estado actual del bien: ${summary.estadoLabel}.`}
                    </p>
                  </div>
                )}
              </section>
            </div>

            {reparacionAbierta && (
              <section className="rounded border border-warning/40 bg-warning-container p-3 text-xs text-on-warning-container">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">
                    <i className="bi bi-tools mr-1.5" aria-hidden="true" />
                    Orden de reparación abierta (
                    {reparacionAbierta.estado || "EN CURSO"})
                  </p>
                  <span className="tabular-nums">
                    Ingreso:{" "}
                    {formatDateValue(
                      reparacionAbierta.fechaIngreso ??
                        reparacionAbierta.createdAt,
                    )}
                  </span>
                </div>
                {(reparacionAbierta.motivo ||
                  reparacionAbierta.descripcionFalla ||
                  reparacionAbierta.diagnostico) && (
                  <p className="mt-1">
                    {reparacionAbierta.motivo ||
                      reparacionAbierta.descripcionFalla ||
                      reparacionAbierta.diagnostico}
                  </p>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </ModalBase>
  );
}

export default function BienQuickModal(props) {
  if (!props.open || !props.bienId) return null;
  return <BienQuickModalBody {...props} />;
}
