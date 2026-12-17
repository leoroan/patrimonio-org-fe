// Utilidades puras de presentación y normalización de dominio para las vistas de Modo Fácil.
import { formatDateValue, getEntityId } from "@/lib/formatters";
import { CARGO_EMPLEADO, normalizarCargoEmpleado } from "@/domain";
import { unwrapPayload } from "@/features/ui-mode/easyCatalog";

export const ESTADO_BIEN_LABELS = Object.freeze({
  DISPONIBLE: "Disponible",
  ASIGNADO: "Asignado",
  EN_REPARACION: "En reparación",
  BAJA: "Baja",
});

export const ESTADO_BIEN_BADGE_CLASSES = Object.freeze({
  DISPONIBLE:
    "border border-success/30 bg-success-container text-on-success-container",
  ASIGNADO: "border border-primary/30 bg-primary-container text-primary",
  EN_REPARACION:
    "border border-warning/30 bg-warning-container text-on-warning-container",
  BAJA: "border border-error/30 bg-error-container text-error",
});

export function unwrapEntity(response) {
  const payload = unwrapPayload(response);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }
  if (
    payload.data &&
    typeof payload.data === "object" &&
    !Array.isArray(payload.data)
  ) {
    return payload.data;
  }
  if (
    payload.item &&
    typeof payload.item === "object" &&
    !Array.isArray(payload.item)
  ) {
    return payload.item;
  }
  return payload;
}

export function isVigenteRecord(record) {
  if (!record || typeof record !== "object") return false;
  if (record.vigente === false) return false;
  const hasta = record.fechaHasta ?? record.fecha_hasta ?? null;
  return !hasta;
}

const AUTORIDAD_DIRECCION_REGEX = /director|responsable|jefe|titular/i;

export function resolveResponsableEfectivoOficina(oficina) {
  const resp = oficina?.responsableEfectivo;
  if (!resp || typeof resp !== "object") return null;
  const origen = resp.origen ?? "SIN_RESPONSABLE";
  const empleado =
    resp.empleado && typeof resp.empleado === "object" ? resp.empleado : null;
  return {
    empleado,
    empleadoId: empleado ? getEntityId(empleado) : null,
    cargoResponsabilidad: resp.cargoResponsabilidad ?? null,
    origen,
    esHeredado: Boolean(resp.esHeredado ?? origen === "DIRECCION"),
    responsabilidadOficinaId: resp.responsabilidadOficinaId ?? null,
    adscripcionDirectorId: resp.adscripcionDirectorId ?? null,
  };
}

export function selectReferenteDireccion(
  adscripciones,
  direccionId = null,
  empleadoMap = null,
) {
  if (!Array.isArray(adscripciones) || adscripciones.length === 0) return null;

  const targetDirId =
    direccionId !== "" && direccionId != null ? String(direccionId) : "";

  const vigentes = adscripciones.filter((item) => {
    if (!isVigenteRecord(item)) return false;
    if (!targetDirId) return true;
    const itemDirId =
      item.direccionId ?? item.direccion_id ?? getEntityId(item.direccion);
    if (itemDirId === "" || itemDirId == null) return true;
    return String(itemDirId) === targetDirId;
  });

  if (vigentes.length === 0) return null;

  const resolveCargoItem = (item) => {
    const empId =
      item?.empleadoId ?? item?.empleado_id ?? getEntityId(item?.empleado);
    const empFromMap =
      empId != null && empId !== "" && empleadoMap instanceof Map
        ? empleadoMap.get(String(empId))
        : null;
    const rawCargo =
      item?.empleado?.cargo ??
      empFromMap?.cargo ??
      item?.cargo ??
      item?.funcion ??
      item?.empleado?.puesto ??
      "";
    return normalizarCargoEmpleado(rawCargo);
  };

  const isEmpleadoActivo = (item) => {
    const emp = item?.empleado;
    if (emp && typeof emp === "object") {
      if (emp.activo === false || emp.deletedAt || emp.eliminado) return false;
    }
    return true;
  };

  const isDirector = (item) =>
    isEmpleadoActivo(item) &&
    resolveCargoItem(item) === CARGO_EMPLEADO.DIRECTOR;

  const isAutoridadFallback = (item) =>
    isEmpleadoActivo(item) &&
    AUTORIDAD_DIRECCION_REGEX.test(
      [
        item?.empleado?.cargo,
        item?.cargo,
        item?.funcion,
        item?.empleado?.puesto,
      ]
        .filter(Boolean)
        .join(" "),
    );

  const isDirectToDireccion = (item) => {
    const ofiId =
      item?.oficinaId ?? item?.oficina_id ?? getEntityId(item?.oficina);
    return ofiId === "" || ofiId == null;
  };

  return (
    vigentes.find((item) => isDirector(item) && isDirectToDireccion(item)) ??
    vigentes.find((item) => isDirector(item)) ??
    vigentes.find(
      (item) => isAutoridadFallback(item) && isDirectToDireccion(item),
    ) ??
    vigentes.find((item) => isAutoridadFallback(item)) ??
    null
  );
}

export function isReparacionAbierta(record) {
  if (!record || typeof record !== "object") return false;
  const estado = String(record.estado ?? "").toUpperCase();
  if (estado === "FINALIZADA" || estado === "CANCELADA") return false;
  return !(record.fechaFin ?? record.fecha_fin);
}

export function formatEmpleadoDisplay(empleado, fallbackId = null) {
  if (empleado && typeof empleado === "object") {
    const apellido = String(empleado.apellido ?? "").trim();
    const nombre = String(empleado.nombre ?? "").trim();
    const fullName =
      apellido && nombre
        ? `${apellido}, ${nombre}`
        : apellido || nombre || "";
    const meta = [
      empleado.legajo ? `Legajo ${empleado.legajo}` : "",
      empleado.dni || empleado.documento
        ? `DNI ${empleado.dni || empleado.documento}`
        : "",
    ]
      .filter(Boolean)
      .join(" · ");

    return {
      title: fullName || `Empleado #${getEntityId(empleado) || fallbackId || ""}`,
      subtitle: meta,
    };
  }

  if (fallbackId) {
    return {
      title: `Empleado #${fallbackId}`,
      subtitle: "",
    };
  }

  return {
    title: "Empleado sin identificar",
    subtitle: "",
  };
}

export function describeAsignacionCustodia(asignacion) {
  if (!asignacion || typeof asignacion !== "object") return null;

  const empleadoId =
    asignacion.empleadoId ??
    asignacion.empleado_id ??
    getEntityId(asignacion.empleado);
  const oficinaId =
    asignacion.oficinaId ??
    asignacion.oficina_id ??
    getEntityId(asignacion.oficina);
  const direccionId =
    asignacion.direccionId ??
    asignacion.direccion_id ??
    getEntityId(asignacion.direccion);

  const fechaDesde = formatDateValue(
    asignacion.fechaDesde ?? asignacion.fecha_desde ?? asignacion.createdAt,
  );

  if (asignacion.empleado || empleadoId) {
    const emp = formatEmpleadoDisplay(asignacion.empleado, empleadoId);
    return {
      tipo: "EMPLEADO",
      tipoLabel: "Custodia individual (Empleado)",
      icon: "bi-person-badge",
      title: emp.title,
      subtitle: emp.subtitle,
      fechaDesde,
    };
  }

  if (asignacion.oficina || oficinaId) {
    const ofiNombre =
      asignacion.oficina?.nombre || `Oficina #${oficinaId}`;
    const ofiMeta = [
      asignacion.oficina?.codigo ? `Cód. ${asignacion.oficina.codigo}` : "",
      asignacion.oficina?.direccion?.nombre || "",
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      tipo: "OFICINA",
      tipoLabel: "Custodia institucional (Oficina)",
      icon: "bi-door-open",
      title: ofiNombre,
      subtitle: ofiMeta,
      fechaDesde,
    };
  }

  if (asignacion.direccion || direccionId) {
    const dirNombre =
      asignacion.direccion?.nombre || `Dirección #${direccionId}`;
    const dirMeta = asignacion.direccion?.sigla || asignacion.direccion?.codigo || "";
    return {
      tipo: "DIRECCION",
      tipoLabel: "Custodia institucional (Dirección)",
      icon: "bi-diagram-3",
      title: dirNombre,
      subtitle: dirMeta,
      fechaDesde,
    };
  }

  return {
    tipo: "DESCONOCIDO",
    tipoLabel: "Asignación registrada",
    icon: "bi-person-check",
    title: `Asignación #${getEntityId(asignacion)}`,
    subtitle: "",
    fechaDesde,
  };
}

export function formatBienSummary(bien) {
  if (!bien || typeof bien !== "object") {
    return {
      id: "",
      mt: "",
      patrimonio: "",
      serie: "",
      descripcion: "Bien patrimonial",
      marcaModelo: "",
      categoria: "",
      estado: "DISPONIBLE",
      estadoLabel: ESTADO_BIEN_LABELS.DISPONIBLE,
      estadoBadgeClass: ESTADO_BIEN_BADGE_CLASSES.DISPONIBLE,
      ubicacionNombre: "",
      edificioNombre: "",
      piso: "",
    };
  }

  const id = String(getEntityId(bien) ?? "");
  const mt = String(bien.mtEquipo ?? bien.mt_equipo ?? "").trim();
  const patrimonio = String(
    bien.numeroPatrimonio ?? bien.numero_patrimonio ?? "",
  ).trim();
  const serie = String(bien.numeroSerie ?? bien.numero_serie ?? "").trim();

  const marcaNombre =
    bien.marca?.nombre || (typeof bien.marca === "string" ? bien.marca : "");
  const modeloNombre =
    bien.modelo?.nombre || (typeof bien.modelo === "string" ? bien.modelo : "");
  const marcaModelo = [marcaNombre, modeloNombre].filter(Boolean).join(" ");

  const catObj =
    bien.categoriaBien && typeof bien.categoriaBien === "object"
      ? bien.categoriaBien
      : bien.categoria && typeof bien.categoria === "object"
        ? bien.categoria
        : null;
  const categoria = catObj
    ? [catObj.categoriaPadre?.nombre, catObj.nombre]
        .filter(Boolean)
        .join(" · ")
    : typeof bien.categoriaBien === "string"
      ? bien.categoriaBien
      : "";

  const descripcion =
    String(bien.descripcion || bien.nombre || "").trim() ||
    marcaModelo ||
    categoria ||
    `Bien #${id}`;

  const estado = String(bien.estado || "DISPONIBLE").toUpperCase();
  const estadoLabel = ESTADO_BIEN_LABELS[estado] ?? estado;
  const estadoBadgeClass =
    ESTADO_BIEN_BADGE_CLASSES[estado] ??
    "border border-outline bg-surface-container text-on-surface-variant";

  const ub = bien.ubicacion;
  const ubicacionNombre =
    ub?.oficina?.nombre || ub?.deposito?.nombre || ub?.nombre || "";
  const edificioNombre = ub?.edificio?.nombre || bien.edificio?.nombre || "";
  const piso = ub?.piso ? `Piso ${ub.piso}` : "";

  return {
    id,
    mt,
    patrimonio,
    serie,
    descripcion,
    marcaModelo,
    categoria,
    estado,
    estadoLabel,
    estadoBadgeClass,
    ubicacionNombre,
    edificioNombre,
    piso,
  };
}

export function formatUbicacionEstructura(estructura, fallbackBien = null) {
  const raw =
    unwrapEntity(estructura) ||
    (estructura && typeof estructura === "object" && !Array.isArray(estructura)
      ? estructura
      : null);
  const baseUb =
    raw?.ubicacion && typeof raw.ubicacion === "object" ? raw.ubicacion : raw;
  const fallbackUb =
    fallbackBien?.ubicacion && typeof fallbackBien.ubicacion === "object"
      ? fallbackBien.ubicacion
      : null;

  const ofiObj =
    raw?.oficina ||
    (Array.isArray(raw?.oficinas) && raw.oficinas.length > 0
      ? raw.oficinas[0]
      : null) ||
    baseUb?.oficina ||
    (Array.isArray(baseUb?.oficinas) && baseUb.oficinas.length > 0
      ? baseUb.oficinas[0]
      : null) ||
    fallbackUb?.oficina ||
    null;

  const depObj =
    raw?.deposito ||
    (Array.isArray(raw?.depositos) && raw.depositos.length > 0
      ? raw.depositos[0]
      : null) ||
    baseUb?.deposito ||
    (Array.isArray(baseUb?.depositos) && baseUb.depositos.length > 0
      ? baseUb.depositos[0]
      : null) ||
    fallbackUb?.deposito ||
    null;

  const rawNombre = String(
    baseUb?.nombre || raw?.nombre || fallbackUb?.nombre || "",
  ).trim();
  const rawTipo = String(
    baseUb?.tipo ||
      baseUb?.tipoUbicacion ||
      raw?.tipo ||
      raw?.tipoUbicacion ||
      "",
  )
    .trim()
    .toUpperCase();

  let title = "";
  let tipo = rawTipo;

  if (ofiObj?.nombre) {
    const name = String(ofiObj.nombre).trim();
    title = /^oficina\b/i.test(name) ? name : `Oficina ${name}`;
    if (!tipo) tipo = "OFICINA";
  } else if (depObj?.nombre) {
    const name = String(depObj.nombre).trim();
    title = /^dep[oó]sito\b/i.test(name) ? name : `Depósito ${name}`;
    if (!tipo) tipo = "DEPOSITO";
  } else if (rawNombre) {
    title = rawNombre;
  }

  const edificioNombre = String(
    raw?.edificio?.nombre ||
      baseUb?.edificio?.nombre ||
      ofiObj?.edificio?.nombre ||
      depObj?.edificio?.nombre ||
      fallbackUb?.edificio?.nombre ||
      fallbackBien?.edificio?.nombre ||
      "",
  ).trim();

  const pisoVal = baseUb?.piso ?? raw?.piso ?? fallbackUb?.piso ?? "";
  const pisoText =
    pisoVal !== "" && pisoVal != null
      ? /^piso\b/i.test(String(pisoVal).trim())
        ? String(pisoVal).trim()
        : `Piso ${String(pisoVal).trim()}`
      : "";

  const sectorVal = String(
    baseUb?.sector || raw?.sector || fallbackUb?.sector || "",
  ).trim();
  const sectorText = sectorVal
    ? /^sector\b/i.test(sectorVal)
      ? sectorVal
      : `Sector ${sectorVal}`
    : "";

  const direccionNombre = String(ofiObj?.direccion?.nombre || "").trim();

  const subtitle = [edificioNombre, pisoText, sectorText, direccionNombre]
    .filter(Boolean)
    .join(" · ");

  return {
    title,
    subtitle,
    tipo,
  };
}

export function describeAdscripcion(adscripcion) {
  if (!adscripcion || typeof adscripcion !== "object") return null;

  const oficinaNombre = String(adscripcion.oficina?.nombre || "").trim();
  const direccionNombre = String(
    adscripcion.direccion?.nombre ||
      adscripcion.oficina?.direccion?.nombre ||
      "",
  ).trim();
  const edificioNombre = String(
    adscripcion.edificio?.nombre ||
      adscripcion.oficina?.edificio?.nombre ||
      adscripcion.oficina?.ubicacion?.edificio?.nombre ||
      "",
  ).trim();

  const title = oficinaNombre || direccionNombre || "";
  const subtitleParts = [];
  if (oficinaNombre && direccionNombre && direccionNombre !== oficinaNombre) {
    subtitleParts.push(direccionNombre);
  }
  if (edificioNombre) {
    subtitleParts.push(edificioNombre);
  }

  const label = [
    oficinaNombre,
    direccionNombre && direccionNombre !== oficinaNombre
      ? direccionNombre
      : "",
  ]
    .filter(Boolean)
    .join(" / ");

  const fechaDesde = formatDateValue(
    adscripcion.fechaDesde ?? adscripcion.fecha_desde ?? adscripcion.createdAt,
  );

  return {
    title: title || "Adscripción registrada",
    subtitle: subtitleParts.join(" · "),
    label: label || title,
    oficinaNombre,
    direccionNombre,
    edificioNombre,
    fechaDesde,
  };
}
