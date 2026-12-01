// Validadores puros de prevalidación en cliente alineados con las restricciones de dominio del backend.
import {
  ESTADOS_BIEN,
  TIPOS_OPERACION_PATRIMONIAL,
  TRANSICIONES_ESTADO_BIEN,
} from "@/domain/patrimonioConstants";

const CUIT_REGEX = /^(\d{2}-\d{8}-\d|\d{11})$/;

// Determina si un identificador o campo escalar contiene un valor útil.
function tieneValor(valor) {
  if (valor === undefined || valor === null) return false;
  return String(valor).trim() !== "";
}

/**
 * Verifica que el CUIT respete el formato con guiones (XX-XXXXXXXX-X) o de 11 dígitos continuos.
 * @param {string} cuit
 * @returns {boolean}
 */
export function esCuitValido(cuit) {
  if (typeof cuit !== "string") return false;
  return CUIT_REGEX.test(cuit.trim());
}

/**
 * Evita autorreferencias directas en relaciones jerárquicas (dirección padre, categoría padre, jefe).
 * @param {string|number|null|undefined} id
 * @param {string|number|null|undefined} padreId
 * @returns {boolean}
 */
export function esJerarquiaValida(id, padreId) {
  return !tieneValor(id) || !tieneValor(padreId) || String(id) !== String(padreId);
}

/**
 * Comprueba que la fecha de cierre o vigencia final no sea anterior a la fecha de inicio.
 * @param {string|Date|null|undefined} fechaDesde
 * @param {string|Date|null|undefined} fechaHasta
 * @returns {boolean}
 */
export function sonFechasCoherentes(fechaDesde, fechaHasta) {
  if (!tieneValor(fechaHasta) || !tieneValor(fechaDesde)) return true;
  const desde = new Date(fechaDesde);
  const hasta = new Date(fechaHasta);
  if (Number.isNaN(desde.getTime()) || Number.isNaN(hasta.getTime())) {
    return false;
  }
  return hasta >= desde;
}

/**
 * Valida la exclusividad mutua del destinatario de una asignación patrimonial (XOR exacto de 1 destino).
 * @param {{empleadoId?: unknown, oficinaId?: unknown, direccionId?: unknown}} destinatarios
 * @returns {boolean}
 */
export function tieneUnicoDestinatario({ empleadoId, oficinaId, direccionId } = {}) {
  const activos = [empleadoId, oficinaId, direccionId].filter(tieneValor);
  return activos.length === 1;
}

/**
 * Comprueba que una línea móvil informe al menos número de chip o número de línea.
 * @param {{numeroChip?: string|null, numeroLinea?: string|null}} datos
 * @returns {boolean}
 */
export function tieneContactoLineaMovil({ numeroChip, numeroLinea } = {}) {
  return Boolean(
    String(numeroChip ?? "").trim() || String(numeroLinea ?? "").trim(),
  );
}

/**
 * Verifica si una transición entre estados de un bien está permitida.
 * @param {string} estadoActual
 * @param {string} estadoNuevo
 * @returns {boolean}
 */
export function esTransicionEstadoBienValida(estadoActual, estadoNuevo) {
  const permitidos = TRANSICIONES_ESTADO_BIEN[estadoActual];
  if (!Array.isArray(permitidos)) return false;
  return permitidos.includes(estadoNuevo);
}

/**
 * Verifica que un remito pueda anularse (solo en estado PENDIENTE y con motivo obligatorio).
 * @param {string} estado
 * @param {string} motivoAnulacion
 * @returns {boolean}
 */
export function validarAnulacionRemito(estado, motivoAnulacion) {
  return (
    estado === "PENDIENTE" &&
    typeof motivoAnulacion === "string" &&
    motivoAnulacion.trim().length > 0
  );
}

/**
 * Verifica que un remito pueda confirmarse (estado PENDIENTE y al menos un renglón de detalle).
 * @param {string} estado
 * @param {number} detallesCount
 * @returns {boolean}
 */
export function validarConfirmacionRemito(estado, detallesCount) {
  return estado === "PENDIENTE" && Number(detallesCount) >= 1;
}

/**
 * Devuelve la lista de inconsistencias detectadas en un renglón de detalle de remito.
 * @param {object} detalle
 * @returns {string[]}
 */
export function obtenerErroresRemitoDetalle(detalle = {}) {
  if (!detalle || typeof detalle !== "object") {
    return ["El detalle del remito es obligatorio."];
  }

  const errores = [];
  const {
    bienId,
    tipoOperacion,
    ubicacionOrigenId,
    ubicacionDestinoId,
    asignacionAnteriorId,
    asignacionNuevaId,
    estadoAnterior,
    estadoNuevo,
  } = detalle;

  if (!tieneValor(bienId)) {
    errores.push("El bien patrimonial es obligatorio en cada detalle.");
  }

  if (!TIPOS_OPERACION_PATRIMONIAL.includes(tipoOperacion)) {
    errores.push("El tipo de operación patrimonial no es válido.");
    return errores;
  }

  if (
    tieneValor(asignacionAnteriorId) &&
    tieneValor(asignacionNuevaId) &&
    String(asignacionAnteriorId) === String(asignacionNuevaId)
  ) {
    errores.push("La asignación anterior y la nueva asignación no pueden coincidir.");
  }

  switch (tipoOperacion) {
    case "ALTA":
      if (tieneValor(asignacionAnteriorId)) {
        errores.push("Una operación de alta no admite asignación anterior.");
      }
      break;
    case "ASIGNACION":
      if (!tieneValor(asignacionNuevaId)) {
        errores.push("La operación de asignación requiere indicar la nueva asignación.");
      }
      break;
    case "DEVOLUCION":
      if (!tieneValor(asignacionAnteriorId)) {
        errores.push("La operación de devolución requiere indicar la asignación anterior.");
      }
      break;
    case "TRASLADO":
      if (!tieneValor(ubicacionOrigenId) || !tieneValor(ubicacionDestinoId)) {
        errores.push("El traslado requiere ubicación de origen y ubicación de destino.");
      } else if (String(ubicacionOrigenId) === String(ubicacionDestinoId)) {
        errores.push("La ubicación de origen y la de destino deben ser distintas.");
      }
      break;
    case "CAMBIO_ESTADO":
      if (!tieneValor(estadoNuevo) || !ESTADOS_BIEN.includes(estadoNuevo)) {
        errores.push("El cambio de estado requiere un estado nuevo válido.");
      } else if (tieneValor(estadoAnterior) && estadoAnterior === estadoNuevo) {
        errores.push("El estado nuevo debe ser diferente al estado anterior.");
      }
      break;
    case "BAJA":
      if (tieneValor(estadoNuevo) && estadoNuevo !== "BAJA") {
        errores.push("En una operación de baja el estado nuevo debe ser BAJA.");
      }
      break;
    default:
      break;
  }

  return errores;
}

/**
 * Valida la coherencia integral de un detalle de remito según su tipo de operación.
 * @param {object} detalle
 * @returns {boolean}
 */
export function validarCoherenciaRemitoDetalle(detalle) {
  return obtenerErroresRemitoDetalle(detalle).length === 0;
}
