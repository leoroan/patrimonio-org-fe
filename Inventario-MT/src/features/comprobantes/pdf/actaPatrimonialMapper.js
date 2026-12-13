// Transformador puro y defensivo de entidades patrimoniales al modelo de vista normalizado del comprobante PDF.
import { TIPOS_OPERACION_PATRIMONIAL_LABELS } from "@/domain/patrimonioConstants";
import { env } from "@/lib/env";
import { formatDateValue, getEntityId } from "@/lib/formatters";
import { sanitizePdfFilename } from "@/features/comprobantes/pdf/pdfClient";

const DEFAULT_ORGANISMO_NOMBRE =
  env.appName && env.appName !== "app-name"
    ? env.appName
    : "Sistema de Control Patrimonial";

export const ESTADOS_BIEN_LABELS = Object.freeze({
  DISPONIBLE: "Disponible",
  ASIGNADO: "Asignado",
  EN_REPARACION: "En reparación",
  BAJA: "Baja patrimonial",
});

export const TITULOS_ACTA_POR_OPERACION = Object.freeze({
  ASIGNACION: {
    remito: "REMITO / ACTA DE ENTREGA DE BIENES PATRIMONIALES",
    constancia: "ACTA DE CONSTANCIA DE ENTREGA Y CUSTODIA PATRIMONIAL",
  },
  DEVOLUCION: {
    remito: "REMITO / ACTA DE DEVOLUCIÓN Y RETIRO DE BIENES PATRIMONIALES",
    constancia: "ACTA DE CONSTANCIA DE DEVOLUCIÓN DE BIENES PATRIMONIALES",
  },
  TRASLADO: {
    remito: "REMITO DE TRASLADO DE BIENES PATRIMONIALES",
    constancia: "ACTA DE CONSTANCIA DE TRASLADO PATRIMONIAL",
  },
  ALTA: {
    remito: "REMITO DE ALTA E INGRESO DE BIENES PATRIMONIALES",
    constancia: "ACTA DE CONSTANCIA DE ALTA PATRIMONIAL",
  },
  BAJA: {
    remito: "ACTA / REMITO DE BAJA DE BIENES PATRIMONIALES",
    constancia: "ACTA DE CONSTANCIA DE BAJA PATRIMONIAL",
  },
  CAMBIO_ESTADO: {
    remito: "COMPROBANTE DE CAMBIO DE ESTADO OPERATIVO DE BIENES",
    constancia: "ACTA DE CONSTANCIA DE CAMBIO DE ESTADO PATRIMONIAL",
  },
  TRASPASO_RESPONSABILIDAD: {
    remito: "REMITO / ACTA DE TRASPASO DE RESPONSABILIDAD",
    constancia: "ACTA DE TRASPASO DE RESPONSABILIDAD DE OFICINA",
  },
  OPERACION_MULTIPLE: {
    remito: "REMITO DE OPERACIONES PATRIMONIALES",
    constancia: "ACTA DE CONSTANCIA DE OPERACIONES PATRIMONIALES",
  },
});

const PREFIJO_ACTA_POR_OPERACION = Object.freeze({
  ASIGNACION: "ASIG",
  DEVOLUCION: "DEV",
  TRASLADO: "TRAS",
  ALTA: "ALTA",
  BAJA: "BAJA",
  CAMBIO_ESTADO: "EST",
  TRASPASO_RESPONSABILIDAD: "TRASP",
  OPERACION_MULTIPLE: "OP",
});

/**
 * Parsea de forma defensiva el campo snapshotDocumental inmutable de un remito confirmado.
 * @param {unknown} raw
 * @returns {object|null}
 */
export function parseSnapshotDocumental(raw) {
  if (!raw) return null;
  let parsed = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  const hasKnownShape =
    Number(parsed.schemaVersion) >= 1 ||
    Boolean(parsed.emisor) ||
    Boolean(parsed.receptor) ||
    Array.isArray(parsed.bienes);
  return hasKnownShape ? parsed : null;
}

/**
 * Convierte un arreglo, Map u objeto indexado en un Map uniforme con claves en texto.
 * @param {unknown} collection
 * @returns {Map<string, object>}
 */
export function toEntityMap(collection) {
  if (collection instanceof Map) {
    const normalized = new Map();
    for (const [k, v] of collection.entries()) {
      if (v && typeof v === "object") {
        normalized.set(String(k), v);
      }
    }
    return normalized;
  }

  const map = new Map();
  if (!collection) return map;

  if (Array.isArray(collection)) {
    for (const item of collection) {
      if (!item || typeof item !== "object") continue;
      const id = getEntityId(item);
      if (id !== "" && id !== null && id !== undefined) {
        map.set(String(id), item);
      }
    }
    return map;
  }

  if (typeof collection === "object") {
    for (const [key, value] of Object.entries(collection)) {
      if (value && typeof value === "object") {
        map.set(String(key), value);
      }
    }
  }

  return map;
}

function padIdentifier(id) {
  if (id === null || id === undefined || String(id).trim() === "") {
    return "S/N";
  }
  const raw = String(id).trim();
  return /^\d+$/.test(raw) ? raw.padStart(4, "0") : raw;
}

function cleanText(value, fallback = "") {
  if (value === null || value === undefined) return fallback;
  const trimmed = String(value).trim();
  return trimmed || fallback;
}

function formatDateTimeEmision(dateInput = new Date()) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime()))
    return formatDateValue(new Date().toISOString());
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

function formatDateOnly(value) {
  if (!value) {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const yyyy = now.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const dd = String(value.getDate()).padStart(2, "0");
    const mm = String(value.getMonth() + 1).padStart(2, "0");
    const yyyy = value.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
  const formatted = formatDateValue(value);
  return formatted && formatted !== "—" ? formatted : "—";
}

function formatEstadoBien(estado) {
  const code = cleanText(estado);
  if (!code) return "—";
  return ESTADOS_BIEN_LABELS[code] || code;
}

function resolveEntity(directObj, idValue, entityMap) {
  if (directObj && typeof directObj === "object") return directObj;
  if (
    idValue !== null &&
    idValue !== undefined &&
    String(idValue).trim() !== ""
  ) {
    return entityMap.get(String(idValue)) || null;
  }
  return null;
}

function formatEmpleadoNombre(emp, fallbackId = null) {
  if (emp && typeof emp === "object") {
    const apellidoNombre = [cleanText(emp.apellido), cleanText(emp.nombre)]
      .filter(Boolean)
      .join(", ");
    if (apellidoNombre) return apellidoNombre;
    if (cleanText(emp.nombreCompleto)) return cleanText(emp.nombreCompleto);
    if (cleanText(emp.username)) return cleanText(emp.username);
  }
  if (
    fallbackId !== null &&
    fallbackId !== undefined &&
    String(fallbackId).trim() !== ""
  ) {
    return `Empleado #${fallbackId}`;
  }
  return "";
}

function buildPersonaSnapshot(emp, fallbackId = null, cargoOverride = "") {
  const nombreCompleto = formatEmpleadoNombre(emp, fallbackId);
  const dni = cleanText(emp?.dni ?? emp?.documento ?? emp?.cuil);
  const legajo = cleanText(emp?.legajo ?? emp?.numeroLegajo);
  const cargo = cleanText(
    cargoOverride || emp?.cargo || emp?.funcion || emp?.puesto,
  );
  const email = cleanText(emp?.email);

  const documentoLegajoParts = [
    dni ? `DNI ${dni}` : "",
    legajo ? `Leg. ${legajo}` : "",
  ].filter(Boolean);

  return {
    id: getEntityId(emp) || fallbackId || null,
    nombreCompleto: nombreCompleto || "",
    dni: dni || "",
    legajo: legajo || "",
    documentoLegajo: documentoLegajoParts.join(" · "),
    cargo: cargo || "",
    email: email || "",
    datosCompletos: Boolean(nombreCompleto),
  };
}

function resolveEmpleadoUbicacion(
  emp,
  oficinasMap,
  ubicacionesMap,
  edificiosMap,
) {
  if (!emp || typeof emp !== "object") return "";
  if (emp.ubicacion || emp.ubicacionId) {
    const formatted = formatUbicacionDetalle(
      emp.ubicacion,
      emp.ubicacionId,
      ubicacionesMap,
      edificiosMap,
    );
    if (formatted && formatted !== "—") return formatted;
  }
  const adscripcionVigente = Array.isArray(emp.adscripciones)
    ? emp.adscripciones.find((a) => !a.fechaHasta) || emp.adscripciones[0]
    : null;
  if (adscripcionVigente?.ubicacion || adscripcionVigente?.ubicacionId) {
    const formatted = formatUbicacionDetalle(
      adscripcionVigente.ubicacion,
      adscripcionVigente.ubicacionId,
      ubicacionesMap,
      edificiosMap,
    );
    if (formatted && formatted !== "—") return formatted;
  }
  const ofiAdscripta = resolveEntity(
    adscripcionVigente?.oficina || emp.oficina,
    adscripcionVigente?.oficinaId ?? emp.oficinaId,
    oficinasMap,
  );
  if (ofiAdscripta?.ubicacion || ofiAdscripta?.ubicacionId) {
    const formatted = formatUbicacionDetalle(
      ofiAdscripta.ubicacion,
      ofiAdscripta.ubicacionId,
      ubicacionesMap,
      edificiosMap,
    );
    if (formatted && formatted !== "—") return formatted;
  }
  return "";
}

function formatUbicacionDetalle(
  ubicObj,
  fallbackId,
  ubicacionesMap,
  edificiosMap,
) {
  const ubic = resolveEntity(ubicObj, fallbackId, ubicacionesMap);
  if (!ubic) {
    return fallbackId ? `Ubicación #${fallbackId}` : "—";
  }
  const edId = ubic.edificioId ?? getEntityId(ubic.edificio);
  const edificio = resolveEntity(ubic.edificio, edId, edificiosMap);
  const parts = [
    cleanText(ubic.nombre),
    cleanText(ubic.piso) ? `Piso ${cleanText(ubic.piso)}` : "",
    cleanText(edificio?.nombre),
  ].filter(Boolean);

  return parts.join(" · ") || (fallbackId ? `Ubicación #${fallbackId}` : "—");
}

/**
 * Busca el responsable vigente o designado para una oficina dada.
 */
function resolveResponsableDeOficina({
  oficinaId,
  oficinaObj,
  responsableExplicito,
  responsabilidadesList,
  empleadosMap,
}) {
  if (responsableExplicito && typeof responsableExplicito === "object") {
    const empNested =
      responsableExplicito.empleado ||
      resolveEntity(null, responsableExplicito.empleadoId, empleadosMap) ||
      (responsableExplicito.apellido || responsableExplicito.nombre
        ? responsableExplicito
        : null);
    const cargo = cleanText(
      responsableExplicito.cargoResponsabilidad ||
        responsableExplicito.cargo ||
        responsableExplicito.rol,
    );
    if (empNested) {
      return {
        empleado: empNested,
        empleadoId: getEntityId(empNested) || responsableExplicito.empleadoId,
        cargoResponsabilidad: cargo || "Responsable de oficina",
      };
    }
  }

  const targetOficinaId = cleanText(oficinaId || getEntityId(oficinaObj));
  const candidates = [
    ...(Array.isArray(responsabilidadesList) ? responsabilidadesList : []),
    ...(Array.isArray(oficinaObj?.responsabilidades)
      ? oficinaObj.responsabilidades
      : []),
  ];

  const matching = candidates.filter((r) => {
    if (!r || typeof r !== "object") return false;
    const rOfiId = cleanText(r.oficinaId ?? getEntityId(r.oficina));
    return !targetOficinaId || !rOfiId || rOfiId === targetOficinaId;
  });

  const vigente =
    matching.find((r) => !r.fechaHasta && r.vigente !== false) ||
    matching[0] ||
    null;

  if (!vigente) return null;

  const empId = vigente.empleadoId ?? getEntityId(vigente.empleado);
  const emp = resolveEntity(vigente.empleado, empId, empleadosMap);

  return {
    empleado: emp,
    empleadoId: empId || null,
    cargoResponsabilidad:
      cleanText(vigente.cargoResponsabilidad || vigente.cargo || vigente.rol) ||
      "Responsable de oficina",
  };
}

/**
 * Resuelve el contexto XOR de custodia (Empleado, Oficina o Dirección) de una asignación.
 */
function resolveCustodiaAsignacion({
  asignacion,
  responsableOficina,
  responsabilidadesOficina,
  empleadosMap,
  oficinasMap,
  direccionesMap,
  ubicacionesMap,
  edificiosMap,
}) {
  if (!asignacion || typeof asignacion !== "object") return null;

  const empId = asignacion.empleadoId ?? getEntityId(asignacion.empleado);
  const ofiId = asignacion.oficinaId ?? getEntityId(asignacion.oficina);
  const dirId = asignacion.direccionId ?? getEntityId(asignacion.direccion);

  if (empId || asignacion.empleado) {
    const emp = resolveEntity(asignacion.empleado, empId, empleadosMap);
    const adscripcionVigente = Array.isArray(emp?.adscripciones)
      ? emp.adscripciones.find((a) => !a.fechaHasta) || emp.adscripciones[0]
      : null;
    const ofiAdscripta = resolveEntity(
      adscripcionVigente?.oficina,
      adscripcionVigente?.oficinaId,
      oficinasMap,
    );
    const dirAdscripta = resolveEntity(
      adscripcionVigente?.direccion || ofiAdscripta?.direccion,
      adscripcionVigente?.direccionId ?? ofiAdscripta?.direccionId,
      direccionesMap,
    );
    const persona = buildPersonaSnapshot(
      emp,
      empId,
      adscripcionVigente?.funcion || emp?.cargo,
    );
    const unidadParts = [
      cleanText(ofiAdscripta?.nombre),
      cleanText(dirAdscripta?.nombre),
    ].filter(Boolean);

    return {
      tipoDestinatario: "EMPLEADO",
      tipoDestinatarioLabel: "Empleado destinatario",
      titularCustodia: persona.nombreCompleto || `Empleado #${empId}`,
      unidadOrganizativa:
        unidadParts.join(" · ") || "Asignación personal directa",
      ubicacionReferencia:
        ofiAdscripta?.ubicacion || ofiAdscripta?.ubicacionId
          ? formatUbicacionDetalle(
              ofiAdscripta.ubicacion,
              ofiAdscripta.ubicacionId,
              ubicacionesMap,
              edificiosMap,
            )
          : resolveEmpleadoUbicacion(
              emp,
              oficinasMap,
              ubicacionesMap,
              edificiosMap,
            ),
      personaFirmante: persona,
    };
  }

  if (ofiId || asignacion.oficina) {
    const oficina = resolveEntity(asignacion.oficina, ofiId, oficinasMap);
    const direccion = resolveEntity(
      oficina?.direccion,
      oficina?.direccionId,
      direccionesMap,
    );
    const respInfo = resolveResponsableDeOficina({
      oficinaId: ofiId,
      oficinaObj: oficina,
      responsableExplicito: responsableOficina,
      responsabilidadesList: responsabilidadesOficina,
      empleadosMap,
    });
    const personaFirmante = respInfo
      ? buildPersonaSnapshot(
          respInfo.empleado,
          respInfo.empleadoId,
          respInfo.cargoResponsabilidad,
        )
      : buildPersonaSnapshot(null, null, "Responsable de oficina");

    const ofiNombre = cleanText(oficina?.nombre) || `Oficina #${ofiId}`;
    const dirNombre = cleanText(direccion?.nombre);

    return {
      tipoDestinatario: "OFICINA",
      tipoDestinatarioLabel: "Oficina destinataria",
      titularCustodia: ofiNombre,
      unidadOrganizativa: [ofiNombre, dirNombre].filter(Boolean).join(" · "),
      ubicacionReferencia:
        oficina?.ubicacion || oficina?.ubicacionId
          ? formatUbicacionDetalle(
              oficina?.ubicacion,
              oficina?.ubicacionId,
              ubicacionesMap,
              edificiosMap,
            )
          : "",
      personaFirmante,
    };
  }

  if (dirId || asignacion.direccion) {
    const direccion = resolveEntity(
      asignacion.direccion,
      dirId,
      direccionesMap,
    );
    const dirNombre = cleanText(direccion?.nombre) || `Dirección #${dirId}`;
    const personaExplicita = responsableOficina
      ? buildPersonaSnapshot(
          responsableOficina.empleado || responsableOficina,
          responsableOficina.empleadoId || getEntityId(responsableOficina),
          responsableOficina.cargoResponsabilidad ||
            responsableOficina.cargo ||
            "Autoridad / Responsable de Dirección",
        )
      : buildPersonaSnapshot(null, null, "Responsable de Dirección");

    return {
      tipoDestinatario: "DIRECCION",
      tipoDestinatarioLabel: "Dirección destinataria",
      titularCustodia: dirNombre,
      unidadOrganizativa: dirNombre,
      ubicacionReferencia: "",
      personaFirmante: personaExplicita,
    };
  }

  return null;
}

/**
 * Construye una fila de bien normalizada para la tabla principal del comprobante.
 */
function buildBienRow({
  index,
  bienObj,
  bienId,
  detalle,
  tipoOperacionGlobal,
  bienesMap,
  categoriasMap,
  marcasMap,
  modelosMap,
  ubicacionesMap,
  edificiosMap,
}) {
  const resolvedId = bienId ?? detalle?.bienId ?? getEntityId(bienObj);
  const bien = resolveEntity(bienObj ?? detalle?.bien, resolvedId, bienesMap);

  const catId = bien?.categoriaBienId ?? getEntityId(bien?.categoriaBien);
  const catObj = resolveEntity(bien?.categoriaBien, catId, categoriasMap);
  const catPadre = catObj?.categoriaPadreId
    ? categoriasMap.get(String(catObj.categoriaPadreId))
    : null;
  const categoriaNombre = [
    cleanText(catPadre?.nombre),
    cleanText(catObj?.nombre),
  ]
    .filter(Boolean)
    .join(" / ");

  const marcaNombre =
    cleanText(bien?.marca?.nombre) ||
    (typeof bien?.marca === "string" ? cleanText(bien.marca) : "") ||
    cleanText(marcasMap.get(String(bien?.marcaId ?? ""))?.nombre);

  const modeloNombre =
    cleanText(bien?.modelo?.nombre) ||
    (typeof bien?.modelo === "string" ? cleanText(bien.modelo) : "") ||
    cleanText(modelosMap.get(String(bien?.modeloId ?? ""))?.nombre);

  const marcaModelo = [marcaNombre, modeloNombre].filter(Boolean).join(" · ");

  const numeroPatrimonio =
    cleanText(bien?.numeroPatrimonio ?? bien?.numero_patrimonio) ||
    (resolvedId ? `#${resolvedId}` : "S/N");
  const mtEquipo = cleanText(bien?.mtEquipo ?? bien?.mt_equipo) || "—";
  const descripcion =
    cleanText(bien?.descripcion || bien?.nombre || detalle?.descripcion) ||
    (resolvedId ? `Bien patrimonial #${resolvedId}` : "Bien patrimonial");
  const numeroSerie = cleanText(bien?.numeroSerie ?? bien?.numero_serie) || "—";

  const opLinea = cleanText(detalle?.tipoOperacion) || tipoOperacionGlobal;
  const estadoNuevoCode = cleanText(detalle?.estadoNuevo);
  const estadoAnteriorCode = cleanText(detalle?.estadoAnterior);
  const estadoBienCode = cleanText(bien?.estado);

  let estadoDisplay = "—";
  if (
    estadoAnteriorCode &&
    estadoNuevoCode &&
    estadoAnteriorCode !== estadoNuevoCode
  ) {
    estadoDisplay = `${formatEstadoBien(estadoAnteriorCode)} -> ${formatEstadoBien(estadoNuevoCode)}`;
  } else if (estadoNuevoCode) {
    estadoDisplay = formatEstadoBien(estadoNuevoCode);
  } else if (opLinea === "ASIGNACION") {
    estadoDisplay = formatEstadoBien("ASIGNADO");
  } else if (opLinea === "DEVOLUCION") {
    estadoDisplay = formatEstadoBien("DISPONIBLE");
  } else if (estadoBienCode) {
    estadoDisplay = formatEstadoBien(estadoBienCode);
  }

  const rawUbicOrigenObj =
    detalle?.ubicacionOrigen ?? detalle?.ubicacionAnterior ?? null;
  const rawUbicOrigenId =
    detalle?.ubicacionOrigenId ?? detalle?.ubicacionAnteriorId ?? null;
  const ubicOrigen =
    rawUbicOrigenObj || rawUbicOrigenId
      ? formatUbicacionDetalle(
          rawUbicOrigenObj,
          rawUbicOrigenId,
          ubicacionesMap,
          edificiosMap,
        )
      : "";

  const rawUbicDestinoObj =
    detalle?.ubicacionDestino ?? detalle?.ubicacionNueva ?? null;
  const rawUbicDestinoId =
    detalle?.ubicacionDestinoId ?? detalle?.ubicacionNuevaId ?? null;
  const ubicDestino =
    rawUbicDestinoObj || rawUbicDestinoId
      ? formatUbicacionDetalle(
          rawUbicDestinoObj,
          rawUbicDestinoId,
          ubicacionesMap,
          edificiosMap,
        )
      : bien?.ubicacion || bien?.ubicacionId
        ? formatUbicacionDetalle(
            bien?.ubicacion,
            bien?.ubicacionId,
            ubicacionesMap,
            edificiosMap,
          )
        : "";

  return {
    index,
    bienId: resolvedId || null,
    numeroPatrimonio,
    mtEquipo,
    descripcion,
    categoria: categoriaNombre || "",
    marca: marcaNombre || "",
    modelo: modeloNombre || "",
    marcaModelo,
    numeroSerie,
    tipoOperacion: opLinea,
    tipoOperacionLabel:
      TIPOS_OPERACION_PATRIMONIAL_LABELS[opLinea] || opLinea || "—",
    estado: estadoDisplay,
    ubicacionOrigen: ubicOrigen,
    ubicacionDestino: ubicDestino,
    observaciones: cleanText(detalle?.observaciones),
  };
}

/**
 * Redacta la cláusula institucional de conformidad adaptada al tipo de operación patrimonial.
 */
function buildClausulaConformidad(tipoOperacion, esAnulado) {
  if (esAnulado) {
    return "DOCUMENTO ANULADO: El presente comprobante carece de validez para respaldar entregas, retiros o transferencias de custodia patrimonial.";
  }

  switch (tipoOperacion) {
    case "ASIGNACION":
      return "Por medio de la presente se deja constancia de la entrega y recepción en conformidad de los bienes patrimoniales detallados precedentemente, asumiendo la parte receptora la responsabilidad por su custodia, conservación, buen uso institucional y comunicación inmediata ante extravío, siniestro o desperfecto técnico, conforme a la normativa patrimonial vigente.";
    case "DEVOLUCION":
      return "Por medio de la presente se deja constancia de la devolución y recepción de los bienes patrimoniales individualizados en este documento, cesando a partir de la fecha la tenencia asignada al responsable saliente y reintegrándose los activos al ámbito de control patrimonial en el estado consignado.";
    case "TRASLADO":
      return "Por medio de la presente se certifica el traslado físico de los bienes patrimoniales detallados desde la ubicación de origen hacia la ubicación de destino indicada, verificándose su correspondencia de inventario al momento de la recepción.";
    case "ALTA":
      return "Por medio de la presente se deja constancia del ingreso e incorporación física al inventario patrimonial de los bienes detallados en el cuadro precedente.";
    case "BAJA":
      return "Por medio de la presente se deja constancia formal de la baja patrimonial de los bienes detallados, conforme a las actuaciones y motivos registrados en el sistema de control patrimonial.";
    case "TRASPASO_RESPONSABILIDAD":
      return "Por medio de la presente se deja constancia formal del traspaso de responsabilidad y custodia institucional de la oficina detallada, haciendo entrega el responsable saliente al responsable entrante por herencia de cargo de los bienes patrimoniales inventariados en el cuadro precedente, quien los recibe y suscribe de conformidad conforme a la normativa patrimonial vigente.";
    default:
      return "Por medio de la presente las partes intervinientes dejan constancia de conformidad respecto de la operación patrimonial asentada sobre los bienes individualizados en el presente documento.";
  }
}

function formatSnapshotUbicacion(
  value,
  ubicacionesMap = null,
  edificiosMap = null,
) {
  if (!value) return "";
  const resolveIdFromMap = (idVal) => {
    if (idVal === null || idVal === undefined || !ubicacionesMap?.size) {
      return "";
    }
    const ubic = ubicacionesMap.get(String(idVal));
    if (!ubic) return "";
    const resolved = formatUbicacionDetalle(
      ubic,
      idVal,
      ubicacionesMap,
      edificiosMap || new Map(),
    );
    return resolved && resolved !== "—" ? resolved : "";
  };

  if (typeof value === "string") {
    const trimmed = cleanText(value);
    if (!trimmed || trimmed === "—") return "";
    if (/^\d+$/.test(trimmed)) {
      return resolveIdFromMap(trimmed);
    }
    return trimmed;
  }
  if (typeof value === "number") {
    return resolveIdFromMap(value);
  }
  if (typeof value === "object") {
    const edificioNombre =
      cleanText(value.edificioNombre ?? value.edificio?.nombre) ||
      (typeof value.edificio === "string" ? cleanText(value.edificio) : "");
    const parts = [
      cleanText(value.nombre ?? value.ubicacionNombre ?? value.descripcion),
      cleanText(value.piso) ? `Piso ${cleanText(value.piso)}` : "",
      edificioNombre,
    ].filter(Boolean);
    if (parts.length > 0) return parts.join(" · ");
    const idFallback = value.ubicacionId ?? getEntityId(value);
    if (idFallback) {
      return resolveIdFromMap(idFallback);
    }
  }
  return "";
}

function buildPersonaFromSnapshot(personSnap, cargoFallback = "") {
  if (!personSnap || typeof personSnap !== "object") {
    return buildPersonaSnapshot(null, null, cargoFallback);
  }
  const nombreCompleto =
    cleanText(personSnap.nombreCompleto) ||
    [cleanText(personSnap.apellido), cleanText(personSnap.nombre)]
      .filter(Boolean)
      .join(", ");
  const dni = cleanText(
    personSnap.dni ?? personSnap.documento ?? personSnap.cuil,
  );
  const legajo = cleanText(personSnap.legajo ?? personSnap.numeroLegajo);
  const cargo = cleanText(
    personSnap.cargoResponsabilidad ||
      personSnap.cargo ||
      personSnap.funcion ||
      personSnap.puesto ||
      cargoFallback,
  );
  const email = cleanText(personSnap.email);
  const documentoLegajo = [
    dni ? `DNI ${dni}` : "",
    legajo ? `Leg. ${legajo}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    id: personSnap.empleadoId ?? personSnap.id ?? null,
    nombreCompleto: nombreCompleto || "",
    dni: dni || "",
    legajo: legajo || "",
    documentoLegajo,
    cargo: cargo || "",
    email: email || "",
    datosCompletos: Boolean(nombreCompleto),
  };
}

function buildBienRowFromSnapshot(
  item,
  index,
  tipoOperacionGlobal,
  { ubicacionesMap = null, edificiosMap = null } = {},
) {
  const b = item && typeof item === "object" ? item : {};
  const resolvedId = b.bienId ?? b.id ?? null;
  const marcaNombre =
    typeof b.marca === "object"
      ? cleanText(b.marca?.nombre)
      : cleanText(b.marca);
  const modeloNombre =
    typeof b.modelo === "object"
      ? cleanText(b.modelo?.nombre)
      : cleanText(b.modelo);
  const categoriaNombre =
    typeof b.categoria === "object"
      ? cleanText(b.categoria?.nombre)
      : cleanText(b.categoria);
  const marcaModelo = [marcaNombre, modeloNombre].filter(Boolean).join(" · ");

  const opLinea = cleanText(b.tipoOperacion) || tipoOperacionGlobal;
  const estadoAnteriorCode = cleanText(b.estadoAnterior);
  const estadoNuevoCode = cleanText(b.estadoNuevo);
  const estadoDirecto = cleanText(b.estado);

  let estadoDisplay = "—";
  if (
    estadoAnteriorCode &&
    estadoNuevoCode &&
    estadoAnteriorCode !== estadoNuevoCode
  ) {
    estadoDisplay = `${formatEstadoBien(estadoAnteriorCode)} -> ${formatEstadoBien(estadoNuevoCode)}`;
  } else if (estadoNuevoCode) {
    estadoDisplay = formatEstadoBien(estadoNuevoCode);
  } else if (estadoDirecto) {
    estadoDisplay = formatEstadoBien(estadoDirecto);
  } else if (opLinea === "ASIGNACION") {
    estadoDisplay = formatEstadoBien("ASIGNADO");
  } else if (opLinea === "DEVOLUCION") {
    estadoDisplay = formatEstadoBien("DISPONIBLE");
  }

  return {
    index,
    bienId: resolvedId,
    numeroPatrimonio:
      cleanText(b.numeroPatrimonio ?? b.numero_patrimonio) ||
      (resolvedId ? `#${resolvedId}` : "S/N"),
    mtEquipo: cleanText(b.mtEquipo ?? b.mt_equipo) || "—",
    descripcion:
      cleanText(b.descripcion || b.nombre) ||
      (resolvedId ? `Bien patrimonial #${resolvedId}` : "Bien patrimonial"),
    categoria: categoriaNombre,
    marca: marcaNombre,
    modelo: modeloNombre,
    marcaModelo,
    numeroSerie: cleanText(b.numeroSerie ?? b.numero_serie) || "—",
    tipoOperacion: opLinea,
    tipoOperacionLabel:
      TIPOS_OPERACION_PATRIMONIAL_LABELS[opLinea] || opLinea || "—",
    estado: estadoDisplay,
    ubicacionOrigen: formatSnapshotUbicacion(
      b.ubicacionOrigen ??
        b.ubicacionAnterior ??
        b.ubicacionOrigenId ??
        b.ubicacionAnteriorId,
      ubicacionesMap,
      edificiosMap,
    ),
    ubicacionDestino: formatSnapshotUbicacion(
      b.ubicacionDestino ??
        b.ubicacionNueva ??
        b.ubicacionDestinoId ??
        b.ubicacionNuevaId,
      ubicacionesMap,
      edificiosMap,
    ),
    observaciones: cleanText(b.observaciones),
  };
}

function buildActaFromImmutableSnapshot({
  remito,
  snapshot,
  remitoDetalles = [],
  explicitTipoOperacion = "",
  explicitObservaciones = "",
  explicitUbicOrigen = null,
  explicitUbicDestino = null,
  aclaracionAdicional = "",
  incluirRenglonesManuscritos,
  fechaEmision = new Date(),
  empleadosMap = new Map(),
  oficinasMap = new Map(),
  ubicacionesMap = new Map(),
  edificiosMap = new Map(),
}) {
  const empSnap =
    snapshot.empresa && typeof snapshot.empresa === "object"
      ? snapshot.empresa
      : null;
  const organismoNombre =
    cleanText(empSnap?.nombre) ||
    cleanText(empSnap?.razonSocial) ||
    DEFAULT_ORGANISMO_NOMBRE;
  const organismoRazonSocial =
    cleanText(empSnap?.razonSocial) &&
    cleanText(empSnap?.razonSocial) !== organismoNombre
      ? cleanText(empSnap?.razonSocial)
      : "";
  const organismoCuit = cleanText(empSnap?.cuit);

  const rawBienesSnap = Array.isArray(snapshot.bienes) ? snapshot.bienes : [];
  const tiposEnBienes = Array.from(
    new Set(
      rawBienesSnap.map((b) => cleanText(b?.tipoOperacion)).filter(Boolean),
    ),
  );

  let tipoOperacion =
    cleanText(snapshot.tipoDocumento) ||
    cleanText(snapshot.tipoOperacion) ||
    cleanText(explicitTipoOperacion);
  if (!tipoOperacion) {
    if (tiposEnBienes.length === 1) {
      tipoOperacion = tiposEnBienes[0];
    } else if (tiposEnBienes.length > 1) {
      tipoOperacion = "OPERACION_MULTIPLE";
    } else {
      tipoOperacion = "ASIGNACION";
    }
  }

  const titulosOp =
    TITULOS_ACTA_POR_OPERACION[tipoOperacion] ||
    TITULOS_ACTA_POR_OPERACION.OPERACION_MULTIPLE;
  const tituloDocumento = titulosOp.remito;

  const tipoOperacionLabel =
    tipoOperacion === "OPERACION_MULTIPLE"
      ? tiposEnBienes
          .map((t) => TIPOS_OPERACION_PATRIMONIAL_LABELS[t] || t)
          .join(" / ") || "Operación múltiple"
      : TIPOS_OPERACION_PATRIMONIAL_LABELS[tipoOperacion] || tipoOperacion;

  const remId = getEntityId(remito);
  const codigoReferencia =
    cleanText(remito?.numero) ||
    cleanText(snapshot.numeroRemito ?? snapshot.numero) ||
    `REM-#${padIdentifier(remId)}`;
  const estadoDocumento =
    cleanText(remito?.estado) || cleanText(snapshot.estado) || "CONFIRMADO";

  const fechaOperacionRaw =
    remito?.fecha ||
    snapshot.fecha ||
    snapshot.confirmadoEn ||
    remito?.createdAt ||
    fechaEmision;
  const fechaDocumento = formatDateOnly(fechaOperacionRaw);
  const fechaHoraEmision = formatDateTimeEmision(fechaEmision);

  const renglonesBienes = rawBienesSnap.map((b, idx) =>
    buildBienRowFromSnapshot(b, idx + 1, tipoOperacion, {
      ubicacionesMap,
      edificiosMap,
    }),
  );

  const detallesFallback = Array.isArray(remitoDetalles)
    ? remitoDetalles
    : Array.isArray(remito?.detalles)
      ? remito.detalles
      : Array.isArray(remito?.remitoDetalles)
        ? remito.remitoDetalles
        : [];

  const detallesUbicOrigen = detallesFallback
    .map((d) =>
      formatSnapshotUbicacion(
        d?.ubicacionOrigen ??
          d?.ubicacionAnterior ??
          d?.ubicacionOrigenId ??
          d?.ubicacionAnteriorId,
        ubicacionesMap,
        edificiosMap,
      ),
    )
    .filter(Boolean);

  const detallesUbicDestino = detallesFallback
    .map((d) =>
      formatSnapshotUbicacion(
        d?.ubicacionDestino ??
          d?.ubicacionNueva ??
          d?.ubicacionDestinoId ??
          d?.ubicacionNuevaId,
        ubicacionesMap,
        edificiosMap,
      ),
    )
    .filter(Boolean);

  const ubicacionOrigenExplicita = formatSnapshotUbicacion(
    explicitUbicOrigen,
    ubicacionesMap,
    edificiosMap,
  );
  const ubicacionDestinoExplicita = formatSnapshotUbicacion(
    explicitUbicDestino,
    ubicacionesMap,
    edificiosMap,
  );

  const ubicacionOrigenTexto = summarizeDistinctValues(
    [
      ...renglonesBienes.map((r) => r.ubicacionOrigen),
      ...detallesUbicOrigen,
    ],
    "—",
  );
  const ubicacionDestinoTexto = summarizeDistinctValues(
    [
      ...renglonesBienes.map((r) => r.ubicacionDestino),
      ...detallesUbicDestino,
    ],
    "—",
  );

  const resolvePersonSnapUbicacion = (personSnap) => {
    if (!personSnap || typeof personSnap !== "object") return "";
    const direct = formatSnapshotUbicacion(
      personSnap.ubicacion ??
        personSnap.ubicacionNombre ??
        personSnap.ubicacionId ??
        personSnap.oficina?.ubicacion ??
        personSnap.oficina?.ubicacionId,
      ubicacionesMap,
      edificiosMap,
    );
    if (direct) return direct;
    const empId = personSnap.empleadoId ?? personSnap.id ?? null;
    const empEntity = resolveEntity(null, empId, empleadosMap);
    return resolveEmpleadoUbicacion(
      empEntity,
      oficinasMap,
      ubicacionesMap,
      edificiosMap,
    );
  };

  const emisorUbicacion = resolvePersonSnapUbicacion(snapshot.emisor);
  const receptorUbicacion = resolvePersonSnapUbicacion(snapshot.receptor);

  const dest =
    snapshot.destinatario && typeof snapshot.destinatario === "object"
      ? snapshot.destinatario
      : null;
  const destTipo = cleanText(dest?.tipo).toUpperCase();
  const destNombre = cleanText(dest?.nombre);
  const destDireccion = cleanText(dest?.direccionNombre);
  const destOficinaEntity =
    destTipo === "OFICINA"
      ? resolveEntity(null, dest?.oficinaId ?? dest?.id, oficinasMap)
      : null;
  const destEmpleadoEntity =
    destTipo === "EMPLEADO"
      ? resolveEntity(
          null,
          dest?.empleadoId ??
            dest?.id ??
            (tipoOperacion === "DEVOLUCION"
              ? (snapshot.emisor?.empleadoId ?? snapshot.emisor?.id)
              : (snapshot.receptor?.empleadoId ?? snapshot.receptor?.id)),
          empleadosMap,
        )
      : null;
  const destEmpAdscripcion =
    destEmpleadoEntity && Array.isArray(destEmpleadoEntity.adscripciones)
      ? destEmpleadoEntity.adscripciones.find(
          (a) => !a?.fechaHasta && a?.vigente !== false,
        ) || destEmpleadoEntity.adscripciones[0]
      : null;
  const destEmpOficina = destEmpAdscripcion
    ? resolveEntity(
        destEmpAdscripcion.oficina,
        destEmpAdscripcion.oficinaId,
        oficinasMap,
      )
    : null;
  const destEmpUnidad = [
    cleanText(destEmpOficina?.nombre),
    cleanText(
      destEmpAdscripcion?.direccion?.nombre || destEmpOficina?.direccion?.nombre,
    ),
  ]
    .filter(Boolean)
    .join(" · ");

  const destUbicacion =
    formatSnapshotUbicacion(dest?.ubicacion, ubicacionesMap, edificiosMap) ||
    [
      cleanText(dest?.ubicacionNombre),
      cleanText(dest?.piso) ? `Piso ${cleanText(dest.piso)}` : "",
      cleanText(dest?.edificioNombre),
    ]
      .filter(Boolean)
      .join(" · ") ||
    formatSnapshotUbicacion(dest?.ubicacionId, ubicacionesMap, edificiosMap) ||
    formatSnapshotUbicacion(
      destOficinaEntity?.ubicacion ?? destOficinaEntity?.ubicacionId,
      ubicacionesMap,
      edificiosMap,
    ) ||
    resolveEmpleadoUbicacion(
      destEmpleadoEntity,
      oficinasMap,
      ubicacionesMap,
      edificiosMap,
    );

  let datosEntrega;
  let datosRecepcion;
  let firmanteEntrega;
  let firmanteRecibe;

  if (tipoOperacion === "TRASPASO_RESPONSABILIDAD") {
    const personaSaliente = buildPersonaFromSnapshot(
      snapshot.emisor,
      "Responsable saliente",
    );
    const personaEntrante = buildPersonaFromSnapshot(
      snapshot.receptor,
      "Responsable entrante",
    );
    const titularOficina = destNombre || "Oficina";
    const unidadOficina = destDireccion || titularOficina;
    const ubicacionOficina =
      destUbicacion ||
      (ubicacionOrigenTexto !== "—" ? ubicacionOrigenTexto : ubicacionDestinoTexto);

    datosEntrega = {
      tituloSeccion: "DATOS DEL RESPONSABLE SALIENTE",
      tipoCustodiaLabel: "Oficina en traspaso",
      titular: titularOficina,
      unidadOrganizativa: unidadOficina,
      responsableNombre: personaSaliente.nombreCompleto || "—",
      responsableDocumento: personaSaliente.documentoLegajo || "—",
      responsableCargo: personaSaliente.cargo || "Responsable saliente",
      ubicacion: ubicacionOficina || "—",
    };

    datosRecepcion = {
      tituloSeccion: "DATOS DEL RESPONSABLE ENTRANTE (HERENCIA DE CARGO)",
      tipoCustodiaLabel: "Oficina en traspaso",
      titular: titularOficina,
      unidadOrganizativa: unidadOficina,
      responsableNombre: personaEntrante.nombreCompleto || "—",
      responsableDocumento: personaEntrante.documentoLegajo || "—",
      responsableCargo: personaEntrante.cargo || "Responsable entrante",
      ubicacion: ubicacionOficina || "—",
    };

    firmanteEntrega = {
      etiquetaRol: "ENTREGUÉ CONFORME (RESPONSABLE SALIENTE)",
      subtituloRol: `Responsable saliente — ${titularOficina}`,
      ...personaSaliente,
      fecha: fechaDocumento,
    };

    firmanteRecibe = {
      etiquetaRol: "RECIBÍ CONFORME (RESPONSABLE ENTRANTE)",
      subtituloRol: `Responsable entrante — ${titularOficina}`,
      ...personaEntrante,
      fecha: fechaDocumento,
    };
  } else if (tipoOperacion === "DEVOLUCION") {
    const personaSaliente = buildPersonaFromSnapshot(
      snapshot.emisor,
      "Responsable saliente",
    );
    const personaReceptora = buildPersonaFromSnapshot(
      snapshot.receptor,
      "Control Patrimonial",
    );
    const esUnidad = destTipo === "OFICINA" || destTipo === "DIRECCION";
    const unidadSaliente =
      destTipo === "EMPLEADO"
        ? destEmpUnidad || destDireccion || "Asignación personal directa"
        : [destNombre, destDireccion].filter(Boolean).join(" · ") || "—";

    datosEntrega = {
      tituloSeccion: "DATOS DE DEVOLUCIÓN / CUSTODIA SALIENTE",
      tipoCustodiaLabel:
        destTipo === "OFICINA"
          ? "Oficina saliente"
          : destTipo === "DIRECCION"
            ? "Dirección saliente"
            : "Responsable que devuelve",
      titular: destNombre || personaSaliente.nombreCompleto || "—",
      unidadOrganizativa: unidadSaliente,
      responsableNombre: personaSaliente.nombreCompleto || "—",
      responsableDocumento: personaSaliente.documentoLegajo || "—",
      responsableCargo: personaSaliente.cargo || "—",
      ubicacion:
        ubicacionOrigenTexto !== "—"
          ? ubicacionOrigenTexto
          : destUbicacion ||
            emisorUbicacion ||
            ubicacionOrigenExplicita ||
            "—",
    };

    datosRecepcion = {
      tituloSeccion: "DATOS DE RECEPCIÓN / PATRIMONIO DESTINO",
      tipoCustodiaLabel: "Área receptora",
      titular: organismoNombre,
      unidadOrganizativa: "Soporte, control de inventario",
      responsableNombre: personaReceptora.nombreCompleto || "—",
      responsableDocumento: personaReceptora.documentoLegajo || "—",
      responsableCargo: personaReceptora.cargo || "Control Patrimonial",
      ubicacion:
        ubicacionDestinoTexto !== "—"
          ? ubicacionDestinoTexto
          : receptorUbicacion || ubicacionDestinoExplicita || "—",
    };

    firmanteEntrega = {
      etiquetaRol: "ENTREGUÉ CONFORME (DEVOLUCIÓN)",
      subtituloRol:
        esUnidad && destNombre
          ? `Responsable — ${destNombre}`
          : "Titular / Responsable saliente",
      ...personaSaliente,
      fecha: fechaDocumento,
    };

    firmanteRecibe = {
      etiquetaRol: "RECIBÍ CONFORME (PATRIMONIO)",
      subtituloRol: "Operador / Receptor de Control Patrimonial",
      ...personaReceptora,
      fecha: fechaDocumento,
    };
  } else {
    const personaEmisora = buildPersonaFromSnapshot(
      snapshot.emisor,
      "Control Patrimonial",
    );
    const personaReceptora = buildPersonaFromSnapshot(
      snapshot.receptor,
      "Destinatario / Responsable",
    );
    const esUnidad = destTipo === "OFICINA" || destTipo === "DIRECCION";
    const unidadDestino =
      destTipo === "EMPLEADO"
        ? destEmpUnidad || destDireccion || "Asignación personal directa"
        : [destNombre, destDireccion].filter(Boolean).join(" · ") || "—";

    datosEntrega = {
      tituloSeccion: "DATOS DE ENTREGA / ORIGEN",
      tipoCustodiaLabel: "Área emisora",
      titular: organismoNombre,
      unidadOrganizativa: "Soporte, control de inventario",
      responsableNombre: personaEmisora.nombreCompleto || "—",
      responsableDocumento: personaEmisora.documentoLegajo || "—",
      responsableCargo: personaEmisora.cargo || "Control Patrimonial",
      ubicacion:
        ubicacionOrigenTexto !== "—"
          ? ubicacionOrigenTexto
          : ubicacionOrigenExplicita || emisorUbicacion || "—",
    };

    datosRecepcion = {
      tituloSeccion:
        tipoOperacion === "ASIGNACION"
          ? "DATOS DE RECEPCIÓN / CUSTODIA DESTINO"
          : "DATOS DE RECEPCIÓN / DESTINO",
      tipoCustodiaLabel:
        destTipo === "OFICINA"
          ? "Oficina destinataria"
          : destTipo === "DIRECCION"
            ? "Dirección destinataria"
            : destTipo === "EMPLEADO"
              ? "Empleado destinatario"
              : "Destinatario / Receptor",
      titular: destNombre || personaReceptora.nombreCompleto || "—",
      unidadOrganizativa: unidadDestino,
      responsableNombre: personaReceptora.nombreCompleto || "—",
      responsableDocumento: personaReceptora.documentoLegajo || "—",
      responsableCargo: personaReceptora.cargo || "—",
      ubicacion:
        ubicacionDestinoTexto !== "—"
          ? ubicacionDestinoTexto
          : destUbicacion ||
            receptorUbicacion ||
            ubicacionDestinoExplicita ||
            "—",
    };

    firmanteEntrega = {
      etiquetaRol: "ENTREGUÉ CONFORME",
      subtituloRol: "Emisor / Control Patrimonial",
      ...personaEmisora,
      fecha: fechaDocumento,
    };

    firmanteRecibe = {
      etiquetaRol: "RECIBÍ CONFORME",
      subtituloRol:
        esUnidad && destNombre
          ? `Responsable firmante — ${destNombre}`
          : "Destinatario / Responsable receptor",
      ...personaReceptora,
      fecha: fechaDocumento,
    };
  }

  const observacionesBase = cleanText(
    explicitObservaciones || snapshot.observaciones || remito?.observaciones,
  );
  const motivoAnulacion = cleanText(remito?.motivoAnulacion);
  const ordenCompraNumero = cleanText(
    snapshot.ordenCompraNumero ||
      remito?.ordenCompra?.numero ||
      (remito?.ordenCompraId ? `OC #${remito.ordenCompraId}` : ""),
  );
  const remitoProveedor = cleanText(
    snapshot.remitoProveedor || remito?.remitoProveedor,
  );
  const aclaracionTexto = cleanText(aclaracionAdicional);
  const esAnulado = estadoDocumento === "ANULADO";
  const esPendiente = estadoDocumento === "PENDIENTE";

  const mostrarRenglonesManuscritos =
    typeof incluirRenglonesManuscritos === "boolean"
      ? incluirRenglonesManuscritos
      : !observacionesBase && !aclaracionTexto;

  const nombreArchivoSugerido = sanitizePdfFilename(
    `${codigoReferencia.replace(/#/g, "")}`,
    "acta-patrimonial",
  );

  return {
    origenDatos: "REMITO",
    esActaConstancia: false,
    esSnapshotInmutable: true,
    confirmadoEn: cleanText(snapshot.confirmadoEn) || null,
    tipoDocumentoLabel: "Remito patrimonial",
    tituloDocumento,
    codigoReferencia,
    remitoId: remId || null,
    asignacionId: null,
    tipoOperacion,
    tipoOperacionLabel,
    estadoDocumento,
    esAnulado,
    esPendiente,
    motivoAnulacion,
    fechaDocumento,
    fechaHoraEmision,
    organismoNombre,
    organismoRazonSocial,
    organismoCuit,
    ordenCompraNumero,
    remitoProveedor,
    entrega: datosEntrega,
    recepcion: datosRecepcion,
    bienes: renglonesBienes,
    totalBienes: renglonesBienes.length,
    observaciones: observacionesBase,
    aclaracionAdicional: aclaracionTexto,
    incluirRenglonesManuscritos: mostrarRenglonesManuscritos,
    clausulaConformidad: buildClausulaConformidad(tipoOperacion, esAnulado),
    firmanteEntrega,
    firmanteRecibe,
    nombreArchivoSugerido,
  };
}

function summarizeDistinctValues(values, fallback = "—") {
  const unique = Array.from(
    new Set(
      values.map((v) => cleanText(v)).filter((v) => Boolean(v) && v !== "—"),
    ),
  );
  if (unique.length === 0) return fallback;
  if (unique.length === 1) return unique[0];
  return unique.join(" / ");
}

/**
 * Construye el modelo de datos normalizado para el comprobante / acta patrimonial A4.
 * Soporta emisión desde Remito + RemitoDetalle[] o respaldo desde Asignacion / MovimientoBien.
 *
 * @param {object} input
 * @returns {object} Modelo normalizado listo para createActaPatrimonialDocDefinition(actaData).
 */
export function buildActaPatrimonialData(input = {}) {
  const {
    remito = null,
    remitoDetalles = [],
    asignacion = null,
    asignaciones = [],
    movimiento = null,
    bien = null,
    bienes = [],
    tipoOperacion: explicitTipoOperacion = "",
    empresa = null,
    empleadoEmisor: explicitEmisor = null,
    empleadoReceptor: explicitReceptor = null,
    operadorPatrimonio = null,
    responsableOficina = null,
    ubicacionOrigen: explicitUbicOrigen = null,
    ubicacionDestino: explicitUbicDestino = null,
    observaciones: explicitObservaciones = "",
    aclaracionAdicional = "",
    incluirRenglonesManuscritos,
    fechaEmision = new Date(),
    catalogos = {},
  } = input;

  const empleadosMap = toEntityMap(
    input.empleadosMap ?? catalogos.empleados ?? input.empleados,
  );
  const oficinasMap = toEntityMap(
    input.oficinasMap ?? catalogos.oficinas ?? input.oficinas,
  );
  const direccionesMap = toEntityMap(
    input.direccionesMap ?? catalogos.direcciones ?? input.direcciones,
  );
  const ubicacionesMap = toEntityMap(
    input.ubicacionesMap ?? catalogos.ubicaciones ?? input.ubicaciones,
  );
  const edificiosMap = toEntityMap(
    input.edificiosMap ?? catalogos.edificios ?? input.edificios,
  );
  const bienesMap = toEntityMap(input.bienesMap ?? catalogos.bienes ?? bienes);

  const snapshot = parseSnapshotDocumental(
    remito?.snapshotDocumental ?? remito?.snapshot_documental,
  );
  if (snapshot) {
    return buildActaFromImmutableSnapshot({
      remito,
      snapshot,
      remitoDetalles,
      explicitTipoOperacion,
      explicitObservaciones,
      explicitUbicOrigen,
      explicitUbicDestino,
      aclaracionAdicional,
      incluirRenglonesManuscritos,
      fechaEmision,
      empleadosMap,
      oficinasMap,
      ubicacionesMap,
      edificiosMap,
    });
  }
  const categoriasMap = toEntityMap(
    input.categoriasMap ?? catalogos.categorias ?? input.categorias,
  );
  const marcasMap = toEntityMap(
    input.marcasMap ?? catalogos.marcas ?? input.marcas,
  );
  const modelosMap = toEntityMap(
    input.modelosMap ?? catalogos.modelos ?? input.modelos,
  );
  const asignacionesMap = toEntityMap(
    input.asignacionesMap ?? catalogos.asignaciones ?? asignaciones,
  );
  const responsabilidadesOficina =
    input.responsabilidadesOficina ?? catalogos.responsabilidadesOficina ?? [];

  // 1. Datos institucionales (Empresa u Organismo configurado)
  const empresaSource =
    empresa ||
    (Array.isArray(catalogos.empresas) ? catalogos.empresas[0] : null) ||
    catalogos.empresa ||
    null;

  const organismoNombre =
    cleanText(empresaSource?.nombre) ||
    cleanText(empresaSource?.razonSocial) ||
    DEFAULT_ORGANISMO_NOMBRE;
  const organismoRazonSocial =
    cleanText(empresaSource?.razonSocial) &&
    cleanText(empresaSource?.razonSocial) !== organismoNombre
      ? cleanText(empresaSource?.razonSocial)
      : "";
  const organismoCuit = cleanText(empresaSource?.cuit);

  // 2. Determinar origen documental y tipo de operación
  const detallesArray = Array.isArray(remitoDetalles)
    ? remitoDetalles
    : Array.isArray(remito?.detalles)
      ? remito.detalles
      : Array.isArray(remito?.remitoDetalles)
        ? remito.remitoDetalles
        : [];

  const tieneRemito = Boolean(remito && typeof remito === "object");

  const tiposEnDetalles = Array.from(
    new Set(
      detallesArray.map((d) => cleanText(d?.tipoOperacion)).filter(Boolean),
    ),
  );

  let tipoOperacion = cleanText(explicitTipoOperacion);
  if (!tipoOperacion) {
    if (tiposEnDetalles.length === 1) {
      tipoOperacion = tiposEnDetalles[0];
    } else if (tiposEnDetalles.length > 1) {
      tipoOperacion = "OPERACION_MULTIPLE";
    } else if (movimiento) {
      tipoOperacion = cleanText(
        movimiento.tipoMovimiento ??
          movimiento.tipo_movimiento ??
          movimiento.tipoOperacion,
      );
    } else if (asignacion) {
      tipoOperacion = asignacion.fechaHasta ? "DEVOLUCION" : "ASIGNACION";
    }
  }
  if (!tipoOperacion) {
    tipoOperacion = "ASIGNACION";
  }

  const titulosOp =
    TITULOS_ACTA_POR_OPERACION[tipoOperacion] ||
    TITULOS_ACTA_POR_OPERACION.OPERACION_MULTIPLE;
  const tituloDocumento = tieneRemito ? titulosOp.remito : titulosOp.constancia;

  const tipoOperacionLabel =
    tipoOperacion === "OPERACION_MULTIPLE"
      ? tiposEnDetalles
          .map((t) => TIPOS_OPERACION_PATRIMONIAL_LABELS[t] || t)
          .join(" / ") || "Operación múltiple"
      : TIPOS_OPERACION_PATRIMONIAL_LABELS[tipoOperacion] || tipoOperacion;

  // 3. Código de referencia, estado y fechas
  const asignacionesList = [
    ...(asignacion ? [asignacion] : []),
    ...(Array.isArray(asignaciones) ? asignaciones : []),
  ];
  const primaryAsignacionFromDetalles = (() => {
    for (const det of detallesArray) {
      if (tipoOperacion === "DEVOLUCION") {
        const asigAnt = resolveEntity(
          det?.asignacionAnterior,
          det?.asignacionAnteriorId,
          asignacionesMap,
        );
        if (asigAnt) return asigAnt;
      } else {
        const asigNue = resolveEntity(
          det?.asignacionNueva,
          det?.asignacionNuevaId,
          asignacionesMap,
        );
        if (asigNue) return asigNue;
      }
    }
    return null;
  })();

  const primaryAsignacion =
    asignacion || asignacionesList[0] || primaryAsignacionFromDetalles || null;

  let codigoReferencia;
  let estadoDocumento;

  if (tieneRemito) {
    const remId = getEntityId(remito);
    codigoReferencia =
      cleanText(remito.numero) || `REM-#${padIdentifier(remId)}`;
    estadoDocumento = cleanText(remito.estado) || "CONFIRMADO";
  } else {
    const prefijo = PREFIJO_ACTA_POR_OPERACION[tipoOperacion] || "OP";
    const asigId = getEntityId(primaryAsignacion);
    const movId = getEntityId(movimiento);
    if (asigId !== "" && asigId !== null && asigId !== undefined) {
      codigoReferencia = `ACTA-${prefijo}-#${padIdentifier(asigId)}`;
    } else if (movId !== "" && movId !== null && movId !== undefined) {
      codigoReferencia = `ACTA-${prefijo}-MOV#${padIdentifier(movId)}`;
    } else {
      codigoReferencia = `ACTA-${prefijo}-S/N`;
    }
    estadoDocumento = "CONSTANCIA";
  }

  const fechaOperacionRaw =
    remito?.fecha ||
    (tipoOperacion === "DEVOLUCION"
      ? primaryAsignacion?.fechaHasta || movimiento?.fecha
      : primaryAsignacion?.fechaDesde || movimiento?.fecha) ||
    remito?.createdAt ||
    movimiento?.createdAt ||
    primaryAsignacion?.createdAt ||
    fechaEmision;

  const fechaDocumento = formatDateOnly(fechaOperacionRaw);
  const fechaHoraEmision = formatDateTimeEmision(fechaEmision);

  // 4. Construcción de renglones de bienes (1..N)
  let renglonesBienes;
  if (detallesArray.length > 0) {
    renglonesBienes = detallesArray.map((det, idx) =>
      buildBienRow({
        index: idx + 1,
        bienObj: det?.bien,
        bienId: det?.bienId,
        detalle: det,
        tipoOperacionGlobal: tipoOperacion,
        bienesMap,
        categoriasMap,
        marcasMap,
        modelosMap,
        ubicacionesMap,
        edificiosMap,
      }),
    );
  } else {
    const rawBienesInput =
      Array.isArray(bienes) && bienes.length > 0
        ? bienes
        : bien
          ? [bien]
          : asignacionesList.length > 0
            ? asignacionesList.map((a) => a.bien || { id: a.bienId })
            : movimiento
              ? [movimiento.bien || { id: movimiento.bienId }]
              : [];

    renglonesBienes = rawBienesInput.map((bItem, idx) => {
      const bId =
        typeof bItem === "object" ? getEntityId(bItem) || bItem?.bienId : bItem;
      const syntheticDetalle = movimiento
        ? {
            tipoOperacion,
            ubicacionOrigen: movimiento.ubicacionAnterior,
            ubicacionOrigenId:
              movimiento.ubicacionAnteriorId ??
              movimiento.ubicacion_anterior_id,
            ubicacionDestino: movimiento.ubicacionNueva,
            ubicacionDestinoId:
              movimiento.ubicacionNuevaId ?? movimiento.ubicacion_nueva_id,
          }
        : null;

      return buildBienRow({
        index: idx + 1,
        bienObj: typeof bItem === "object" ? bItem : null,
        bienId: bId,
        detalle: syntheticDetalle,
        tipoOperacionGlobal: tipoOperacion,
        bienesMap,
        categoriasMap,
        marcasMap,
        modelosMap,
        ubicacionesMap,
        edificiosMap,
      });
    });
  }

  // 5. Resolución de ubicaciones generales de cabecera
  const ubicacionOrigenExplicita =
    explicitUbicOrigen && typeof explicitUbicOrigen === "object"
      ? formatUbicacionDetalle(
          explicitUbicOrigen,
          null,
          ubicacionesMap,
          edificiosMap,
        )
      : explicitUbicOrigen
        ? formatUbicacionDetalle(
            null,
            explicitUbicOrigen,
            ubicacionesMap,
            edificiosMap,
          )
        : "";

  const ubicacionDestinoExplicita =
    explicitUbicDestino && typeof explicitUbicDestino === "object"
      ? formatUbicacionDetalle(
          explicitUbicDestino,
          null,
          ubicacionesMap,
          edificiosMap,
        )
      : explicitUbicDestino
        ? formatUbicacionDetalle(
            null,
            explicitUbicDestino,
            ubicacionesMap,
            edificiosMap,
          )
        : "";

  const ubicacionOrigenTexto =
    ubicacionOrigenExplicita ||
    summarizeDistinctValues(
      renglonesBienes.map((r) => r.ubicacionOrigen),
      "—",
    );

  const ubicacionDestinoTexto =
    ubicacionDestinoExplicita ||
    summarizeDistinctValues(
      renglonesBienes.map((r) => r.ubicacionDestino),
      "—",
    );

  // 6. Resolución de partes intervinientes y firmantes según semántica patrimonial
  const custodiaInfo = resolveCustodiaAsignacion({
    asignacion: primaryAsignacion,
    responsableOficina,
    responsabilidadesOficina,
    empleadosMap,
    oficinasMap,
    direccionesMap,
    ubicacionesMap,
    edificiosMap,
  });

  const remitoEmisorObj = resolveEntity(
    explicitEmisor ?? remito?.empleadoEmisor,
    remito?.empleadoEmisorId ?? getEntityId(explicitEmisor),
    empleadosMap,
  );
  const remitoEmisorId =
    getEntityId(remitoEmisorObj) || remito?.empleadoEmisorId || null;

  const remitoReceptorObj = resolveEntity(
    explicitReceptor ?? remito?.empleadoReceptor,
    remito?.empleadoReceptorId ?? getEntityId(explicitReceptor),
    empleadosMap,
  );
  const remitoReceptorId =
    getEntityId(remitoReceptorObj) || remito?.empleadoReceptorId || null;

  const operadorObj = resolveEntity(
    operadorPatrimonio,
    getEntityId(operadorPatrimonio) || operadorPatrimonio?.empleadoId,
    empleadosMap,
  );
  const operadorId =
    getEntityId(operadorObj) || operadorPatrimonio?.empleadoId || null;

  const movEmpleadoId =
    movimiento?.empleadoId ??
    movimiento?.empleado_id ??
    getEntityId(movimiento?.empleado);
  const movEmpleadoObj = resolveEntity(
    movimiento?.empleado,
    movEmpleadoId,
    empleadosMap,
  );

  let datosEntrega;
  let datosRecepcion;
  let firmanteEntrega;
  let firmanteRecibe;

  if (tipoOperacion === "DEVOLUCION") {
    // En DEVOLUCION: Entrega / Devuelve = Empleado o Responsable de Oficina que tenía el bien; Recibe = Operador de Patrimonio.
    const personaQueDevuelve =
      remitoEmisorObj || remitoEmisorId
        ? buildPersonaSnapshot(
            remitoEmisorObj,
            remitoEmisorId,
            custodiaInfo?.tipoDestinatario === "OFICINA" ||
              custodiaInfo?.tipoDestinatario === "DIRECCION"
              ? custodiaInfo.personaFirmante?.cargo
              : "",
          )
        : custodiaInfo?.personaFirmante?.datosCompletos
          ? custodiaInfo.personaFirmante
          : movEmpleadoObj || movEmpleadoId
            ? buildPersonaSnapshot(movEmpleadoObj, movEmpleadoId)
            : custodiaInfo?.personaFirmante ||
              buildPersonaSnapshot(null, null, "Responsable saliente");

    const personaQueRecibe =
      remitoReceptorObj || remitoReceptorId
        ? buildPersonaSnapshot(
            remitoReceptorObj,
            remitoReceptorId,
            "Recepción Patrimonio",
          )
        : operadorObj || operadorId
          ? buildPersonaSnapshot(operadorObj, operadorId, "Control Patrimonial")
          : buildPersonaSnapshot(null, null, "Control Patrimonial");

    datosEntrega = {
      tituloSeccion: "DATOS DE DEVOLUCIÓN / CUSTODIA SALIENTE",
      tipoCustodiaLabel:
        custodiaInfo?.tipoDestinatarioLabel || "Responsable que devuelve",
      titular:
        custodiaInfo?.titularCustodia ||
        personaQueDevuelve.nombreCompleto ||
        "—",
      unidadOrganizativa: custodiaInfo?.unidadOrganizativa || "—",
      responsableNombre: personaQueDevuelve.nombreCompleto || "—",
      responsableDocumento: personaQueDevuelve.documentoLegajo || "—",
      responsableCargo: personaQueDevuelve.cargo || "—",
      ubicacion:
        ubicacionOrigenTexto !== "—"
          ? ubicacionOrigenTexto
          : custodiaInfo?.ubicacionReferencia || "—",
    };

    datosRecepcion = {
      tituloSeccion: "DATOS DE RECEPCIÓN / PATRIMONIO DESTINO",
      tipoCustodiaLabel: "Área receptora",
      titular: organismoNombre,
      unidadOrganizativa: "Soporte, control de inventario",
      responsableNombre: personaQueRecibe.nombreCompleto || "—",
      responsableDocumento: personaQueRecibe.documentoLegajo || "—",
      responsableCargo: personaQueRecibe.cargo || "Control Patrimonial",
      ubicacion:
        ubicacionDestinoTexto !== "—"
          ? ubicacionDestinoTexto
          : resolveEmpleadoUbicacion(
              remitoReceptorObj || operadorObj,
              oficinasMap,
              ubicacionesMap,
              edificiosMap,
            ) || "—",
    };

    firmanteEntrega = {
      etiquetaRol: "ENTREGUÉ CONFORME (DEVOLUCIÓN)",
      subtituloRol:
        custodiaInfo?.tipoDestinatario === "OFICINA"
          ? `Responsable — ${custodiaInfo.titularCustodia}`
          : custodiaInfo?.tipoDestinatario === "DIRECCION"
            ? `Responsable — ${custodiaInfo.titularCustodia}`
            : "Titular / Responsable saliente",
      ...personaQueDevuelve,
      fecha: fechaDocumento,
    };

    firmanteRecibe = {
      etiquetaRol: "RECIBÍ CONFORME (PATRIMONIO)",
      subtituloRol: "Operador / Receptor de Control Patrimonial",
      ...personaQueRecibe,
      fecha: fechaDocumento,
    };
  } else {
    // En ASIGNACION (y traslado/alta/baja/cambio de estado): Entrega = Emisor / Patrimonio; Recibe = Destinatario o Responsable de Oficina/Dirección.
    const personaEmisora =
      remitoEmisorObj || remitoEmisorId
        ? buildPersonaSnapshot(remitoEmisorObj, remitoEmisorId)
        : operadorObj || operadorId
          ? buildPersonaSnapshot(operadorObj, operadorId, "Control Patrimonial")
          : movEmpleadoObj && tipoOperacion !== "ASIGNACION"
            ? buildPersonaSnapshot(movEmpleadoObj, movEmpleadoId)
            : buildPersonaSnapshot(null, null, "Control Patrimonial");

    const personaReceptora =
      remitoReceptorObj || remitoReceptorId
        ? buildPersonaSnapshot(
            remitoReceptorObj,
            remitoReceptorId,
            custodiaInfo?.tipoDestinatario === "OFICINA" ||
              custodiaInfo?.tipoDestinatario === "DIRECCION"
              ? custodiaInfo.personaFirmante?.cargo
              : "",
          )
        : custodiaInfo?.personaFirmante?.datosCompletos
          ? custodiaInfo.personaFirmante
          : movEmpleadoObj && tipoOperacion === "ASIGNACION"
            ? buildPersonaSnapshot(movEmpleadoObj, movEmpleadoId)
            : custodiaInfo?.personaFirmante ||
              buildPersonaSnapshot(null, null, "Destinatario / Responsable");

    datosEntrega = {
      tituloSeccion: "DATOS DE ENTREGA / ORIGEN",
      tipoCustodiaLabel: "Área emisora",
      titular: organismoNombre,
      unidadOrganizativa: "Soporte, control de inventario",
      responsableNombre: personaEmisora.nombreCompleto || "—",
      responsableDocumento: personaEmisora.documentoLegajo || "—",
      responsableCargo: personaEmisora.cargo || "Control Patrimonial",
      ubicacion:
        ubicacionOrigenTexto !== "—"
          ? ubicacionOrigenTexto
          : resolveEmpleadoUbicacion(
              remitoEmisorObj || operadorObj,
              oficinasMap,
              ubicacionesMap,
              edificiosMap,
            ) || "—",
    };

    const esCustodiaUnidad =
      custodiaInfo?.tipoDestinatario === "OFICINA" ||
      custodiaInfo?.tipoDestinatario === "DIRECCION";

    datosRecepcion = {
      tituloSeccion:
        tipoOperacion === "ASIGNACION"
          ? "DATOS DE RECEPCIÓN / CUSTODIA DESTINO"
          : "DATOS DE RECEPCIÓN / DESTINO",
      tipoCustodiaLabel:
        custodiaInfo?.tipoDestinatarioLabel || "Destinatario / Receptor",
      titular:
        custodiaInfo?.titularCustodia || personaReceptora.nombreCompleto || "—",
      unidadOrganizativa:
        custodiaInfo?.unidadOrganizativa ||
        (esCustodiaUnidad ? custodiaInfo?.titularCustodia : "—"),
      responsableNombre: personaReceptora.nombreCompleto || "—",
      responsableDocumento: personaReceptora.documentoLegajo || "—",
      responsableCargo: personaReceptora.cargo || "—",
      ubicacion:
        ubicacionDestinoExplicita ||
        (detallesArray.length > 0 && ubicacionDestinoTexto !== "—"
          ? ubicacionDestinoTexto
          : custodiaInfo?.ubicacionReferencia ||
            (ubicacionDestinoTexto !== "—" ? ubicacionDestinoTexto : "") ||
            resolveEmpleadoUbicacion(
              remitoReceptorObj,
              oficinasMap,
              ubicacionesMap,
              edificiosMap,
            ) ||
            "—"),
    };

    firmanteEntrega = {
      etiquetaRol: "ENTREGUÉ CONFORME",
      subtituloRol: "Emisor / Control Patrimonial",
      ...personaEmisora,
      fecha: fechaDocumento,
    };

    firmanteRecibe = {
      etiquetaRol: "RECIBÍ CONFORME",
      subtituloRol: esCustodiaUnidad
        ? `Responsable firmante — ${custodiaInfo.titularCustodia}`
        : "Destinatario / Responsable receptor",
      ...personaReceptora,
      fecha: fechaDocumento,
    };
  }

  // 7. Observaciones persistidas, motivo de anulación y aclaración adicional
  const observacionesBase = cleanText(
    explicitObservaciones ||
      remito?.observaciones ||
      primaryAsignacion?.observaciones ||
      movimiento?.descripcion,
  );
  const motivoAnulacion = cleanText(remito?.motivoAnulacion);
  const ordenCompraNumero = cleanText(
    remito?.ordenCompra?.numero ||
      (remito?.ordenCompraId ? `OC #${remito.ordenCompraId}` : ""),
  );
  const remitoProveedor = cleanText(remito?.remitoProveedor);

  const aclaracionTexto = cleanText(aclaracionAdicional);
  const esAnulado = estadoDocumento === "ANULADO";
  const esPendiente = estadoDocumento === "PENDIENTE";

  const mostrarRenglonesManuscritos =
    typeof incluirRenglonesManuscritos === "boolean"
      ? incluirRenglonesManuscritos
      : !observacionesBase && !aclaracionTexto;

  const nombreArchivoSugerido = sanitizePdfFilename(
    `${codigoReferencia.replace(/#/g, "")}`,
    "acta-patrimonial",
  );

  return {
    origenDatos: tieneRemito
      ? "REMITO"
      : movimiento
        ? "MOVIMIENTO"
        : "ASIGNACION",
    esActaConstancia: !tieneRemito,
    esSnapshotInmutable: false,
    confirmadoEn: null,
    tipoDocumentoLabel: tieneRemito
      ? "Remito patrimonial"
      : "Acta de constancia patrimonial",
    tituloDocumento,
    codigoReferencia,
    remitoId: tieneRemito ? getEntityId(remito) || null : null,
    asignacionId: getEntityId(primaryAsignacion) || null,
    tipoOperacion,
    tipoOperacionLabel,
    estadoDocumento,
    esAnulado,
    esPendiente,
    motivoAnulacion,
    fechaDocumento,
    fechaHoraEmision,
    organismoNombre,
    organismoRazonSocial,
    organismoCuit,
    ordenCompraNumero,
    remitoProveedor,
    entrega: datosEntrega,
    recepcion: datosRecepcion,
    bienes: renglonesBienes,
    totalBienes: renglonesBienes.length,
    observaciones: observacionesBase,
    aclaracionAdicional: aclaracionTexto,
    incluirRenglonesManuscritos: mostrarRenglonesManuscritos,
    clausulaConformidad: buildClausulaConformidad(tipoOperacion, esAnulado),
    firmanteEntrega,
    firmanteRecibe,
    nombreArchivoSugerido,
  };
}
