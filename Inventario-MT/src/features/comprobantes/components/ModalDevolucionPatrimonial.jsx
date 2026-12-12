// Flujo modal unificado para registrar la devolución o retiro de un bien patrimonial y emitir su acta PDF.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEmpleado } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { queryKeys } from "@/lib/queryClient";
import {
  extractErrorMessage,
  formatBienOption,
  formatDateValue,
  getEntityId,
} from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import SearchableSelect from "@/components/base/SearchableSelect";
import { showSuccess } from "@/utils/alerts";
import ModalBase from "@/features/comprobantes/components/ModalBase";
import ComprobanteResumenPanel from "@/features/comprobantes/components/ComprobanteResumenPanel";
import UbicacionFisicaPicker from "@/features/comprobantes/components/UbicacionFisicaPicker";
import {
  obtenerResponsablesVigentesOficina,
  registrarDevolucionPatrimonial,
  resolverComprobanteParaImpresion,
} from "@/features/comprobantes/services/operacionPatrimonialService";

function getTodayLocalIsoDate() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function getAuthenticatedEmpleadoId(user) {
  const id =
    user?.empleadoId ?? user?.empleado_id ?? getEntityId(user?.empleado);
  return id !== "" && id !== null && id !== undefined ? String(id) : "";
}

function formatAuthenticatedOperatorLabel(user, empleadoMap, empleadoId) {
  const emp =
    user?.empleado ||
    (empleadoId ? empleadoMap?.get(String(empleadoId)) : null);
  const nombreEmpleado = emp
    ? [emp.apellido, emp.nombre].filter(Boolean).join(", ")
    : "";
  if (nombreEmpleado) {
    const legajo = emp?.legajo ? ` · Leg. ${emp.legajo}` : "";
    return `${nombreEmpleado}${legajo}`;
  }
  const fallbackName = user?.nombre || user?.username || "Usuario actual";
  return empleadoId
    ? `${fallbackName} (Empleado #${empleadoId})`
    : `${fallbackName} (sin legajo de empleado vinculado)`;
}

function invalidateDevolucionCaches(queryClient) {
  const resources = [
    "bien",
    "asignacion",
    "movimientobien",
    "remito",
    "remitodetalle",
    "empleado",
    "oficina",
    "edificio",
  ];
  return Promise.allSettled(
    resources.map((res) =>
      queryClient.invalidateQueries({ queryKey: queryKeys.all(res) }),
    ),
  );
}

function ModalDevolucionPatrimonialBody({
  onClose,
  asignacion,
  bien = null,
  onSuccess,
}) {
  const queryClient = useQueryClient();
  const { user, can } = useAuth();

  const bienEfectivo = bien || asignacion?.bien || null;
  const asigEmpleadoId =
    asignacion?.empleadoId ?? getEntityId(asignacion?.empleado);
  const asigOficinaId =
    asignacion?.oficinaId ?? getEntityId(asignacion?.oficina);

  const [manualEmisorId, setManualEmisorId] = useState(() =>
    asigEmpleadoId ? String(asigEmpleadoId) : "",
  );
  const empleadoReceptorId = getAuthenticatedEmpleadoId(user);
  const [ubicacionNuevaId, setUbicacionNuevaId] = useState("");
  const [ubicacionNuevaObj, setUbicacionNuevaObj] = useState(null);
  const [fechaHasta, setFechaHasta] = useState(() => getTodayLocalIsoDate());
  const [observaciones, setObservaciones] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [comprobanteListo, setComprobanteListo] = useState(null);

  const puedeVerEmpleados = can(permiso(ACCIONES.VER, RECURSOS.EMPLEADO));

  const puedeEmitirRemito =
    can(permiso(ACCIONES.CREAR, RECURSOS.REMITO)) &&
    can(permiso(ACCIONES.CREAR, RECURSOS.REMITO_DETALLE)) &&
    can(permiso(ACCIONES.EDITAR, RECURSOS.REMITO));

  const empleados = useEmpleado({
    autoFetch: puedeVerEmpleados,
    initialParams: { activo: true, noPagination: true },
  });

  const responsablesOficinaQuery = useQuery({
    queryKey: queryKeys.custom(
      "responsabilidadoficina",
      "vigentes-oficina",
      String(asigOficinaId ?? ""),
    ),
    queryFn: ({ signal }) =>
      obtenerResponsablesVigentesOficina(asigOficinaId, { signal }),
    enabled: Boolean(asigOficinaId),
    staleTime: 1000 * 30,
  });

  const responsablesVigentes = useMemo(
    () => responsablesOficinaQuery.data ?? [],
    [responsablesOficinaQuery.data],
  );

  const defaultOficinaEmisorId = useMemo(() => {
    if (!asigOficinaId || responsablesVigentes.length === 0) return "";
    const principal = responsablesVigentes[0];
    const empId = principal?.empleadoId ?? getEntityId(principal?.empleado);
    return empId ? String(empId) : "";
  }, [asigOficinaId, responsablesVigentes]);

  const effectiveEmisorId = manualEmisorId || defaultOficinaEmisorId;

  const empleadoMap = useMemo(() => {
    const map = new Map();
    if (asignacion?.empleado) {
      map.set(String(getEntityId(asignacion.empleado)), asignacion.empleado);
    }
    for (const emp of empleados.data) {
      map.set(String(getEntityId(emp)), emp);
    }
    return map;
  }, [asignacion, empleados.data]);

  const ubicacionMap = useMemo(() => {
    const map = new Map();
    if (ubicacionNuevaObj && ubicacionNuevaId) {
      map.set(String(ubicacionNuevaId), ubicacionNuevaObj);
    }
    return map;
  }, [ubicacionNuevaObj, ubicacionNuevaId]);

  const empleadosOptions = useMemo(
    () =>
      empleados.data.map((emp) => {
        const eId = getEntityId(emp);
        return {
          value: String(eId),
          label:
            [emp.apellido, emp.nombre].filter(Boolean).join(", ") ||
            `Empleado #${eId}`,
          sublabel: [
            emp.dni ? `DNI ${emp.dni}` : "",
            emp.legajo ? `Leg. ${emp.legajo}` : "",
            emp.cargo || "",
          ]
            .filter(Boolean)
            .join(" · "),
        };
      }),
    [empleados.data],
  );

  const custodioActualLabel = useMemo(() => {
    if (!asignacion) return "—";
    if (asigEmpleadoId || asignacion.empleado) {
      const emp =
        asignacion.empleado || empleadoMap.get(String(asigEmpleadoId ?? ""));
      const nombre = emp
        ? [emp.apellido, emp.nombre].filter(Boolean).join(", ")
        : `Empleado #${asigEmpleadoId}`;
      return `Empleado: ${nombre}`;
    }
    if (asigOficinaId || asignacion.oficina) {
      return `Oficina: ${asignacion.oficina?.nombre || `#${asigOficinaId}`}`;
    }
    if (asignacion.direccionId || asignacion.direccion) {
      return `Dirección: ${asignacion.direccion?.nombre || `#${asignacion.direccionId}`}`;
    }
    return "Asignación vigente";
  }, [asignacion, asigEmpleadoId, asigOficinaId, empleadoMap]);

  const bienInfo = bienEfectivo
    ? formatBienOption(bienEfectivo)
    : {
        label: asignacion?.bienId
          ? `Bien patrimonial #${asignacion.bienId}`
          : "Bien patrimonial",
        sublabel: "",
      };

  async function handleSubmit(event) {
    event.preventDefault();
    if (!asignacion) return;
    setFormError("");
    setSubmitting(true);

    try {
      const resultado = await registrarDevolucionPatrimonial({
        asignacion,
        bien: bienEfectivo,
        fechaHasta,
        ubicacionNuevaId: ubicacionNuevaId || null,
        observaciones,
        empleadoEmisorId: effectiveEmisorId || null,
        responsableOficinaEmpleadoId: asigOficinaId
          ? effectiveEmisorId || null
          : null,
        empleadoReceptorId: empleadoReceptorId || null,
        emitirRemito: puedeEmitirRemito,
      });

      await invalidateDevolucionCaches(queryClient);

      const resolvedImpresion = await resolverComprobanteParaImpresion({
        remito: resultado.remito,
        remitoDetalles: resultado.remitoDetalles,
        asignacion: resultado.asignacion || {
          ...asignacion,
          fechaHasta,
          observaciones: observaciones || asignacion.observaciones,
        },
        bien: bienEfectivo,
        tipoOperacion: "DEVOLUCION",
        operadorPatrimonio: user,
        observaciones,
        catalogos: {
          empleados: empleadoMap,
          ubicaciones: ubicacionMap,
          responsabilidadesOficina: responsablesVigentes,
        },
      });

      onSuccess?.(resultado);
      showSuccess("Devolución patrimonial registrada");

      setComprobanteListo({
        actaData: resolvedImpresion.actaData,
        advertenciaRemito: resultado.advertenciaRemito || "",
      });
    } catch (err) {
      setFormError(
        extractErrorMessage(err) ||
          "No se pudo finalizar la asignación ni registrar la devolución.",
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
        title="Comprobante de devolución listo para imprimir"
        subtitle="La tenencia fue finalizada y el bien regresó a disponibilidad. Emita el acta A4 para constancia de las partes."
        maxWidthClass="max-w-3xl"
      >
        <ComprobanteResumenPanel
          actaData={comprobanteListo.actaData}
          mensajeExito="La devolución del bien patrimonial se registró correctamente."
          advertenciaRemito={comprobanteListo.advertenciaRemito}
          primaryPrintLabel="Abrir / Imprimir Acta de Devolución PDF"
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
      title="Registrar devolución / retiro de bien patrimonial"
      subtitle="Finaliza la tenencia vigente, actualiza la ubicación de resguardo si corresponde y genera el comprobante de devolución."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <ErrorMessage message={formError} />

        {/* Resumen del bien y custodia que se cierra */}
        <div className="space-y-1.5 rounded border border-outline bg-surface-container-low p-3.5 text-xs">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-primary">
            Tenencia vigente a finalizar
          </p>
          <p className="text-sm font-semibold text-on-surface">
            {bienInfo.label}
          </p>
          {bienInfo.sublabel && (
            <p className="text-on-surface-variant">{bienInfo.sublabel}</p>
          )}
          <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-on-surface-variant">
            <span>
              <strong className="text-on-surface">Custodio saliente:</strong>{" "}
              {custodioActualLabel}
            </span>
            <span>
              <strong className="text-on-surface">Asignado desde:</strong>{" "}
              {formatDateValue(asignacion?.fechaDesde)}
            </span>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1 text-xs">
            <span className="font-medium text-on-surface-variant">
              Quien entrega / devuelve el bien
            </span>
            <SearchableSelect
              value={effectiveEmisorId}
              onChange={(val) => setManualEmisorId(val)}
              options={empleadosOptions}
              placeholder="Seleccionar firmante que devuelve (opcional)"
              emptyMessage="Sin empleados coincidentes"
            />
          </div>

          <div className="space-y-1 text-xs">
            <span className="font-medium text-on-surface-variant">
              Operador que recepciona (sesión actual)
            </span>
            <div className="flex h-9 items-center gap-2 rounded border border-outline bg-surface-container px-2.5 text-xs text-on-surface">
              <i
                className="bi bi-person-badge text-primary"
                aria-hidden="true"
              />
              <span className="truncate font-medium">
                {formatAuthenticatedOperatorLabel(
                  user,
                  empleadoMap,
                  empleadoReceptorId,
                )}
              </span>
            </div>
          </div>

          <label className="space-y-1 text-xs">
            <span className="font-medium text-on-surface-variant">
              Fecha de devolución *
            </span>
            <input
              type="date"
              value={fechaHasta}
              onChange={(e) => setFechaHasta(e.target.value)}
              required
              className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs text-on-surface"
            />
          </label>

          <div className="md:col-span-2">
            <UbicacionFisicaPicker
              value={ubicacionNuevaId}
              onChange={(nextId, nextObj) => {
                setUbicacionNuevaId(nextId);
                setUbicacionNuevaObj(nextObj);
              }}
              required={false}
              defaultTipo="DEPOSITO"
              label="Ubicación física de guarda / depósito (opcional)"
              optionalSummary="Mantener ubicación física actual del bien"
              toggleOpenLabel="Trasladar a depósito u oficina"
            />
          </div>

          <label className="space-y-1 text-xs md:col-span-2">
            <span className="font-medium text-on-surface-variant">
              Observaciones, estado del bien al devolverse y aclaraciones
            </span>
            <textarea
              rows={3}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Ej.: Se recepciona en depósito de informática en buen estado general, incluye cargador..."
              className="w-full rounded border border-outline bg-surface px-2.5 py-1.5 text-xs text-on-surface placeholder:text-on-surface-variant/75 focus-ring"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-3">
          <p className="text-[11px] text-on-surface-variant">
            {puedeEmitirRemito
              ? "Se confirmará automáticamente el remito patrimonial de devolución."
              : "Se finalizará la asignación y se habilitará el Acta de Constancia en PDF."}
          </p>
          <div className="flex items-center gap-2">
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
              disabled={submitting}
              className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50"
            >
              {submitting ? (
                <ButtonSpinner />
              ) : (
                <i className="bi bi-arrow-return-left" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? "Registrando devolución..."
                  : "Confirmar devolución y generar acta"}
              </span>
            </button>
          </div>
        </div>
      </form>
    </ModalBase>
  );
}

export default function ModalDevolucionPatrimonial(props) {
  if (!props.open || !props.asignacion) return null;
  return <ModalDevolucionPatrimonialBody {...props} />;
}
