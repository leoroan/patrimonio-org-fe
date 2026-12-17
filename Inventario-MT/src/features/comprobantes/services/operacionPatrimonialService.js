// Servicio unificado de operaciones patrimoniales (entrega/devolución) y resolución documental de comprobantes para impresión.
import {
  CARGO_EMPLEADO,
  sonFechasCoherentes,
  tieneUnicoDestinatario,
} from "@/domain";
import { selectReferenteDireccion } from "@/components/Explorer/explorerUtils";
import { extractErrorMessage, getEntityId } from "@/lib/formatters";
import { queryClient, queryKeys } from "@/lib/queryClient";
import { asignacionService } from "@/services/inventario/asignacionService";
import { bienService } from "@/services/inventario/bienService";
import { remitoService } from "@/services/inventario/remitoService";
import { remitoDetalleService } from "@/services/inventario/remitoDetalleService";
import { adscripcionEmpleadoService } from "@/services/organizacion/adscripcionEmpleadoService";
import { direccionService } from "@/services/organizacion/direccionService";
import { empleadoService } from "@/services/organizacion/empleadoService";
import { empresaService } from "@/services/organizacion/empresaService";
import { responsabilidadOficinaService } from "@/services/organizacion/responsabilidadOficinaService";
import { oficinaService } from "@/services/infraestructura/oficinaService";
import { ubicacionService } from "@/services/infraestructura/ubicacionService";
import {
  buildActaPatrimonialData,
  parseSnapshotDocumental,
  toEntityMap,
} from "@/features/comprobantes/pdf/actaPatrimonialMapper";

/**
 * Extrae una lista de registros de cualquier envoltorio habitual del backend (array directo, data, rows o items).
 * @param {unknown} response
 * @returns {Array<object>}
 */
function extractCollectionItems(response) {
  const payload = response?.payload ?? response;
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.rows)) return payload.rows;
  if (Array.isArray(payload?.items)) return payload.items;
  return [];
}

const ENTITY_WRAPPER_KEYS = Object.freeze([
  "payload",
  "data",
  "result",
  "item",
  "creado",
  "created",
  "registro",
  "entity",
  "remito",
  "remitoDetalle",
  "remito_detalle",
  "detalle",
  "asignacion",
  "bien",
  "empleado",
  "oficina",
  "direccion",
  "ubicacion",
  "edificio",
  "empresa",
  "movimiento",
]);

/**
 * Desenvuelve una entidad individual devuelta por un endpoint REST,
 * tolerando sobres como { payload }, { data }, { remito }, { asignacion }, etc.
 * @param {unknown} response
 * @param {string[]} [preferredKeys]
 * @returns {object|null}
 */
function extractEntity(response, preferredKeys = []) {
  let current = response;
  const keysToCheck = [
    ...preferredKeys,
    ...ENTITY_WRAPPER_KEYS.filter((k) => !preferredKeys.includes(k)),
  ];

  for (let depth = 0; depth < 5; depth += 1) {
    if (!current || typeof current !== "object" || Array.isArray(current)) {
      return null;
    }

    const directId = getEntityId(current);
    const hasPreferredChild = preferredKeys.some(
      (k) =>
        current[k] &&
        typeof current[k] === "object" &&
        !Array.isArray(current[k]),
    );

    if (directId !== "" && directId !== null && directId !== undefined && !hasPreferredChild) {
      return current;
    }

    let unwrapped = null;
    for (const key of keysToCheck) {
      const candidate = current[key];
      if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
        unwrapped = candidate;
        break;
      }
    }

    if (!unwrapped) {
      return current;
    }
    current = unwrapped;
  }

  return current && typeof current === "object" && !Array.isArray(current)
    ? current
    : null;
}

function toNumericOrRawId(value) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }
  const num = Number(value);
  return Number.isNaN(num) ? String(value).trim() : num;
}

function getObservacionIndividual(sourceMap, key) {
  if (!sourceMap || key === null || key === undefined) return "";
  const strKey = String(key);
  if (sourceMap instanceof Map) {
    return String(sourceMap.get(strKey) ?? "").trim();
  }
  if (typeof sourceMap === "object") {
    return String(sourceMap[strKey] ?? "").trim();
  }
  return "";
}

/**
 * Genera un número de remito institucional sugerido, legible y resistente a colisiones (máximo 50 caracteres).
 * Ejemplo: REM-ENT-20261209-143522-K8P4
 *
 * @param {string} [prefijo="ENT"] Prefijo operativo (ej. ENT, DEV, TRA, ALT, BAJ).
 * @param {Date} [fechaBase=new Date()]
 * @returns {string}
 */
export function generarNumeroRemitoSugerido(
  prefijo = "ENT",
  fechaBase = new Date(),
) {
  const cleanPrefix =
    String(prefijo ?? "ENT")
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "")
      .slice(0, 8) || "ENT";

  const now = fechaBase instanceof Date && !Number.isNaN(fechaBase.getTime())
    ? fechaBase
    : new Date();

  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const hh = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");

  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 4; i += 1) {
    suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  }

  return `REM-${cleanPrefix}-${yyyy}${mm}${dd}-${hh}${min}${ss}-${suffix}`.slice(
    0,
    50,
  );
}

/**
 * Intenta limpiar sin lanzar errores un borrador de remito PENDIENTE que no pudo completarse ni confirmarse.
 */
async function limpiarBorradorRemitoIncompleto(remitoId, detallesCreados = []) {
  if (!remitoId) return;
  for (const det of detallesCreados) {
    const detId = getEntityId(det);
    if (detId) {
      await remitoDetalleService.remove(detId).catch(() => {});
    }
  }
  await remitoService.remove(remitoId).catch(() => {});
}

/**
 * Crea un encabezado de remito reintentando una vez con nuevo número sugerido si ocurre colisión de unicidad.
 * Si el backend no devuelve el identificador del remito creado en el cuerpo de respuesta, lo recupera
 * inmediatamente consultando por el número único recién generado.
 */
async function crearCabeceraRemitoConReintento({
  numeroPreferido,
  prefijoSugerido,
  payloadBase,
  options,
}) {
  const tieneNumeroManual = Boolean(String(numeroPreferido ?? "").trim());
  let numeroUsado = tieneNumeroManual
    ? String(numeroPreferido).trim()
    : generarNumeroRemitoSugerido(prefijoSugerido);

  let rawResponse;
  try {
    rawResponse = await remitoService.create(
      { ...payloadBase, numero: numeroUsado },
      options,
    );
  } catch (error) {
    const esColisionNumero =
      !tieneNumeroManual &&
      (error?.status === 409 ||
        /numero|unique|duplicad/i.test(String(error?.message ?? "")));
    if (!esColisionNumero) throw error;

    numeroUsado = generarNumeroRemitoSugerido(prefijoSugerido);
    rawResponse = await remitoService.create(
      { ...payloadBase, numero: numeroUsado },
      options,
    );
  }

  let remitoEntity = extractEntity(rawResponse, ["remito"]) || rawResponse;
  let remitoId = toNumericOrRawId(
    getEntityId(remitoEntity) ||
      remitoEntity?.remitoId ||
      remitoEntity?.remito_id,
  );

  // Fallback defensivo: si POST /remito/nuevo no retornó id en el body, recuperarlo por su número único.
  if (!remitoId && numeroUsado) {
    const rawLookup = await remitoService
      .getAll({ numero: numeroUsado, page: 1, limit: 5 }, options)
      .catch(() => null);
    const itemsLookup = extractCollectionItems(rawLookup);
    const exactMatch =
      itemsLookup.find(
        (r) => String(r?.numero ?? "").trim() === numeroUsado,
      ) ||
      itemsLookup[0] ||
      null;
    if (exactMatch) {
      remitoEntity = exactMatch;
      remitoId = toNumericOrRawId(getEntityId(exactMatch));
    }
  }

  return { remito: remitoEntity, remitoId, numero: numeroUsado };
}

/**
 * Consulta las designaciones vigentes de responsables para una oficina determinada.
 * @param {string|number} oficinaId
 * @param {{signal?: AbortSignal}} [options]
 * @returns {Promise<Array<object>>}
 */
export async function obtenerResponsablesVigentesOficina(
  oficinaId,
  options = {},
) {
  if (!oficinaId) return [];
  const raw = await responsabilidadOficinaService.getPorOficina(
    oficinaId,
    options,
  );
  const items = extractCollectionItems(raw);
  return items.filter((r) => !r.fechaHasta && r.vigente !== false);
}

/**
 * Registra la entrega patrimonial de uno o varios bienes (Asignacion) y, cuando corresponde,
 * emite y confirma el Remito + RemitoDetalle respaldatorio.
 *
 * Regla de resiliencia: si la asignación de custodia tiene éxito pero la emisión o confirmación
 * del remito falla (por ejemplo, falta de permiso RBAC sobre remitos), no revierte ni falla la
 * operación principal; devuelve advertenciaRemito para permitir la impresión inmediata del Acta de Constancia.
 *
 * @param {object} params
 * @returns {Promise<{
 *   asignaciones: Array<object>,
 *   asignacion: object|null,
 *   remito: object|null,
 *   remitoDetalles: Array<object>,
 *   advertenciaRemito: string|null,
 * }>}
 */
export async function registrarEntregaPatrimonial(params = {}) {
  const {
    bien = null,
    bienId = null,
    bienes = [],
    empleadoId = null,
    oficinaId = null,
    direccionId = null,
    oficina = null,
    ubicacionNuevaId = null,
    fechaDesde = "",
    fechaHasta = "",
    empleadoEmisorId = null,
    empleadoReceptorId = null,
    responsableOficinaEmpleadoId = null,
    numeroRemito = "",
    observaciones = "",
    observacionesPorBien = null,
    emitirRemito = true,
    signal,
  } = params;

  const listaBienesInput =
    Array.isArray(bienes) && bienes.length > 0
      ? bienes
      : bien
        ? [bien]
        : bienId
          ? [{ id: bienId }]
          : [];

  if (listaBienesInput.length === 0) {
    throw new Error("Debe seleccionar al menos un bien patrimonial para registrar la entrega.");
  }

  const destinatarios = {
    empleadoId: toNumericOrRawId(empleadoId),
    oficinaId: toNumericOrRawId(oficinaId),
    direccionId: toNumericOrRawId(direccionId),
  };

  if (!tieneUnicoDestinatario(destinatarios)) {
    throw new Error(
      "Debe indicar exactamente un único destinatario (empleado, oficina o dirección).",
    );
  }

  if (!sonFechasCoherentes(fechaDesde, fechaHasta)) {
    throw new Error("Las fechas de vigencia indicadas para la asignación no son coherentes.");
  }

  const requestOptions = signal ? { signal } : {};
  const obsGeneral = String(observaciones ?? "").trim();
  const ubicDestinoGeneral = toNumericOrRawId(ubicacionNuevaId);

  // 1. Ejecutar las asignaciones de tenencia
  const asignacionesCreadas = [];
  const contextoPorAsignacion = [];

  for (const itemBien of listaBienesInput) {
    const esObjeto = itemBien && typeof itemBien === "object";
    const currentBienId = toNumericOrRawId(
      esObjeto ? getEntityId(itemBien) || itemBien.bienId : itemBien,
    );

    if (!currentBienId) {
      throw new Error("Uno de los bienes seleccionados carece de identificador válido.");
    }

    const obsIndividual = getObservacionIndividual(
      observacionesPorBien,
      currentBienId,
    );
    const obsAsignacion = obsIndividual || obsGeneral;

    const payloadAsignacion = {
      bienId: currentBienId,
      ...(destinatarios.empleadoId ? { empleadoId: destinatarios.empleadoId } : {}),
      ...(destinatarios.oficinaId ? { oficinaId: destinatarios.oficinaId } : {}),
      ...(destinatarios.direccionId ? { direccionId: destinatarios.direccionId } : {}),
      ...(ubicDestinoGeneral ? { ubicacionNuevaId: ubicDestinoGeneral } : {}),
      ...(fechaDesde ? { fechaDesde } : {}),
      ...(fechaHasta ? { fechaHasta } : {}),
      ...(obsAsignacion ? { observaciones: obsAsignacion } : {}),
    };

    try {
      const response = await asignacionService.create(
        payloadAsignacion,
        requestOptions,
      );
      const rawAsigEntity = extractEntity(response, ["asignacion"]) || response;
      const asigCreada = {
        ...(rawAsigEntity && typeof rawAsigEntity === "object"
          ? rawAsigEntity
          : {}),
        bienId: rawAsigEntity?.bienId ?? currentBienId,
        ...(destinatarios.empleadoId && !rawAsigEntity?.empleadoId
          ? { empleadoId: destinatarios.empleadoId }
          : {}),
        ...(destinatarios.oficinaId && !rawAsigEntity?.oficinaId
          ? { oficinaId: destinatarios.oficinaId }
          : {}),
        ...(destinatarios.direccionId && !rawAsigEntity?.direccionId
          ? { direccionId: destinatarios.direccionId }
          : {}),
        ...(oficina && !rawAsigEntity?.oficina ? { oficina } : {}),
        ...(fechaDesde && !rawAsigEntity?.fechaDesde ? { fechaDesde } : {}),
        ...(obsAsignacion && !rawAsigEntity?.observaciones
          ? { observaciones: obsAsignacion }
          : {}),
      };
      asignacionesCreadas.push(asigCreada);

      const ubicOrigenId = toNumericOrRawId(
        esObjeto
          ? itemBien.ubicacionId ?? getEntityId(itemBien.ubicacion)
          : null,
      );
      const ubicDestinoId = toNumericOrRawId(
        ubicDestinoGeneral ??
          asigCreada?.ubicacionNuevaId ??
          oficina?.ubicacionId ??
          getEntityId(oficina?.ubicacion) ??
          asigCreada?.oficina?.ubicacionId ??
          getEntityId(asigCreada?.oficina?.ubicacion) ??
          asigCreada?.bien?.ubicacionId ??
          null,
      );
      const estadoAnterior =
        (esObjeto && itemBien.estado) || "DISPONIBLE";

      contextoPorAsignacion.push({
        bienId: currentBienId,
        asignacion: asigCreada,
        ubicacionOrigenId: ubicOrigenId,
        ubicacionDestinoId: ubicDestinoId,
        estadoAnterior,
        observaciones: obsIndividual || obsGeneral,
      });
    } catch (error) {
      if (asignacionesCreadas.length > 0 && error && typeof error === "object") {
        error.asignacionesCreadas = asignacionesCreadas;
      }
      throw error;
    }
  }

  if (!emitirRemito) {
    return {
      asignaciones: asignacionesCreadas,
      asignacion: asignacionesCreadas[0] ?? null,
      remito: null,
      remitoDetalles: [],
      advertenciaRemito: null,
    };
  }

  // 2. Emitir y confirmar el comprobante documental (Remito + RemitoDetalle) con degradación elegante
  const resolvedEmisorId = toNumericOrRawId(empleadoEmisorId);
  const resolvedReceptorId = toNumericOrRawId(
    empleadoReceptorId ??
      destinatarios.empleadoId ??
      responsableOficinaEmpleadoId,
  );

  let remitoCreado = null;
  const detallesCreados = [];

  try {
    const payloadRemito = {
      ...(fechaDesde ? { fecha: String(fechaDesde).slice(0, 10) } : {}),
      ...(resolvedEmisorId ? { empleadoEmisorId: resolvedEmisorId } : {}),
      ...(resolvedReceptorId ? { empleadoReceptorId: resolvedReceptorId } : {}),
      ...(obsGeneral ? { observaciones: obsGeneral } : {}),
    };

    const { remito: remitoInicial, remitoId } =
      await crearCabeceraRemitoConReintento({
        numeroPreferido: numeroRemito,
        prefijoSugerido: "ENT",
        payloadBase: payloadRemito,
        options: requestOptions,
      });
    remitoCreado = remitoInicial;

    if (!remitoId) {
      throw new Error(
        "El servidor no devolvió un identificador válido para el remito creado.",
      );
    }

    for (const ctx of contextoPorAsignacion) {
      let asigId = toNumericOrRawId(getEntityId(ctx.asignacion));
      if (!asigId && ctx.bienId) {
        const rawAsigsBien = await asignacionService
          .getPorBien(ctx.bienId, requestOptions)
          .catch(() => null);
        const vigentesBien = extractCollectionItems(rawAsigsBien).filter(
          (a) => !a?.fechaHasta && a?.vigente !== false,
        );
        const latestAsig = vigentesBien[0] || null;
        if (latestAsig) {
          asigId = toNumericOrRawId(getEntityId(latestAsig));
        }
      }
      const payloadDetalle = {
        remitoId,
        bienId: ctx.bienId,
        tipoOperacion: "ASIGNACION",
        ...(asigId ? { asignacionNuevaId: asigId } : {}),
        ...(ctx.ubicacionOrigenId
          ? { ubicacionOrigenId: ctx.ubicacionOrigenId }
          : {}),
        ...(ctx.ubicacionDestinoId
          ? { ubicacionDestinoId: ctx.ubicacionDestinoId }
          : {}),
        estadoAnterior: ctx.estadoAnterior || "DISPONIBLE",
        estadoNuevo: "ASIGNADO",
        ...(ctx.observaciones ? { observaciones: ctx.observaciones } : {}),
      };

      const rawDetalle = await remitoDetalleService.create(
        payloadDetalle,
        requestOptions,
      );
      detallesCreados.push(
        extractEntity(rawDetalle, ["remitoDetalle", "detalle"]) || rawDetalle,
      );
    }

    const rawConfirmado = await remitoService.confirmar(
      remitoId,
      {},
      requestOptions,
    );
    const remitoConfirmado =
      extractEntity(rawConfirmado, ["remito"]) || {
        ...remitoCreado,
        estado: "CONFIRMADO",
      };

    return {
      asignaciones: asignacionesCreadas,
      asignacion: asignacionesCreadas[0] ?? null,
      remito: remitoConfirmado,
      remitoDetalles: detallesCreados,
      ubicacionOrigenId: contextoPorAsignacion[0]?.ubicacionOrigenId ?? null,
      ubicacionDestinoId: contextoPorAsignacion[0]?.ubicacionDestinoId ?? null,
      advertenciaRemito: null,
    };
  } catch (remitoError) {
    const remitoIdParcial = getEntityId(remitoCreado);
    if (remitoIdParcial) {
      await limpiarBorradorRemitoIncompleto(remitoIdParcial, detallesCreados);
    }

    const detalleMensaje = extractErrorMessage(remitoError);
    const advertenciaRemito = detalleMensaje
      ? `La asignación se registró correctamente, pero no fue posible emitir el remito formal (${detalleMensaje}). Puede imprimir el Acta de Constancia.`
      : "La asignación se registró correctamente, pero no fue posible emitir el remito formal. Puede imprimir el Acta de Constancia.";

    return {
      asignaciones: asignacionesCreadas,
      asignacion: asignacionesCreadas[0] ?? null,
      remito: null,
      remitoDetalles: [],
      ubicacionOrigenId: contextoPorAsignacion[0]?.ubicacionOrigenId ?? null,
      ubicacionDestinoId: contextoPorAsignacion[0]?.ubicacionDestinoId ?? null,
      advertenciaRemito,
    };
  }
}

/**
 * Registra la devolución patrimonial (finalización de Asignacion) de uno o varios bienes y,
 * cuando corresponde, emite y confirma el Remito + RemitoDetalle de DEVOLUCION.
 *
 * Aplica la misma regla de resiliencia documental que registrarEntregaPatrimonial.
 *
 * @param {object} params
 * @returns {Promise<{
 *   asignaciones: Array<object>,
 *   asignacion: object|null,
 *   remito: object|null,
 *   remitoDetalles: Array<object>,
 *   advertenciaRemito: string|null,
 * }>}
 */
export async function registrarDevolucionPatrimonial(params = {}) {
  const {
    asignacion = null,
    asignaciones = [],
    bien = null,
    bienes = [],
    fechaHasta = "",
    ubicacionNuevaId = null,
    observaciones = "",
    observacionesPorAsignacion = null,
    observacionesPorBien = null,
    empleadoEmisorId = null,
    responsableOficinaEmpleadoId = null,
    empleadoReceptorId = null,
    numeroRemito = "",
    emitirRemito = true,
    signal,
  } = params;

  const listaAsignacionesInput =
    Array.isArray(asignaciones) && asignaciones.length > 0
      ? asignaciones
      : asignacion
        ? [asignacion]
        : [];

  if (listaAsignacionesInput.length === 0) {
    throw new Error("Debe indicar al menos una asignación vigente para registrar la devolución.");
  }

  const bienesInputMap = toEntityMap(
    Array.isArray(bienes) && bienes.length > 0 ? bienes : bien ? [bien] : [],
  );

  const requestOptions = signal ? { signal } : {};
  const obsGeneral = String(observaciones ?? "").trim();
  const ubicDestinoIdGeneral = toNumericOrRawId(ubicacionNuevaId);

  // 1. Finalizar las asignaciones vigentes
  const asignacionesFinalizadas = [];
  const contextoPorDevolucion = [];

  for (const itemAsig of listaAsignacionesInput) {
    const asigId = toNumericOrRawId(getEntityId(itemAsig));
    if (!asigId) {
      throw new Error("La asignación seleccionada carece de identificador válido.");
    }

    const currentBienObj =
      itemAsig.bien ||
      bienesInputMap.get(String(itemAsig.bienId ?? "")) ||
      bien ||
      null;
    const currentBienId = toNumericOrRawId(
      itemAsig.bienId ?? getEntityId(currentBienObj),
    );

    const obsIndividual =
      getObservacionIndividual(observacionesPorAsignacion, asigId) ||
      getObservacionIndividual(observacionesPorBien, currentBienId);
    const obsFinalizar = obsIndividual || obsGeneral;

    const payloadFinalizar = {
      ...(fechaHasta ? { fechaHasta } : {}),
      ...(ubicDestinoIdGeneral ? { ubicacionNuevaId: ubicDestinoIdGeneral } : {}),
      ...(obsFinalizar ? { observaciones: obsFinalizar } : {}),
    };

    try {
      const response = await asignacionService.finalizar(
        asigId,
        payloadFinalizar,
        requestOptions,
      );
      const asigFinalizada =
        extractEntity(response) || {
          ...itemAsig,
          ...payloadFinalizar,
          fechaHasta: fechaHasta || new Date().toISOString(),
        };
      asignacionesFinalizadas.push(asigFinalizada);

      const ubicOrigenId = toNumericOrRawId(
        currentBienObj?.ubicacionId ??
          getEntityId(currentBienObj?.ubicacion) ??
          itemAsig?.oficina?.ubicacionId ??
          null,
      );

      contextoPorDevolucion.push({
        asignacionId: asigId,
        bienId: currentBienId,
        ubicacionOrigenId: ubicOrigenId,
        ubicacionDestinoId: ubicDestinoIdGeneral,
        observaciones: obsIndividual || obsGeneral,
      });
    } catch (error) {
      if (asignacionesFinalizadas.length > 0 && error && typeof error === "object") {
        error.asignacionesFinalizadas = asignacionesFinalizadas;
      }
      throw error;
    }
  }

  if (!emitirRemito) {
    return {
      asignaciones: asignacionesFinalizadas,
      asignacion: asignacionesFinalizadas[0] ?? null,
      remito: null,
      remitoDetalles: [],
      advertenciaRemito: null,
    };
  }

  // 2. Emitir y confirmar Remito + RemitoDetalle de DEVOLUCION con resiliencia documental
  const primeraAsig = listaAsignacionesInput[0];
  const resolvedEmisorId = toNumericOrRawId(
    empleadoEmisorId ??
      primeraAsig?.empleadoId ??
      getEntityId(primeraAsig?.empleado) ??
      responsableOficinaEmpleadoId,
  );
  const resolvedReceptorId = toNumericOrRawId(empleadoReceptorId);

  let remitoCreado = null;
  const detallesCreados = [];

  try {
    if (contextoPorDevolucion.some((ctx) => !ctx.bienId)) {
      throw new Error(
        "No se pudo determinar el bien patrimonial asociado para generar el detalle del remito.",
      );
    }

    const payloadRemito = {
      ...(fechaHasta ? { fecha: String(fechaHasta).slice(0, 10) } : {}),
      ...(resolvedEmisorId ? { empleadoEmisorId: resolvedEmisorId } : {}),
      ...(resolvedReceptorId ? { empleadoReceptorId: resolvedReceptorId } : {}),
      ...(obsGeneral ? { observaciones: obsGeneral } : {}),
    };

    const { remito: remitoInicial, remitoId } =
      await crearCabeceraRemitoConReintento({
        numeroPreferido: numeroRemito,
        prefijoSugerido: "DEV",
        payloadBase: payloadRemito,
        options: requestOptions,
      });
    remitoCreado = remitoInicial;

    if (!remitoId) {
      throw new Error(
        "El servidor no devolvió un identificador válido para el remito de devolución.",
      );
    }

    for (const ctx of contextoPorDevolucion) {
      const payloadDetalle = {
        remitoId,
        bienId: ctx.bienId,
        tipoOperacion: "DEVOLUCION",
        asignacionAnteriorId: ctx.asignacionId,
        ...(ctx.ubicacionOrigenId
          ? { ubicacionOrigenId: ctx.ubicacionOrigenId }
          : {}),
        ...(ctx.ubicacionDestinoId
          ? { ubicacionDestinoId: ctx.ubicacionDestinoId }
          : {}),
        estadoAnterior: "ASIGNADO",
        estadoNuevo: "DISPONIBLE",
        ...(ctx.observaciones ? { observaciones: ctx.observaciones } : {}),
      };

      const rawDetalle = await remitoDetalleService.create(
        payloadDetalle,
        requestOptions,
      );
      detallesCreados.push(extractEntity(rawDetalle) || rawDetalle);
    }

    const rawConfirmado = await remitoService.confirmar(
      remitoId,
      {},
      requestOptions,
    );
    const remitoConfirmado =
      extractEntity(rawConfirmado) || {
        ...remitoCreado,
        estado: "CONFIRMADO",
      };

    return {
      asignaciones: asignacionesFinalizadas,
      asignacion: asignacionesFinalizadas[0] ?? null,
      remito: remitoConfirmado,
      remitoDetalles: detallesCreados,
      advertenciaRemito: null,
    };
  } catch (remitoError) {
    const remitoIdParcial = getEntityId(remitoCreado);
    if (remitoIdParcial) {
      await limpiarBorradorRemitoIncompleto(remitoIdParcial, detallesCreados);
    }

    const detalleMensaje = extractErrorMessage(remitoError);
    const advertenciaRemito = detalleMensaje
      ? `La devolución se registró correctamente, pero no fue posible emitir el remito formal (${detalleMensaje}). Puede imprimir el Acta de Constancia.`
      : "La devolución se registró correctamente, pero no fue posible emitir el remito formal. Puede imprimir el Acta de Constancia.";

    return {
      asignaciones: asignacionesFinalizadas,
      asignacion: asignacionesFinalizadas[0] ?? null,
      remito: null,
      remitoDetalles: [],
      advertenciaRemito,
    };
  }
}

/**
 * Busca en la lista de detalles de remito de un bien aquel renglón que respalda una asignación o movimiento puntual.
 */
function findMatchingRemitoDetalle({
  detallesBien,
  asignacionId,
  tipoOperacion,
  movimiento,
}) {
  if (!Array.isArray(detallesBien) || detallesBien.length === 0) return null;

  const movDetalleId =
    movimiento?.remitoDetalleId ??
    movimiento?.remito_detalle_id ??
    getEntityId(movimiento?.remitoDetalle);
  if (movDetalleId) {
    const byId = detallesBien.find(
      (d) => String(getEntityId(d)) === String(movDetalleId),
    );
    if (byId) return byId;
  }

  const movRemitoId =
    movimiento?.remitoId ??
    movimiento?.remito_id ??
    getEntityId(movimiento?.remito);
  if (movRemitoId) {
    const byRemito = detallesBien.find(
      (d) => String(d?.remitoId ?? getEntityId(d?.remito)) === String(movRemitoId),
    );
    if (byRemito) return byRemito;
  }

  if (asignacionId) {
    const candidates = detallesBien.filter((d) => {
      if (tipoOperacion === "DEVOLUCION") {
        const antId = d?.asignacionAnteriorId ?? getEntityId(d?.asignacionAnterior);
        return (
          d?.tipoOperacion === "DEVOLUCION" &&
          String(antId ?? "") === String(asignacionId)
        );
      }
      const nueId = d?.asignacionNuevaId ?? getEntityId(d?.asignacionNueva);
      return (
        d?.tipoOperacion === "ASIGNACION" &&
        String(nueId ?? "") === String(asignacionId)
      );
    });

    if (candidates.length > 0) {
      // Prioriza comprobantes no anulados si existiera más de un intento histórico.
      return (
        candidates.find((c) => c?.remito?.estado !== "ANULADO") || candidates[0]
      );
    }
  }

  return null;
}

/**
 * Resuelve e hidrata los datos necesarios para imprimir o previsualizar un comprobante patrimonial.
 * Prioriza el Remito congelado si existe (directo o vinculado a la Asignacion/Movimiento) y,
 * en su defecto, construye el modelo de respaldo (Acta de Constancia) enriqueciendo destinatarios y responsables.
 *
 * @param {object} params
 * @returns {Promise<{
 *   actaData: object,
 *   remito: object|null,
 *   remitoDetalles: Array<object>,
 *   esFallback: boolean,
 * }>}
 */
export async function resolverComprobanteParaImpresion(params = {}) {
  const {
    remito: inputRemito = null,
    remitoId: inputRemitoId = null,
    remitoDetalles: inputDetalles = null,
    asignacion: inputAsignacion = null,
    asignacionId: inputAsignacionId = null,
    asignaciones = [],
    movimiento = null,
    bien = null,
    bienes = [],
    tipoOperacion: inputTipoOperacion = "",
    operadorPatrimonio = null,
    responsableOficina: inputResponsableOficina = null,
    empresa: inputEmpresa = null,
    ubicacionOrigen = null,
    ubicacionDestino = null,
    observaciones = "",
    aclaracionAdicional = "",
    incluirRenglonesManuscritos,
    catalogos = {},
    signal,
  } = params;

  const requestOptions = signal ? { signal } : {};

  // 0. Cortocircuito inmutable: si el remito ya viene provisto o se identifica por ID y posee snapshotDocumental congelado,
  // evitar TODAS las consultas a entidades mutables (empresa, bienes, oficinas, empleados, ubicaciones, detalles).
  let resolvedRemito = inputRemito;
  let resolvedDetalles = Array.isArray(inputDetalles) ? inputDetalles : [];

  const directRemitoId =
    getEntityId(inputRemito) ||
    inputRemitoId ||
    movimiento?.remitoId ||
    movimiento?.remito_id ||
    getEntityId(movimiento?.remito) ||
    null;

  if (directRemitoId && !resolvedRemito) {
    const rawRem = await queryClient
      .fetchQuery({
        queryKey: queryKeys.detail("remito", String(directRemitoId)),
        queryFn: ({ signal: querySignal }) =>
          remitoService.getById(directRemitoId, {
            ...requestOptions,
            signal: querySignal,
          }),
      })
      .catch(() => null);
    resolvedRemito = extractEntity(rawRem, ["remito"]);
  }

/**
 * Hidrata detalles y ubicaciones faltantes cuando un snapshotDocumental trae IDs crudos
 * o carece de ubicación de origen/destino en alguno de sus bienes.
 */
async function hidratarUbicacionesParaSnapshot({
  remito,
  remitoId,
  snapshot,
  remitoDetalles = [],
  ubicacionOrigen = null,
  ubicacionDestino = null,
  bienes = [],
  catalogos = {},
  params = {},
  requestOptions = {},
}) {
  let detalles = Array.isArray(remitoDetalles) ? [...remitoDetalles] : [];
  const bienesSnap = Array.isArray(snapshot?.bienes) ? snapshot.bienes : [];

  const faltaUbicEnSnapshot =
    bienesSnap.length === 0 ||
    bienesSnap.some(
      (b) =>
        (!b?.ubicacionOrigen && !b?.ubicacionAnterior) ||
        (!b?.ubicacionDestino && !b?.ubicacionNueva),
    );

  if (detalles.length === 0 && (faltaUbicEnSnapshot || !Array.isArray(snapshot?.bienes))) {
    const inlineDetalles = remito?.detalles ?? remito?.remitoDetalles;
    if (Array.isArray(inlineDetalles) && inlineDetalles.length > 0) {
      detalles = inlineDetalles;
    } else if (remitoId) {
      const rawDet = await queryClient
        .fetchQuery({
          queryKey: queryKeys.custom(
            "remitodetalle",
            "por-remito",
            String(remitoId),
          ),
          queryFn: ({ signal: querySignal }) =>
            remitoDetalleService.getPorRemito(remitoId, {
              ...requestOptions,
              signal: querySignal,
            }),
        })
        .catch(() => null);
      detalles = extractCollectionItems(rawDet);
    }
  }

  const ubicacionesMap = toEntityMap(
    params.ubicacionesMap ?? catalogos.ubicaciones ?? params.ubicaciones,
  );
  const edificiosMap = toEntityMap(
    params.edificiosMap ?? catalogos.edificios ?? params.edificios,
  );
  const empleadosMap = toEntityMap(
    params.empleadosMap ?? catalogos.empleados ?? params.empleados,
  );
  const oficinasMap = toEntityMap(
    params.oficinasMap ?? catalogos.oficinas ?? params.oficinas,
  );

  const idsToFetch = new Set();
  const inspectUbicRef = (val) => {
    if (val === null || val === undefined || val === "") return;
    if (typeof val === "number" || (typeof val === "string" && /^\d+$/.test(val.trim()))) {
      const key = String(val).trim();
      const existing = ubicacionesMap.get(key);
      if (!existing || !existing.nombre) {
        idsToFetch.add(key);
      }
      return;
    }
    if (typeof val === "object") {
      const id = val.ubicacionId ?? getEntityId(val);
      if (id && val.nombre) {
        ubicacionesMap.set(String(id), val);
      } else if (id) {
        const key = String(id);
        const existing = ubicacionesMap.get(key);
        if (!existing || !existing.nombre) {
          idsToFetch.add(key);
        }
      }
    }
  };

  // Si el destinatario/custodio es un EMPLEADO, hidratar su adscripción vigente -> oficina -> ubicación
  const destTipoSnap = String(snapshot?.destinatario?.tipo ?? "").toUpperCase();
  const isDevolucionSnap =
    String(
      snapshot?.tipoDocumento ?? snapshot?.tipoOperacion ?? "",
    ).toUpperCase() === "DEVOLUCION";
  const targetEmpId =
    destTipoSnap === "EMPLEADO"
      ? (snapshot?.destinatario?.empleadoId ??
        snapshot?.destinatario?.id ??
        (isDevolucionSnap
          ? (snapshot?.emisor?.empleadoId ?? snapshot?.emisor?.id)
          : (snapshot?.receptor?.empleadoId ?? snapshot?.receptor?.id)) ??
        null)
      : null;

  if (targetEmpId) {
    const empKey = String(targetEmpId);
    const existingEmp = empleadosMap.get(empKey) || { id: targetEmpId };
    let adscripciones = Array.isArray(existingEmp.adscripciones)
      ? existingEmp.adscripciones
      : [];
    if (adscripciones.length === 0) {
      const rawAds = await queryClient
        .fetchQuery({
          queryKey: queryKeys.custom(
            "adscripcionempleado",
            "por-empleado",
            String(targetEmpId),
          ),
          queryFn: ({ signal: querySignal }) =>
            adscripcionEmpleadoService.getPorEmpleado(targetEmpId, {
              ...requestOptions,
              signal: querySignal,
            }),
        })
        .catch(() => null);
      adscripciones = extractCollectionItems(rawAds);
      if (adscripciones.length > 0) {
        empleadosMap.set(empKey, { ...existingEmp, adscripciones });
      }
    }
    const vigente =
      adscripciones.find((a) => !a?.fechaHasta && a?.vigente !== false) ||
      adscripciones[0] ||
      null;
    if (vigente) {
      inspectUbicRef(vigente.ubicacion);
      inspectUbicRef(vigente.ubicacionId);
      const ofiId = vigente.oficinaId ?? getEntityId(vigente.oficina);
      let ofiObj =
        vigente.oficina && typeof vigente.oficina === "object"
          ? vigente.oficina
          : ofiId
            ? oficinasMap.get(String(ofiId)) || null
            : null;
      if (ofiId && (!ofiObj || (!ofiObj.ubicacion && !ofiObj.ubicacionId))) {
        const fetchedOfi = extractEntity(
          await queryClient
            .fetchQuery({
              queryKey: queryKeys.detail("oficina", String(ofiId)),
              queryFn: ({ signal: querySignal }) =>
                oficinaService.getById(ofiId, {
                  ...requestOptions,
                  signal: querySignal,
                }),
            })
            .catch(() => null),
          ["oficina"],
        );
        if (fetchedOfi) {
          ofiObj = fetchedOfi;
          oficinasMap.set(String(ofiId), fetchedOfi);
        }
      } else if (ofiId && ofiObj) {
        oficinasMap.set(String(ofiId), ofiObj);
      }
      if (ofiObj) {
        inspectUbicRef(ofiObj.ubicacion);
        inspectUbicRef(ofiObj.ubicacionId);
      }
    }
  }

  inspectUbicRef(ubicacionOrigen);
  inspectUbicRef(ubicacionDestino);
  inspectUbicRef(snapshot?.destinatario?.ubicacion);
  inspectUbicRef(snapshot?.destinatario?.ubicacionId);
  inspectUbicRef(snapshot?.emisor?.ubicacion);
  inspectUbicRef(snapshot?.emisor?.ubicacionId);
  inspectUbicRef(snapshot?.receptor?.ubicacion);
  inspectUbicRef(snapshot?.receptor?.ubicacionId);

  for (const b of bienesSnap) {
    inspectUbicRef(b?.ubicacionOrigen);
    inspectUbicRef(b?.ubicacionAnterior);
    inspectUbicRef(b?.ubicacionOrigenId);
    inspectUbicRef(b?.ubicacionAnteriorId);
    inspectUbicRef(b?.ubicacionDestino);
    inspectUbicRef(b?.ubicacionNueva);
    inspectUbicRef(b?.ubicacionDestinoId);
    inspectUbicRef(b?.ubicacionNuevaId);
    inspectUbicRef(b?.ubicacion);
    inspectUbicRef(b?.ubicacionId);
  }

  for (const d of detalles) {
    inspectUbicRef(d?.ubicacionOrigen);
    inspectUbicRef(d?.ubicacionAnterior);
    inspectUbicRef(d?.ubicacionOrigenId);
    inspectUbicRef(d?.ubicacionAnteriorId);
    inspectUbicRef(d?.ubicacionDestino);
    inspectUbicRef(d?.ubicacionNueva);
    inspectUbicRef(d?.ubicacionDestinoId);
    inspectUbicRef(d?.ubicacionNuevaId);
  }

  const bienesList = Array.isArray(bienes) ? bienes : [];
  for (const b of bienesList) {
    if (b && typeof b === "object") {
      inspectUbicRef(b.ubicacion);
      inspectUbicRef(b.ubicacionId);
    }
  }

  if (idsToFetch.size > 0) {
    await Promise.all(
      Array.from(idsToFetch).map(async (uId) => {
        const fetched = extractEntity(
          await queryClient
            .fetchQuery({
              queryKey: queryKeys.detail("ubicacion", String(uId)),
              queryFn: ({ signal: querySignal }) =>
                ubicacionService.getById(uId, {
                  ...requestOptions,
                  signal: querySignal,
                }),
            })
            .catch(() => null),
          ["ubicacion"],
        );
        if (fetched) {
          ubicacionesMap.set(String(uId), fetched);
        }
      }),
    );
  }

  return { detalles, ubicacionesMap, edificiosMap, empleadosMap, oficinasMap };
}

  const directSnapshot = parseSnapshotDocumental(
    resolvedRemito?.snapshotDocumental ?? resolvedRemito?.snapshot_documental,
  );
  if (resolvedRemito && directSnapshot) {
    const {
      detalles: hydratedDetalles,
      ubicacionesMap: snapUbicacionesMap,
      edificiosMap: snapEdificiosMap,
      empleadosMap: snapEmpleadosMap,
      oficinasMap: snapOficinasMap,
    } = await hidratarUbicacionesParaSnapshot({
      remito: resolvedRemito,
      remitoId: directRemitoId,
      snapshot: directSnapshot,
      remitoDetalles: resolvedDetalles,
      ubicacionOrigen,
      ubicacionDestino,
      bienes: params.bienes,
      catalogos,
      params,
      requestOptions,
    });
    resolvedDetalles = hydratedDetalles;

    const actaData = buildActaPatrimonialData({
      remito: resolvedRemito,
      remitoDetalles: resolvedDetalles,
      bienes: params.bienes,
      tipoOperacion: inputTipoOperacion,
      ubicacionOrigen,
      ubicacionDestino,
      observaciones,
      aclaracionAdicional,
      incluirRenglonesManuscritos,
      catalogos,
      empleadosMap: snapEmpleadosMap,
      oficinasMap: snapOficinasMap,
      ubicacionesMap: snapUbicacionesMap,
      edificiosMap: snapEdificiosMap,
      bienesMap: params.bienesMap,
    });

    return {
      actaData,
      remito: resolvedRemito,
      remitoDetalles: resolvedDetalles,
      esFallback: false,
    };
  }

  // Clonar mapas provistos por la UI para completar solo las entidades faltantes sin mutar estado externo.
  const empleadosMap = toEntityMap(
    params.empleadosMap ?? catalogos.empleados ?? params.empleados,
  );
  const oficinasMap = toEntityMap(
    params.oficinasMap ?? catalogos.oficinas ?? params.oficinas,
  );
  const direccionesMap = toEntityMap(
    params.direccionesMap ?? catalogos.direcciones ?? params.direcciones,
  );
  const ubicacionesMap = toEntityMap(
    params.ubicacionesMap ?? catalogos.ubicaciones ?? params.ubicaciones,
  );
  const edificiosMap = toEntityMap(
    params.edificiosMap ?? catalogos.edificios ?? params.edificios,
  );
  const bienesMap = toEntityMap(
    params.bienesMap ??
      catalogos.bienes ??
      (Array.isArray(bienes) && bienes.length > 0 ? bienes : bien ? [bien] : []),
  );
  const categoriasMap = toEntityMap(
    params.categoriasMap ?? catalogos.categorias ?? params.categorias,
  );
  const marcasMap = toEntityMap(
    params.marcasMap ?? catalogos.marcas ?? params.marcas,
  );
  const modelosMap = toEntityMap(
    params.modelosMap ?? catalogos.modelos ?? params.modelos,
  );
  const asignacionesMap = toEntityMap(
    params.asignacionesMap ?? catalogos.asignaciones ?? asignaciones,
  );

  // 1. Resolver empresa institucional activa si no fue provista
  let resolvedEmpresa =
    inputEmpresa ||
    catalogos.empresa ||
    (Array.isArray(catalogos.empresas) ? catalogos.empresas[0] : null) ||
    null;

  if (!resolvedEmpresa) {
    const rawEmpresas = await empresaService
      .getActivas({ page: 1, limit: 1 }, requestOptions)
      .catch(() => null);
    const listEmpresas = extractCollectionItems(rawEmpresas);
    resolvedEmpresa = listEmpresas[0] || null;
  }

  // 2. Resolver asignación si solo se indicó su ID
  let resolvedAsignacion = inputAsignacion;
  if (!resolvedAsignacion && inputAsignacionId) {
    resolvedAsignacion =
      asignacionesMap.get(String(inputAsignacionId)) ||
      extractEntity(
        await asignacionService
          .getById(inputAsignacionId, requestOptions)
          .catch(() => null),
      );
  }
  if (resolvedAsignacion && getEntityId(resolvedAsignacion)) {
    asignacionesMap.set(String(getEntityId(resolvedAsignacion)), resolvedAsignacion);
  }

  const inferredTipoOperacion =
    inputTipoOperacion ||
    (movimiento
      ? movimiento.tipoMovimiento ??
        movimiento.tipo_movimiento ??
        movimiento.tipoOperacion ??
        ""
      : resolvedAsignacion?.fechaHasta
        ? "DEVOLUCION"
        : resolvedAsignacion
          ? "ASIGNACION"
          : "");

  // 3. Localizar Remito y sus renglones (directo o vía consulta de detalles por bien)
  if (directRemitoId) {
    if (resolvedRemito && resolvedDetalles.length === 0) {
      const inlineDetalles =
        resolvedRemito.detalles ?? resolvedRemito.remitoDetalles;
      if (Array.isArray(inlineDetalles) && inlineDetalles.length > 0) {
        resolvedDetalles = inlineDetalles;
      } else {
        const rawDet = await remitoDetalleService
          .getPorRemito(directRemitoId, requestOptions)
          .catch(() => null);
        resolvedDetalles = extractCollectionItems(rawDet);
      }
    }
  } else {
    const targetBienId =
      getEntityId(bien) ||
      resolvedAsignacion?.bienId ||
      getEntityId(resolvedAsignacion?.bien) ||
      movimiento?.bienId ||
      movimiento?.bien_id ||
      getEntityId(movimiento?.bien) ||
      null;

    const targetAsigId = getEntityId(resolvedAsignacion) || null;

    if (targetBienId && (targetAsigId || movimiento)) {
      const rawDetallesBien = await remitoDetalleService
        .getPorBien(targetBienId, requestOptions)
        .catch(() => null);
      const detallesBien = extractCollectionItems(rawDetallesBien);

      const matchedDetalle = findMatchingRemitoDetalle({
        detallesBien,
        asignacionId: targetAsigId,
        tipoOperacion: inferredTipoOperacion || "ASIGNACION",
        movimiento,
      });

      const candidateRemitoId =
        matchedDetalle?.remitoId ?? getEntityId(matchedDetalle?.remito) ?? null;

      if (candidateRemitoId) {
        const rawRem =
          matchedDetalle.remito ||
          extractEntity(
            await remitoService
              .getById(candidateRemitoId, requestOptions)
              .catch(() => null),
            ["remito"],
          );

        if (rawRem && rawRem.estado !== "ANULADO") {
          resolvedRemito = rawRem;
          const discoveredSnapshot = parseSnapshotDocumental(
            resolvedRemito?.snapshotDocumental ??
              resolvedRemito?.snapshot_documental,
          );
          if (discoveredSnapshot) {
            const {
              detalles: hydratedDetalles,
              ubicacionesMap: snapUbicacionesMap,
              edificiosMap: snapEdificiosMap,
              empleadosMap: snapEmpleadosMap,
              oficinasMap: snapOficinasMap,
            } = await hidratarUbicacionesParaSnapshot({
              remito: resolvedRemito,
              remitoId: candidateRemitoId,
              snapshot: discoveredSnapshot,
              remitoDetalles: resolvedDetalles,
              ubicacionOrigen,
              ubicacionDestino,
              bienes: params.bienes,
              catalogos,
              params: {
                ...params,
                empleadosMap,
                oficinasMap,
                ubicacionesMap,
                edificiosMap,
              },
              requestOptions,
            });
            resolvedDetalles = hydratedDetalles;

            const actaData = buildActaPatrimonialData({
              remito: resolvedRemito,
              remitoDetalles: resolvedDetalles,
              bienes: params.bienes,
              tipoOperacion: inferredTipoOperacion,
              ubicacionOrigen,
              ubicacionDestino,
              observaciones,
              aclaracionAdicional,
              incluirRenglonesManuscritos,
              catalogos,
              empleadosMap: snapEmpleadosMap,
              oficinasMap: snapOficinasMap,
              ubicacionesMap: snapUbicacionesMap,
              edificiosMap: snapEdificiosMap,
              bienesMap,
            });
            return {
              actaData,
              remito: resolvedRemito,
              remitoDetalles: resolvedDetalles,
              esFallback: false,
            };
          }

          const rawAllDet = await remitoDetalleService
            .getPorRemito(candidateRemitoId, requestOptions)
            .catch(() => null);
          const allDet = extractCollectionItems(rawAllDet);
          resolvedDetalles = allDet.length > 0 ? allDet : [matchedDetalle];
        }
      }
    }
  }

  // 4. Hidratación defensiva de entidades referenciadas que no estén en memoria
  // 4a. Asignación vinculada desde los detalles del remito si no fue pasada directamente
  if (!resolvedAsignacion && resolvedDetalles.length > 0) {
    for (const det of resolvedDetalles) {
      const refAsigObj = det.asignacionNueva || det.asignacionAnterior || null;
      const refAsigId = det.asignacionNuevaId ?? det.asignacionAnteriorId ?? null;
      if (refAsigObj) {
        resolvedAsignacion = refAsigObj;
        break;
      }
      if (refAsigId) {
        resolvedAsignacion =
          asignacionesMap.get(String(refAsigId)) ||
          extractEntity(
            await asignacionService
              .getById(refAsigId, requestOptions)
              .catch(() => null),
          );
        if (resolvedAsignacion) {
          asignacionesMap.set(String(refAsigId), resolvedAsignacion);
          break;
        }
      }
    }
  }

  // 4b. Bienes involucrados
  const bienIdsToEnsure = new Set();
  if (resolvedDetalles.length > 0) {
    for (const det of resolvedDetalles) {
      if (det?.bien && getEntityId(det.bien)) {
        bienesMap.set(String(getEntityId(det.bien)), det.bien);
      } else if (det?.bienId && !bienesMap.has(String(det.bienId))) {
        bienIdsToEnsure.add(String(det.bienId));
      }
    }
  } else {
    const singleBienId =
      getEntityId(bien) ||
      resolvedAsignacion?.bienId ||
      movimiento?.bienId ||
      movimiento?.bien_id ||
      null;
    if (bien && getEntityId(bien)) {
      bienesMap.set(String(getEntityId(bien)), bien);
    } else if (singleBienId && !bienesMap.has(String(singleBienId))) {
      bienIdsToEnsure.add(String(singleBienId));
    }
  }

  await Promise.all(
    Array.from(bienIdsToEnsure).map(async (bId) => {
      const fetched = extractEntity(
        await bienService.getById(bId, requestOptions).catch(() => null),
      );
      if (fetched) bienesMap.set(String(bId), fetched);
    }),
  );

  // 4c. Oficina, Dirección y ResponsabilidadOficina para destinatarios institucionales
  let responsabilidadesOficina = Array.isArray(catalogos.responsabilidadesOficina)
    ? [...catalogos.responsabilidadesOficina]
    : [];

  const targetOficinaId =
    resolvedAsignacion?.oficinaId ?? getEntityId(resolvedAsignacion?.oficina) ?? null;

  if (targetOficinaId) {
    if (resolvedAsignacion?.oficina && typeof resolvedAsignacion.oficina === "object") {
      oficinasMap.set(String(targetOficinaId), resolvedAsignacion.oficina);
    } else if (!oficinasMap.has(String(targetOficinaId))) {
      const fetchedOfi = extractEntity(
        await oficinaService
          .getById(targetOficinaId, requestOptions)
          .catch(() => null),
      );
      if (fetchedOfi) oficinasMap.set(String(targetOficinaId), fetchedOfi);
    }

    const tieneRespEnCache = responsabilidadesOficina.some(
      (r) => String(r?.oficinaId ?? getEntityId(r?.oficina)) === String(targetOficinaId),
    );
    if (!inputResponsableOficina && !tieneRespEnCache) {
      const vigentes = await obtenerResponsablesVigentesOficina(
        targetOficinaId,
        requestOptions,
      ).catch(() => []);
      if (vigentes.length > 0) {
        responsabilidadesOficina = [...responsabilidadesOficina, ...vigentes];
      }
    }
  }

  const ofiHydrated = targetOficinaId
    ? oficinasMap.get(String(targetOficinaId))
    : null;
  const targetDireccionId =
    resolvedAsignacion?.direccionId ??
    getEntityId(resolvedAsignacion?.direccion) ??
    ofiHydrated?.direccionId ??
    getEntityId(ofiHydrated?.direccion) ??
    null;

  if (targetDireccionId && !direccionesMap.has(String(targetDireccionId))) {
    if (resolvedAsignacion?.direccion && typeof resolvedAsignacion.direccion === "object") {
      direccionesMap.set(String(targetDireccionId), resolvedAsignacion.direccion);
    } else {
      const fetchedDir = extractEntity(
        await direccionService
          .getById(targetDireccionId, requestOptions)
          .catch(() => null),
      );
      if (fetchedDir) direccionesMap.set(String(targetDireccionId), fetchedDir);
    }
  }

  // Si no hay responsable propio de oficina designado, heredar el Director/a vigente de la Dirección
  let inheritedResponsableDireccion = null;
  if (
    targetDireccionId &&
    !inputResponsableOficina &&
    responsabilidadesOficina.length === 0
  ) {
    const vigentesDirRaw = await adscripcionEmpleadoService
      .getVigentes({ direccionId: targetDireccionId }, requestOptions)
      .catch(() => null);
    const adscripcionesDir = extractCollectionItems(vigentesDirRaw);
    const directorAds = selectReferenteDireccion(
      adscripcionesDir,
      targetDireccionId,
      empleadosMap,
    );
    if (directorAds) {
      const dirEmpId =
        directorAds.empleadoId ??
        directorAds.empleado_id ??
        getEntityId(directorAds.empleado);
      if (dirEmpId != null && dirEmpId !== "") {
        inheritedResponsableDireccion = {
          empleadoId: dirEmpId,
          empleado: directorAds.empleado ?? null,
          cargoResponsabilidad: CARGO_EMPLEADO.DIRECTOR,
        };
      }
    }
  }

  // 4d. Empleados intervinientes (emisor, receptor, empleado asignado, responsable de oficina, operador)
  const empleadoIdsToEnsure = new Set();
  const registerOrQueueEmpleado = (empObj, empId) => {
    const id = empId ?? getEntityId(empObj);
    if (empObj && typeof empObj === "object" && (empObj.apellido || empObj.nombre)) {
      if (id) empleadosMap.set(String(id), empObj);
      return;
    }
    if (id && !empleadosMap.has(String(id))) {
      empleadoIdsToEnsure.add(String(id));
    }
  };

  registerOrQueueEmpleado(
    resolvedRemito?.empleadoEmisor,
    resolvedRemito?.empleadoEmisorId,
  );
  registerOrQueueEmpleado(
    resolvedRemito?.empleadoReceptor,
    resolvedRemito?.empleadoReceptorId,
  );
  registerOrQueueEmpleado(
    resolvedAsignacion?.empleado,
    resolvedAsignacion?.empleadoId,
  );
  registerOrQueueEmpleado(
    movimiento?.empleado,
    movimiento?.empleadoId ?? movimiento?.empleado_id,
  );
  registerOrQueueEmpleado(
    operadorPatrimonio,
    operadorPatrimonio?.empleadoId ?? getEntityId(operadorPatrimonio),
  );
  for (const resp of responsabilidadesOficina) {
    registerOrQueueEmpleado(resp?.empleado, resp?.empleadoId);
  }
  if (inheritedResponsableDireccion) {
    registerOrQueueEmpleado(
      inheritedResponsableDireccion.empleado,
      inheritedResponsableDireccion.empleadoId,
    );
  }

  await Promise.all(
    Array.from(empleadoIdsToEnsure).map(async (eId) => {
      const fetched = extractEntity(
        await empleadoService.getById(eId, requestOptions).catch(() => null),
      );
      if (fetched) empleadosMap.set(String(eId), fetched);
    }),
  );

  // 4e. Ubicaciones físicas referenciadas
  const ubicacionIdsToEnsure = new Set();
  const registerOrQueueUbicacion = (ubicObj, ubicId) => {
    const id = ubicId ?? getEntityId(ubicObj);
    if (ubicObj && typeof ubicObj === "object" && ubicObj.nombre) {
      if (id) ubicacionesMap.set(String(id), ubicObj);
      return;
    }
    if (id && !ubicacionesMap.has(String(id))) {
      ubicacionIdsToEnsure.add(String(id));
    }
  };

  for (const det of resolvedDetalles) {
    registerOrQueueUbicacion(det?.ubicacionOrigen, det?.ubicacionOrigenId);
    registerOrQueueUbicacion(det?.ubicacionDestino, det?.ubicacionDestinoId);
  }
  for (const bObj of bienesMap.values()) {
    registerOrQueueUbicacion(bObj?.ubicacion, bObj?.ubicacionId);
  }
  registerOrQueueUbicacion(ofiHydrated?.ubicacion, ofiHydrated?.ubicacionId);
  if (ubicacionOrigen && typeof ubicacionOrigen === "object") {
    registerOrQueueUbicacion(ubicacionOrigen, getEntityId(ubicacionOrigen));
  } else if (ubicacionOrigen) {
    registerOrQueueUbicacion(null, ubicacionOrigen);
  }
  if (ubicacionDestino && typeof ubicacionDestino === "object") {
    registerOrQueueUbicacion(ubicacionDestino, getEntityId(ubicacionDestino));
  } else if (ubicacionDestino) {
    registerOrQueueUbicacion(null, ubicacionDestino);
  }
  registerOrQueueUbicacion(
    movimiento?.ubicacionAnterior,
    movimiento?.ubicacionAnteriorId ?? movimiento?.ubicacion_anterior_id,
  );
  registerOrQueueUbicacion(
    movimiento?.ubicacionNueva,
    movimiento?.ubicacionNuevaId ?? movimiento?.ubicacion_nueva_id,
  );

  await Promise.all(
    Array.from(ubicacionIdsToEnsure).map(async (uId) => {
      const fetched = extractEntity(
        await ubicacionService.getById(uId, requestOptions).catch(() => null),
      );
      if (fetched) ubicacionesMap.set(String(uId), fetched);
    }),
  );

  // 5. Construir el modelo normalizado del comprobante
  const actaData = buildActaPatrimonialData({
    remito: resolvedRemito,
    remitoDetalles: resolvedDetalles,
    asignacion: resolvedAsignacion,
    asignaciones,
    movimiento,
    bien,
    bienes,
    tipoOperacion: inferredTipoOperacion,
    empresa: resolvedEmpresa,
    operadorPatrimonio,
    responsableOficina:
      inputResponsableOficina || inheritedResponsableDireccion,
    responsabilidadesOficina,
    ubicacionOrigen,
    ubicacionDestino,
    observaciones,
    aclaracionAdicional,
    incluirRenglonesManuscritos,
    empleadosMap,
    oficinasMap,
    direccionesMap,
    ubicacionesMap,
    edificiosMap,
    bienesMap,
    categoriasMap,
    marcasMap,
    modelosMap,
    asignacionesMap,
  });

  return {
    actaData,
    remito: resolvedRemito,
    remitoDetalles: resolvedDetalles,
    esFallback: !resolvedRemito,
  };
}

/**
 * Registra el traspaso formal de responsabilidad de una oficina (cierre de jefatura saliente,
 * alta de responsable entrante y emisión opcional de Remito/Acta de Traspaso).
 *
 * @param {object} params
 * @returns {Promise<{
 *   responsabilidadAnterior: object|null,
 *   responsabilidadNueva: object|null,
 *   remito: object|null,
 *   remitoDetalles: Array<object>,
 *   bienesCustodiaOficinaCount: number,
 * }>}
 */
export async function registrarTraspasoResponsableOficina({
  oficinaId,
  nuevoResponsableEmpleadoId,
  cargoResponsabilidad = "",
  fechaTraspaso = "",
  observaciones = "",
  generarRemito = true,
  signal,
} = {}) {
  const resolvedOficinaId = toNumericOrRawId(oficinaId);
  const resolvedNuevoEmpId = toNumericOrRawId(nuevoResponsableEmpleadoId);

  if (!resolvedOficinaId) {
    throw new Error("Debe indicar la oficina sobre la cual se realiza el traspaso.");
  }
  if (!resolvedNuevoEmpId) {
    throw new Error("Debe seleccionar el nuevo responsable entrante de la oficina.");
  }

  const payload = {
    nuevoResponsableEmpleadoId: resolvedNuevoEmpId,
    ...(String(cargoResponsabilidad ?? "").trim()
      ? { cargoResponsabilidad: String(cargoResponsabilidad).trim() }
      : {}),
    ...(fechaTraspaso ? { fechaTraspaso: String(fechaTraspaso).slice(0, 10) } : {}),
    ...(String(observaciones ?? "").trim()
      ? { observaciones: String(observaciones).trim() }
      : {}),
    generarRemito: Boolean(generarRemito),
  };

  const requestOptions = signal ? { signal } : {};
  const response = await oficinaService.traspasarResponsable(
    resolvedOficinaId,
    payload,
    requestOptions,
  );

  const body = response?.payload ?? response?.data ?? response ?? {};
  const remito =
    body.remito && typeof body.remito === "object" ? body.remito : null;
  const remitoDetalles = Array.isArray(body.remitoDetalles)
    ? body.remitoDetalles
    : Array.isArray(remito?.detalles)
      ? remito.detalles
      : Array.isArray(remito?.remitoDetalles)
        ? remito.remitoDetalles
        : [];

  return {
    responsabilidadAnterior: body.responsabilidadAnterior ?? null,
    responsabilidadNueva: body.responsabilidadNueva ?? null,
    remito,
    remitoDetalles,
    bienesCustodiaOficinaCount: Number(
      body.bienesCustodiaOficinaCount ??
        body.bienesCustodiaCount ??
        remitoDetalles.length ??
        0,
    ),
  };
}

const TRASPASO_DIRECTOR_CACHE_RESOURCES = Object.freeze([
  "direccion",
  "oficina",
  "adscripcionempleado",
  "empleado",
  "responsabilidadoficina",
  "remito",
  "remitodetalle",
  "movimientobien",
  "edificio",
]);

/**
 * Registra el traspaso atómico de Director/a de una Dirección (cierre de adscripción saliente,
 * promoción/alta de titular entrante, opcional degradación/continuidad del saliente y emisión de Remito/Acta).
 *
 * @param {object} params
 * @returns {Promise<{
 *   direccion: object|null,
 *   directorAnterior: object|null,
 *   directorNuevo: object|null,
 *   adscripcionAnterior: object|null,
 *   adscripcionNueva: object|null,
 *   oficinasAbarcadas: Array<object>,
 *   empleadosDireccion: Array<object>,
 *   remito: object|null,
 *   remitoDetalles: Array<object>,
 *   bienesDirectosCount: number,
 *   bienesOficinasCount: number,
 *   bienesCustodiaDireccionCount: number,
 * }>}
 */
export async function registrarTraspasoDirectorDireccion({
  direccionId,
  nuevoDirectorEmpleadoId,
  fechaTraspaso = "",
  observaciones = "",
  generarRemito = true,
  degradarSalienteAEmpleado = false,
  mantenerSalienteEnDireccion = false,
  signal,
} = {}) {
  const resolvedDireccionId = toNumericOrRawId(direccionId);
  const resolvedNuevoDirectorId = toNumericOrRawId(nuevoDirectorEmpleadoId);

  if (!resolvedDireccionId) {
    throw new Error("Debe indicar la dirección sobre la cual se realiza el traspaso.");
  }
  if (!resolvedNuevoDirectorId) {
    throw new Error("Debe seleccionar el nuevo Director/a entrante.");
  }

  const degradar = Boolean(degradarSalienteAEmpleado);
  const payload = {
    nuevoDirectorEmpleadoId: resolvedNuevoDirectorId,
    ...(fechaTraspaso ? { fechaTraspaso: String(fechaTraspaso).slice(0, 10) } : {}),
    ...(String(observaciones ?? "").trim()
      ? { observaciones: String(observaciones).trim() }
      : {}),
    generarRemito: Boolean(generarRemito),
    degradarSalienteAEmpleado: degradar,
    mantenerSalienteEnDireccion: degradar ? Boolean(mantenerSalienteEnDireccion) : false,
  };

  const requestOptions = signal ? { signal } : {};
  const response = await direccionService.traspasarDirector(
    resolvedDireccionId,
    payload,
    requestOptions,
  );

  await Promise.allSettled(
    TRASPASO_DIRECTOR_CACHE_RESOURCES.map((res) =>
      queryClient.invalidateQueries({ queryKey: queryKeys.all(res) }),
    ),
  );

  const body = response?.payload ?? response?.data ?? response ?? {};
  const remito =
    body.remito && typeof body.remito === "object" ? body.remito : null;
  const remitoDetalles = Array.isArray(body.remitoDetalles)
    ? body.remitoDetalles
    : Array.isArray(remito?.detalles)
      ? remito.detalles
      : Array.isArray(remito?.remitoDetalles)
        ? remito.remitoDetalles
        : [];

  return {
    direccion: body.direccion ?? null,
    directorAnterior: body.directorAnterior ?? null,
    directorNuevo: body.directorNuevo ?? null,
    adscripcionAnterior: body.adscripcionAnterior ?? null,
    adscripcionNueva: body.adscripcionNueva ?? null,
    oficinasAbarcadas: Array.isArray(body.oficinasAbarcadas)
      ? body.oficinasAbarcadas
      : [],
    empleadosDireccion: Array.isArray(body.empleadosDireccion)
      ? body.empleadosDireccion
      : [],
    remito,
    remitoDetalles,
    bienesDirectosCount: Number(body.bienesDirectosCount ?? 0),
    bienesOficinasCount: Number(body.bienesOficinasCount ?? 0),
    bienesCustodiaDireccionCount: Number(
      body.bienesCustodiaDireccionCount ?? remitoDetalles.length ?? 0,
    ),
  };
}

export const operacionPatrimonialService = Object.freeze({
  generarNumeroRemitoSugerido,
  obtenerResponsablesVigentesOficina,
  registrarEntregaPatrimonial,
  registrarDevolucionPatrimonial,
  registrarTraspasoResponsableOficina,
  registrarTraspasoDirectorDireccion,
  resolverComprobanteParaImpresion,
});
