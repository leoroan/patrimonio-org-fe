// Flujo guiado de Operar Stock (Remitos de insumos) en Modo Fácil: 100% sin salir de la vista.
import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCategoriaBien,
  useDireccion,
  useEmpleado,
  useInsumo,
  useMarca,
  useModelo,
  useOficina,
  useOrdenCompra,
  useRemitoInsumo,
  useRemitoInsumoDetalle,
  useUbicacion,
} from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { PERMISOS } from "@/domain/permissions";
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
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import SearchableSelect from "@/components/base/SearchableSelect";
import InsumoFormFields from "@/components/insumos/InsumoFormFields";
import {
  INITIAL_INSUMO_FORM,
  extractCreatedEntityId,
  validateAndBuildInsumoPayload,
} from "@/components/insumos/insumoFormUtils";
import InlineOrdenCompraCreator from "@/pages/explorer/insumos/InlineOrdenCompraCreator";
import {
  REMITO_ESTADO_BADGE_CLASSES,
  formatAuthenticatedOperatorLabel,
  formatEmpleadoNombre,
  formatInsumoNombre,
  formatUbicacionNombre,
  getAuthenticatedEmpleadoId,
  getTodayIsoDate,
  invalidateInsumosCaches,
  promptMotivoAnulacion,
  resolveCreatedRemitoInsumo,
} from "@/pages/explorer/insumos/insumosEasyUtils";
import {
  confirmAction,
  confirmDelete,
  showError,
  showSuccess,
} from "@/utils/alerts";

function createInitialHeaderForm() {
  return {
    numero: "",
    fecha: getTodayIsoDate(),
    empleadoReceptorId: "",
    ordenCompraId: "",
    remitoProveedor: "",
    observaciones: "",
  };
}

function createInitialLineForm(tipoOperacion = "INGRESO") {
  return {
    insumoId: "",
    tipoOperacion,
    cantidad: "1",
    ubicacionAnteriorId: "",
    ubicacionNuevaId: "",
    tipoDestinatario: tipoOperacion === "ENTREGA" ? "empleado" : "ninguno",
    empleadoDestinoId: "",
    oficinaDestinoId: "",
    direccionDestinoId: "",
    observaciones: "",
  };
}

export default function OperarStockTab({
  defaultOperacion = "INGRESO",
  canVerRemito,
  canCrearRemito,
  canConfirmarRemito,
  canAnularRemito,
  canVerDetalle,
  canCrearDetalle,
  canBorrarDetalle,
  canVerOrdenCompra,
  canCrearOrdenCompra,
  canCrearInsumo,
  onGoToStock,
}) {
  const queryClient = useQueryClient();
  const { user, can } = useAuth();

  const canVerEmpleado = can(PERMISOS.EMPLEADO.VER);
  const canVerInsumo = can(PERMISOS.INSUMO.VER);
  const canVerUbicacion = can(PERMISOS.UBICACION.VER);
  const canVerOficina = can(PERMISOS.OFICINA.VER);
  const canVerDireccion = can(PERMISOS.DIRECCION.VER);
  const canVerCategoria = can(PERMISOS.CATEGORIA_BIEN.VER);
  const canVerMarca = can(PERMISOS.MARCA.VER);
  const canVerModelo = can(PERMISOS.MODELO.VER);

  const authEmpleadoId = useMemo(
    () => getAuthenticatedEmpleadoId(user),
    [user],
  );

  const remitosPendientes = useRemitoInsumo({
    autoFetch: Boolean(canVerRemito),
    initialParams: { estado: "PENDIENTE", page: 1, limit: 20 },
  });
  const detalles = useRemitoInsumoDetalle({ autoFetch: false });
  const empleados = useEmpleado({
    autoFetch: canVerEmpleado,
    initialParams: { noPagination: true },
  });
  const insumos = useInsumo({
    autoFetch: canVerInsumo,
    initialParams: { activo: true, noPagination: true },
  });
  const ubicaciones = useUbicacion({
    autoFetch: canVerUbicacion,
    initialParams: { noPagination: true },
  });
  const oficinas = useOficina({
    autoFetch: canVerOficina,
    initialParams: { noPagination: true },
  });
  const direcciones = useDireccion({
    autoFetch: canVerDireccion,
    initialParams: { noPagination: true },
  });
  const ordenesCompra = useOrdenCompra({
    autoFetch: canVerOrdenCompra,
    initialParams: { estado: "VIGENTE", noPagination: true },
  });

  const [showInlineInsumo, setShowInlineInsumo] = useState(false);
  const categorias = useCategoriaBien({
    autoFetch: showInlineInsumo && canVerCategoria,
    initialParams: { noPagination: true },
  });
  const marcas = useMarca({
    autoFetch: showInlineInsumo && canVerMarca,
    initialParams: { noPagination: true },
  });
  const modelos = useModelo({
    autoFetch: showInlineInsumo && canVerModelo,
    initialParams: { noPagination: true },
  });

  const [activeRemito, setActiveRemito] = useState(null);
  const [confirmedSummary, setConfirmedSummary] = useState(null);
  const confirmedBannerRef = useRef(null);

  useEffect(() => {
    if (!confirmedSummary) return;
    const node = confirmedBannerRef.current;
    if (!node) return;
    node.scrollIntoView({ behavior: "smooth", block: "center" });
    node.focus({ preventScroll: true });
  }, [confirmedSummary]);
  const [headerForm, setHeaderForm] = useState(() => createInitialHeaderForm());
  const [headerError, setHeaderError] = useState("");
  const [showInlineOC, setShowInlineOC] = useState(false);

  const [lineForm, setLineForm] = useState(() =>
    createInitialLineForm(defaultOperacion),
  );
  const [lineError, setLineError] = useState("");

  const [quickInsumoForm, setQuickInsumoForm] = useState(INITIAL_INSUMO_FORM);
  const [quickInsumoError, setQuickInsumoError] = useState("");
  const [loadingDetalles, setLoadingDetalles] = useState(false);

  const activeRemitoId = activeRemito ? getEntityId(activeRemito) : null;

  const activeDetalles = useMemo(() => {
    if (!activeRemitoId) return [];
    return detalles.data.filter(
      (d) =>
        String(d.remitoInsumoId ?? d.remitoInsumo?.id ?? "") ===
        String(activeRemitoId),
    );
  }, [detalles.data, activeRemitoId]);

  const empleadosById = useMemo(() => {
    const map = new Map();
    for (const emp of empleados.data) map.set(String(getEntityId(emp)), emp);
    return map;
  }, [empleados.data]);

  const emisorLabel = useMemo(
    () => formatAuthenticatedOperatorLabel(user, empleadosById, authEmpleadoId),
    [user, empleadosById, authEmpleadoId],
  );

  const insumosById = useMemo(() => {
    const map = new Map();
    for (const item of insumos.data) map.set(String(getEntityId(item)), item);
    return map;
  }, [insumos.data]);

  const ubicacionesById = useMemo(() => {
    const map = new Map();
    for (const item of ubicaciones.data) {
      map.set(String(getEntityId(item)), item);
    }
    return map;
  }, [ubicaciones.data]);

  const oficinasById = useMemo(() => {
    const map = new Map();
    for (const item of oficinas.data) map.set(String(getEntityId(item)), item);
    return map;
  }, [oficinas.data]);

  const direccionesById = useMemo(() => {
    const map = new Map();
    for (const item of direcciones.data) {
      map.set(String(getEntityId(item)), item);
    }
    return map;
  }, [direcciones.data]);

  const empleadosOptions = useMemo(
    () =>
      empleados.data.map((emp) => {
        const id = getEntityId(emp);
        return {
          value: String(id),
          label: formatEmpleadoNombre(emp, id),
          sublabel: `#${id}`,
        };
      }),
    [empleados.data],
  );

  const ordenesCompraOptions = useMemo(
    () =>
      ordenesCompra.data
        .filter((oc) => (oc.estado || "VIGENTE") === "VIGENTE")
        .map((oc) => {
          const id = getEntityId(oc);
          return {
            value: String(id),
            label: oc.numero || `OC #${id}`,
            sublabel: [oc.proveedor?.razonSocial, oc.expediente]
              .filter(Boolean)
              .join(" · "),
          };
        }),
    [ordenesCompra.data],
  );

  const insumosOptions = useMemo(
    () =>
      insumos.data.map((ins) => {
        const id = getEntityId(ins);
        return {
          value: String(id),
          label: formatInsumoNombre(ins, id),
        };
      }),
    [insumos.data],
  );

  const ubicacionesOptions = useMemo(
    () =>
      ubicaciones.data.map((ub) => {
        const id = getEntityId(ub);
        return {
          value: String(id),
          label: formatUbicacionNombre(ub, id),
        };
      }),
    [ubicaciones.data],
  );

  const oficinasOptions = useMemo(
    () =>
      oficinas.data.map((ofi) => {
        const id = getEntityId(ofi);
        return {
          value: String(id),
          label: ofi.nombre || `Oficina #${id}`,
        };
      }),
    [oficinas.data],
  );

  const direccionesOptions = useMemo(
    () =>
      direcciones.data.map((dir) => {
        const id = getEntityId(dir);
        return {
          value: String(id),
          label: dir.nombre || `Dirección #${id}`,
        };
      }),
    [direcciones.data],
  );

  async function loadDetallesForRemito(id) {
    if (!id || !canVerDetalle) return;
    setLoadingDetalles(true);
    try {
      await detalles.fetchPorRemito(id);
    } catch {
      // Error expuesto por el hook de detalles.
    } finally {
      setLoadingDetalles(false);
    }
  }

  async function handleSelectPendingRemito(remito) {
    const id = getEntityId(remito);
    setConfirmedSummary(null);
    setHeaderError("");
    setLineError("");
    setActiveRemito(remito);
    await loadDetallesForRemito(id);
  }

  function handleStartNewRemito() {
    setActiveRemito(null);
    setConfirmedSummary(null);
    setHeaderForm(createInitialHeaderForm());
    setHeaderError("");
    setLineError("");
    setShowInlineOC(false);
    setShowInlineInsumo(false);
  }

  async function handleCreateRemito(event) {
    event.preventDefault();
    setHeaderError("");

    if (!authEmpleadoId) {
      setHeaderError(
        "Tu usuario no tiene un empleado vinculado; no es posible emitir remitos.",
      );
      return;
    }

    const numero = headerForm.numero.trim();
    if (!numero) {
      setHeaderError("El número de remito es obligatorio.");
      return;
    }
    if (!headerForm.empleadoReceptorId) {
      setHeaderError("Seleccioná el empleado receptor.");
      return;
    }

    const payload = {
      numero,
      ...(headerForm.fecha ? { fecha: headerForm.fecha } : {}),
      empleadoEmisorId: Number(authEmpleadoId) || authEmpleadoId,
      empleadoReceptorId:
        Number(headerForm.empleadoReceptorId) || headerForm.empleadoReceptorId,
      ordenCompraId: headerForm.ordenCompraId
        ? Number(headerForm.ordenCompraId)
        : null,
      remitoProveedor: headerForm.remitoProveedor.trim() || null,
      observaciones: headerForm.observaciones.trim() || null,
    };

    try {
      const res = await remitosPendientes.create(payload);
      const { id: resolvedId, remito: resolvedObj } =
        await resolveCreatedRemitoInsumo(res, numero);
      if (!resolvedId) {
        setHeaderError(
          `El remito "${numero}" se creó, pero no pudimos recuperarlo automáticamente. Seleccionalo en "Remitos pendientes en borrador" para cargar sus renglones.`,
        );
        await remitosPendientes
          .fetchAll(undefined, { force: true })
          .catch(() => {});
        return;
      }

      const nextRemito = {
        ...payload,
        ...(resolvedObj && typeof resolvedObj === "object" ? resolvedObj : {}),
        id: resolvedId,
        estado: "PENDIENTE",
      };

      showSuccess("Remito pendiente creado. Ahora cargá los renglones.");
      setConfirmedSummary(null);
      setActiveRemito(nextRemito);
      setHeaderForm(createInitialHeaderForm());
      setShowInlineOC(false);
      await loadDetallesForRemito(resolvedId);
    } catch (err) {
      setHeaderError(extractErrorMessage(err));
    }
  }

  function handleTipoOperacionChange(nextOp) {
    setLineError("");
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
    setLineError("");
    setLineForm((prev) => ({
      ...prev,
      tipoDestinatario: nextTipo,
      empleadoDestinoId: nextTipo === "empleado" ? prev.empleadoDestinoId : "",
      oficinaDestinoId: nextTipo === "oficina" ? prev.oficinaDestinoId : "",
      direccionDestinoId:
        nextTipo === "direccion" ? prev.direccionDestinoId : "",
    }));
  }

  async function handleCrearInsumoInline(event) {
    event.preventDefault();
    setQuickInsumoError("");
    const result = validateAndBuildInsumoPayload(quickInsumoForm);
    if (result.error) {
      setQuickInsumoError(result.error);
      return;
    }

    try {
      const res = await insumos.create(result.payload);
      const createdId = extractCreatedEntityId(res);
      if (createdId) {
        setLineForm((prev) => ({ ...prev, insumoId: String(createdId) }));
      }
      showSuccess("Insumo creado y seleccionado");
      setQuickInsumoForm(INITIAL_INSUMO_FORM);
      setShowInlineInsumo(false);
    } catch (err) {
      setQuickInsumoError(extractErrorMessage(err));
    }
  }

  async function handleAgregarLinea(event) {
    event.preventDefault();
    if (!activeRemitoId) return;
    setLineError("");

    if (!lineForm.insumoId) {
      setLineError("Seleccioná un insumo.");
      return;
    }

    const cantidadNum = Number(lineForm.cantidad);
    if (!Number.isInteger(cantidadNum) || cantidadNum <= 0) {
      setLineError("La cantidad debe ser un número entero mayor a 0.");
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
        setLineError("Para INGRESO debés seleccionar la ubicación destino.");
        return;
      }
      ubicacionNuevaId = Number(lineForm.ubicacionNuevaId);
    } else if (op === "TRASLADO") {
      if (!lineForm.ubicacionAnteriorId || !lineForm.ubicacionNuevaId) {
        setLineError(
          "Para TRASLADO debés seleccionar ubicación origen y ubicación destino.",
        );
        return;
      }
      if (lineForm.ubicacionAnteriorId === lineForm.ubicacionNuevaId) {
        setLineError(
          "En un TRASLADO la ubicación origen y destino deben ser distintas.",
        );
        return;
      }
      ubicacionAnteriorId = Number(lineForm.ubicacionAnteriorId);
      ubicacionNuevaId = Number(lineForm.ubicacionNuevaId);
    } else if (op === "ENTREGA") {
      if (!lineForm.ubicacionAnteriorId) {
        setLineError("Para ENTREGA debés seleccionar la ubicación origen.");
        return;
      }
      ubicacionAnteriorId = Number(lineForm.ubicacionAnteriorId);
      if (lineForm.tipoDestinatario === "empleado") {
        if (!lineForm.empleadoDestinoId) {
          setLineError("Seleccioná el empleado destinatario.");
          return;
        }
        empleadoDestinoId = Number(lineForm.empleadoDestinoId);
      } else if (lineForm.tipoDestinatario === "oficina") {
        if (!lineForm.oficinaDestinoId) {
          setLineError("Seleccioná la oficina destinataria.");
          return;
        }
        oficinaDestinoId = Number(lineForm.oficinaDestinoId);
      } else if (lineForm.tipoDestinatario === "direccion") {
        if (!lineForm.direccionDestinoId) {
          setLineError("Seleccioná la dirección destinataria.");
          return;
        }
        direccionDestinoId = Number(lineForm.direccionDestinoId);
      } else {
        setLineError("Para ENTREGA debés seleccionar un destinatario.");
        return;
      }
    } else if (op === "DEVOLUCION") {
      if (!lineForm.ubicacionNuevaId) {
        setLineError("Para DEVOLUCION debés seleccionar la ubicación destino.");
        return;
      }
      ubicacionNuevaId = Number(lineForm.ubicacionNuevaId);
      if (
        lineForm.tipoDestinatario === "empleado" &&
        lineForm.empleadoDestinoId
      ) {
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
        setLineError("Para BAJA debés seleccionar la ubicación origen.");
        return;
      }
      ubicacionAnteriorId = Number(lineForm.ubicacionAnteriorId);
    }

    const payload = {
      remitoInsumoId: Number(activeRemitoId) || activeRemitoId,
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
      await detalles.create(payload);
      showSuccess("Renglón agregado al remito");
      setLineForm((prev) => ({
        ...createInitialLineForm(prev.tipoOperacion),
        ubicacionAnteriorId: prev.ubicacionAnteriorId,
        ubicacionNuevaId: prev.ubicacionNuevaId,
      }));
      await loadDetallesForRemito(activeRemitoId);
    } catch (err) {
      showError("Error al agregar renglón", extractErrorMessage(err));
    }
  }

  async function handleQuitarLinea(lineaId) {
    const ok = await confirmDelete("este renglón del remito");
    if (!ok) return;
    try {
      await detalles.remove(lineaId);
      showSuccess("Renglón quitado del remito");
      if (activeRemitoId) {
        await loadDetallesForRemito(activeRemitoId);
      }
    } catch (err) {
      showError("Error al quitar renglón", extractErrorMessage(err));
    }
  }

  async function handleConfirmarRemito() {
    if (!activeRemitoId || loadingDetalles) return;
    setLineError("");
    if (activeDetalles.length === 0) {
      setLineError("Agregá al menos un renglón antes de confirmar el remito.");
      return;
    }

    const ok = await confirmAction({
      title: "¿Confirmar remito y actualizar stock?",
      text: `Se impactará el stock con ${activeDetalles.length} renglón(es) y se asentarán los movimientos. Esta acción no puede revertirse.`,
      confirmText: "Sí, confirmar",
    });
    if (!ok) return;

    try {
      await remitosPendientes.confirmar(activeRemitoId);
      await invalidateInsumosCaches(queryClient);
      showSuccess("Remito confirmado y stock actualizado");
      setConfirmedSummary({
        numero: activeRemito.numero || `#${activeRemitoId}`,
        lineasCount: activeDetalles.length,
      });
      setActiveRemito(null);
      await remitosPendientes
        .fetchAll(undefined, { force: true })
        .catch(() => {});
    } catch (err) {
      showError("Error al confirmar remito", extractErrorMessage(err));
    }
  }

  async function handleAnularRemito() {
    if (!activeRemitoId) return;
    const motivoAnulacion = await promptMotivoAnulacion();
    if (!motivoAnulacion) return;

    try {
      await remitosPendientes.anular(activeRemitoId, { motivoAnulacion });
      await invalidateInsumosCaches(queryClient);
      showSuccess("Remito anulado correctamente");
      setActiveRemito(null);
      await remitosPendientes
        .fetchAll(undefined, { force: true })
        .catch(() => {});
    } catch (err) {
      showError("Error al anular remito", extractErrorMessage(err));
    }
  }

  function formatDestinatario(row) {
    if (row.empleadoDestino || row.empleadoDestinoId) {
      const emp =
        row.empleadoDestino ?? empleadosById.get(String(row.empleadoDestinoId));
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
    <div className="space-y-5">
      {confirmedSummary && (
        <div
          ref={confirmedBannerRef}
          tabIndex={-1}
          role="status"
          aria-live="polite"
          className="flex flex-col justify-between gap-3 rounded-lg border border-success/40 bg-success-container p-4 text-xs text-on-success-container focus:outline-none focus:ring-2 focus:ring-success/60 sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5">
            <i
              className="bi bi-check-circle-fill mt-0.5 shrink-0 text-base text-success"
              aria-hidden="true"
            />
            <div className="space-y-0.5">
              <p className="font-semibold">
                Remito {confirmedSummary.numero} confirmado correctamente
              </p>
              <p className="opacity-90">
                Se actualizaron las existencias ({confirmedSummary.lineasCount}{" "}
                renglón/es) y quedaron registrados en Movimientos.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {onGoToStock && (
              <button
                type="button"
                onClick={onGoToStock}
                className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
              >
                <i className="bi bi-box-seam" aria-hidden="true" />
                <span>Ver stock actualizado</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleStartNewRemito}
              className="inline-flex h-8 items-center rounded border border-success/40 bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container"
            >
              Crear otro remito
            </button>
          </div>
        </div>
      )}

      {/* Barra de borradores pendientes + botón Nuevo remito */}
      <SectionCard
        title="Remitos pendientes en borrador"
        subtitle="Podés crear un remito nuevo o retomar uno pendiente para terminar de cargarlo y confirmarlo."
        actions={
          canCrearRemito ? (
            <button
              type="button"
              onClick={handleStartNewRemito}
              className={`inline-flex h-8 items-center gap-1.5 rounded px-3 text-xs font-semibold ${
                !activeRemito
                  ? "bg-primary text-on-primary"
                  : "border border-primary bg-primary-container text-primary"
              }`}
            >
              <i className="bi bi-plus-circle" aria-hidden="true" />
              <span>Nuevo remito</span>
            </button>
          ) : null
        }
      >
        {remitosPendientes.loading && remitosPendientes.data.length === 0 ? (
          <p className="text-xs text-on-surface-variant">
            Consultando remitos pendientes...
          </p>
        ) : remitosPendientes.data.length === 0 ? (
          <p className="text-xs text-on-surface-variant">
            No hay remitos pendientes en borrador. Completá el Paso 1 abajo para
            iniciar uno nuevo.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {remitosPendientes.data.map((rem) => {
              const rId = getEntityId(rem);
              const isSelected = String(rId) === String(activeRemitoId);
              return (
                <button
                  key={rId}
                  type="button"
                  onClick={() => handleSelectPendingRemito(rem)}
                  className={`flex items-center gap-2 rounded border px-3 py-1.5 text-left text-xs transition ${
                    isSelected
                      ? "border-primary bg-primary-container font-semibold text-primary"
                      : "border-outline bg-surface text-on-surface hover:bg-surface-container"
                  }`}
                >
                  <i className="bi bi-file-earmark-text" aria-hidden="true" />
                  <span>{rem.numero || `Remito #${rId}`}</span>
                  <span className="text-[11px] opacity-75">
                    · {formatDateValue(rem.fecha ?? rem.createdAt)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* PASO 1: Encabezado del remito */}
      {!activeRemito && canCrearRemito && (
        <SectionCard
          title="Paso 1 — Encabezado del remito"
          subtitle="La Orden de Compra y el Proveedor son opcionales: podés asociar una existente, crearla aquí mismo o continuar sin OC."
        >
          <div className="space-y-4">
            <ErrorMessage
              message={
                headerError || extractErrorMessage(remitosPendientes.error)
              }
            />

            {canVerOrdenCompra && (
              <div className="space-y-3 rounded border border-outline-variant bg-surface-container-low/60 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-on-surface">
                      Orden de compra (opcional)
                    </p>
                    <p className="text-[11px] text-on-surface-variant">
                      Si ingresás insumos por una compra, seleccioná una OC
                      vigente o creala sin salir de esta vista.
                    </p>
                  </div>
                  {canCrearOrdenCompra && (
                    <button
                      type="button"
                      onClick={() => setShowInlineOC((prev) => !prev)}
                      className="inline-flex h-8 items-center gap-1 rounded border border-primary bg-surface px-2.5 text-xs font-semibold text-primary hover:bg-primary-container"
                    >
                      <i
                        className={`bi ${showInlineOC ? "bi-x-lg" : "bi-plus-lg"}`}
                        aria-hidden="true"
                      />
                      <span>
                        {showInlineOC
                          ? "Cerrar nueva OC"
                          : "+ Nueva orden de compra"}
                      </span>
                    </button>
                  )}
                </div>

                <SearchableSelect
                  value={headerForm.ordenCompraId}
                  onChange={(val) =>
                    setHeaderForm((prev) => ({ ...prev, ordenCompraId: val }))
                  }
                  options={ordenesCompraOptions}
                  placeholder={
                    ordenesCompra.loading
                      ? "Cargando órdenes de compra vigentes..."
                      : "Dejar sin OC o seleccionar una OC vigente..."
                  }
                  emptyMessage="Sin órdenes de compra vigentes"
                  disabled={ordenesCompra.loading || remitosPendientes.mutating}
                />

                {showInlineOC && canCrearOrdenCompra && (
                  <InlineOrdenCompraCreator
                    onCancel={() => setShowInlineOC(false)}
                    onCreated={(createdOcId) => {
                      if (createdOcId) {
                        setHeaderForm((prev) => ({
                          ...prev,
                          ordenCompraId: createdOcId,
                        }));
                      }
                      setShowInlineOC(false);
                      ordenesCompra
                        .fetchAll(undefined, { force: true })
                        .catch(() => {});
                    }}
                  />
                )}
              </div>
            )}

            <div
              role="note"
              className="flex items-start gap-2 rounded border border-outline-variant bg-surface-container-low/70 px-3 py-2 text-[11px] text-on-surface-variant"
            >
              <i
                className="bi bi-info-circle mt-0.5 shrink-0 text-primary"
                aria-hidden="true"
              />
              <p>
                <strong className="text-on-surface">
                  Trazabilidad del remito:
                </strong>{" "}
                todo remito registra dos responsables internos para la cadena de
                custodia —{" "}
                <strong className="text-on-surface">Emisor</strong> (siempre es
                el usuario autenticado que emite el comprobante) y{" "}
                <strong className="text-on-surface">Receptor</strong> (quién
                recibe físicamente y da conformidad; en ingresos por compra,
                quien recibe en depósito).
              </p>
            </div>

            {!authEmpleadoId && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded border border-warning/40 bg-warning-container px-3 py-2 text-xs text-on-warning-container"
              >
                <i
                  className="bi bi-exclamation-triangle-fill mt-0.5 shrink-0"
                  aria-hidden="true"
                />
                <span>
                  Tu usuario no tiene un empleado vinculado; no es posible
                  emitir remitos.
                </span>
              </div>
            )}

            <form
              onSubmit={handleCreateRemito}
              className="grid gap-3 md:grid-cols-4"
            >
              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-on-surface-variant">
                  Número de remito *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej. REM-INS-2026-001"
                  value={headerForm.numero}
                  onChange={(e) =>
                    setHeaderForm((prev) => ({
                      ...prev,
                      numero: e.target.value,
                    }))
                  }
                  className="h-9 rounded border border-outline bg-surface px-2.5 text-xs focus-ring"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-on-surface-variant">
                  Fecha
                </label>
                <input
                  type="date"
                  value={headerForm.fecha}
                  onChange={(e) =>
                    setHeaderForm((prev) => ({
                      ...prev,
                      fecha: e.target.value,
                    }))
                  }
                  className="h-9 rounded border border-outline bg-surface px-2.5 text-xs focus-ring"
                />
              </div>

              <div className="flex flex-col gap-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
                  <span>Emisor (usuario logueado)</span>
                  <span
                    title="El emisor es siempre el usuario autenticado que emite el comprobante y no puede modificarse."
                    className="cursor-help text-on-surface-variant"
                    aria-label="Información sobre Emisor y Receptor"
                  >
                    <i className="bi bi-info-circle" aria-hidden="true" />
                  </span>
                </span>
                <div className="flex h-9 items-center gap-1.5 rounded border border-outline-variant bg-surface-container-low px-2.5 text-xs text-on-surface">
                  <i
                    className="bi bi-person-lock shrink-0 text-on-surface-variant"
                    aria-hidden="true"
                  />
                  <span className="truncate font-medium">{emisorLabel}</span>
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-on-surface-variant">
                  <span>Empleado receptor *</span>
                  <span
                    title="Quién recibe físicamente el insumo y da conformidad. En ingresos por compra, corresponde a quien recibe en depósito."
                    className="cursor-help text-on-surface-variant"
                    aria-label="Información sobre Emisor y Receptor"
                  >
                    <i className="bi bi-info-circle" aria-hidden="true" />
                  </span>
                </label>
                <SearchableSelect
                  value={headerForm.empleadoReceptorId}
                  onChange={(val) =>
                    setHeaderForm((prev) => ({
                      ...prev,
                      empleadoReceptorId: val,
                    }))
                  }
                  options={empleadosOptions}
                  placeholder="Seleccionar receptor..."
                  emptyMessage="Sin empleados coincidentes"
                  required
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-medium text-on-surface-variant">
                  Remito proveedor (opcional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  placeholder="Ej. R-0001-00004512"
                  value={headerForm.remitoProveedor}
                  onChange={(e) =>
                    setHeaderForm((prev) => ({
                      ...prev,
                      remitoProveedor: e.target.value,
                    }))
                  }
                  className="h-9 rounded border border-outline bg-surface px-2.5 text-xs focus-ring"
                />
              </div>

              <div className="flex flex-col gap-1 md:col-span-3">
                <label className="text-xs font-medium text-on-surface-variant">
                  Observaciones (opcional)
                </label>
                <input
                  type="text"
                  placeholder="Notas sobre el ingreso, entrega o movimiento"
                  value={headerForm.observaciones}
                  onChange={(e) =>
                    setHeaderForm((prev) => ({
                      ...prev,
                      observaciones: e.target.value,
                    }))
                  }
                  className="h-9 rounded border border-outline bg-surface px-2.5 text-xs focus-ring"
                />
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-outline-variant pt-3 md:col-span-4">
                <button
                  type="submit"
                  disabled={remitosPendientes.mutating || !authEmpleadoId}
                  className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring disabled:opacity-50"
                >
                  {remitosPendientes.mutating ? (
                    <ButtonSpinner />
                  ) : (
                    <i
                      className="bi bi-arrow-right-circle"
                      aria-hidden="true"
                    />
                  )}
                  <span>Crear remito y pasar a cargar renglones</span>
                </button>
              </div>
            </form>
          </div>
        </SectionCard>
      )}

      {/* PASO 2 & PASO 3: Renglones y confirmación del remito activo */}
      {activeRemito && (
        <>
          <SectionCard
            title={`Paso 2 — Cargar renglones en ${activeRemito.numero || `Remito #${activeRemitoId}`}`}
            subtitle="Agregá uno o más renglones de insumos. Los campos se adaptan automáticamente según el tipo de operación."
            actions={
              <div className="flex items-center gap-2">
                <span
                  className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                    REMITO_ESTADO_BADGE_CLASSES[
                      activeRemito.estado || "PENDIENTE"
                    ]
                  }`}
                >
                  {activeRemito.estado || "PENDIENTE"}
                </span>
                <button
                  type="button"
                  onClick={handleStartNewRemito}
                  className="rounded border border-outline bg-surface px-2.5 py-1 text-xs hover:bg-surface-container"
                >
                  Cambiar a Nuevo
                </button>
              </div>
            }
          >
            <div className="space-y-4">
              <dl className="grid gap-2 rounded border border-outline-variant bg-surface-container-low/60 p-3 text-xs sm:grid-cols-4">
                <div>
                  <dt className="text-[11px] text-on-surface-variant">Fecha</dt>
                  <dd className="font-medium">
                    {formatDateValue(
                      activeRemito.fecha ?? activeRemito.createdAt,
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-on-surface-variant">
                    Emisor
                  </dt>
                  <dd className="font-medium">
                    {formatEmpleadoNombre(
                      activeRemito.empleadoEmisor ??
                        empleadosById.get(
                          String(activeRemito.empleadoEmisorId ?? ""),
                        ),
                      activeRemito.empleadoEmisorId,
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-on-surface-variant">
                    Receptor
                  </dt>
                  <dd className="font-medium">
                    {formatEmpleadoNombre(
                      activeRemito.empleadoReceptor ??
                        empleadosById.get(
                          String(activeRemito.empleadoReceptorId ?? ""),
                        ),
                      activeRemito.empleadoReceptorId,
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-on-surface-variant">
                    OC / Remito prov.
                  </dt>
                  <dd className="font-medium">
                    {[
                      activeRemito.ordenCompra?.numero ||
                        (activeRemito.ordenCompraId
                          ? `OC #${activeRemito.ordenCompraId}`
                          : null),
                      activeRemito.remitoProveedor,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </dd>
                </div>
              </dl>

              <ErrorMessage
                message={lineError || extractErrorMessage(detalles.error)}
              />

              {canCrearDetalle && showInlineInsumo && canCrearInsumo && (
                <form
                  onSubmit={handleCrearInsumoInline}
                  className="space-y-3 rounded border border-primary/30 bg-surface-container-low p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-on-surface">
                      Alta rápida de insumo (sin salir del remito)
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowInlineInsumo(false)}
                      className="text-[11px] text-on-surface-variant hover:underline"
                    >
                      Cancelar
                    </button>
                  </div>
                  {quickInsumoError && (
                    <p className="text-xs text-error">{quickInsumoError}</p>
                  )}
                  <div className="grid gap-3 md:grid-cols-4">
                    <InsumoFormFields
                      form={quickInsumoForm}
                      setForm={setQuickInsumoForm}
                      categorias={categorias}
                      marcas={marcas}
                      modelos={modelos}
                      disabled={insumos.mutating}
                      showActivo={false}
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowInlineInsumo(false)}
                      className="h-8 rounded border border-outline bg-surface px-3 text-xs"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={insumos.mutating}
                      className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-3 text-xs font-semibold text-on-primary disabled:opacity-50"
                    >
                      {insumos.mutating && <ButtonSpinner />}
                      <span>Crear y seleccionar insumo</span>
                    </button>
                  </div>
                </form>
              )}

              {canCrearDetalle && (
                <form
                  onSubmit={handleAgregarLinea}
                  className="grid gap-3 border-b border-outline-variant pb-4 md:grid-cols-4"
                >
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-medium text-on-surface-variant">
                      Tipo de operación *
                    </label>
                    <select
                      value={lineForm.tipoOperacion}
                      onChange={(e) =>
                        handleTipoOperacionChange(e.target.value)
                      }
                      className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                      required
                    >
                      {TIPO_OPERACION_REMITO_INSUMO_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1 md:col-span-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-on-surface-variant">
                        Insumo *
                      </label>
                      {canCrearInsumo && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowInlineInsumo((prev) => !prev);
                            setQuickInsumoError("");
                          }}
                          className="text-[11px] font-semibold text-primary hover:underline"
                        >
                          {showInlineInsumo
                            ? "Cerrar nuevo insumo"
                            : "+ Nuevo insumo"}
                        </button>
                      )}
                    </div>
                    <SearchableSelect
                      value={lineForm.insumoId}
                      onChange={(val) =>
                        setLineForm((prev) => ({ ...prev, insumoId: val }))
                      }
                      options={insumosOptions}
                      placeholder="Buscar y seleccionar insumo..."
                      emptyMessage="Sin insumos coincidentes"
                      required
                    />
                  </div>

                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-medium text-on-surface-variant">
                      Cantidad *
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={lineForm.cantidad}
                      onChange={(e) =>
                        setLineForm((prev) => ({
                          ...prev,
                          cantidad: e.target.value,
                        }))
                      }
                      className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                      required
                    />
                  </div>

                  {showUbicacionOrigen && (
                    <div className="flex flex-col gap-1 md:col-span-2">
                      <label className="text-xs font-medium text-on-surface-variant">
                        Ubicación origen *
                      </label>
                      <SearchableSelect
                        value={lineForm.ubicacionAnteriorId}
                        onChange={(val) =>
                          setLineForm((prev) => ({
                            ...prev,
                            ubicacionAnteriorId: val,
                          }))
                        }
                        options={ubicacionesOptions}
                        placeholder="Seleccionar ubicación origen..."
                        emptyMessage="Sin ubicaciones coincidentes"
                        required
                      />
                    </div>
                  )}

                  {showUbicacionDestino && (
                    <div className="flex flex-col gap-1 md:col-span-2">
                      <label className="text-xs font-medium text-on-surface-variant">
                        Ubicación destino *
                      </label>
                      <SearchableSelect
                        value={lineForm.ubicacionNuevaId}
                        onChange={(val) =>
                          setLineForm((prev) => ({
                            ...prev,
                            ubicacionNuevaId: val,
                          }))
                        }
                        options={ubicacionesOptions}
                        placeholder="Seleccionar ubicación destino..."
                        emptyMessage="Sin ubicaciones coincidentes"
                        required
                      />
                    </div>
                  )}

                  {showDestinatario && (
                    <>
                      <div className="flex flex-col gap-1">
                        <label className="text-xs font-medium text-on-surface-variant">
                          Destinatario{" "}
                          {destinatarioObligatorio ? "*" : "(opcional)"}
                        </label>
                        <select
                          value={lineForm.tipoDestinatario}
                          onChange={(e) =>
                            handleTipoDestinatarioChange(e.target.value)
                          }
                          className="h-9 rounded border border-outline bg-surface px-2 text-xs"
                          required={destinatarioObligatorio}
                        >
                          {!destinatarioObligatorio && (
                            <option value="ninguno">Sin destinatario</option>
                          )}
                          <option value="empleado">Empleado</option>
                          <option value="oficina">Oficina</option>
                          <option value="direccion">Dirección</option>
                        </select>
                      </div>

                      {lineForm.tipoDestinatario === "empleado" && (
                        <div className="flex flex-col gap-1">
                          <label className="text-xs font-medium text-on-surface-variant">
                            Empleado destino{" "}
                            {destinatarioObligatorio ? "*" : ""}
                          </label>
                          <SearchableSelect
                            value={lineForm.empleadoDestinoId}
                            onChange={(val) =>
                              setLineForm((prev) => ({
                                ...prev,
                                empleadoDestinoId: val,
                              }))
                            }
                            options={empleadosOptions}
                            placeholder="Seleccionar empleado..."
                            emptyMessage="Sin empleados coincidentes"
                            required={destinatarioObligatorio}
                          />
                        </div>
                      )}

                      {lineForm.tipoDestinatario === "oficina" && (
                        <div className="flex flex-col gap-1">
                          <label className="text-xs font-medium text-on-surface-variant">
                            Oficina destino {destinatarioObligatorio ? "*" : ""}
                          </label>
                          <SearchableSelect
                            value={lineForm.oficinaDestinoId}
                            onChange={(val) =>
                              setLineForm((prev) => ({
                                ...prev,
                                oficinaDestinoId: val,
                              }))
                            }
                            options={oficinasOptions}
                            placeholder="Seleccionar oficina..."
                            emptyMessage="Sin oficinas coincidentes"
                            required={destinatarioObligatorio}
                          />
                        </div>
                      )}

                      {lineForm.tipoDestinatario === "direccion" && (
                        <div className="flex flex-col gap-1">
                          <label className="text-xs font-medium text-on-surface-variant">
                            Dirección destino{" "}
                            {destinatarioObligatorio ? "*" : ""}
                          </label>
                          <SearchableSelect
                            value={lineForm.direccionDestinoId}
                            onChange={(val) =>
                              setLineForm((prev) => ({
                                ...prev,
                                direccionDestinoId: val,
                              }))
                            }
                            options={direccionesOptions}
                            placeholder="Seleccionar dirección..."
                            emptyMessage="Sin direcciones coincidentes"
                            required={destinatarioObligatorio}
                          />
                        </div>
                      )}
                    </>
                  )}

                  <div className="flex flex-col gap-1 md:col-span-3">
                    <label className="text-xs font-medium text-on-surface-variant">
                      Observaciones del renglón (opcional)
                    </label>
                    <input
                      type="text"
                      placeholder="Detalle adicional de este ítem"
                      value={lineForm.observaciones}
                      onChange={(e) =>
                        setLineForm((prev) => ({
                          ...prev,
                          observaciones: e.target.value,
                        }))
                      }
                      className="h-9 rounded border border-outline bg-surface px-2.5 text-xs"
                    />
                  </div>

                  <div className="flex items-end">
                    <button
                      type="submit"
                      disabled={detalles.mutating}
                      className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50"
                    >
                      {detalles.mutating ? (
                        <ButtonSpinner />
                      ) : (
                        <i className="bi bi-plus-lg" aria-hidden="true" />
                      )}
                      <span>Agregar renglón</span>
                    </button>
                  </div>
                </form>
              )}

              <DataTable
                rows={activeDetalles}
                loading={loadingDetalles || detalles.loading}
                emptyMessage="Todavía no agregaste renglones a este remito."
                columns={[
                  {
                    key: "tipoOperacion",
                    header: "Operación",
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
                  {
                    key: "insumo",
                    header: "Insumo",
                    render: (r) =>
                      formatInsumoNombre(
                        r.insumo ?? insumosById.get(String(r.insumoId ?? "")),
                        r.insumoId,
                      ),
                  },
                  {
                    key: "cantidad",
                    header: "Cantidad",
                    render: (r) => (
                      <span className="font-semibold">{r.cantidad}</span>
                    ),
                  },
                  {
                    key: "trayecto",
                    header: "Origen -> Destino",
                    render: (r) => {
                      const origen = r.ubicacionAnteriorId
                        ? formatUbicacionNombre(
                            r.ubicacionAnterior ??
                              ubicacionesById.get(
                                String(r.ubicacionAnteriorId),
                              ),
                            r.ubicacionAnteriorId,
                          )
                        : "—";
                      const destino = r.ubicacionNuevaId
                        ? formatUbicacionNombre(
                            r.ubicacionNueva ??
                              ubicacionesById.get(String(r.ubicacionNuevaId)),
                            r.ubicacionNuevaId,
                          )
                        : formatDestinatario(r);
                      return `${origen} -> ${destino}`;
                    },
                  },
                  {
                    key: "observaciones",
                    header: "Observaciones",
                    render: (r) => r.observaciones || "—",
                  },
                ]}
                renderActions={
                  canBorrarDetalle
                    ? (r) => (
                        <button
                          type="button"
                          onClick={() => handleQuitarLinea(getEntityId(r))}
                          disabled={detalles.mutating}
                          className="rounded border border-error px-2 py-1 text-xs text-error hover:bg-error/10 disabled:opacity-50"
                        >
                          Quitar
                        </button>
                      )
                    : undefined
                }
              />

              {/* PASO 3: Confirmar o Anular */}
              {(canConfirmarRemito || canAnularRemito) && (
                <div className="flex flex-col justify-between gap-3 rounded-lg border border-primary/30 bg-primary-container/30 p-4 sm:flex-row sm:items-center">
                  <div className="space-y-0.5 text-xs">
                    <p className="font-semibold text-on-surface">
                      Paso 3 — Confirmar remito ({activeDetalles.length}{" "}
                      renglón/es)
                    </p>
                    <p className="text-on-surface-variant">
                      Al confirmar, el remito se cierra y actualiza el stock y
                      el historial de movimientos automáticamente.
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {canAnularRemito && (
                      <button
                        type="button"
                        onClick={handleAnularRemito}
                        disabled={remitosPendientes.mutating}
                        className="inline-flex h-9 items-center gap-1.5 rounded border border-error bg-surface px-3 text-xs font-medium text-error hover:bg-error/10 disabled:opacity-50"
                      >
                        <i className="bi bi-x-circle" aria-hidden="true" />
                        <span>Anular remito</span>
                      </button>
                    )}
                    {canConfirmarRemito && (
                      <button
                        type="button"
                        onClick={handleConfirmarRemito}
                        disabled={
                          remitosPendientes.mutating ||
                          loadingDetalles ||
                          activeDetalles.length === 0
                        }
                        className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring disabled:opacity-50"
                      >
                        {remitosPendientes.mutating ? (
                          <ButtonSpinner />
                        ) : (
                          <i className="bi bi-check2-circle" aria-hidden="true" />
                        )}
                        <span>Confirmar remito y actualizar stock</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          </SectionCard>
        </>
      )}
    </div>
  );
}
