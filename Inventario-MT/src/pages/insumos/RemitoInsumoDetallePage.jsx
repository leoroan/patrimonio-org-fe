// Detalle de remito de insumos: resumen, renglones con coherencia por tipoOperacion y confirmación/anulación.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router";
import Swal from "sweetalert2";
import {
  useDireccion,
  useEmpleado,
  useInsumo,
  useOficina,
  useRemitoInsumo,
  useRemitoInsumoDetalle,
  useUbicacion,
} from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  TIPO_OPERACION_REMITO_INSUMO_BADGE_CLASSES,
  TIPO_OPERACION_REMITO_INSUMO_LABELS,
  TIPO_OPERACION_REMITO_INSUMO_OPTIONS,
} from "@/domain";
import {
  extractErrorMessage,
  formatDateValue,
  getEntityId,
} from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
import {
  confirmAction,
  confirmDelete,
  showError,
  showSuccess,
} from "@/utils/alerts";

const ESTADO_BADGE_CLASSES = Object.freeze({
  PENDIENTE: "border border-secondary/30 bg-secondary/10 text-secondary",
  CONFIRMADO: "border border-primary/30 bg-primary-container text-primary",
  ANULADO: "border border-error/30 bg-error/10 text-error",
});

const INITIAL_LINE_FORM = {
  insumoId: "",
  tipoOperacion: "INGRESO",
  cantidad: "1",
  ubicacionAnteriorId: "",
  ubicacionNuevaId: "",
  tipoDestinatario: "empleado",
  empleadoDestinoId: "",
  oficinaDestinoId: "",
  direccionDestinoId: "",
  observaciones: "",
};

function formatEmpleadoNombre(emp, fallbackId) {
  if (emp) {
    const nombre = [emp.apellido, emp.nombre].filter(Boolean).join(", ");
    return nombre || `#${getEntityId(emp)}`;
  }
  return fallbackId ? `#${fallbackId}` : "—";
}

function formatUbicacionNombre(ub, fallbackId) {
  if (ub) {
    return ub.nombre || ub.descripcion || ub.codigo || `#${getEntityId(ub)}`;
  }
  return fallbackId ? `#${fallbackId}` : "—";
}

function formatInsumoNombre(ins, fallbackId) {
  if (ins) {
    return [ins.codigo, ins.nombre].filter(Boolean).join(" — ") || `#${getEntityId(ins)}`;
  }
  return fallbackId ? `#${fallbackId}` : "—";
}

async function promptMotivoAnulacion() {
  const result = await Swal.fire({
    title: "Anular remito de insumos",
    text: "Indicá el motivo de anulación. Esta acción no puede revertirse.",
    input: "textarea",
    inputPlaceholder: "Motivo de anulación *",
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Sí, anular",
    cancelButtonText: "Cancelar",
    buttonsStyling: false,
    reverseButtons: true,
    focusCancel: true,
    customClass: {
      popup: "swal-institutional-popup",
      title: "swal-institutional-title",
      htmlContainer: "swal-institutional-html",
      actions: "swal-institutional-actions",
      confirmButton: "swal-institutional-confirm-danger",
      cancelButton: "swal-institutional-cancel",
    },
    inputValidator: (value) => {
      if (!value || !value.trim()) {
        return "El motivo de anulación es obligatorio.";
      }
      return undefined;
    },
  });

  return result.isConfirmed ? result.value.trim() : null;
}

export function Component() {
  const { can } = useAuth();
  const { id } = useParams();

  const remitoHook = useRemitoInsumo();
  const detallesHook = useRemitoInsumoDetalle();
  const insumos = useInsumo({ autoFetch: true });
  const ubicaciones = useUbicacion({ autoFetch: true });
  const empleados = useEmpleado({ autoFetch: true });
  const oficinas = useOficina({ autoFetch: true });
  const direcciones = useDireccion({ autoFetch: true });

  const [remitoData, setRemitoData] = useState(null);
  const [editDetalleId, setEditDetalleId] = useState(null);
  const [lineForm, setLineForm] = useState(INITIAL_LINE_FORM);
  const [formError, setFormError] = useState("");

  const { fetchDetalle, fetchOne } = remitoHook;
  const { fetchPorRemito } = detallesHook;

  const cargarRemito = useCallback(async () => {
    if (!id) return;
    try {
      const data = await fetchDetalle(id).catch(() => fetchOne(id));
      if (data) setRemitoData(data);
    } catch {
      // Error gestionado por el hook.
    }
    fetchPorRemito(id).catch(() => {});
  }, [id, fetchDetalle, fetchOne, fetchPorRemito]);

  useEffect(() => {
    cargarRemito();
  }, [cargarRemito]);

  const insumosById = useMemo(() => {
    const map = new Map();
    for (const item of insumos.data) map.set(String(getEntityId(item)), item);
    return map;
  }, [insumos.data]);

  const ubicacionesById = useMemo(() => {
    const map = new Map();
    for (const item of ubicaciones.data) map.set(String(getEntityId(item)), item);
    return map;
  }, [ubicaciones.data]);

  const empleadosById = useMemo(() => {
    const map = new Map();
    for (const item of empleados.data) map.set(String(getEntityId(item)), item);
    return map;
  }, [empleados.data]);

  const oficinasById = useMemo(() => {
    const map = new Map();
    for (const item of oficinas.data) map.set(String(getEntityId(item)), item);
    return map;
  }, [oficinas.data]);

  const direccionesById = useMemo(() => {
    const map = new Map();
    for (const item of direcciones.data) map.set(String(getEntityId(item)), item);
    return map;
  }, [direcciones.data]);

  const reg = remitoData ?? remitoHook.item;
  const estadoActual = reg?.estado ?? "PENDIENTE";
  const esPendiente = estadoActual === "PENDIENTE";
  const lineas =
    detallesHook.data.length > 0
      ? detallesHook.data
      : Array.isArray(reg?.detalles)
        ? reg.detalles
        : [];

  function handleTipoOperacionChange(nextOp) {
    setFormError("");
    setLineForm((prev) => ({
      ...prev,
      tipoOperacion: nextOp,
      ubicacionAnteriorId:
        nextOp === "TRASLADO" || nextOp === "ENTREGA" || nextOp === "BAJA"
          ? prev.ubicacionAnteriorId
          : "",
      ubicacionNuevaId:
        nextOp === "INGRESO" || nextOp === "TRASLADO" || nextOp === "DEVOLUCION"
          ? prev.ubicacionNuevaId
          : "",
      tipoDestinatario:
        nextOp === "ENTREGA"
          ? prev.tipoDestinatario === "ninguno"
            ? "empleado"
            : prev.tipoDestinatario
          : nextOp === "DEVOLUCION"
            ? prev.tipoDestinatario || "ninguno"
            : "ninguno",
      empleadoDestinoId:
        nextOp === "ENTREGA" || nextOp === "DEVOLUCION"
          ? prev.empleadoDestinoId
          : "",
      oficinaDestinoId:
        nextOp === "ENTREGA" || nextOp === "DEVOLUCION"
          ? prev.oficinaDestinoId
          : "",
      direccionDestinoId:
        nextOp === "ENTREGA" || nextOp === "DEVOLUCION"
          ? prev.direccionDestinoId
          : "",
    }));
  }

  function handleTipoDestinatarioChange(nextTipo) {
    setFormError("");
    setLineForm((prev) => ({
      ...prev,
      tipoDestinatario: nextTipo,
      empleadoDestinoId: nextTipo === "empleado" ? prev.empleadoDestinoId : "",
      oficinaDestinoId: nextTipo === "oficina" ? prev.oficinaDestinoId : "",
      direccionDestinoId:
        nextTipo === "direccion" ? prev.direccionDestinoId : "",
    }));
  }

  function handleEditarLinea(row) {
    setFormError("");
    setEditDetalleId(getEntityId(row));
    let tipoDest = row.tipoOperacion === "ENTREGA" ? "empleado" : "ninguno";
    if (row.empleadoDestinoId || row.empleadoDestino?.id) tipoDest = "empleado";
    else if (row.oficinaDestinoId || row.oficinaDestino?.id) tipoDest = "oficina";
    else if (row.direccionDestinoId || row.direccionDestino?.id)
      tipoDest = "direccion";

    setLineForm({
      insumoId: String(row.insumoId ?? row.insumo?.id ?? ""),
      tipoOperacion: row.tipoOperacion ?? "INGRESO",
      cantidad: String(row.cantidad ?? "1"),
      ubicacionAnteriorId: String(
        row.ubicacionAnteriorId ?? row.ubicacionAnterior?.id ?? "",
      ),
      ubicacionNuevaId: String(
        row.ubicacionNuevaId ?? row.ubicacionNueva?.id ?? "",
      ),
      tipoDestinatario: tipoDest,
      empleadoDestinoId: String(
        row.empleadoDestinoId ?? row.empleadoDestino?.id ?? "",
      ),
      oficinaDestinoId: String(
        row.oficinaDestinoId ?? row.oficinaDestino?.id ?? "",
      ),
      direccionDestinoId: String(
        row.direccionDestinoId ?? row.direccionDestino?.id ?? "",
      ),
      observaciones: row.observaciones ?? "",
    });
  }

  async function handleSubmitLinea(event) {
    event.preventDefault();
    setFormError("");

    const cantidadNum = Number(lineForm.cantidad);
    if (!Number.isInteger(cantidadNum) || cantidadNum <= 0) {
      setFormError("La cantidad debe ser un número entero mayor a 0.");
      return;
    }

    const op = lineForm.tipoOperacion;
    let ubicacionAnteriorId = null;
    let ubicacionNuevaId = null;
    let empleadoDestinoId = null;
    let oficinaDestinoId = null;
    let direccionDestinoId = null;

    if (op === "INGRESO") {
      if (!lineForm.ubicacionNuevaId) {
        setFormError("Para INGRESO debés seleccionar la ubicación destino.");
        return;
      }
      ubicacionNuevaId = Number(lineForm.ubicacionNuevaId);
    } else if (op === "TRASLADO") {
      if (!lineForm.ubicacionAnteriorId || !lineForm.ubicacionNuevaId) {
        setFormError(
          "Para TRASLADO debés seleccionar ubicación origen y ubicación destino.",
        );
        return;
      }
      if (lineForm.ubicacionAnteriorId === lineForm.ubicacionNuevaId) {
        setFormError(
          "En un TRASLADO la ubicación origen y destino deben ser distintas.",
        );
        return;
      }
      ubicacionAnteriorId = Number(lineForm.ubicacionAnteriorId);
      ubicacionNuevaId = Number(lineForm.ubicacionNuevaId);
    } else if (op === "ENTREGA") {
      if (!lineForm.ubicacionAnteriorId) {
        setFormError("Para ENTREGA debés seleccionar la ubicación origen.");
        return;
      }
      ubicacionAnteriorId = Number(lineForm.ubicacionAnteriorId);
      if (lineForm.tipoDestinatario === "empleado") {
        if (!lineForm.empleadoDestinoId) {
          setFormError("Seleccioná el empleado destinatario.");
          return;
        }
        empleadoDestinoId = Number(lineForm.empleadoDestinoId);
      } else if (lineForm.tipoDestinatario === "oficina") {
        if (!lineForm.oficinaDestinoId) {
          setFormError("Seleccioná la oficina destinataria.");
          return;
        }
        oficinaDestinoId = Number(lineForm.oficinaDestinoId);
      } else if (lineForm.tipoDestinatario === "direccion") {
        if (!lineForm.direccionDestinoId) {
          setFormError("Seleccioná la dirección destinataria.");
          return;
        }
        direccionDestinoId = Number(lineForm.direccionDestinoId);
      } else {
        setFormError("Para ENTREGA debés seleccionar un destinatario.");
        return;
      }
    } else if (op === "DEVOLUCION") {
      if (!lineForm.ubicacionNuevaId) {
        setFormError("Para DEVOLUCION debés seleccionar la ubicación destino.");
        return;
      }
      ubicacionNuevaId = Number(lineForm.ubicacionNuevaId);
      if (lineForm.tipoDestinatario === "empleado" && lineForm.empleadoDestinoId) {
        empleadoDestinoId = Number(lineForm.empleadoDestinoId);
      } else if (
        lineForm.tipoDestinatario === "oficina" &&
        lineForm.oficinaDestinoId
      ) {
        oficinaDestinoId = Number(lineForm.oficinaDestinoId);
      } else if (
        lineForm.tipoDestinatario === "direccion" &&
        lineForm.direccionDestinoId
      ) {
        direccionDestinoId = Number(lineForm.direccionDestinoId);
      }
    } else if (op === "BAJA") {
      if (!lineForm.ubicacionAnteriorId) {
        setFormError("Para BAJA debés seleccionar la ubicación origen.");
        return;
      }
      ubicacionAnteriorId = Number(lineForm.ubicacionAnteriorId);
    }

    const payload = {
      remitoInsumoId: Number(id) || id,
      insumoId: Number(lineForm.insumoId) || lineForm.insumoId,
      tipoOperacion: op,
      cantidad: cantidadNum,
      ubicacionAnteriorId,
      ubicacionNuevaId,
      empleadoDestinoId,
      oficinaDestinoId,
      direccionDestinoId,
      observaciones: lineForm.observaciones.trim() || null,
    };

    try {
      if (editDetalleId) {
        await detallesHook.update(editDetalleId, payload);
        showSuccess("Renglón actualizado correctamente");
        setEditDetalleId(null);
      } else {
        await detallesHook.create(payload);
        showSuccess("Renglón agregado correctamente");
      }
      setLineForm(INITIAL_LINE_FORM);
      await detallesHook.fetchPorRemito(id);
    } catch (err) {
      showError(
        editDetalleId
          ? "Error al actualizar renglón"
          : "Error al agregar renglón",
        extractErrorMessage(err),
      );
    }
  }

  async function handleConfirmar() {
    setFormError("");
    if (lineas.length === 0) {
      setFormError(
        "Solo puede confirmarse un remito en estado PENDIENTE con al menos un renglón.",
      );
      return;
    }
    const ok = await confirmAction({
      title: "¿Confirmar remito de insumos?",
      text: "Esta acción impactará el stock y asentará los movimientos. No podrá revertirse.",
      confirmText: "Sí, confirmar",
    });
    if (!ok) return;
    try {
      await remitoHook.confirmar(id);
      showSuccess("Remito de insumos confirmado");
      await cargarRemito();
    } catch (err) {
      showError("Error al confirmar remito", extractErrorMessage(err));
    }
  }

  async function handleAnular() {
    setFormError("");
    const motivoAnulacion = await promptMotivoAnulacion();
    if (!motivoAnulacion) return;
    try {
      await remitoHook.anular(id, { motivoAnulacion });
      showSuccess("Remito de insumos anulado");
      await cargarRemito();
    } catch (err) {
      showError("Error al anular remito", extractErrorMessage(err));
    }
  }

  async function handleEliminarLinea(lineaId) {
    const ok = await confirmDelete("este renglón del remito");
    if (!ok) return;
    try {
      await detallesHook.remove(lineaId);
      showSuccess("Renglón quitado correctamente");
      await detallesHook.fetchPorRemito(id);
    } catch (err) {
      showError("Error al quitar renglón", extractErrorMessage(err));
    }
  }

  function formatDestinatario(row) {
    if (row.empleadoDestino || row.empleadoDestinoId) {
      const emp =
        row.empleadoDestino ??
        empleadosById.get(String(row.empleadoDestinoId));
      return `Empleado: ${formatEmpleadoNombre(emp, row.empleadoDestinoId)}`;
    }
    if (row.oficinaDestino || row.oficinaDestinoId) {
      const ofi =
        row.oficinaDestino ?? oficinasById.get(String(row.oficinaDestinoId));
      return `Oficina: ${ofi?.nombre || `#${row.oficinaDestinoId}`}`;
    }
    if (row.direccionDestino || row.direccionDestinoId) {
      const dir =
        row.direccionDestino ??
        direccionesById.get(String(row.direccionDestinoId));
      return `Dirección: ${dir?.nombre || `#${row.direccionDestinoId}`}`;
    }
    return "—";
  }

  const showUbicacionOrigen =
    lineForm.tipoOperacion === "TRASLADO" ||
    lineForm.tipoOperacion === "ENTREGA" ||
    lineForm.tipoOperacion === "BAJA";
  const showUbicacionDestino =
    lineForm.tipoOperacion === "INGRESO" ||
    lineForm.tipoOperacion === "TRASLADO" ||
    lineForm.tipoOperacion === "DEVOLUCION";
  const showDestinatario =
    lineForm.tipoOperacion === "ENTREGA" ||
    lineForm.tipoOperacion === "DEVOLUCION";
  const destinatarioObligatorio = lineForm.tipoOperacion === "ENTREGA";

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Insumos"
        title={
          reg
            ? `Remito de insumos ${reg.numero || `#${id}`}`
            : `Remito de insumos #${id}`
        }
        description="Administración de renglones de insumos con validación de coherencia por operación y cierre documental."
        backTo="/insumos/remitos"
        backLabel="Volver a remitos de insumos"
      />

      <ErrorMessage
        message={
          formError ||
          extractErrorMessage(remitoHook.error || detallesHook.error)
        }
      />
      {(remitoHook.loading || detallesHook.loading) && (
        <LoadingSpinner label="Cargando remito de insumos..." />
      )}

      <SectionCard
        title="Resumen del remito"
        subtitle={
          esPendiente
            ? "Mientras permanece PENDIENTE admite gestión de renglones, confirmación o anulación."
            : "Comprobante cerrado documentalmente (CONFIRMADO o ANULADO): solo lectura."
        }
      >
        {reg && (
          <dl className="grid gap-3 text-xs md:grid-cols-3">
            <div>
              <dt className="text-on-surface-variant">Número</dt>
              <dd className="font-medium">{reg.numero || "—"}</dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Fecha</dt>
              <dd className="font-medium">
                {formatDateValue(reg.fecha ?? reg.createdAt)}
              </dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Estado</dt>
              <dd className="mt-0.5">
                <span
                  className={`inline-block rounded px-2 py-0.5 text-[11px] font-medium ${
                    ESTADO_BADGE_CLASSES[estadoActual] ??
                    "border border-outline bg-surface-container text-on-surface-variant"
                  }`}
                >
                  {estadoActual}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Emisor</dt>
              <dd className="font-medium">
                {formatEmpleadoNombre(
                  reg.empleadoEmisor ??
                    empleadosById.get(String(reg.empleadoEmisorId ?? "")),
                  reg.empleadoEmisorId,
                )}
              </dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Receptor</dt>
              <dd className="font-medium">
                {formatEmpleadoNombre(
                  reg.empleadoReceptor ??
                    empleadosById.get(String(reg.empleadoReceptorId ?? "")),
                  reg.empleadoReceptorId,
                )}
              </dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Orden de compra</dt>
              <dd className="font-medium">
                {reg.ordenCompra?.numero ||
                  (reg.ordenCompraId ? `#${reg.ordenCompraId}` : "—")}
              </dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Remito proveedor</dt>
              <dd className="font-medium">{reg.remitoProveedor || "—"}</dd>
            </div>
            <div className="md:col-span-2">
              <dt className="text-on-surface-variant">Observaciones</dt>
              <dd className="font-medium">{reg.observaciones || "—"}</dd>
            </div>
            {estadoActual === "ANULADO" && (
              <div className="md:col-span-3">
                <dt className="text-error">Motivo de anulación</dt>
                <dd className="font-medium text-error">
                  {reg.motivoAnulacion || "—"}
                </dd>
              </div>
            )}
          </dl>
        )}

        {esPendiente && can(permiso(ACCIONES.EDITAR, RECURSOS.REMITO_INSUMO)) && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-outline-variant pt-3">
            <button
              type="button"
              onClick={handleConfirmar}
              disabled={remitoHook.mutating}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
            >
              Confirmar ({lineas.length} renglones)
            </button>
            <button
              type="button"
              onClick={handleAnular}
              disabled={remitoHook.mutating}
              className="rounded border border-error px-3 py-1.5 text-xs text-error disabled:opacity-50"
            >
              Anular remito
            </button>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Renglones de insumos"
        subtitle="Cada renglón respeta las reglas de coherencia entre operación, ubicaciones y destinatario."
      >
        {esPendiente &&
          (editDetalleId
            ? can(permiso(ACCIONES.EDITAR, RECURSOS.REMITO_INSUMO_DETALLE))
            : can(permiso(ACCIONES.CREAR, RECURSOS.REMITO_INSUMO_DETALLE))) && (
          <form
            onSubmit={handleSubmitLinea}
            className="mb-4 grid gap-3 border-b border-outline-variant pb-4 md:grid-cols-4"
          >
            <select
              value={lineForm.insumoId}
              onChange={(e) =>
                setLineForm({ ...lineForm, insumoId: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs md:col-span-2"
              required
            >
              <option value="">Insumo *</option>
              {insumos.data.map((ins) => {
                const insId = getEntityId(ins);
                return (
                  <option key={insId} value={insId}>
                    {formatInsumoNombre(ins, insId)}
                  </option>
                );
              })}
            </select>

            <select
              value={lineForm.tipoOperacion}
              onChange={(e) => handleTipoOperacionChange(e.target.value)}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            >
              {TIPO_OPERACION_REMITO_INSUMO_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <input
              type="number"
              min="1"
              step="1"
              placeholder="Cantidad *"
              value={lineForm.cantidad}
              onChange={(e) =>
                setLineForm({ ...lineForm, cantidad: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            />

            {showUbicacionOrigen && (
              <select
                value={lineForm.ubicacionAnteriorId}
                onChange={(e) =>
                  setLineForm({
                    ...lineForm,
                    ubicacionAnteriorId: e.target.value,
                  })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-xs md:col-span-2"
                required
              >
                <option value="">Ubicación origen *</option>
                {ubicaciones.data.map((ub) => {
                  const ubId = getEntityId(ub);
                  return (
                    <option key={ubId} value={ubId}>
                      {formatUbicacionNombre(ub, ubId)}
                    </option>
                  );
                })}
              </select>
            )}

            {showUbicacionDestino && (
              <select
                value={lineForm.ubicacionNuevaId}
                onChange={(e) =>
                  setLineForm({ ...lineForm, ubicacionNuevaId: e.target.value })
                }
                className="h-9 rounded border border-outline bg-surface px-2 text-xs md:col-span-2"
                required
              >
                <option value="">Ubicación destino *</option>
                {ubicaciones.data.map((ub) => {
                  const ubId = getEntityId(ub);
                  return (
                    <option key={ubId} value={ubId}>
                      {formatUbicacionNombre(ub, ubId)}
                    </option>
                  );
                })}
              </select>
            )}

            {showDestinatario && (
              <>
                <select
                  value={lineForm.tipoDestinatario}
                  onChange={(e) => handleTipoDestinatarioChange(e.target.value)}
                  className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                  required={destinatarioObligatorio}
                >
                  {!destinatarioObligatorio && (
                    <option value="ninguno">Sin destinatario (opcional)</option>
                  )}
                  <option value="empleado">Destinatario: Empleado</option>
                  <option value="oficina">Destinatario: Oficina</option>
                  <option value="direccion">Destinatario: Dirección</option>
                </select>

                {lineForm.tipoDestinatario === "empleado" && (
                  <select
                    value={lineForm.empleadoDestinoId}
                    onChange={(e) =>
                      setLineForm({
                        ...lineForm,
                        empleadoDestinoId: e.target.value,
                      })
                    }
                    className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                    required={destinatarioObligatorio}
                  >
                    <option value="">
                      Empleado destino{destinatarioObligatorio ? " *" : ""}
                    </option>
                    {empleados.data.map((emp) => {
                      const eId = getEntityId(emp);
                      return (
                        <option key={eId} value={eId}>
                          {emp.apellido}, {emp.nombre} (#{eId})
                        </option>
                      );
                    })}
                  </select>
                )}

                {lineForm.tipoDestinatario === "oficina" && (
                  <select
                    value={lineForm.oficinaDestinoId}
                    onChange={(e) =>
                      setLineForm({
                        ...lineForm,
                        oficinaDestinoId: e.target.value,
                      })
                    }
                    className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                    required={destinatarioObligatorio}
                  >
                    <option value="">
                      Oficina destino{destinatarioObligatorio ? " *" : ""}
                    </option>
                    {oficinas.data.map((ofi) => {
                      const oId = getEntityId(ofi);
                      return (
                        <option key={oId} value={oId}>
                          {ofi.nombre || `Oficina #${oId}`}
                        </option>
                      );
                    })}
                  </select>
                )}

                {lineForm.tipoDestinatario === "direccion" && (
                  <select
                    value={lineForm.direccionDestinoId}
                    onChange={(e) =>
                      setLineForm({
                        ...lineForm,
                        direccionDestinoId: e.target.value,
                      })
                    }
                    className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                    required={destinatarioObligatorio}
                  >
                    <option value="">
                      Dirección destino{destinatarioObligatorio ? " *" : ""}
                    </option>
                    {direcciones.data.map((dir) => {
                      const dId = getEntityId(dir);
                      return (
                        <option key={dId} value={dId}>
                          {dir.nombre || `Dirección #${dId}`}
                        </option>
                      );
                    })}
                  </select>
                )}
              </>
            )}

            <input
              placeholder="Observaciones del renglón"
              value={lineForm.observaciones}
              onChange={(e) =>
                setLineForm({ ...lineForm, observaciones: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs md:col-span-4"
            />

            <div className="flex gap-2 md:col-span-4">
              <button
                type="submit"
                disabled={detallesHook.mutating}
                className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                {editDetalleId ? "Guardar renglón" : "Agregar renglón"}
              </button>
              {editDetalleId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditDetalleId(null);
                    setLineForm(INITIAL_LINE_FORM);
                    setFormError("");
                  }}
                  className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
                >
                  Cancelar
                </button>
              )}
            </div>
          </form>
        )}

        <DataTable
          columns={[
            {
              key: "insumo",
              label: "Insumo",
              render: (r) =>
                formatInsumoNombre(
                  r.insumo ?? insumosById.get(String(r.insumoId ?? "")),
                  r.insumoId,
                ),
            },
            {
              key: "tipoOperacion",
              label: "Operación",
              render: (r) => (
                <span
                  className={`inline-block rounded px-2 py-0.5 text-[11px] font-medium ${
                    TIPO_OPERACION_REMITO_INSUMO_BADGE_CLASSES[
                      r.tipoOperacion
                    ] ??
                    "border border-outline bg-surface-container text-on-surface-variant"
                  }`}
                >
                  {TIPO_OPERACION_REMITO_INSUMO_LABELS[r.tipoOperacion] ??
                    r.tipoOperacion}
                </span>
              ),
            },
            { key: "cantidad", label: "Cantidad" },
            {
              key: "ubicacionAnterior",
              label: "Ubicación origen",
              render: (r) =>
                formatUbicacionNombre(
                  r.ubicacionAnterior ??
                    ubicacionesById.get(String(r.ubicacionAnteriorId ?? "")),
                  r.ubicacionAnteriorId,
                ),
            },
            {
              key: "ubicacionNueva",
              label: "Ubicación destino",
              render: (r) =>
                formatUbicacionNombre(
                  r.ubicacionNueva ??
                    ubicacionesById.get(String(r.ubicacionNuevaId ?? "")),
                  r.ubicacionNuevaId,
                ),
            },
            {
              key: "destinatario",
              label: "Destinatario",
              render: (r) => formatDestinatario(r),
            },
            {
              key: "observaciones",
              label: "Observaciones",
              render: (r) => r.observaciones || "—",
            },
          ]}
          rows={lineas}
          renderActions={
            esPendiente &&
            (can(permiso(ACCIONES.EDITAR, RECURSOS.REMITO_INSUMO_DETALLE)) ||
              can(permiso(ACCIONES.BORRAR, RECURSOS.REMITO_INSUMO_DETALLE)))
              ? (r) => {
                  const lId = getEntityId(r);
                  return (
                    <>
                      {can(permiso(ACCIONES.EDITAR, RECURSOS.REMITO_INSUMO_DETALLE)) && (
                        <button
                          type="button"
                          onClick={() => handleEditarLinea(r)}
                          className="rounded border border-outline px-2 py-1 text-xs"
                        >
                          Editar
                        </button>
                      )}
                      {can(permiso(ACCIONES.BORRAR, RECURSOS.REMITO_INSUMO_DETALLE)) && (
                        <button
                          type="button"
                          onClick={() => handleEliminarLinea(lId)}
                          className="rounded border border-error px-2 py-1 text-xs text-error"
                        >
                          Quitar
                        </button>
                      )}
                    </>
                  );
                }
              : undefined
          }
        />
      </SectionCard>
    </div>
  );
}
