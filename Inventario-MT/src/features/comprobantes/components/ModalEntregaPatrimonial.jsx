// Flujo modal unificado para entregar uno o varios bienes patrimoniales y emitir su comprobante PDF al instante.
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useDireccion, useEmpleado, useOficina } from "@/hooks";
import { bienService } from "@/services/inventario/bienService";
import { adscripcionEmpleadoService } from "@/services/organizacion/adscripcionEmpleadoService";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { TIPOS_DESTINATARIO_ASIGNACION } from "@/domain/patrimonioConstants";
import { queryKeys } from "@/lib/queryClient";
import {
  extractErrorMessage,
  formatBienOption,
  getEntityId,
} from "@/lib/formatters";
import { normalizeCollection } from "@/features/ui-mode";
import {
  isVigenteRecord,
  selectReferenteDireccion,
} from "@/components/Explorer/explorerUtils";
import ErrorMessage from "@/components/ErrorMessage";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import SearchableSelect from "@/components/base/SearchableSelect";
import { showSuccess } from "@/utils/alerts";
import ModalBase from "@/features/comprobantes/components/ModalBase";
import ComprobanteResumenPanel from "@/features/comprobantes/components/ComprobanteResumenPanel";
import UbicacionFisicaPicker from "@/features/comprobantes/components/UbicacionFisicaPicker";
import {
  obtenerResponsablesVigentesOficina,
  registrarEntregaPatrimonial,
  resolverComprobanteParaImpresion,
} from "@/features/comprobantes/services/operacionPatrimonialService";

const DESTINATARIO_LABELS = Object.freeze({
  EMPLEADO: "Empleado",
  OFICINA: "Oficina",
  DIRECCION: "Dirección",
});

function extractBienesList(raw) {
  const payload = raw?.payload ?? raw;
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.rows)) return payload.rows;
  return [];
}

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

function invalidateEntregaCaches(queryClient) {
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

function ModalEntregaPatrimonialBody({
  onClose,
  bienPreseleccionado = null,
  empleadoPreseleccionado = null,
  oficinaPreseleccionada = null,
  direccionPreseleccionada = null,
  onSuccess,
}) {
  const queryClient = useQueryClient();
  const { user, can } = useAuth();

  const initialTipoDestinatario = empleadoPreseleccionado
    ? "EMPLEADO"
    : oficinaPreseleccionada
      ? "OFICINA"
      : direccionPreseleccionada
        ? "DIRECCION"
        : "EMPLEADO";

  const initialDestinatarioId = empleadoPreseleccionado
    ? String(getEntityId(empleadoPreseleccionado))
    : oficinaPreseleccionada
      ? String(getEntityId(oficinaPreseleccionada))
      : direccionPreseleccionada
        ? String(getEntityId(direccionPreseleccionada))
        : "";

  const destinatarioBloqueado = Boolean(
    empleadoPreseleccionado ||
    oficinaPreseleccionada ||
    direccionPreseleccionada,
  );

  const preselectedBienId = bienPreseleccionado
    ? String(getEntityId(bienPreseleccionado))
    : "";

  const [selectedBienIds, setSelectedBienIds] = useState(() =>
    preselectedBienId ? [preselectedBienId] : [],
  );
  const [selectedBienesCache, setSelectedBienesCache] = useState(() =>
    bienPreseleccionado && preselectedBienId
      ? { [preselectedBienId]: bienPreseleccionado }
      : {},
  );
  const [mostrarSelectorAdicional, setMostrarSelectorAdicional] = useState(
    () => !preselectedBienId,
  );
  const [busquedaBien, setBusquedaBien] = useState("");
  const [debouncedBusquedaBien, setDebouncedBusquedaBien] = useState("");
  const [mostrarPrimerosDisponibles, setMostrarPrimerosDisponibles] =
    useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedBusquedaBien(busquedaBien.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [busquedaBien]);

  const [tipoDestinatario, setTipoDestinatario] = useState(
    initialTipoDestinatario,
  );
  const [destinatarioId, setDestinatarioId] = useState(initialDestinatarioId);
  const empleadoEmisorId = getAuthenticatedEmpleadoId(user);
  const [manualReceptorId, setManualReceptorId] = useState("");
  const [ubicacionNuevaId, setUbicacionNuevaId] = useState("");
  const [ubicacionNuevaObj, setUbicacionNuevaObj] = useState(null);
  const [requiereUbicacionManual, setRequiereUbicacionManual] = useState(false);
  const [fechaDesde, setFechaDesde] = useState(() => getTodayLocalIsoDate());
  const [observaciones, setObservaciones] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [comprobanteListo, setComprobanteListo] = useState(null);

  const puedeVerBienes = can(permiso(ACCIONES.VER, RECURSOS.BIEN));
  const puedeVerEmpleados = can(permiso(ACCIONES.VER, RECURSOS.EMPLEADO));
  const puedeVerOficinas = can(permiso(ACCIONES.VER, RECURSOS.OFICINA));
  const puedeVerDirecciones = can(permiso(ACCIONES.VER, RECURSOS.DIRECCION));

  const puedeEmitirRemito =
    can(permiso(ACCIONES.CREAR, RECURSOS.REMITO)) &&
    can(permiso(ACCIONES.CREAR, RECURSOS.REMITO_DETALLE)) &&
    can(permiso(ACCIONES.EDITAR, RECURSOS.REMITO));

  const hasBusquedaBien = debouncedBusquedaBien.length >= 2;
  const shouldFetchBienesDisponibles = Boolean(
    mostrarSelectorAdicional &&
    puedeVerBienes &&
    (hasBusquedaBien || mostrarPrimerosDisponibles),
  );

  const bienesDisponiblesParams = useMemo(
    () => ({
      estado: "DISPONIBLE",
      page: 1,
      limit: 15,
      ...(hasBusquedaBien
        ? {
            numeroPatrimonio__contains: debouncedBusquedaBien,
            mtEquipo__contains: debouncedBusquedaBien,
            numeroSerie__contains: debouncedBusquedaBien,
            descripcion__contains: debouncedBusquedaBien,
          }
        : {}),
    }),
    [hasBusquedaBien, debouncedBusquedaBien],
  );

  const bienesDisponiblesQuery = useQuery({
    queryKey: queryKeys.list("bien", bienesDisponiblesParams, "getAll"),
    queryFn: ({ signal }) =>
      bienService.getAll(bienesDisponiblesParams, { signal }),
    enabled: shouldFetchBienesDisponibles,
  });

  const bienesDisponiblesList = useMemo(
    () => extractBienesList(bienesDisponiblesQuery.data),
    [bienesDisponiblesQuery.data],
  );

  const empleados = useEmpleado({
    autoFetch: puedeVerEmpleados,
    initialParams: { activo: true, noPagination: true },
  });
  const oficinas = useOficina({
    autoFetch: puedeVerOficinas && !destinatarioBloqueado,
    initialParams: { activo: true, noPagination: true },
  });
  const direcciones = useDireccion({
    autoFetch: puedeVerDirecciones && !destinatarioBloqueado,
    initialParams: { activo: true, noPagination: true },
  });

  const effectiveOficinaId =
    tipoDestinatario === "OFICINA" ? destinatarioId : "";
  const effectiveDireccionId =
    tipoDestinatario === "DIRECCION" ? destinatarioId : "";

  const selectedOficina = useMemo(() => {
    if (tipoDestinatario !== "OFICINA" || !destinatarioId) return null;
    if (
      oficinaPreseleccionada &&
      String(getEntityId(oficinaPreseleccionada)) === String(destinatarioId)
    ) {
      return oficinaPreseleccionada;
    }
    return (
      oficinas.data.find(
        (ofi) => String(getEntityId(ofi)) === String(destinatarioId),
      ) ||
      oficinaPreseleccionada ||
      null
    );
  }, [tipoDestinatario, destinatarioId, oficinaPreseleccionada, oficinas.data]);

  const selectedOficinaDireccionId = useMemo(() => {
    if (!selectedOficina) return "";
    const raw =
      selectedOficina.direccionId ??
      selectedOficina.direccion_id ??
      getEntityId(selectedOficina.direccion);
    return raw !== "" && raw != null ? String(raw) : "";
  }, [selectedOficina]);

  const responsablesOficinaQuery = useQuery({
    queryKey: queryKeys.custom(
      "responsabilidadoficina",
      "vigentes-oficina",
      String(effectiveOficinaId),
    ),
    queryFn: ({ signal }) =>
      obtenerResponsablesVigentesOficina(effectiveOficinaId, { signal }),
    enabled: Boolean(effectiveOficinaId),
    staleTime: 1000 * 30,
  });

  const responsablesVigentes = useMemo(
    () => responsablesOficinaQuery.data ?? [],
    [responsablesOficinaQuery.data],
  );

  const effectiveDireccionIdForAdscriptos = useMemo(() => {
    if (tipoDestinatario === "DIRECCION") {
      return effectiveDireccionId;
    }
    if (
      tipoDestinatario === "OFICINA" &&
      selectedOficinaDireccionId &&
      !responsablesOficinaQuery.isLoading &&
      responsablesVigentes.length === 0
    ) {
      return selectedOficinaDireccionId;
    }
    return "";
  }, [
    tipoDestinatario,
    effectiveDireccionId,
    selectedOficinaDireccionId,
    responsablesOficinaQuery.isLoading,
    responsablesVigentes.length,
  ]);

  const adscriptosDireccionQuery = useQuery({
    queryKey: queryKeys.custom("adscripcionempleado", "vigentes", {
      direccionId: String(effectiveDireccionIdForAdscriptos),
    }),
    queryFn: ({ signal }) =>
      adscripcionEmpleadoService.getVigentes(
        { direccionId: String(effectiveDireccionIdForAdscriptos) },
        { signal },
      ),
    enabled: Boolean(effectiveDireccionIdForAdscriptos),
    staleTime: 1000 * 30,
  });

  const adscriptosDireccionVigentes = useMemo(() => {
    if (!effectiveDireccionIdForAdscriptos) return [];
    const { items } = normalizeCollection(adscriptosDireccionQuery.data);
    return items.filter((a) => isVigenteRecord(a));
  }, [effectiveDireccionIdForAdscriptos, adscriptosDireccionQuery.data]);

  const referenteDireccion = useMemo(() => {
    if (!effectiveDireccionIdForAdscriptos) return null;
    return selectReferenteDireccion(
      adscriptosDireccionVigentes,
      effectiveDireccionIdForAdscriptos,
    );
  }, [effectiveDireccionIdForAdscriptos, adscriptosDireccionVigentes]);

  const defaultOficinaReceptorId = useMemo(() => {
    if (tipoDestinatario !== "OFICINA" || responsablesVigentes.length === 0) {
      return "";
    }
    const principal = responsablesVigentes[0];
    const empId = principal?.empleadoId ?? getEntityId(principal?.empleado);
    return empId ? String(empId) : "";
  }, [tipoDestinatario, responsablesVigentes]);

  const defaultDireccionReceptorId = useMemo(() => {
    if (!referenteDireccion) return "";
    const empId =
      referenteDireccion.empleadoId ??
      referenteDireccion.empleado_id ??
      getEntityId(referenteDireccion.empleado);
    return empId !== "" && empId != null ? String(empId) : "";
  }, [referenteDireccion]);

  const effectiveReceptorId =
    tipoDestinatario === "EMPLEADO"
      ? destinatarioId
      : manualReceptorId ||
        defaultOficinaReceptorId ||
        defaultDireccionReceptorId;

  const bienesDisponiblesMap = useMemo(() => {
    const map = new Map();
    for (const [k, val] of Object.entries(selectedBienesCache)) {
      if (val) map.set(k, val);
    }
    if (bienPreseleccionado && preselectedBienId) {
      map.set(preselectedBienId, bienPreseleccionado);
    }
    for (const b of bienesDisponiblesList) {
      const bId = String(getEntityId(b));
      if (bId) map.set(bId, b);
    }
    return map;
  }, [
    selectedBienesCache,
    bienPreseleccionado,
    preselectedBienId,
    bienesDisponiblesList,
  ]);

  const bienesFiltrados = useMemo(
    () =>
      bienesDisponiblesList.filter(
        (b) => !b.estado || b.estado === "DISPONIBLE",
      ),
    [bienesDisponiblesList],
  );

  const empleadoMap = useMemo(() => {
    const map = new Map();
    if (empleadoPreseleccionado) {
      map.set(
        String(getEntityId(empleadoPreseleccionado)),
        empleadoPreseleccionado,
      );
    }
    for (const emp of empleados.data) {
      map.set(String(getEntityId(emp)), emp);
    }
    return map;
  }, [empleadoPreseleccionado, empleados.data]);

  const oficinaMap = useMemo(() => {
    const map = new Map();
    if (oficinaPreseleccionada) {
      map.set(
        String(getEntityId(oficinaPreseleccionada)),
        oficinaPreseleccionada,
      );
    }
    for (const ofi of oficinas.data) {
      map.set(String(getEntityId(ofi)), ofi);
    }
    return map;
  }, [oficinaPreseleccionada, oficinas.data]);

  const direccionMap = useMemo(() => {
    const map = new Map();
    if (direccionPreseleccionada) {
      map.set(
        String(getEntityId(direccionPreseleccionada)),
        direccionPreseleccionada,
      );
    }
    for (const dir of direcciones.data) {
      map.set(String(getEntityId(dir)), dir);
    }
    return map;
  }, [direccionPreseleccionada, direcciones.data]);

  const ubicacionMap = useMemo(() => {
    const map = new Map();
    if (ubicacionNuevaObj && ubicacionNuevaId) {
      map.set(String(ubicacionNuevaId), ubicacionNuevaObj);
    }
    if (oficinaPreseleccionada?.ubicacion) {
      const uId = String(getEntityId(oficinaPreseleccionada.ubicacion));
      if (uId) map.set(uId, oficinaPreseleccionada.ubicacion);
    }
    return map;
  }, [ubicacionNuevaObj, ubicacionNuevaId, oficinaPreseleccionada]);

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

  const oficinasOptions = useMemo(
    () =>
      oficinas.data.map((ofi) => {
        const oId = getEntityId(ofi);
        return {
          value: String(oId),
          label: ofi.nombre || `Oficina #${oId}`,
          sublabel: [ofi.direccion?.nombre, ofi.ubicacion?.nombre]
            .filter(Boolean)
            .join(" · "),
        };
      }),
    [oficinas.data],
  );

  const direccionesOptions = useMemo(
    () =>
      direcciones.data.map((dir) => {
        const dId = getEntityId(dir);
        return {
          value: String(dId),
          label: dir.nombre || `Dirección #${dId}`,
        };
      }),
    [direcciones.data],
  );

  const responsablesOficinaOptions = useMemo(() => {
    const seen = new Set();
    const priority = [];
    for (const r of responsablesVigentes) {
      const eId = String(r?.empleadoId ?? getEntityId(r?.empleado) ?? "");
      if (!eId || seen.has(eId)) continue;
      seen.add(eId);
      const emp = r.empleado || empleadoMap.get(eId);
      const nombre = emp
        ? [emp.apellido, emp.nombre].filter(Boolean).join(", ")
        : `Empleado #${eId}`;
      priority.push({
        value: eId,
        label: `${nombre} (Responsable vigente)`,
        sublabel:
          r.cargoResponsabilidad || emp?.cargo || "Responsable de oficina",
      });
    }
    if (
      responsablesVigentes.length === 0 &&
      tipoDestinatario === "OFICINA" &&
      referenteDireccion
    ) {
      const eId = String(
        referenteDireccion.empleadoId ??
          referenteDireccion.empleado_id ??
          getEntityId(referenteDireccion.empleado) ??
          "",
      );
      if (eId && !seen.has(eId)) {
        seen.add(eId);
        const emp = referenteDireccion.empleado || empleadoMap.get(eId);
        const nombre = emp
          ? [emp.apellido, emp.nombre].filter(Boolean).join(", ")
          : `Empleado #${eId}`;
        priority.push({
          value: eId,
          label: `${nombre} (Responsable de Dirección)`,
          sublabel:
            referenteDireccion.cargo ||
            referenteDireccion.funcion ||
            emp?.cargo ||
            "Responsable de Dirección",
        });
      }
    }
    const others = empleadosOptions.filter((opt) => !seen.has(opt.value));
    return [...priority, ...others];
  }, [
    responsablesVigentes,
    tipoDestinatario,
    referenteDireccion,
    empleadoMap,
    empleadosOptions,
  ]);

  function toggleBienSeleccionado(bienIdStr, bienObj = null) {
    if (
      preselectedBienId &&
      bienIdStr === preselectedBienId &&
      selectedBienIds.length === 1
    ) {
      return;
    }
    if (bienObj) {
      setSelectedBienesCache((prev) => ({ ...prev, [bienIdStr]: bienObj }));
    }
    setSelectedBienIds((prev) =>
      prev.includes(bienIdStr)
        ? prev.filter((item) => item !== bienIdStr)
        : [...prev, bienIdStr],
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    if (selectedBienIds.length === 0) {
      setFormError(
        "Seleccione al menos un bien patrimonial disponible para registrar la entrega.",
      );
      return;
    }

    if (!destinatarioId) {
      setFormError(
        `Seleccione ${
          tipoDestinatario === "EMPLEADO"
            ? "el empleado destinatario"
            : tipoDestinatario === "OFICINA"
              ? "la oficina destinataria"
              : "la dirección destinataria"
        } de la entrega.`,
      );
      return;
    }

    if (tipoDestinatario === "DIRECCION" && !ubicacionNuevaId) {
      setFormError(
        "Las entregas a una Dirección requieren indicar la ubicación física donde quedarán alojados los bienes.",
      );
      return;
    }

    const selectedBienesObjects = selectedBienIds.map(
      (bId) => bienesDisponiblesMap.get(String(bId)) || { id: bId },
    );

    const selectedOficinaObj =
      tipoDestinatario === "OFICINA"
        ? oficinaPreseleccionada ||
          oficinaMap.get(String(destinatarioId)) ||
          null
        : null;

    setSubmitting(true);
    try {
      const resultado = await registrarEntregaPatrimonial({
        bienes: selectedBienesObjects,
        empleadoId: tipoDestinatario === "EMPLEADO" ? destinatarioId : null,
        oficinaId: tipoDestinatario === "OFICINA" ? destinatarioId : null,
        direccionId: tipoDestinatario === "DIRECCION" ? destinatarioId : null,
        oficina: selectedOficinaObj,
        ubicacionNuevaId: ubicacionNuevaId || null,
        fechaDesde,
        empleadoEmisorId: empleadoEmisorId || null,
        empleadoReceptorId: effectiveReceptorId || null,
        responsableOficinaEmpleadoId:
          tipoDestinatario !== "EMPLEADO" ? effectiveReceptorId || null : null,
        observaciones,
        emitirRemito: puedeEmitirRemito,
      });

      await invalidateEntregaCaches(queryClient);

      const resolvedImpresion = await resolverComprobanteParaImpresion({
        remito: resultado.remito,
        remitoDetalles: resultado.remitoDetalles,
        asignacion: resultado.asignacion,
        asignaciones: resultado.asignaciones,
        bienes: selectedBienesObjects,
        tipoOperacion: "ASIGNACION",
        operadorPatrimonio: user,
        ubicacionOrigen: resultado.ubicacionOrigenId ?? null,
        ubicacionDestino:
          ubicacionNuevaObj ||
          ubicacionNuevaId ||
          resultado.ubicacionDestinoId ||
          selectedOficinaObj?.ubicacion ||
          selectedOficinaObj?.ubicacionId ||
          null,
        observaciones,
        catalogos: {
          empleados: empleadoMap,
          oficinas: oficinaMap,
          direcciones: direccionMap,
          ubicaciones: ubicacionMap,
          bienes: bienesDisponiblesMap,
          responsabilidadesOficina: responsablesVigentes,
        },
      });

      onSuccess?.(resultado);
      showSuccess(
        selectedBienesObjects.length === 1
          ? "Entrega patrimonial registrada"
          : `Entrega registrada (${selectedBienesObjects.length} bienes)`,
      );

      setComprobanteListo({
        actaData: resolvedImpresion.actaData,
        advertenciaRemito: resultado.advertenciaRemito || "",
      });
    } catch (err) {
      const msg = extractErrorMessage(err);
      if (/ubicacionNuevaId|adscripci[oó]n|ubicaci[oó]n/i.test(msg)) {
        setRequiereUbicacionManual(true);
      }
      setFormError(msg || "No se pudo completar el registro de la entrega.");
    } finally {
      setSubmitting(false);
    }
  }

  if (comprobanteListo) {
    return (
      <ModalBase
        open
        onClose={onClose}
        title="Comprobante de entrega listo para imprimir"
        subtitle="La custodia patrimonial ya fue asentada. Imprima o descargue el documento A4 para firma."
        maxWidthClass="max-w-3xl"
      >
        <ComprobanteResumenPanel
          actaData={comprobanteListo.actaData}
          mensajeExito="La entrega y asignación de custodia se registraron correctamente."
          advertenciaRemito={comprobanteListo.advertenciaRemito}
          primaryPrintLabel={
            comprobanteListo.actaData.esActaConstancia
              ? "Abrir / Imprimir Acta PDF"
              : "Abrir / Imprimir Remito PDF"
          }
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
      title="Registrar entrega de bienes patrimoniales"
      subtitle="Asigna la custodia exclusiva (empleado, oficina o dirección) y genera el comprobante documental listo para firmar."
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <ErrorMessage message={formError} />

        {/* 1. Bienes a entregar */}
        <div className="space-y-2 rounded border border-outline bg-surface-container-low p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-on-surface">
                1. Bienes a entregar ({selectedBienIds.length})
              </h3>
              <p className="text-[11px] text-on-surface-variant">
                Solo pueden entregarse bienes en estado Disponible. Puede
                incluir uno o varios activos en el mismo remito.
              </p>
            </div>
            {bienPreseleccionado && (
              <button
                type="button"
                onClick={() => setMostrarSelectorAdicional((prev) => !prev)}
                className="rounded border border-primary bg-surface px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary-container"
              >
                {mostrarSelectorAdicional
                  ? "Ocultar catálogo adicional"
                  : "+ Incluir otros bienes disponibles"}
              </button>
            )}
          </div>

          {/* Lista de bienes actualmente seleccionados */}
          {selectedBienIds.length > 0 && (
            <div className="divide-y divide-outline-variant rounded border border-outline-variant bg-surface text-xs">
              {selectedBienIds.map((bId) => {
                const bObj = bienesDisponiblesMap.get(String(bId));
                const formatted = bObj
                  ? formatBienOption(bObj)
                  : { label: `Bien #${bId}`, sublabel: "" };
                const esFijoUnico =
                  bId === preselectedBienId && selectedBienIds.length === 1;
                return (
                  <div
                    key={bId}
                    className="flex items-center justify-between gap-3 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-on-surface">
                        {formatted.label}
                      </p>
                      {formatted.sublabel && (
                        <p className="truncate text-[11px] text-on-surface-variant">
                          {formatted.sublabel}
                        </p>
                      )}
                    </div>
                    {!esFijoUnico && (
                      <button
                        type="button"
                        onClick={() => toggleBienSeleccionado(bId)}
                        className="shrink-0 rounded border border-outline px-2 py-0.5 text-[11px] text-on-surface-variant hover:border-error hover:text-error"
                      >
                        Quitar
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {mostrarSelectorAdicional && (
            <div className="space-y-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="search"
                  value={busquedaBien}
                  onChange={(e) => {
                    setBusquedaBien(e.target.value);
                    if (mostrarPrimerosDisponibles) {
                      setMostrarPrimerosDisponibles(false);
                    }
                  }}
                  placeholder="Escribí al menos 2 caracteres (Nº patrimonio, MT equipo, Nº serie o descripción)..."
                  className="h-9 min-w-0 flex-1 rounded border border-outline bg-surface px-2.5 text-xs text-on-surface placeholder:text-on-surface-variant/80"
                />
                {!hasBusquedaBien && (
                  <button
                    type="button"
                    onClick={() =>
                      setMostrarPrimerosDisponibles((prev) => !prev)
                    }
                    className="h-9 shrink-0 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container"
                  >
                    {mostrarPrimerosDisponibles
                      ? "Ocultar lista"
                      : "Ver primeros 15"}
                  </button>
                )}
              </div>

              {!shouldFetchBienesDisponibles ? (
                <p className="rounded border border-dashed border-outline bg-surface px-3 py-2.5 text-xs text-on-surface-variant">
                  Ingresá al menos 2 caracteres para buscar bienes disponibles o
                  usá &ldquo;Ver primeros 15&rdquo; para explorar sin filtro.
                </p>
              ) : (
                <div className="max-h-44 overflow-y-auto rounded border border-outline bg-surface">
                  {bienesDisponiblesQuery.isLoading ||
                  bienesDisponiblesQuery.isFetching ? (
                    <p className="px-3 py-3 text-xs text-on-surface-variant">
                      Consultando bienes disponibles...
                    </p>
                  ) : bienesDisponiblesQuery.error ? (
                    <p className="px-3 py-3 text-xs text-error">
                      {extractErrorMessage(bienesDisponiblesQuery.error)}
                    </p>
                  ) : bienesFiltrados.length === 0 ? (
                    <p className="px-3 py-3 text-xs text-on-surface-variant">
                      {hasBusquedaBien
                        ? "No hay bienes disponibles que coincidan con la búsqueda."
                        : "No hay bienes en estado Disponible para asignar."}
                    </p>
                  ) : (
                    <ul className="divide-y divide-outline-variant text-xs">
                      {bienesFiltrados.map((b) => {
                        const bId = String(getEntityId(b));
                        const checked = selectedBienIds.includes(bId);
                        const opt = formatBienOption(b);
                        return (
                          <li key={bId}>
                            <label className="flex cursor-pointer items-start gap-2.5 px-3 py-2 hover:bg-surface-container-low">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleBienSeleccionado(bId, b)}
                                className="mt-0.5 h-4 w-4 rounded border-outline accent-primary"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="font-medium text-on-surface">
                                  {opt.label}
                                </div>
                                {opt.sublabel && (
                                  <div className="text-[11px] text-on-surface-variant">
                                    {opt.sublabel}
                                  </div>
                                )}
                              </div>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 2. Destinatario de la custodia */}
        <div className="space-y-3 rounded border border-outline bg-surface-container-low p-3.5">
          <h3 className="text-xs font-semibold text-on-surface">
            2. Destinatario de la custodia y responsable firmante
          </h3>

          {destinatarioBloqueado ? (
            <div className="rounded border border-primary/30 bg-primary-container px-3 py-2 text-xs text-on-primary-container">
              <span className="font-semibold">
                {DESTINATARIO_LABELS[tipoDestinatario]} destinatario:
              </span>{" "}
              {empleadoPreseleccionado
                ? [
                    empleadoPreseleccionado.apellido,
                    empleadoPreseleccionado.nombre,
                  ]
                    .filter(Boolean)
                    .join(", ")
                : oficinaPreseleccionada
                  ? oficinaPreseleccionada.nombre
                  : direccionPreseleccionada?.nombre}
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1 text-xs">
                <span className="font-medium text-on-surface-variant">
                  Tipo de destinatario *
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {TIPOS_DESTINATARIO_ASIGNACION.map((tipo) => {
                    const active = tipoDestinatario === tipo;
                    return (
                      <button
                        key={tipo}
                        type="button"
                        onClick={() => {
                          setTipoDestinatario(tipo);
                          setDestinatarioId("");
                          setManualReceptorId("");
                          setRequiereUbicacionManual(false);
                        }}
                        className={`h-9 rounded border px-2 text-xs font-medium ${
                          active
                            ? "border-primary bg-primary text-on-primary"
                            : "border-outline bg-surface text-on-surface hover:bg-surface-container"
                        }`}
                      >
                        {DESTINATARIO_LABELS[tipo]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1 text-xs md:col-span-2">
                <span className="font-medium text-on-surface-variant">
                  {DESTINATARIO_LABELS[tipoDestinatario]} que recibe la custodia
                  *
                </span>
                <SearchableSelect
                  value={destinatarioId}
                  onChange={(val) => {
                    setDestinatarioId(val);
                    setManualReceptorId("");
                    setRequiereUbicacionManual(false);
                  }}
                  options={
                    tipoDestinatario === "EMPLEADO"
                      ? empleadosOptions
                      : tipoDestinatario === "OFICINA"
                        ? oficinasOptions
                        : direccionesOptions
                  }
                  placeholder={`Buscar ${DESTINATARIO_LABELS[tipoDestinatario].toLowerCase()}...`}
                  emptyMessage="Sin destinatarios disponibles"
                  required
                />
              </div>
            </div>
          )}

          {/* Resolución automática de responsable de oficina */}
          {tipoDestinatario === "OFICINA" && destinatarioId && (
            <div className="space-y-2 rounded border border-outline-variant bg-surface p-3 text-xs">
              {responsablesOficinaQuery.isLoading ? (
                <p className="text-on-surface-variant">
                  Verificando responsable vigente de la oficina...
                </p>
              ) : responsablesVigentes.length > 0 ? (
                <p className="text-on-surface-variant">
                  Se detectó responsable (Director/a) vigente para la oficina.
                  Puede confirmar o cambiar quién firma el acta de recepción:
                </p>
              ) : effectiveDireccionIdForAdscriptos &&
                adscriptosDireccionQuery.isLoading ? (
                <p className="text-on-surface-variant">
                  Verificando responsable vigente de la Dirección...
                </p>
              ) : defaultDireccionReceptorId ? (
                <div className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                  Responsable de la Dirección detectado como firmante (podés
                  cambiarlo si firma otra persona).
                </div>
              ) : (
                <div className="rounded border border-warning/40 bg-warning-container px-3 py-2 text-on-warning-container">
                  <strong>Oficina sin responsable vigente designado:</strong>{" "}
                  puede indicar manualmente qué empleado firmará la recepción o
                  dejar el campo vacío para completar los datos en papel.
                </div>
              )}

              <div className="space-y-1">
                <span className="font-medium text-on-surface-variant">
                  Responsable firmante que recibe por la oficina
                </span>
                <SearchableSelect
                  value={effectiveReceptorId}
                  onChange={(val) => setManualReceptorId(val)}
                  options={responsablesOficinaOptions}
                  placeholder="Seleccionar empleado firmante (opcional)"
                  emptyMessage="Sin empleados coincidentes"
                />
              </div>
            </div>
          )}

          {tipoDestinatario === "DIRECCION" && destinatarioId && (
            <div className="space-y-1.5 text-xs">
              {adscriptosDireccionQuery.isLoading ? (
                <div className="text-[11px] text-on-surface-variant">
                  Verificando referente/adscripto vigente de la Dirección...
                </div>
              ) : defaultDireccionReceptorId ? (
                <div className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                  Se detectó referente/adscripto vigente en la Dirección (podés
                  cambiarlo si firma otra persona).
                </div>
              ) : null}
              <span className="font-medium text-on-surface-variant">
                Autoridad o agente firmante que recibe por la Dirección
                (opcional)
              </span>
              <SearchableSelect
                value={effectiveReceptorId}
                onChange={(val) => setManualReceptorId(val)}
                options={empleadosOptions}
                placeholder="Seleccionar firmante receptor (o dejar vacío para firma en papel)"
                emptyMessage="Sin empleados coincidentes"
              />
            </div>
          )}
        </div>

        {/* 3. Ubicación física, emisor, fecha y observaciones */}
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1 text-xs">
            <span className="font-medium text-on-surface-variant">
              Operador / Empleado que entrega (sesión actual)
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
                  empleadoEmisorId,
                )}
              </span>
            </div>
          </div>

          <label className="space-y-1 text-xs">
            <span className="font-medium text-on-surface-variant">
              Fecha de entrega *
            </span>
            <input
              type="date"
              value={fechaDesde}
              onChange={(e) => setFechaDesde(e.target.value)}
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
              required={
                tipoDestinatario === "DIRECCION" || requiereUbicacionManual
              }
              defaultTipo="OFICINA"
              label="Ubicación física destino"
              optionalSummary="Se toma automáticamente de la oficina o adscripción vigente"
              toggleOpenLabel="Elegir otra oficina o depósito"
              warningMessage={
                requiereUbicacionManual
                  ? "El destinatario seleccionado no tiene adscripción física vigente; elegí la oficina o depósito donde quedará el bien."
                  : ""
              }
            />
          </div>

          <label className="space-y-1 text-xs md:col-span-2">
            <span className="font-medium text-on-surface-variant">
              Observaciones, estado del equipo y accesorios entregados
            </span>
            <textarea
              rows={2}
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Ej.: Equipo entregado en buen estado operativo con cargador original y mouse USB..."
              className="w-full rounded border border-outline bg-surface px-2.5 py-1.5 text-xs text-on-surface placeholder:text-on-surface-variant/75 focus-ring"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-outline-variant pt-3">
          <p className="text-[11px] text-on-surface-variant">
            {puedeEmitirRemito
              ? "Se generará y confirmará automáticamente el remito patrimonial de entrega."
              : "Se registrará la asignación y se habilitará el Acta de Constancia en PDF."}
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
              disabled={submitting || selectedBienIds.length === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50"
            >
              {submitting ? (
                <ButtonSpinner />
              ) : (
                <i className="bi bi-check2-square" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? "Registrando entrega..."
                  : "Confirmar entrega y generar comprobante"}
              </span>
            </button>
          </div>
        </div>
      </form>
    </ModalBase>
  );
}

export default function ModalEntregaPatrimonial(props) {
  if (!props.open) return null;
  return <ModalEntregaPatrimonialBody {...props} />;
}
