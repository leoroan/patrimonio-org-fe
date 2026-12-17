// Flujo modal unificado para registrar el traspaso atómico de Director/a de una Dirección y emitir el Acta de Traspaso A4 PDF.
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { queryKeys } from "@/lib/queryClient";
import {
  extractErrorMessage,
  formatDateValue,
  getEntityId,
} from "@/lib/formatters";
import { direccionService } from "@/services/organizacion/direccionService";
import { empleadoService } from "@/services/organizacion/empleadoService";
import ErrorMessage from "@/components/ErrorMessage";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import { showSuccess } from "@/utils/alerts";
import ModalBase from "@/features/comprobantes/components/ModalBase";
import ComprobanteResumenPanel from "@/features/comprobantes/components/ComprobanteResumenPanel";
import {
  registrarTraspasoDirectorDireccion,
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

function extractResumenPayload(raw) {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw.payload ?? raw.data ?? raw;
  return candidate && typeof candidate === "object" ? candidate : null;
}

function formatEmpleadoNombre(emp, fallbackId = null) {
  if (emp && typeof emp === "object") {
    const full = [emp.apellido, emp.nombre].filter(Boolean).join(", ");
    if (full) return full;
    if (emp.nombreCompleto) return emp.nombreCompleto;
  }
  return fallbackId ? `Empleado #${fallbackId}` : "Sin Director/a vigente";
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

function ModalTraspasoDirectorBody({ onClose, direccion, onSuccess }) {
  const { can } = useAuth();
  const direccionId = getEntityId(direccion);
  const canVerEmpleados = can(permiso(ACCIONES.VER, RECURSOS.EMPLEADO));

  const [busquedaEmpleado, setBusquedaEmpleado] = useState("");
  const [debouncedBusqueda, setDebouncedBusqueda] = useState("");
  const [mostrarPrimeros, setMostrarPrimeros] = useState(false);
  const [selectedEmpleado, setSelectedEmpleado] = useState(null);

  const [fechaTraspaso, setFechaTraspaso] = useState(() =>
    getTodayLocalIsoDate(),
  );
  const [observaciones, setObservaciones] = useState("");
  const [generarRemito, setGenerarRemito] = useState(true);
  const [degradarSalienteAEmpleado, setDegradarSalienteAEmpleado] =
    useState(false);
  const [mantenerSalienteEnDireccion, setMantenerSalienteEnDireccion] =
    useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [comprobanteListo, setComprobanteListo] = useState(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedBusqueda(busquedaEmpleado.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [busquedaEmpleado]);

  // Paso 1: Consultar el resumen de herencia de la Dirección
  const resumenQuery = useQuery({
    queryKey: queryKeys.custom(
      "direccion",
      "traspaso-director-resumen",
      String(direccionId ?? ""),
    ),
    queryFn: ({ signal }) =>
      direccionService.getResumenTraspasoDirector(direccionId, { signal }),
    enabled: Boolean(direccionId),
    staleTime: 1000 * 15,
  });

  const resumen = useMemo(
    () => extractResumenPayload(resumenQuery.data),
    [resumenQuery.data],
  );

  const direccionInfo = resumen?.direccion ?? direccion;
  const directorActual =
    resumen?.directorActual ?? direccion?.directorVigente ?? null;
  const directorActualEmp = directorActual?.empleado ?? null;
  const salienteEmpId = useMemo(() => {
    const raw = getEntityId(directorActualEmp);
    return raw !== "" && raw !== null && raw !== undefined ? String(raw) : "";
  }, [directorActualEmp]);

  const oficinasAbarcadas = useMemo(
    () =>
      Array.isArray(resumen?.oficinasAbarcadas)
        ? resumen.oficinasAbarcadas
        : [],
    [resumen],
  );

  const empleadosDireccion = useMemo(
    () =>
      Array.isArray(resumen?.empleadosDireccion)
        ? resumen.empleadosDireccion
        : [],
    [resumen],
  );

  const bienesDirectosCount = Number(resumen?.bienesDirectosCount ?? 0);
  const bienesOficinasCount = Number(resumen?.bienesOficinasCount ?? 0);
  const bienesCustodiaDireccionCount = Number(
    resumen?.bienesCustodiaDireccionCount ?? 0,
  );

  // Paso 2: Búsqueda server-side bajo demanda de empleados activos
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

  const selectedEmpleadoId = selectedEmpleado
    ? String(getEntityId(selectedEmpleado))
    : "";

  async function handleSubmit(event) {
    event.preventDefault();
    if (!direccionId) return;

    if (!selectedEmpleadoId) {
      setFormError(
        "Debe seleccionar el nuevo Director/a entrante para continuar.",
      );
      return;
    }

    if (salienteEmpId && selectedEmpleadoId === salienteEmpId) {
      setFormError(
        "El Director/a entrante no puede ser la misma persona que actualmente ejerce la titularidad.",
      );
      return;
    }

    setFormError("");
    setSubmitting(true);

    try {
      const resultado = await registrarTraspasoDirectorDireccion({
        direccionId,
        nuevoDirectorEmpleadoId: selectedEmpleadoId,
        fechaTraspaso,
        observaciones,
        generarRemito,
        degradarSalienteAEmpleado: Boolean(
          salienteEmpId && degradarSalienteAEmpleado,
        ),
        mantenerSalienteEnDireccion: Boolean(
          salienteEmpId &&
          degradarSalienteAEmpleado &&
          mantenerSalienteEnDireccion,
        ),
      });

      onSuccess?.(resultado);

      if (resultado.remito) {
        const resolvedImpresion = await resolverComprobanteParaImpresion({
          remito: resultado.remito,
          remitoDetalles: resultado.remitoDetalles,
          tipoOperacion: "TRASPASO_RESPONSABILIDAD",
          observaciones,
        });

        showSuccess("Traspaso de dirección registrado");
        setComprobanteListo({
          actaData: resolvedImpresion.actaData,
        });
      } else {
        showSuccess("Traspaso de dirección registrado correctamente");
        onClose();
      }
    } catch (err) {
      setFormError(
        extractErrorMessage(err) ||
          "No se pudo registrar el traspaso de Director/a de la Dirección.",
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
        title="Acta de traspaso de Dirección lista para imprimir"
        subtitle="El nuevo Director/a quedó vigente y las oficinas sin encargado propio junto con los bienes institucionales de la Dirección quedaron bajo su órbita."
        maxWidthClass="max-w-3xl"
      >
        <ComprobanteResumenPanel
          actaData={comprobanteListo.actaData}
          mensajeExito="El traspaso de titularidad de la Dirección se registró correctamente."
          primaryPrintLabel="Abrir / Imprimir Acta de Traspaso PDF"
          onClose={onClose}
        />
      </ModalBase>
    );
  }

  const esSubdireccion = Boolean(direccionInfo?.direccionPadreId);

  return (
    <ModalBase
      open
      busy={submitting}
      onClose={onClose}
      title={`Traspaso de ${esSubdireccion ? "Subdirección" : "Dirección"} · ${direccionInfo?.nombre || `Dirección #${direccionId}`}`}
      subtitle="Reemplaza al Director/a vigente de forma atómica, transfiere la responsabilidad heredada de oficinas y personal directo, y opcionalmente emite el Acta / Remito de Traspaso."
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <ErrorMessage
          message={formError || extractErrorMessage(resumenQuery.error)}
        />

        {/* Paso 1: Dirección actual y Director saliente */}
        <div className="space-y-2.5 rounded border border-outline bg-surface-container-low p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 font-semibold uppercase tracking-wide text-primary">
              <i className="bi bi-diagram-3" aria-hidden="true" />
              <span>
                1. {esSubdireccion ? "Subdirección" : "Dirección"} y Director/a
                saliente
              </span>
            </p>
            {!resumenQuery.isLoading && resumen && (
              <span className="inline-flex items-center gap-1 rounded border border-primary/30 bg-primary-container px-2 py-0.5 text-[11px] font-semibold text-on-primary-container">
                <i className="bi bi-shield-check" aria-hidden="true" />
                <span>
                  {bienesCustodiaDireccionCount}{" "}
                  {bienesCustodiaDireccionCount === 1
                    ? "bien en custodia"
                    : "bienes en custodia"}
                </span>
              </span>
            )}
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="rounded border border-outline-variant bg-surface p-2.5">
              <p className="text-[11px] font-medium text-on-surface-variant">
                {esSubdireccion ? "Subdirección" : "Dirección"}
              </p>
              <p className="font-semibold text-on-surface">
                {direccionInfo?.nombre || `Dirección #${direccionId}`}
              </p>
              {direccionInfo?.sigla && (
                <p className="text-[11px] text-on-surface-variant">
                  Sigla: {direccionInfo.sigla}
                </p>
              )}
            </div>

            <div className="rounded border border-outline-variant bg-surface p-2.5">
              <p className="text-[11px] font-medium text-on-surface-variant">
                Director/a saliente vigente
              </p>
              {resumenQuery.isLoading ? (
                <p className="text-on-surface-variant">
                  Consultando titular vigente...
                </p>
              ) : directorActualEmp ? (
                <>
                  <p className="font-semibold text-on-surface">
                    {formatEmpleadoNombre(directorActualEmp, salienteEmpId)}
                  </p>
                  <p className="text-[11px] text-on-surface-variant">
                    {[
                      formatEmpleadoMeta(directorActualEmp),
                      directorActual?.fechaDesde
                        ? `Desde ${formatDateValue(directorActual.fechaDesde)}`
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </>
              ) : (
                <p className="text-on-surface-variant">
                  Sin Director/a vigente registrado (se designará el nuevo
                  titular).
                </p>
              )}
            </div>
          </div>

          {/* Resumen de lo que hereda el nuevo Director */}
          {!resumenQuery.isLoading && resumen && (
            <div className="space-y-2.5 border-t border-outline-variant pt-2.5">
              <p className="text-[11px] font-semibold text-on-surface">
                Resumen de herencia del nuevo Director/a
              </p>

              <div className="grid gap-2 sm:grid-cols-3">
                <div className="rounded border border-outline-variant bg-surface p-2">
                  <p className="text-[10px] text-on-surface-variant">
                    Bienes en custodia total
                  </p>
                  <p className="text-sm font-bold tabular-nums text-on-surface">
                    {bienesCustodiaDireccionCount}
                  </p>
                  <p className="text-[10px] text-on-surface-variant">
                    {bienesDirectosCount} directos · {bienesOficinasCount} en
                    oficinas
                  </p>
                </div>

                <div className="rounded border border-outline-variant bg-surface p-2">
                  <p className="text-[10px] text-on-surface-variant">
                    Oficinas directas
                  </p>
                  <p className="text-sm font-bold tabular-nums text-on-surface">
                    {oficinasAbarcadas.length}
                  </p>
                  <p className="text-[10px] text-on-surface-variant">
                    {
                      oficinasAbarcadas.filter(
                        (o) => o.responsableEfectivo?.origen !== "OFICINA",
                      ).length
                    }{" "}
                    bajo responsabilidad directa
                  </p>
                </div>

                <div className="rounded border border-outline-variant bg-surface p-2">
                  <p className="text-[10px] text-on-surface-variant">
                    Personal adscripto
                  </p>
                  <p className="text-sm font-bold tabular-nums text-on-surface">
                    {empleadosDireccion.length}
                  </p>
                  <p className="text-[10px] text-on-surface-variant">
                    Adscripciones vigentes en el área
                  </p>
                </div>
              </div>

              {oficinasAbarcadas.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-on-surface-variant">
                    Oficinas directas abarcadas ({oficinasAbarcadas.length})
                  </p>
                  <ul className="max-h-32 space-y-1 overflow-y-auto pr-0.5">
                    {oficinasAbarcadas.map((ofi) => {
                      const resp = ofi.responsableEfectivo;
                      const tieneEncargadoPropio = resp?.origen === "OFICINA";
                      const ubicMeta = [
                        ofi.edificioNombre || "",
                        ofi.piso ? `Piso ${ofi.piso}` : "",
                        ofi.numero ? `N.º ${ofi.numero}` : "",
                      ]
                        .filter(Boolean)
                        .join(" · ");

                      return (
                        <li
                          key={ofi.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded border border-outline-variant bg-surface px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-medium text-on-surface">
                              {ofi.nombre || `Oficina #${ofi.id}`}
                            </p>
                            {ubicMeta && (
                              <p className="truncate text-[10px] text-on-surface-variant">
                                {ubicMeta}
                              </p>
                            )}
                          </div>
                          {tieneEncargadoPropio ? (
                            <span className="shrink-0 rounded border border-success/30 bg-success-container px-1.5 py-0.5 text-[10px] font-medium text-on-success-container">
                              Encargado/a propio:{" "}
                              {formatEmpleadoNombre(resp.empleado)}
                            </span>
                          ) : (
                            <span className="shrink-0 rounded border border-primary/30 bg-primary-container px-1.5 py-0.5 text-[10px] font-medium text-on-primary-container">
                              Bajo responsabilidad directa del Director
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              {empleadosDireccion.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[11px] font-medium text-on-surface-variant">
                    Empleados de la Dirección ({empleadosDireccion.length})
                  </p>
                  <ul className="max-h-28 space-y-1 overflow-y-auto pr-0.5">
                    {empleadosDireccion.map((item) => {
                      const emp = item.empleado;
                      return (
                        <li
                          key={item.adscripcionId ?? item.empleadoId}
                          className="flex flex-wrap items-center justify-between gap-2 rounded border border-outline-variant bg-surface px-2.5 py-1 text-[11px]"
                        >
                          <span className="font-medium text-on-surface">
                            {formatEmpleadoNombre(emp, item.empleadoId)}
                          </span>
                          <span className="text-[10px] text-on-surface-variant">
                            {[
                              emp?.cargo || "",
                              item.oficinaNombre || "Área directa",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}

          <p className="text-[11px] text-on-surface-variant">
            <i
              className="bi bi-info-circle mr-1 text-primary"
              aria-hidden="true"
            />
            El traspaso alcanza únicamente a esta{" "}
            {esSubdireccion ? "Subdirección" : "Dirección"} y sus oficinas
            directas; las subdirecciones hijas mantienen su propia titularidad.
          </p>
        </div>

        {/* Paso 2: Selección del nuevo Director/a entrante */}
        <div className="space-y-2.5 rounded border border-outline bg-surface-container-low p-3.5 text-xs">
          <p className="flex items-center gap-1.5 font-semibold uppercase tracking-wide text-primary">
            <i className="bi bi-person-plus" aria-hidden="true" />
            <span>2. Nuevo Director/a entrante *</span>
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
                  aria-label="Buscar nuevo Director entrante"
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
                              Director/a actual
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

        {/* Paso 3: Datos y opciones del traspaso */}
        <div className="grid gap-3 text-xs sm:grid-cols-2">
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
              placeholder="Ej.: Traspaso de Dirección por resolución o cambio de gestión..."
              className="w-full rounded border border-outline bg-surface px-2.5 py-1.5 text-xs text-on-surface focus-ring"
            />
          </label>

          <div className="space-y-2 sm:col-span-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-on-surface">
              <input
                type="checkbox"
                checked={generarRemito}
                onChange={(e) => setGenerarRemito(e.target.checked)}
                className="h-4 w-4 rounded border-outline accent-primary"
              />
              <span>Emitir Acta / Remito de Traspaso de Dirección</span>
            </label>

            {Boolean(salienteEmpId) && (
              <div className="space-y-2 rounded border border-outline-variant bg-surface-container-low p-2.5">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-on-surface">
                  <input
                    type="checkbox"
                    checked={degradarSalienteAEmpleado}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setDegradarSalienteAEmpleado(checked);
                      if (!checked) setMantenerSalienteEnDireccion(false);
                    }}
                    className="h-4 w-4 rounded border-outline accent-primary"
                  />
                  <span>Cambiar cargo del director saliente a Empleado/a</span>
                </label>

                {degradarSalienteAEmpleado && (
                  <label className="ml-6 flex cursor-pointer items-center gap-2 text-xs text-on-surface">
                    <input
                      type="checkbox"
                      checked={mantenerSalienteEnDireccion}
                      onChange={(e) =>
                        setMantenerSalienteEnDireccion(e.target.checked)
                      }
                      className="h-4 w-4 rounded border-outline accent-primary"
                    />
                    <span>
                      Mantener al saliente adscripto a esta Dirección como
                      Empleado/a
                    </span>
                  </label>
                )}
              </div>
            )}
          </div>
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
              <i className="bi bi-arrow-left-right" aria-hidden="true" />
            )}
            <span>
              {submitting
                ? "Registrando traspaso..."
                : "Confirmar traspaso de Dirección"}
            </span>
          </button>
        </div>
      </form>
    </ModalBase>
  );
}

export default function ModalTraspasoDirector(props) {
  if (!props.open || !props.direccion) return null;
  return <ModalTraspasoDirectorBody {...props} />;
}
