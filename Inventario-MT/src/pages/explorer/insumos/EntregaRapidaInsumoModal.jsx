// Modal de entrega rápida de insumo en 1 paso: crea remito, carga renglón ENTREGA y confirma automáticamente.
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useDireccion,
  useEmpleado,
  useOficina,
  useRemitoInsumo,
  useRemitoInsumoDetalle,
} from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { PERMISOS } from "@/domain/permissions";
import { queryKeys } from "@/lib/queryClient";
import { extractErrorMessage, getEntityId } from "@/lib/formatters";
import { adscripcionEmpleadoService } from "@/services/organizacion/adscripcionEmpleadoService";
import { responsabilidadOficinaService } from "@/services/organizacion/responsabilidadOficinaService";
import { normalizeCollection } from "@/features/ui-mode";
import {
  isVigenteRecord,
  selectReferenteDireccion,
} from "@/components/Explorer/explorerUtils";
import {
  generarNumeroRemitoSugerido,
  obtenerResponsablesVigentesOficina,
} from "@/features/comprobantes/services/operacionPatrimonialService";
import ModalBase from "@/features/comprobantes/components/ModalBase";
import ErrorMessage from "@/components/ErrorMessage";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import SearchableSelect from "@/components/base/SearchableSelect";
import {
  formatAuthenticatedOperatorLabel,
  formatEmpleadoNombre,
  formatInsumoNombre,
  formatUbicacionNombre,
  getAuthenticatedEmpleadoId,
  getTodayIsoDate,
  invalidateInsumosCaches,
  resolveCreatedRemitoInsumo,
} from "@/pages/explorer/insumos/insumosEasyUtils";
import { showSuccess } from "@/utils/alerts";

const DESTINATARIO_TYPES = Object.freeze([
  { value: "empleado", label: "Empleado", icon: "bi-person" },
  { value: "oficina", label: "Oficina", icon: "bi-door-open" },
  { value: "direccion", label: "Dirección", icon: "bi-diagram-3" },
]);

function EntregaRapidaBody({ stockRow, onClose, onSuccess }) {
  const queryClient = useQueryClient();
  const { user, can } = useAuth();

  const canVerEmpleado = can(PERMISOS.EMPLEADO.VER);
  const canVerOficina = can(PERMISOS.OFICINA.VER);
  const canVerDireccion = can(PERMISOS.DIRECCION.VER);
  const canVerResponsabilidad = can(PERMISOS.RESPONSABILIDAD_OFICINA.VER);
  const canVerAdscripcion = can(PERMISOS.ADSCRIPCION_EMPLEADO.VER);

  const authEmpleadoId = useMemo(
    () => getAuthenticatedEmpleadoId(user),
    [user],
  );

  const remitosInsumo = useRemitoInsumo({ autoFetch: false });
  const remitoDetalles = useRemitoInsumoDetalle({ autoFetch: false });
  const empleados = useEmpleado({
    autoFetch: canVerEmpleado,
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

  const insumoObj = stockRow.insumo ?? null;
  const ubicacionObj = stockRow.ubicacion ?? null;
  const insumoId = stockRow.insumoId ?? getEntityId(insumoObj);
  const ubicacionId = stockRow.ubicacionId ?? getEntityId(ubicacionObj);
  const stockDisponible = Math.max(0, Number(stockRow.cantidad ?? 0));
  const unidadMedida = insumoObj?.unidadMedida || "UNIDAD";

  const [form, setForm] = useState(() => ({
    cantidad: "1",
    tipoDestinatario: "empleado",
    empleadoDestinoId: "",
    oficinaDestinoId: "",
    direccionDestinoId: "",
    observaciones: "",
  }));
  const [manualReceptorId, setManualReceptorId] = useState("");
  const [useGeneralStaffFallback, setUseGeneralStaffFallback] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const empleadosById = useMemo(() => {
    const map = new Map();
    for (const emp of empleados.data) map.set(String(getEntityId(emp)), emp);
    return map;
  }, [empleados.data]);

  const emisorLabel = useMemo(
    () => formatAuthenticatedOperatorLabel(user, empleadosById, authEmpleadoId),
    [user, empleadosById, authEmpleadoId],
  );

  // Consultas TanStack Query para acotar receptores por Oficina o Dirección
  const activeOficinaId =
    form.tipoDestinatario === "oficina" ? form.oficinaDestinoId : "";
  const activeDireccionId =
    form.tipoDestinatario === "direccion" ? form.direccionDestinoId : "";

  const selectedOficina = useMemo(
    () =>
      activeOficinaId
        ? oficinas.data.find(
            (o) => String(getEntityId(o)) === String(activeOficinaId),
          ) ?? null
        : null,
    [activeOficinaId, oficinas.data],
  );
  const parentDireccionId = selectedOficina
    ? String(
        selectedOficina.direccionId ??
          selectedOficina.direccion_id ??
          getEntityId(selectedOficina.direccion) ??
          "",
      )
    : "";
  const effectiveDireccionIdForQuery = activeDireccionId || parentDireccionId;

  const responsablesOficinaQuery = useQuery({
    queryKey: queryKeys.custom(
      "responsabilidadoficina",
      "vigentes-oficina",
      String(activeOficinaId),
    ),
    queryFn: ({ signal }) =>
      obtenerResponsablesVigentesOficina(activeOficinaId, { signal }),
    enabled: Boolean(activeOficinaId && canVerResponsabilidad),
    staleTime: 1000 * 30,
  });

  const adscriptosOficinaQuery = useQuery({
    queryKey: queryKeys.custom("adscripcionempleado", "vigentes", {
      oficinaId: String(activeOficinaId),
    }),
    queryFn: ({ signal }) =>
      adscripcionEmpleadoService.getVigentes(
        { oficinaId: String(activeOficinaId) },
        { signal },
      ),
    enabled: Boolean(activeOficinaId && canVerAdscripcion),
    staleTime: 1000 * 30,
  });

  const adscriptosDireccionQuery = useQuery({
    queryKey: queryKeys.custom("adscripcionempleado", "vigentes", {
      direccionId: String(effectiveDireccionIdForQuery),
    }),
    queryFn: ({ signal }) =>
      adscripcionEmpleadoService.getVigentes(
        { direccionId: String(effectiveDireccionIdForQuery) },
        { signal },
      ),
    enabled: Boolean(effectiveDireccionIdForQuery && canVerAdscripcion),
    staleTime: 1000 * 30,
  });

  const responsablesVigentesAllQuery = useQuery({
    queryKey: queryKeys.custom("responsabilidadoficina", "vigentes-all", {
      noPagination: true,
    }),
    queryFn: ({ signal }) =>
      responsabilidadOficinaService.getVigentes(
        { noPagination: true },
        { signal },
      ),
    enabled: Boolean(activeDireccionId && canVerResponsabilidad),
    staleTime: 1000 * 30,
  });

  const oficinaReceptorOptions = useMemo(() => {
    if (!activeOficinaId) return [];
    const seen = new Set();
    const list = [];

    const addCandidate = (empIdRaw, empObj, roleLabel, extraMeta = "") => {
      const empId =
        empIdRaw !== undefined && empIdRaw !== null && empIdRaw !== ""
          ? String(empIdRaw)
          : empObj
            ? String(getEntityId(empObj))
            : "";
      if (!empId || seen.has(empId)) return;
      seen.add(empId);
      const resolvedEmp = empObj ?? empleadosById.get(empId) ?? null;
      const legajo = resolvedEmp?.legajo ? `Leg. ${resolvedEmp.legajo}` : "";
      list.push({
        value: empId,
        label: formatEmpleadoNombre(resolvedEmp, empId),
        sublabel: [roleLabel, extraMeta, legajo].filter(Boolean).join(" · "),
      });
    };

    const responsables = responsablesOficinaQuery.data ?? [];
    for (const resp of responsables) {
      addCandidate(
        resp.empleadoId ?? resp.empleado_id,
        resp.empleado,
        "Responsable vigente",
        resp.cargo || resp.tipoResponsabilidad || "",
      );
    }

    // Si la oficina no tiene responsable propio designado, hereda el responsable de su Dirección.
    if (responsables.length === 0 && parentDireccionId) {
      const parentDireccion = direcciones.data.find(
        (d) => String(getEntityId(d)) === String(parentDireccionId),
      );
      if (parentDireccion) {
        const dirRespId =
          parentDireccion.responsableId ??
          parentDireccion.directorId ??
          getEntityId(parentDireccion.responsable) ??
          getEntityId(parentDireccion.director);
        const dirRespObj =
          parentDireccion.responsable ?? parentDireccion.director ?? null;
        if (dirRespId || dirRespObj) {
          addCandidate(
            dirRespId,
            dirRespObj,
            "Responsable de Dirección (heredado)",
          );
        }
      }

      const adscriptosDirVigentes = normalizeCollection(
        adscriptosDireccionQuery.data,
      ).items.filter((a) => isVigenteRecord(a));
      const referente = selectReferenteDireccion(
        adscriptosDirVigentes,
        parentDireccionId,
      );
      if (referente) {
        addCandidate(
          referente.empleadoId ?? referente.empleado_id,
          referente.empleado,
          "Responsable de Dirección (heredado)",
          referente.cargo || "",
        );
      }
    }

    const adscriptosRaw = normalizeCollection(adscriptosOficinaQuery.data).items;
    for (const ads of adscriptosRaw) {
      if (!isVigenteRecord(ads)) continue;
      const adsOfiId =
        ads.oficinaId ?? ads.oficina_id ?? getEntityId(ads.oficina);
      if (!adsOfiId || String(adsOfiId) !== String(activeOficinaId)) continue;
      addCandidate(
        ads.empleadoId ?? ads.empleado_id,
        ads.empleado,
        "Empleado de la oficina",
        ads.cargo || "",
      );
    }

    return list;
  }, [
    activeOficinaId,
    parentDireccionId,
    direcciones.data,
    responsablesOficinaQuery.data,
    adscriptosDireccionQuery.data,
    adscriptosOficinaQuery.data,
    empleadosById,
  ]);

  const direccionReceptorOptions = useMemo(() => {
    if (!activeDireccionId) return [];
    const seen = new Set();
    const list = [];

    const addCandidate = (empIdRaw, empObj, roleLabel, extraMeta = "") => {
      const empId =
        empIdRaw !== undefined && empIdRaw !== null && empIdRaw !== ""
          ? String(empIdRaw)
          : empObj
            ? String(getEntityId(empObj))
            : "";
      if (!empId || seen.has(empId)) return;
      seen.add(empId);
      const resolvedEmp = empObj ?? empleadosById.get(empId) ?? null;
      const legajo = resolvedEmp?.legajo ? `Leg. ${resolvedEmp.legajo}` : "";
      list.push({
        value: empId,
        label: formatEmpleadoNombre(resolvedEmp, empId),
        sublabel: [roleLabel, extraMeta, legajo].filter(Boolean).join(" · "),
      });
    };

    const selectedDireccion = direcciones.data.find(
      (d) => String(getEntityId(d)) === String(activeDireccionId),
    );
    if (selectedDireccion) {
      const dirRespId =
        selectedDireccion.responsableId ??
        selectedDireccion.directorId ??
        getEntityId(selectedDireccion.responsable) ??
        getEntityId(selectedDireccion.director);
      const dirRespObj =
        selectedDireccion.responsable ?? selectedDireccion.director ?? null;
      if (dirRespId || dirRespObj) {
        addCandidate(dirRespId, dirRespObj, "Responsable de dirección");
      }
    }

    const adscriptosVigentes = normalizeCollection(
      adscriptosDireccionQuery.data,
    ).items.filter((a) => isVigenteRecord(a));

    const referente = selectReferenteDireccion(
      adscriptosVigentes,
      activeDireccionId,
    );
    if (referente) {
      addCandidate(
        referente.empleadoId ?? referente.empleado_id,
        referente.empleado,
        "Referente de dirección",
        referente.cargo || "",
      );
    }

    const oficinasDeDireccion = new Map();
    for (const ofi of oficinas.data) {
      const dirId =
        ofi.direccionId ?? ofi.direccion_id ?? getEntityId(ofi.direccion);
      if (dirId && String(dirId) === String(activeDireccionId)) {
        oficinasDeDireccion.set(String(getEntityId(ofi)), ofi);
      }
    }

    const responsablesAll = normalizeCollection(
      responsablesVigentesAllQuery.data,
    ).items;
    for (const resp of responsablesAll) {
      if (!isVigenteRecord(resp)) continue;
      const ofiId =
        resp.oficinaId ?? resp.oficina_id ?? getEntityId(resp.oficina);
      if (!ofiId || !oficinasDeDireccion.has(String(ofiId))) continue;
      const ofiObj = oficinasDeDireccion.get(String(ofiId));
      addCandidate(
        resp.empleadoId ?? resp.empleado_id,
        resp.empleado,
        "Responsable de oficina",
        ofiObj?.nombre || resp.oficina?.nombre || "",
      );
    }

    for (const ads of adscriptosVigentes) {
      const adsDirId =
        ads.direccionId ?? ads.direccion_id ?? getEntityId(ads.direccion);
      const adsOfiId =
        ads.oficinaId ?? ads.oficina_id ?? getEntityId(ads.oficina);
      const belongsToDir =
        (adsDirId && String(adsDirId) === String(activeDireccionId)) ||
        (adsOfiId && oficinasDeDireccion.has(String(adsOfiId)));
      if (!belongsToDir) continue;
      addCandidate(
        ads.empleadoId ?? ads.empleado_id,
        ads.empleado,
        "Personal de la dirección",
        ads.cargo || "",
      );
    }

    return list;
  }, [
    activeDireccionId,
    direcciones.data,
    oficinas.data,
    adscriptosDireccionQuery.data,
    responsablesVigentesAllQuery.data,
    empleadosById,
  ]);

  const loadingScopedReceptores =
    (form.tipoDestinatario === "oficina" &&
      Boolean(activeOficinaId) &&
      (responsablesOficinaQuery.isLoading ||
        adscriptosOficinaQuery.isLoading ||
        (Boolean(parentDireccionId) && adscriptosDireccionQuery.isLoading))) ||
    (form.tipoDestinatario === "direccion" &&
      Boolean(activeDireccionId) &&
      (adscriptosDireccionQuery.isLoading ||
        responsablesVigentesAllQuery.isLoading));

  const scopedReceptorOptions =
    form.tipoDestinatario === "oficina"
      ? oficinaReceptorOptions
      : form.tipoDestinatario === "direccion"
        ? direccionReceptorOptions
        : [];

  const isUnitDestinatario =
    form.tipoDestinatario === "oficina" ||
    form.tipoDestinatario === "direccion";
  const hasSelectedUnit =
    (form.tipoDestinatario === "oficina" && Boolean(activeOficinaId)) ||
    (form.tipoDestinatario === "direccion" && Boolean(activeDireccionId));
  const unitHasNoScopedStaff =
    isUnitDestinatario &&
    hasSelectedUnit &&
    !loadingScopedReceptores &&
    scopedReceptorOptions.length === 0;

  const defaultScopedReceptorId = scopedReceptorOptions[0]?.value ?? "";
  const effectiveReceptorId =
    form.tipoDestinatario === "empleado"
      ? manualReceptorId || form.empleadoDestinoId
      : hasSelectedUnit
        ? manualReceptorId || defaultScopedReceptorId
        : "";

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

  function handleTipoDestinatarioChange(nextTipo) {
    setFormError("");
    setManualReceptorId("");
    setUseGeneralStaffFallback(false);
    setForm((prev) => ({
      ...prev,
      tipoDestinatario: nextTipo,
      empleadoDestinoId: nextTipo === "empleado" ? prev.empleadoDestinoId : "",
      oficinaDestinoId: nextTipo === "oficina" ? prev.oficinaDestinoId : "",
      direccionDestinoId:
        nextTipo === "direccion" ? prev.direccionDestinoId : "",
    }));
  }

  function handleEmpleadoDestinoChange(val) {
    setForm((prev) => ({
      ...prev,
      empleadoDestinoId: val,
    }));
  }

  function handleOficinaDestinoChange(val) {
    setManualReceptorId("");
    setUseGeneralStaffFallback(false);
    setForm((prev) => ({
      ...prev,
      oficinaDestinoId: val,
    }));
  }

  function handleDireccionDestinoChange(val) {
    setManualReceptorId("");
    setUseGeneralStaffFallback(false);
    setForm((prev) => ({
      ...prev,
      direccionDestinoId: val,
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError("");

    const cantidadNum = Number(form.cantidad);
    if (
      !Number.isInteger(cantidadNum) ||
      cantidadNum < 1 ||
      cantidadNum > stockDisponible
    ) {
      setFormError(
        `La cantidad debe ser un entero entre 1 y ${stockDisponible}.`,
      );
      return;
    }

    let empleadoDestinoId = null;
    let oficinaDestinoId = null;
    let direccionDestinoId = null;

    if (form.tipoDestinatario === "empleado") {
      if (!form.empleadoDestinoId) {
        setFormError("Seleccioná el empleado destinatario.");
        return;
      }
      empleadoDestinoId = Number(form.empleadoDestinoId);
    } else if (form.tipoDestinatario === "oficina") {
      if (!form.oficinaDestinoId) {
        setFormError("Seleccioná la oficina destinataria.");
        return;
      }
      oficinaDestinoId = Number(form.oficinaDestinoId);
    } else if (form.tipoDestinatario === "direccion") {
      if (!form.direccionDestinoId) {
        setFormError("Seleccioná la dirección destinataria.");
        return;
      }
      direccionDestinoId = Number(form.direccionDestinoId);
    }

    if (!authEmpleadoId) {
      setFormError(
        "Tu usuario no tiene un empleado vinculado; no es posible emitir remitos.",
      );
      return;
    }
    if (!effectiveReceptorId) {
      setFormError("Seleccioná el empleado receptor.");
      return;
    }

    const observaciones = form.observaciones.trim() || null;
    const remitoPayloadBase = {
      fecha: getTodayIsoDate(),
      empleadoEmisorId: Number(authEmpleadoId) || authEmpleadoId,
      empleadoReceptorId: Number(effectiveReceptorId) || effectiveReceptorId,
      ordenCompraId: null,
      remitoProveedor: null,
      observaciones,
    };

    let numeroUsado = generarNumeroRemitoSugerido("ENT");
    let createdRemitoId = null;

    setSubmitting(true);
    try {
      // 1) Crear remito en estado PENDIENTE (reintentando una vez ante colisión de número)
      let createdRes;
      try {
        createdRes = await remitosInsumo.create({
          ...remitoPayloadBase,
          numero: numeroUsado,
        });
      } catch (createErr) {
        const esColision =
          createErr?.status === 409 ||
          /numero|unique|duplicad/i.test(String(createErr?.message ?? ""));
        if (!esColision) throw createErr;
        numeroUsado = generarNumeroRemitoSugerido("ENT");
        createdRes = await remitosInsumo.create({
          ...remitoPayloadBase,
          numero: numeroUsado,
        });
      }

      const resolved = await resolveCreatedRemitoInsumo(
        createdRes,
        numeroUsado,
      );
      createdRemitoId = resolved.id;
      if (!createdRemitoId) {
        throw new Error(
          "No se pudo obtener el identificador del remito creado.",
        );
      }

      // 2) Agregar renglón ENTREGA
      await remitoDetalles.create({
        remitoInsumoId: Number(createdRemitoId) || createdRemitoId,
        insumoId: Number(insumoId) || insumoId,
        tipoOperacion: "ENTREGA",
        cantidad: cantidadNum,
        ubicacionAnteriorId: Number(ubicacionId) || ubicacionId,
        ubicacionNuevaId: null,
        empleadoDestinoId,
        oficinaDestinoId,
        direccionDestinoId,
        observaciones,
      });

      // 3) Confirmar remito para impactar stock y movimientos
      await remitosInsumo.confirmar(createdRemitoId);

      // 4) Invalidar cachés de TanStack Query y cerrar
      await invalidateInsumosCaches(queryClient);
      showSuccess(
        `Entrega confirmada (${cantidadNum} ${unidadMedida}) · Remito ${numeroUsado}`,
      );
      onSuccess?.();
      onClose?.();
    } catch (err) {
      const msg = extractErrorMessage(err);
      if (createdRemitoId) {
        await queryClient.invalidateQueries({
          queryKey: queryKeys.all("remitoinsumo"),
        });
        setFormError(
          `No se pudo completar la entrega (${msg}). El remito borrador "${numeroUsado}" quedó en estado PENDIENTE; podés revisarlo o eliminarlo desde la pestaña Operar stock.`,
        );
      } else {
        setFormError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Resumen de solo lectura */}
      <dl className="grid gap-3 rounded-lg border border-outline-variant bg-surface-container-low p-3 text-xs sm:grid-cols-3">
        <div>
          <dt className="text-[11px] text-on-surface-variant">Insumo</dt>
          <dd className="font-semibold text-on-surface">
            {formatInsumoNombre(insumoObj, insumoId)}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-on-surface-variant">
            Ubicación origen
          </dt>
          <dd className="font-semibold text-on-surface">
            {formatUbicacionNombre(ubicacionObj, ubicacionId)}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] text-on-surface-variant">
            Stock disponible
          </dt>
          <dd className="font-semibold text-primary">
            {stockDisponible} {unidadMedida}
          </dd>
        </div>
      </dl>

      <ErrorMessage message={formError} />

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
            Tu usuario no tiene un empleado vinculado; no es posible emitir
            remitos.
          </span>
        </div>
      )}

      {/* Cantidad + Destinatario */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <label
            htmlFor="entrega-rapida-cantidad"
            className="text-xs font-medium text-on-surface-variant"
          >
            Cantidad a entregar *
          </label>
          <input
            id="entrega-rapida-cantidad"
            type="number"
            min={1}
            max={stockDisponible}
            step={1}
            required
            disabled={submitting}
            value={form.cantidad}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, cantidad: e.target.value }))
            }
            className="h-9 rounded border border-outline bg-surface px-2.5 text-xs focus-ring disabled:opacity-50"
          />
          <span className="text-[11px] text-on-surface-variant">
            Máximo disponible: {stockDisponible}
          </span>
        </div>

        <div className="flex flex-col gap-1 sm:col-span-2">
          <span className="text-xs font-medium text-on-surface-variant">
            Tipo de destinatario *
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {DESTINATARIO_TYPES.map((opt) => {
              const active = form.tipoDestinatario === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleTipoDestinatarioChange(opt.value)}
                  className={`inline-flex h-9 items-center justify-center gap-1.5 rounded border px-2 text-xs font-medium transition ${
                    active
                      ? "border-primary bg-primary-container text-primary"
                      : "border-outline bg-surface text-on-surface hover:bg-surface-container"
                  }`}
                >
                  <i className={`bi ${opt.icon}`} aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selector de destinatario */}
      <div className="flex flex-col gap-1">
        {form.tipoDestinatario === "empleado" && (
          <>
            <label className="text-xs font-medium text-on-surface-variant">
              Empleado destinatario *
            </label>
            <SearchableSelect
              value={form.empleadoDestinoId}
              onChange={handleEmpleadoDestinoChange}
              options={empleadosOptions}
              placeholder={
                empleados.loading
                  ? "Cargando empleados..."
                  : "Buscar y seleccionar empleado..."
              }
              emptyMessage="Sin empleados coincidentes"
              disabled={submitting || empleados.loading}
              required
            />
          </>
        )}

        {form.tipoDestinatario === "oficina" && (
          <>
            <label className="text-xs font-medium text-on-surface-variant">
              Oficina destinataria *
            </label>
            <SearchableSelect
              value={form.oficinaDestinoId}
              onChange={handleOficinaDestinoChange}
              options={oficinasOptions}
              placeholder={
                oficinas.loading
                  ? "Cargando oficinas..."
                  : "Buscar y seleccionar oficina..."
              }
              emptyMessage="Sin oficinas coincidentes"
              disabled={submitting || oficinas.loading}
              required
            />
          </>
        )}

        {form.tipoDestinatario === "direccion" && (
          <>
            <label className="text-xs font-medium text-on-surface-variant">
              Dirección destinataria *
            </label>
            <SearchableSelect
              value={form.direccionDestinoId}
              onChange={handleDireccionDestinoChange}
              options={direccionesOptions}
              placeholder={
                direcciones.loading
                  ? "Cargando direcciones..."
                  : "Buscar y seleccionar dirección..."
              }
              emptyMessage="Sin direcciones coincidentes"
              disabled={submitting || direcciones.loading}
              required
            />
          </>
        )}
      </div>

      {/* Datos del remito (Emisor y Receptor) */}
      <div className="grid gap-3 border-t border-outline-variant pt-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-on-surface-variant">
            Emisor (usuario logueado)
          </span>
          <div
            className="flex h-9 items-center gap-1.5 rounded border border-outline-variant bg-surface-container-low px-2.5 text-xs text-on-surface"
            title="El emisor siempre corresponde al usuario autenticado que emite el comprobante."
          >
            <i
              className="bi bi-person-lock shrink-0 text-on-surface-variant"
              aria-hidden="true"
            />
            <span className="truncate font-medium">{emisorLabel}</span>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-on-surface-variant">
            Receptor *
          </label>
          <SearchableSelect
            value={effectiveReceptorId}
            onChange={(val) => setManualReceptorId(val)}
            options={
              isUnitDestinatario && !useGeneralStaffFallback
                ? scopedReceptorOptions
                : empleadosOptions
            }
            placeholder={
              form.tipoDestinatario === "empleado"
                ? "Se sincroniza con destinatario..."
                : !hasSelectedUnit
                  ? form.tipoDestinatario === "oficina"
                    ? "Primero elegí la oficina"
                    : "Primero elegí la dirección"
                  : loadingScopedReceptores
                    ? "Cargando personal..."
                    : unitHasNoScopedStaff && !useGeneralStaffFallback
                      ? "Sin personal cargado"
                      : "Quién recibe físicamente..."
            }
            emptyMessage="Sin empleados coincidentes"
            disabled={
              submitting ||
              empleados.loading ||
              loadingScopedReceptores ||
              (isUnitDestinatario && !hasSelectedUnit) ||
              (unitHasNoScopedStaff && !useGeneralStaffFallback)
            }
            required
          />
          {isUnitDestinatario &&
            hasSelectedUnit &&
            !loadingScopedReceptores &&
            scopedReceptorOptions.length > 0 && (
              <span className="text-[11px] text-on-surface-variant">
                {form.tipoDestinatario === "oficina"
                  ? `Responsables y personal de esta oficina (${scopedReceptorOptions.length})`
                  : `Responsables y personal de esta dirección (${scopedReceptorOptions.length})`}
              </span>
            )}
          {unitHasNoScopedStaff && (
            <div className="mt-1 space-y-1 rounded border border-warning/40 bg-warning-container/60 p-2 text-[11px] text-on-warning-container">
              <p>
                {form.tipoDestinatario === "oficina"
                  ? "Esta oficina no tiene responsables ni personal adscripto cargado."
                  : "Esta dirección no tiene responsables ni personal adscripto cargado."}
              </p>
              <button
                type="button"
                onClick={() => setUseGeneralStaffFallback((prev) => !prev)}
                className="font-semibold text-primary underline"
              >
                {useGeneralStaffFallback
                  ? "Volver a vista acotada"
                  : "Elegir del personal general"}
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label
          htmlFor="entrega-rapida-obs"
          className="text-xs font-medium text-on-surface-variant"
        >
          Observaciones (opcional)
        </label>
        <input
          id="entrega-rapida-obs"
          type="text"
          disabled={submitting}
          placeholder="Nota opcional para el comprobante y movimiento"
          value={form.observaciones}
          onChange={(e) =>
            setForm((prev) => ({ ...prev, observaciones: e.target.value }))
          }
          className="h-9 rounded border border-outline bg-surface px-2.5 text-xs focus-ring disabled:opacity-50"
        />
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-outline-variant pt-3">
        <button
          type="button"
          disabled={submitting}
          onClick={onClose}
          className="h-9 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={submitting || stockDisponible <= 0 || !authEmpleadoId}
          className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring disabled:opacity-50"
        >
          {submitting ? (
            <ButtonSpinner />
          ) : (
            <i className="bi bi-send-check" aria-hidden="true" />
          )}
          <span>
            {submitting ? "Registrando entrega..." : "Confirmar entrega"}
          </span>
        </button>
      </div>
    </form>
  );
}

export default function EntregaRapidaInsumoModal({
  open = false,
  stockRow = null,
  onClose,
  onSuccess,
}) {
  const rowKey = stockRow
    ? `${getEntityId(stockRow) ?? ""}-${stockRow.insumoId ?? ""}-${stockRow.ubicacionId ?? ""}`
    : "empty";

  return (
    <ModalBase
      open={Boolean(open && stockRow)}
      onClose={onClose}
      title="Entrega rápida de insumo"
      subtitle="Genera y confirma el remito de entrega automáticamente, descontando el stock en 1 paso."
      maxWidthClass="max-w-2xl"
    >
      {open && stockRow && (
        <EntregaRapidaBody
          key={rowKey}
          stockRow={stockRow}
          onClose={onClose}
          onSuccess={onSuccess}
        />
      )}
    </ModalBase>
  );
}
