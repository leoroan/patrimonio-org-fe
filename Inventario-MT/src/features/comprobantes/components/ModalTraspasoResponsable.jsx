// Flujo modal unificado para registrar el traspaso de responsabilidad de una oficina y emitir el Acta de Traspaso A4 PDF.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  CARGOS_RESPONSABILIDAD_OFICINA_OPTIONS,
  CARGO_EMPLEADO,
} from "@/domain";
import { queryKeys } from "@/lib/queryClient";
import {
  extractErrorMessage,
  formatDateValue,
  getEntityId,
} from "@/lib/formatters";
import { asignacionService } from "@/services/inventario/asignacionService";
import { empleadoService } from "@/services/organizacion/empleadoService";
import ErrorMessage from "@/components/ErrorMessage";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import { showSuccess } from "@/utils/alerts";
import ModalBase from "@/features/comprobantes/components/ModalBase";
import ComprobanteResumenPanel from "@/features/comprobantes/components/ComprobanteResumenPanel";
import {
  obtenerResponsablesVigentesOficina,
  registrarTraspasoResponsableOficina,
  resolverComprobanteParaImpresion,
} from "@/features/comprobantes/services/operacionPatrimonialService";

function getTodayLocalIsoDate() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function extractList(raw) {
  const payload = raw?.payload ?? raw;
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.rows)) return payload.rows;
  return [];
}

function formatEmpleadoNombre(emp, fallbackId = null) {
  if (emp && typeof emp === "object") {
    const full = [emp.apellido, emp.nombre].filter(Boolean).join(", ");
    if (full) return full;
    if (emp.nombreCompleto) return emp.nombreCompleto;
  }
  return fallbackId ? `Empleado #${fallbackId}` : "Sin responsable vigente";
}

function formatEmpleadoMeta(emp) {
  if (!emp || typeof emp !== "object") return "";
  return [
    emp.dni ? `DNI ${emp.dni}` : "",
    emp.legajo ? `Leg. ${emp.legajo}` : "",
    emp.cargo || "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function invalidateTraspasoCaches(queryClient) {
  const resources = [
    "oficina",
    "responsabilidadoficina",
    "remito",
    "remitodetalle",
    "movimientobien",
    "edificio",
  ];
  return Promise.allSettled(
    resources.map((res) =>
      queryClient.invalidateQueries({ queryKey: queryKeys.all(res) }),
    ),
  );
}

function ModalTraspasoResponsableBody({
  onClose,
  oficina,
  responsableActual = null,
  bienesOficinaCount = null,
  onSuccess,
  onReturnPersonalBien,
}) {
  const queryClient = useQueryClient();
  const { can } = useAuth();

  const oficinaId = getEntityId(oficina);
  const canVerEmpleados = can(permiso(ACCIONES.VER, RECURSOS.EMPLEADO));
  const canVerAsignaciones = can(permiso(ACCIONES.VER, RECURSOS.ASIGNACION));
  const canVerResponsabilidad = can(
    permiso(ACCIONES.VER, RECURSOS.RESPONSABILIDAD_OFICINA),
  );

  const [busquedaEmpleado, setBusquedaEmpleado] = useState("");
  const [debouncedBusqueda, setDebouncedBusqueda] = useState("");
  const [mostrarPrimeros, setMostrarPrimeros] = useState(false);
  const [selectedEmpleado, setSelectedEmpleado] = useState(null);

  const [cargoResponsabilidad, setCargoResponsabilidad] = useState(
    CARGO_EMPLEADO.ENCARGADO,
  );
  const [fechaTraspaso, setFechaTraspaso] = useState(() =>
    getTodayLocalIsoDate(),
  );
  const [observaciones, setObservaciones] = useState("");
  const [generarRemito, setGenerarRemito] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [comprobanteListo, setComprobanteListo] = useState(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedBusqueda(busquedaEmpleado.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [busquedaEmpleado]);

  // Paso 1: Si no se pasó responsableActual, consultar bajo demanda las responsabilidades vigentes de la oficina.
  const responsablesOficinaQuery = useQuery({
    queryKey: queryKeys.custom(
      "responsabilidadoficina",
      "vigentes-oficina",
      String(oficinaId ?? ""),
    ),
    queryFn: ({ signal }) =>
      obtenerResponsablesVigentesOficina(oficinaId, { signal }),
    enabled: Boolean(oficinaId && !responsableActual && canVerResponsabilidad),
    staleTime: 1000 * 30,
  });

  const effectiveResponsableSaliente = useMemo(() => {
    if (responsableActual) return responsableActual;
    const list = responsablesOficinaQuery.data ?? [];
    return list[0] ?? null;
  }, [responsableActual, responsablesOficinaQuery.data]);

  const salienteEmpId = useMemo(() => {
    const raw =
      effectiveResponsableSaliente?.empleadoId ??
      effectiveResponsableSaliente?.empleado_id ??
      getEntityId(effectiveResponsableSaliente?.empleado) ??
      null;
    return raw !== "" && raw !== null && raw !== undefined ? String(raw) : "";
  }, [effectiveResponsableSaliente]);

  // Paso 2: Búsqueda server-side bajo demanda de empleados activos (sin noPagination).
  const hasBusqueda = debouncedBusqueda.length >= 2;
  const shouldFetchEmpleados = Boolean(
    canVerEmpleados && (hasBusqueda || mostrarPrimeros),
  );

  const empleadosSearchParams = useMemo(
    () => ({
      activo: true,
      page: 1,
      limit: 15,
      ...(hasBusqueda
        ? {
            apellido__contains: debouncedBusqueda,
            nombre__contains: debouncedBusqueda,
            legajo__contains: debouncedBusqueda,
            dni__contains: debouncedBusqueda,
          }
        : {}),
    }),
    [hasBusqueda, debouncedBusqueda],
  );

  const empleadosQuery = useQuery({
    queryKey: queryKeys.list("empleado", empleadosSearchParams, "getAll"),
    queryFn: ({ signal }) =>
      empleadoService.getAll(empleadosSearchParams, { signal }),
    enabled: shouldFetchEmpleados,
  });

  const empleadosResultados = useMemo(
    () => extractList(empleadosQuery.data),
    [empleadosQuery.data],
  );

  // Paso 3: Consulta bajo demanda de asignaciones personales vigentes del responsable saliente.
  const asignacionesSalienteQuery = useQuery({
    queryKey: queryKeys.custom("asignacion", "por-empleado", salienteEmpId),
    queryFn: ({ signal }) =>
      asignacionService.getPorEmpleado(salienteEmpId, { signal }),
    enabled: Boolean(salienteEmpId && canVerAsignaciones),
    staleTime: 1000 * 30,
  });

  const asignacionesPersonalesVigentes = useMemo(() => {
    const items = extractList(asignacionesSalienteQuery.data);
    return items.filter((a) => !a.fechaHasta && a.vigente !== false);
  }, [asignacionesSalienteQuery.data]);

  const selectedEmpleadoId = selectedEmpleado
    ? String(getEntityId(selectedEmpleado))
    : "";

  async function handleSubmit(event) {
    event.preventDefault();
    if (!oficinaId) return;

    if (!selectedEmpleadoId) {
      setFormError(
        "Debe seleccionar el nuevo responsable entrante para continuar.",
      );
      return;
    }

    if (salienteEmpId && selectedEmpleadoId === salienteEmpId) {
      setFormError(
        "El responsable entrante no puede ser la misma persona que ya ejerce la responsabilidad vigente.",
      );
      return;
    }

    setFormError("");
    setSubmitting(true);

    try {
      const resultado = await registrarTraspasoResponsableOficina({
        oficinaId,
        nuevoResponsableEmpleadoId: selectedEmpleadoId,
        cargoResponsabilidad,
        fechaTraspaso,
        observaciones,
        generarRemito,
      });

      await invalidateTraspasoCaches(queryClient);
      onSuccess?.(resultado);

      if (resultado.remito) {
        const resolvedImpresion = await resolverComprobanteParaImpresion({
          remito: resultado.remito,
          remitoDetalles: resultado.remitoDetalles,
          tipoOperacion: "TRASPASO_RESPONSABILIDAD",
          observaciones,
        });

        showSuccess("Traspaso de responsabilidad registrado");
        setComprobanteListo({
          actaData: resolvedImpresion.actaData,
        });
      } else {
        showSuccess("Traspaso de responsabilidad registrado correctamente");
        onClose();
      }
    } catch (err) {
      setFormError(
        extractErrorMessage(err) ||
          "No se pudo registrar el traspaso de responsabilidad de la oficina.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (comprobanteListo) {
    return (
      <ModalBase
        open
        onClose={onClose}
        title="Acta de traspaso de responsabilidad lista para imprimir"
        subtitle="La nueva jefatura quedó vigente y los bienes institucionales de la oficina continúan bajo su órbita por herencia de cargo."
        maxWidthClass="max-w-3xl"
      >
        <ComprobanteResumenPanel
          actaData={comprobanteListo.actaData}
          mensajeExito="El traspaso de responsabilidad de la oficina se registró correctamente."
          primaryPrintLabel="Abrir / Imprimir Acta de Traspaso PDF"
          onClose={onClose}
        />
      </ModalBase>
    );
  }

  return (
    <ModalBase
      open
      busy={submitting}
      onClose={onClose}
      title={`Traspaso de responsabilidad · ${oficina.nombre || `Oficina #${oficinaId}`}`}
      subtitle="Cierra la responsabilidad vigente, designa al nuevo titular entrante y opcionalmente emite el Acta de Traspaso de Cargo A4."
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <ErrorMessage message={formError} />

        {/* Paso 1: Contexto de la oficina y responsable saliente */}
        <div className="space-y-2.5 rounded border border-outline bg-surface-container-low p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 font-semibold uppercase tracking-wide text-primary">
              <i className="bi bi-building" aria-hidden="true" />
              <span>1. Oficina y responsable saliente</span>
            </p>
            {typeof bienesOficinaCount === "number" && (
              <span className="inline-flex items-center gap-1 rounded border border-primary/30 bg-primary-container px-2 py-0.5 text-[11px] font-semibold text-on-primary-container">
                <i className="bi bi-shield-check" aria-hidden="true" />
                <span>
                  {bienesOficinaCount}{" "}
                  {bienesOficinaCount === 1
                    ? "bien bajo custodia de oficina"
                    : "bienes bajo custodia de oficina"}
                </span>
              </span>
            )}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="rounded border border-outline-variant bg-surface p-2.5">
              <p className="text-[11px] font-medium text-on-surface-variant">
                Oficina
              </p>
              <p className="font-semibold text-on-surface">
                {oficina.nombre || `Oficina #${oficinaId}`}
              </p>
              {oficina.direccion?.nombre && (
                <p className="text-[11px] text-on-surface-variant">
                  {oficina.direccion.nombre}
                </p>
              )}
            </div>

            <div className="rounded border border-outline-variant bg-surface p-2.5">
              <p className="text-[11px] font-medium text-on-surface-variant">
                Responsable saliente vigente
              </p>
              {responsablesOficinaQuery.isLoading ? (
                <p className="text-on-surface-variant">
                  Consultando responsable vigente...
                </p>
              ) : effectiveResponsableSaliente ? (
                <>
                  <p className="font-semibold text-on-surface">
                    {formatEmpleadoNombre(
                      effectiveResponsableSaliente.empleado,
                      salienteEmpId,
                    )}
                  </p>
                  <p className="text-[11px] text-on-surface-variant">
                    {[
                      effectiveResponsableSaliente.cargoResponsabilidad ||
                        effectiveResponsableSaliente.cargo ||
                        "Responsable de oficina",
                      formatEmpleadoMeta(effectiveResponsableSaliente.empleado),
                      effectiveResponsableSaliente.fechaDesde
                        ? `Desde ${formatDateValue(effectiveResponsableSaliente.fechaDesde)}`
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </>
              ) : (
                <p className="text-on-surface-variant">
                  Sin responsable vigente registrado (se dará de alta la nueva
                  designación).
                </p>
              )}
            </div>
          </div>

          <p className="text-[11px] text-on-surface-variant">
            <i className="bi bi-info-circle mr-1 text-primary" aria-hidden="true" />
            Las asignaciones patrimoniales a nombre de la oficina permanecen
            intactas y pasan automáticamente a la órbita del nuevo responsable
            entrante por herencia de cargo.
          </p>
        </div>

        {/* Paso 3 (informativo): Alerta de bienes personales vigentes del saliente */}
        {salienteEmpId &&
          canVerAsignaciones &&
          asignacionesPersonalesVigentes.length > 0 && (
            <div className="flex items-start gap-2.5 rounded border border-warning/40 bg-warning-container px-3.5 py-2.5 text-xs text-on-warning-container">
              <i
                className="bi bi-exclamation-triangle-fill mt-0.5 shrink-0 text-sm"
                aria-hidden="true"
              />
              <div className="space-y-1.5">
                <p className="font-semibold">
                  Atención: bienes personales del responsable saliente
                </p>
                <p>
                  El responsable saliente también tiene{" "}
                  <strong>
                    {asignacionesPersonalesVigentes.length}{" "}
                    {asignacionesPersonalesVigentes.length === 1
                      ? "bien asignado"
                      : "bienes asignados"}
                  </strong>{" "}
                  a título personal. Estos NO se transfieren con la oficina;
                  podés gestionarlos aparte desde su ficha o retirarlos ahora.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <Link
                    to={`/facil/historial?tipo=EMPLEADO&id=${salienteEmpId}`}
                    onClick={onClose}
                    className="inline-flex items-center gap-1 rounded border border-warning/50 bg-surface px-2.5 py-1 text-[11px] font-semibold text-on-surface hover:bg-surface-container"
                  >
                    <i className="bi bi-clock-history" aria-hidden="true" />
                    <span>Ver ficha e historial del saliente</span>
                  </Link>
                  {typeof onReturnPersonalBien === "function" && (
                    <button
                      type="button"
                      onClick={() =>
                        onReturnPersonalBien({
                          empleadoId: salienteEmpId,
                          empleado:
                            effectiveResponsableSaliente?.empleado ?? null,
                          asignaciones: asignacionesPersonalesVigentes,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded border border-warning/50 bg-surface px-2.5 py-1 text-[11px] font-semibold text-on-surface hover:bg-surface-container"
                    >
                      <i
                        className="bi bi-arrow-return-left"
                        aria-hidden="true"
                      />
                      <span>Gestionar retiro de bienes personales</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

        {/* Paso 2: Selección bajo demanda del nuevo responsable entrante */}
        <div className="space-y-2.5 rounded border border-outline bg-surface-container-low p-3.5 text-xs">
          <p className="flex items-center gap-1.5 font-semibold uppercase tracking-wide text-primary">
            <i className="bi bi-person-plus" aria-hidden="true" />
            <span>2. Nuevo responsable entrante *</span>
          </p>

          {!canVerEmpleados ? (
            <p className="text-on-surface-variant">
              Tu perfil no tiene permiso para consultar el padrón de empleados.
            </p>
          ) : (
            <div className="space-y-2.5">
              {selectedEmpleado && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-primary/40 bg-primary-container px-3 py-2 text-on-primary-container">
                  <div>
                    <p className="font-semibold">
                      Seleccionado: {formatEmpleadoNombre(selectedEmpleado)}
                    </p>
                    {formatEmpleadoMeta(selectedEmpleado) && (
                      <p className="text-[11px] opacity-90">
                        {formatEmpleadoMeta(selectedEmpleado)}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedEmpleado(null)}
                    className="rounded border border-primary/40 bg-surface px-2 py-1 text-[11px] font-medium text-on-surface hover:bg-surface-container"
                  >
                    Cambiar
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={busquedaEmpleado}
                  onChange={(e) => setBusquedaEmpleado(e.target.value)}
                  placeholder="Buscar por apellido, nombre, legajo o DNI (mín. 2 caracteres)..."
                  aria-label="Buscar nuevo responsable entrante"
                  className="h-9 min-w-[220px] flex-1 rounded border border-outline bg-surface px-2.5 text-xs text-on-surface focus-ring"
                />
                <button
                  type="button"
                  onClick={() => setMostrarPrimeros((prev) => !prev)}
                  className={`h-9 rounded border px-3 text-xs font-medium focus-ring ${
                    mostrarPrimeros
                      ? "border-primary bg-primary-container text-primary"
                      : "border-outline bg-surface text-on-surface hover:bg-surface-container"
                  }`}
                >
                  {mostrarPrimeros ? "Ocultar listado" : "Ver primeros 15"}
                </button>
              </div>

              {!shouldFetchEmpleados ? (
                <p className="text-[11px] text-on-surface-variant">
                  Ingresá al menos 2 caracteres para buscar empleados activos o
                  usá &quot;Ver primeros 15&quot;.
                </p>
              ) : empleadosQuery.isLoading ? (
                <p className="text-on-surface-variant">
                  Buscando empleados activos...
                </p>
              ) : empleadosQuery.error ? (
                <ErrorMessage
                  message={extractErrorMessage(empleadosQuery.error)}
                />
              ) : empleadosResultados.length === 0 ? (
                <p className="rounded border border-outline-variant bg-surface px-3 py-2 text-on-surface-variant">
                  No se encontraron empleados activos para esa búsqueda.
                </p>
              ) : (
                <ul className="max-h-44 space-y-1 overflow-y-auto pr-0.5">
                  {empleadosResultados.map((emp) => {
                    const empId = String(getEntityId(emp));
                    const esSaliente =
                      Boolean(salienteEmpId) && empId === salienteEmpId;
                    const isSelected = empId === selectedEmpleadoId;

                    return (
                      <li key={empId}>
                        <button
                          type="button"
                          disabled={esSaliente}
                          onClick={() => setSelectedEmpleado(emp)}
                          className={`flex w-full items-center justify-between gap-2 rounded border px-2.5 py-2 text-left transition-colors ${
                            esSaliente
                              ? "cursor-not-allowed border-outline-variant bg-surface-container text-on-surface-variant opacity-65"
                              : isSelected
                                ? "border-primary bg-primary-container text-on-primary-container"
                                : "border-outline-variant bg-surface text-on-surface hover:border-outline hover:bg-surface-container"
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate font-semibold">
                              {formatEmpleadoNombre(emp, empId)}
                            </p>
                            {formatEmpleadoMeta(emp) && (
                              <p className="truncate text-[11px] opacity-80">
                                {formatEmpleadoMeta(emp)}
                              </p>
                            )}
                          </div>
                          {esSaliente ? (
                            <span className="shrink-0 rounded border border-outline bg-surface px-1.5 py-0.5 text-[10px] font-medium">
                              Responsable actual
                            </span>
                          ) : isSelected ? (
                            <span className="shrink-0 rounded border border-primary/40 bg-surface px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                              Seleccionado
                            </span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Datos del traspaso */}
        <div className="grid gap-3 text-xs sm:grid-cols-2">
          <label className="space-y-1">
            <span className="font-medium text-on-surface-variant">
              Cargo de responsabilidad
            </span>
            <select
              value={cargoResponsabilidad}
              onChange={(e) => setCargoResponsabilidad(e.target.value)}
              className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface focus-ring"
            >
              {CARGOS_RESPONSABILIDAD_OFICINA_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="font-medium text-on-surface-variant">
              Fecha de traspaso
            </span>
            <input
              type="date"
              value={fechaTraspaso}
              onChange={(e) => setFechaTraspaso(e.target.value)}
              className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface focus-ring"
            />
          </label>

          <label className="space-y-1 sm:col-span-2">
            <span className="font-medium text-on-surface-variant">
              Observaciones del traspaso (opcional)
            </span>
            <textarea
              rows={2}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Ej.: Traspaso por cambio de jefatura según disposición interna..."
              className="w-full rounded border border-outline bg-surface px-2.5 py-1.5 text-xs text-on-surface focus-ring"
            />
          </label>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-on-surface sm:col-span-2">
            <input
              type="checkbox"
              checked={generarRemito}
              onChange={(e) => setGenerarRemito(e.target.checked)}
              className="h-4 w-4 rounded border-outline accent-primary"
            />
            <span>
              Emitir y confirmar Acta / Remito de Traspaso de Cargo
            </span>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-outline-variant pt-3">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="h-9 rounded border border-outline bg-surface px-3.5 text-xs font-medium text-on-surface hover:bg-surface-container disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting || !selectedEmpleadoId}
            className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50"
          >
            {submitting ? (
              <ButtonSpinner />
            ) : (
              <i className="bi bi-person-lines-fill" aria-hidden="true" />
            )}
            <span>
              {submitting
                ? "Registrando traspaso..."
                : "Confirmar traspaso de responsabilidad"}
            </span>
          </button>
        </div>
      </form>
    </ModalBase>
  );
}

export default function ModalTraspasoResponsable(props) {
  if (!props.open || !props.oficina) return null;
  return <ModalTraspasoResponsableBody {...props} />;
}
