// Utilidades puras de formato y construcción de líneas de tiempo unificadas para Modo Fácil.
import {
  TIPO_MOVIMIENTO_INSUMO_BADGE_CLASSES,
  TIPO_MOVIMIENTO_INSUMO_LABELS,
} from "@/domain";
import {
  TIPOS_OPERACION_PATRIMONIAL_BADGE_CLASSES,
  TIPOS_OPERACION_PATRIMONIAL_LABELS,
} from "@/domain/patrimonioConstants";
import { formatDateValue, getEntityId } from "@/lib/formatters";
import { unwrapPayload } from "@/features/ui-mode/easyCatalog";
import {
  describeAsignacionCustodia,
  formatBienSummary,
  formatEmpleadoDisplay,
  isVigenteRecord,
} from "@/components/Explorer/explorerUtils";

export const REMITO_ESTADO_LABELS = Object.freeze({
  PENDIENTE: "Pendiente",
  CONFIRMADO: "Confirmado",
  ANULADO: "Anulado",
});

export const REMITO_ESTADO_BADGE_CLASSES = Object.freeze({
  PENDIENTE:
    "border border-warning/30 bg-warning-container text-on-warning-container",
  CONFIRMADO:
    "border border-success/30 bg-success-container text-on-success-container",
  ANULADO: "border border-error/30 bg-error-container text-error",
});

export const MOVIMIENTO_TIPO_LABELS = TIPOS_OPERACION_PATRIMONIAL_LABELS;

export const MOVIMIENTO_TIPO_BADGE_CLASSES =
  TIPOS_OPERACION_PATRIMONIAL_BADGE_CLASSES;

export const REPARACION_ESTADO_LABELS = Object.freeze({
  PENDIENTE: "Pendiente",
  EN_CURSO: "En curso",
  FINALIZADA: "Finalizada",
  CANCELADA: "Cancelada",
});

export const REPARACION_ESTADO_BADGE_CLASSES = Object.freeze({
  PENDIENTE:
    "border border-warning/30 bg-warning-container text-on-warning-container",
  EN_CURSO: "border border-primary/30 bg-primary-container text-primary",
  FINALIZADA:
    "border border-success/30 bg-success-container text-on-success-container",
  CANCELADA:
    "border border-outline bg-surface-container text-on-surface-variant",
});

const NEUTRAL_BADGE =
  "border border-outline bg-surface-container text-on-surface-variant";
const ASIGNACION_BADGE =
  "border border-sky-600/30 bg-sky-500/10 text-sky-700 dark:text-sky-400";
const DEVOLUCION_BADGE =
  "border border-indigo-600/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400";
const REMITO_BADGE =
  "border border-primary/30 bg-primary-container text-primary";
const ADSCRIPCION_BADGE =
  "border border-teal-600/30 bg-teal-500/10 text-teal-700 dark:text-teal-400";
const JEFATURA_BADGE =
  "border border-amber-600/30 bg-amber-500/10 text-amber-800 dark:text-amber-400";
const AUDITORIA_BADGE =
  "border border-outline bg-surface-container-high text-on-surface-variant";

export function unwrapEntity(raw) {
  const payload = unwrapPayload(raw);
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

function toTimestamp(value) {
  if (!value) return 0;
  const parsed = Date.parse(String(value));
  return Number.isNaN(parsed) ? 0 : parsed;
}

function sortTimelineDesc(events) {
  return [...events].sort((a, b) => {
    const tsA = toTimestamp(a.fecha);
    const tsB = toTimestamp(b.fecha);
    if (tsA !== tsB) return tsB - tsA;
    const strA = String(a.fecha ?? "");
    const strB = String(b.fecha ?? "");
    if (strA !== strB) return strB.localeCompare(strA);
    return Number(b._orderId || 0) - Number(a._orderId || 0);
  });
}

export function extractEntityId(record, ...keys) {
  if (!record || typeof record !== "object") return "";
  for (const key of keys) {
    const val = record[key];
    if (val === "" || val == null) continue;
    if (typeof val === "object") {
      const nestedId = getEntityId(val);
      if (nestedId !== "" && nestedId != null) return String(nestedId);
    } else {
      return String(val);
    }
  }
  return "";
}

export function resolveEmpleadoObj(rawObj, empId, empleadoMap) {
  if (rawObj && typeof rawObj === "object" && (rawObj.apellido || rawObj.nombre)) {
    return rawObj;
  }
  const strId = empId !== "" && empId != null ? String(empId) : "";
  if (strId && empleadoMap?.has(strId)) {
    return empleadoMap.get(strId);
  }
  return null;
}

export function formatEmpleadoLabel(
  rawObj,
  empId,
  empleadoMap,
  fallbackTitle = "Empleado",
) {
  const resolved = resolveEmpleadoObj(rawObj, empId, empleadoMap);
  if (resolved) {
    const display = formatEmpleadoDisplay(resolved);
    const title =
      display.title && !/^Empleado\s+#/i.test(display.title)
        ? display.title
        : fallbackTitle;
    return {
      title,
      subtitle: display.subtitle || "",
    };
  }
  return {
    title: fallbackTitle,
    subtitle: "",
  };
}

export function resolveOficinaObj(rawObj, ofiId, oficinaMap) {
  if (rawObj && typeof rawObj === "object" && rawObj.nombre) {
    return rawObj;
  }
  const strId = ofiId !== "" && ofiId != null ? String(ofiId) : "";
  if (strId && oficinaMap?.has(strId)) {
    return oficinaMap.get(strId);
  }
  return null;
}

export function resolveDireccionObj(rawObj, dirId, direccionMap) {
  if (rawObj && typeof rawObj === "object" && rawObj.nombre) {
    return rawObj;
  }
  const strId = dirId !== "" && dirId != null ? String(dirId) : "";
  if (strId && direccionMap?.has(strId)) {
    return direccionMap.get(strId);
  }
  return null;
}

export function resolveCustodia(
  rawAsig,
  {
    empleadoMap = new Map(),
    oficinaMap = new Map(),
    direccionMap = new Map(),
  } = {},
) {
  if (!rawAsig || typeof rawAsig !== "object") {
    return { custodia: null, hydratedAsig: rawAsig };
  }

  const empId = extractEntityId(rawAsig, "empleadoId", "empleado_id", "empleado");
  const ofiId = extractEntityId(rawAsig, "oficinaId", "oficina_id", "oficina");
  const dirId = extractEntityId(rawAsig, "direccionId", "direccion_id", "direccion");

  const resolvedEmp = resolveEmpleadoObj(rawAsig.empleado, empId, empleadoMap);
  let resolvedOfi = resolveOficinaObj(rawAsig.oficina, ofiId, oficinaMap);
  const ofiDirId = resolvedOfi
    ? extractEntityId(resolvedOfi, "direccionId", "direccion_id", "direccion")
    : "";
  const resolvedDir = resolveDireccionObj(
    rawAsig.direccion || resolvedOfi?.direccion,
    dirId || ofiDirId,
    direccionMap,
  );

  if (resolvedOfi && !resolvedOfi.direccion?.nombre && resolvedDir) {
    resolvedOfi = { ...resolvedOfi, direccion: resolvedDir };
  }

  const needsPatch =
    (resolvedEmp && resolvedEmp !== rawAsig.empleado) ||
    (resolvedOfi && resolvedOfi !== rawAsig.oficina) ||
    (resolvedDir && resolvedDir !== rawAsig.direccion);

  const hydratedAsig = needsPatch
    ? {
        ...rawAsig,
        ...(resolvedEmp ? { empleado: resolvedEmp } : {}),
        ...(resolvedOfi ? { oficina: resolvedOfi } : {}),
        ...(resolvedDir ? { direccion: resolvedDir } : {}),
      }
    : rawAsig;

  const rawCustodia = describeAsignacionCustodia(hydratedAsig);
  if (!rawCustodia) {
    return { custodia: null, hydratedAsig };
  }

  let title = rawCustodia.title;
  if (rawCustodia.tipo === "EMPLEADO" && /^Empleado\s+#/i.test(title)) {
    title = "Empleado asignado";
  } else if (rawCustodia.tipo === "OFICINA" && /^Oficina\s+#/i.test(title)) {
    title = "Oficina asignada";
  } else if (rawCustodia.tipo === "DIRECCION" && /^Direcci[oó]n\s+#/i.test(title)) {
    title = "Dirección asignada";
  } else if (rawCustodia.tipo === "DESCONOCIDO" && /^Asignaci[oó]n\s+#/i.test(title)) {
    title = "Asignación registrada";
  }

  return {
    custodia: { ...rawCustodia, title },
    hydratedAsig,
  };
}

function resolveBienLabel(bienObj) {
  if (bienObj && typeof bienObj === "object") {
    const summary = formatBienSummary(bienObj);
    const codes = [
      summary.mt ? `MT ${summary.mt}` : "",
      summary.patrimonio ? `Pat. ${summary.patrimonio}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    const safeTitle =
      summary.descripcion && !/^Bien\s+#/i.test(summary.descripcion)
        ? summary.descripcion
        : "Bien patrimonial";
    return {
      title: safeTitle,
      subtitle: codes,
    };
  }
  return {
    title: "Bien patrimonial",
    subtitle: "",
  };
}

const AUDITORIA_ACCION_LABELS = Object.freeze({
  CREATE: "Alta",
  UPDATE: "Actualización",
  DELETE: "Baja / Eliminación",
  RESTORE: "Restauración",
  LOGIN: "Inicio de sesión",
  LOGOUT: "Cierre de sesión",
});

const AUDITORIA_FIELD_LABELS = Object.freeze({
  estado: "Estado",
  ubicacionId: "Ubicación física",
  ubicacion_id: "Ubicación física",
  descripcion: "Descripción",
  nombre: "Nombre",
  numeroPatrimonio: "N.º Patrimonio",
  numero_patrimonio: "N.º Patrimonio",
  mtEquipo: "MT Equipo",
  mt_equipo: "MT Equipo",
  numeroSerie: "N.º Serie",
  numero_serie: "N.º Serie",
  marcaId: "Marca",
  modeloId: "Modelo",
  categoriaBienId: "Categoría",
  ordenCompraId: "Orden de compra",
  remitoProveedor: "Remito proveedor",
  observaciones: "Observaciones",
  motivoBaja: "Motivo de baja",
  activo: "Estado activo",
  numero: "Número",
  piso: "Piso",
  internoTelefonico: "Interno telefónico",
  direccionId: "Dirección",
  cargo: "Cargo",
  email: "Correo electrónico",
  telefono: "Teléfono",
});

const AUDITORIA_IGNORED_FIELDS = new Set([
  "updatedAt",
  "updated_at",
  "createdAt",
  "created_at",
  "deletedAt",
  "deleted_at",
]);

function parseAuditJson(raw) {
  if (!raw) return null;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed
        : null;
    } catch {
      return null;
    }
  }
  return typeof raw === "object" && !Array.isArray(raw) ? raw : null;
}

function summarizeAuditChanges(aud) {
  const prev = parseAuditJson(aud.datosAnteriores ?? aud.datos_anteriores);
  const next = parseAuditJson(aud.datosNuevos ?? aud.datos_nuevos);
  if (!prev || !next) return "";

  const keys = Array.from(
    new Set([...Object.keys(prev), ...Object.keys(next)]),
  ).filter((k) => !AUDITORIA_IGNORED_FIELDS.has(k));

  const changedLabels = [];
  for (const key of keys) {
    const valPrev = prev[key];
    const valNext = next[key];
    if (JSON.stringify(valPrev) === JSON.stringify(valNext)) continue;
    const label = AUDITORIA_FIELD_LABELS[key] || key;
    if (key === "estado" && valPrev && valNext) {
      changedLabels.push(`Estado (${valPrev} → ${valNext})`);
    } else {
      changedLabels.push(label);
    }
  }

  if (changedLabels.length === 0) return "";
  const shown = changedLabels.slice(0, 4).join(", ");
  const extra =
    changedLabels.length > 4 ? ` y ${changedLabels.length - 4} más` : "";
  return `Campos modificados: ${shown}${extra}`;
}

function formatUsuarioActor(usuarioObj) {
  if (usuarioObj && typeof usuarioObj === "object") {
    const emp = usuarioObj.empleado;
    const empName = emp
      ? [emp.apellido, emp.nombre].filter(Boolean).join(", ")
      : "";
    const fullName =
      empName ||
      usuarioObj.nombreCompleto ||
      usuarioObj.nombre ||
      "";
    const username = usuarioObj.username ? `@${usuarioObj.username}` : "";
    if (fullName && username && !fullName.includes(usuarioObj.username)) {
      return `${fullName} (${username})`;
    }
    return fullName || usuarioObj.username || usuarioObj.email || "";
  }
  return "";
}

function buildAuditoriaEvents(
  auditorias = [],
  { usuarioMap = new Map(), entidadLabel = "" } = {},
) {
  const events = [];
  for (const aud of auditorias) {
    if (!aud || typeof aud !== "object") continue;
    const audId = getEntityId(aud);
    const fecha = aud.fecha ?? aud.createdAt ?? aud.created_at ?? null;
    const accionRaw = String(
      aud.accion ?? aud.operacion ?? "EVENTO",
    ).toUpperCase();
    const accionLabel = AUDITORIA_ACCION_LABELS[accionRaw] || accionRaw;

    const uId =
      aud.usuarioId ?? aud.usuario_id ?? getEntityId(aud.usuario) ?? null;
    const hasUsuarioData = Boolean(
      aud.usuario &&
        (aud.usuario.nombre ||
          aud.usuario.nombreCompleto ||
          aud.usuario.username ||
          aud.usuario.email ||
          aud.usuario.empleado),
    );
    const resolvedUsuario = hasUsuarioData
      ? aud.usuario
      : uId != null
        ? usuarioMap.get(String(uId)) || aud.usuario
        : null;
    const actor = formatUsuarioActor(resolvedUsuario);

    const cambiosResumen = summarizeAuditChanges(aud);
    const destinoTexto = entidadLabel
      ? `sobre ${entidadLabel}`
      : aud.entidadTipo
        ? `sobre ${aud.entidadTipo}`
        : "";

    const detalle =
      aud.detalle ||
      aud.motivo ||
      cambiosResumen ||
      (destinoTexto ? `Registro de auditoría ${destinoTexto}` : "");

    events.push({
      id: `aud-${audId || fecha || Math.random()}`,
      _orderId: Number(audId) || 0,
      fecha,
      tipo: "AUDITORIA",
      category: "AUDITORIA",
      badgeLabel: `Auditoría · ${accionLabel}`,
      badgeClass: AUDITORIA_BADGE,
      titulo: aud.descripcion || `Acción de auditoría: ${accionLabel}`,
      subtitulo: actor ? `Ejecutado por ${actor}` : "Bitácora del sistema",
      detalle: aud.descripcion
        ? aud.detalle || aud.motivo || cambiosResumen
        : detalle,
      remitoId: null,
      asignacion: null,
      bienId: null,
      source: aud,
    });
  }
  return events;
}

const TIPO_UBICACION_LABELS = Object.freeze({
  OFICINA: "Oficina",
  DEPOSITO: "Depósito",
  EDIFICIO: "Edificio",
});

function formatMovimientoLugar(ubicObj, ubicId, ubicacionEstructuraMap, fallbackNombre = "") {
  const strId = ubicId !== "" && ubicId != null ? String(ubicId) : "";
  const estructura = strId ? ubicacionEstructuraMap?.get(strId) : null;
  const baseUb = estructura?.ubicacion || estructura || ubicObj || null;

  const tipoRaw = String(baseUb?.tipo ?? ubicObj?.tipo ?? "").toUpperCase();
  const tipoLabel = TIPO_UBICACION_LABELS[tipoRaw] || "";

  const oficinasList = Array.isArray(estructura?.oficinas)
    ? estructura.oficinas
    : estructura?.oficina
      ? [estructura.oficina]
      : [];
  const depositosList = Array.isArray(estructura?.depositos)
    ? estructura.depositos
    : estructura?.deposito
      ? [estructura.deposito]
      : [];

  let espacioNombre;
  if (tipoRaw === "OFICINA" && oficinasList.length === 1 && oficinasList[0]?.nombre) {
    espacioNombre = oficinasList[0].nombre;
  } else if (tipoRaw === "DEPOSITO" && depositosList.length === 1 && depositosList[0]?.nombre) {
    espacioNombre = depositosList[0].nombre;
  } else {
    espacioNombre =
      baseUb?.nombre || ubicObj?.nombre || fallbackNombre || "";
  }

  const edificioNombre =
    estructura?.edificio?.nombre ||
    baseUb?.edificio?.nombre ||
    ubicObj?.edificio?.nombre ||
    "";

  if (!espacioNombre && !edificioNombre) return "";

  const prefix =
    tipoLabel && !espacioNombre.toLowerCase().startsWith(tipoLabel.toLowerCase())
      ? `${tipoLabel}: `
      : "";

  const main = `${prefix}${espacioNombre}`.trim();
  return edificioNombre ? `${main} (${edificioNombre})` : main;
}

/**
 * Unifica movimientos, asignaciones, detalles de remito, reparaciones y auditorías de un bien
 * en una línea de tiempo cronológica inversa (más reciente primero).
 */
export function mergeBienTimeline({
  movimientos = [],
  asignaciones = [],
  remitoDetalles = [],
  reparaciones = [],
  auditorias = [],
  usuarioMap = new Map(),
  empleadoMap = new Map(),
  oficinaMap = new Map(),
  direccionMap = new Map(),
  ubicacionEstructuraMap = new Map(),
  remitoMap = new Map(),
  proveedorMap = new Map(),
  entidadLabel = "",
} = {}) {
  const events = [];
  const remitoIdsInMovimientos = new Set();

  // Mapa auxiliar para enriquecer movimientos con el número de remito si viene en remitoDetalles.
  const remitoInfoById = new Map();
  for (const det of remitoDetalles) {
    if (!det || typeof det !== "object") continue;
    const rId = det.remitoId ?? det.remito_id ?? getEntityId(det.remito);
    if (rId !== "" && rId != null && det.remito) {
      remitoInfoById.set(String(rId), det.remito);
    }
  }

  for (const mov of movimientos) {
    if (!mov || typeof mov !== "object") continue;
    const movId = getEntityId(mov);
    const tipo = String(
      mov.tipoMovimiento ?? mov.tipoOperacion ?? mov.tipo ?? "MOVIMIENTO",
    ).toUpperCase();
    const fecha = mov.fecha ?? mov.createdAt ?? mov.created_at ?? null;
    const remitoId =
      mov.remitoId ?? mov.remito_id ?? getEntityId(mov.remito) ?? null;
    if (remitoId !== "" && remitoId != null) {
      remitoIdsInMovimientos.add(String(remitoId));
    }

    const remitoObj =
      (mov.remito?.numero ? mov.remito : null) ||
      (remitoId
        ? remitoInfoById.get(String(remitoId)) ||
          remitoMap.get(String(remitoId))
        : null) ||
      mov.remito ||
      null;
    const remitoLabel = remitoObj?.numero
      ? `Remito ${remitoObj.numero}`
      : remitoId
        ? "Remito asociado"
        : "";
    const tipoLabel = MOVIMIENTO_TIPO_LABELS[tipo] || tipo || "Movimiento";

    const origenId =
      mov.ubicacionAnteriorId ??
      mov.ubicacion_anterior_id ??
      mov.ubicacionOrigenId ??
      getEntityId(mov.ubicacionAnterior ?? mov.ubicacionOrigen) ??
      null;
    const destinoId =
      mov.ubicacionNuevaId ??
      mov.ubicacion_nueva_id ??
      mov.ubicacionDestinoId ??
      getEntityId(mov.ubicacionNueva ?? mov.ubicacionDestino) ??
      null;

    const origenLabel = formatMovimientoLugar(
      mov.ubicacionAnterior ?? mov.ubicacionOrigen,
      origenId,
      ubicacionEstructuraMap,
      mov.ubicacionOrigenNombre || "",
    );
    const destinoLabel = formatMovimientoLugar(
      mov.ubicacionNueva ?? mov.ubicacionDestino,
      destinoId,
      ubicacionEstructuraMap,
      mov.ubicacionDestinoNombre || "",
    );

    let trasladoDesc = "";
    if (origenLabel && destinoLabel) {
      if (origenLabel.toLowerCase() === destinoLabel.toLowerCase()) {
        trasladoDesc = `Mismo sector (${destinoLabel})`;
      } else {
        trasladoDesc = `${origenLabel} → ${destinoLabel}`;
      }
    } else if (destinoLabel) {
      trasladoDesc = `Destino: ${destinoLabel}`;
    } else if (origenLabel) {
      trasladoDesc = `Origen: ${origenLabel}`;
    }

    const movEmpId = extractEntityId(mov, "empleadoId", "empleado_id", "empleado");
    const movEmp = resolveEmpleadoObj(mov.empleado, movEmpId, empleadoMap);
    const movEmpLabel = movEmp ? formatEmpleadoDisplay(movEmp).title : "";

    events.push({
      id: `mov-${movId || `${tipo}-${fecha}`}`,
      _orderId: Number(movId) || 0,
      fecha,
      tipo,
      category: "MOVIMIENTO",
      badgeLabel: tipoLabel,
      badgeClass: MOVIMIENTO_TIPO_BADGE_CLASSES[tipo] || NEUTRAL_BADGE,
      titulo: `Movimiento patrimonial: ${tipoLabel}`,
      subtitulo: [
        remitoLabel,
        trasladoDesc,
        movEmpLabel ? `Responsable: ${movEmpLabel}` : "",
      ]
        .filter(Boolean)
        .join(" · "),
      detalle:
        mov.descripcion || mov.motivo || mov.observaciones || mov.detalle || "",
      remitoId: remitoId !== "" && remitoId != null ? remitoId : null,
      asignacion: null,
      bienId: mov.bienId ?? mov.bien_id ?? getEntityId(mov.bien) ?? null,
      movimiento: mov,
      source: mov,
    });
  }

  for (const rawAsig of asignaciones) {
    if (!rawAsig || typeof rawAsig !== "object") continue;
    const { custodia, hydratedAsig: asig } = resolveCustodia(rawAsig, {
      empleadoMap,
      oficinaMap,
      direccionMap,
    });

    const asigId = getEntityId(asig);
    const fechaDesde =
      asig.fechaDesde ?? asig.fecha_desde ?? asig.createdAt ?? null;
    const fechaHasta = asig.fechaHasta ?? asig.fecha_hasta ?? null;
    const remitoId =
      asig.remitoId ?? asig.remito_id ?? getEntityId(asig.remito) ?? null;
    const vigente = isVigenteRecord(asig);

    events.push({
      id: `asig-inicio-${asigId || fechaDesde}`,
      _orderId: Number(asigId) || 0,
      fecha: fechaDesde,
      tipo: "ASIGNACION",
      category: "ASIGNACION",
      badgeLabel: vigente ? "Entrega / Custodia vigente" : "Entrega / Asignación",
      badgeClass: ASIGNACION_BADGE,
      titulo: custodia
        ? `Entregado a ${custodia.title}`
        : "Entrega / Asignación registrada",
      subtitulo: [
        custodia?.tipoLabel || "",
        custodia?.subtitle || "",
        vigente ? "Custodia actualmente vigente" : "",
      ]
        .filter(Boolean)
        .join(" · "),
      detalle: asig.observaciones || asig.motivo || "",
      remitoId: remitoId !== "" && remitoId != null ? remitoId : null,
      asignacion: asig,
      bienId: asig.bienId ?? asig.bien_id ?? getEntityId(asig.bien) ?? null,
      source: asig,
    });

    if (fechaHasta) {
      events.push({
        id: `asig-fin-${asigId || fechaHasta}`,
        _orderId: (Number(asigId) || 0) + 0.5,
        fecha: fechaHasta,
        tipo: "DEVOLUCION",
        category: "ASIGNACION",
        badgeLabel: "Devolución",
        badgeClass: DEVOLUCION_BADGE,
        titulo: custodia
          ? `Devolución / cierre de custodia de ${custodia.title}`
          : "Devolución / cierre de custodia",
        subtitulo: `Período: ${formatDateValue(fechaDesde)} → ${formatDateValue(fechaHasta)}`,
        detalle:
          asig.motivoFinalizacion ||
          asig.observacionesDevolucion ||
          asig.observaciones ||
          "",
        remitoId: remitoId !== "" && remitoId != null ? remitoId : null,
        asignacion: asig,
        bienId: asig.bienId ?? asig.bien_id ?? getEntityId(asig.bien) ?? null,
        source: asig,
      });
    }
  }

  for (const det of remitoDetalles) {
    if (!det || typeof det !== "object") continue;
    const detId = getEntityId(det);
    const remitoId =
      det.remitoId ?? det.remito_id ?? getEntityId(det.remito) ?? null;
    if (remitoId != null && remitoIdsInMovimientos.has(String(remitoId))) {
      // Ya está representado en la línea de tiempo por su movimiento patrimonial asociado.
      continue;
    }
    const remito =
      (det.remito?.numero ? det.remito : null) ||
      (remitoId ? remitoMap.get(String(remitoId)) : null) ||
      det.remito ||
      null;
    const fecha =
      remito?.fecha ?? det.fecha ?? det.createdAt ?? det.created_at ?? null;
    const estadoRemito = String(remito?.estado ?? "").toUpperCase();
    const tipoOp = String(
      det.tipoOperacion ?? det.tipo_operacion ?? "",
    ).toUpperCase();

    const detOrigenId =
      det.ubicacionAnteriorId ??
      det.ubicacion_anterior_id ??
      det.ubicacionOrigenId ??
      getEntityId(det.ubicacionAnterior ?? det.ubicacionOrigen) ??
      null;
    const detDestinoId =
      det.ubicacionNuevaId ??
      det.ubicacion_nueva_id ??
      det.ubicacionDestinoId ??
      getEntityId(det.ubicacionNueva ?? det.ubicacionDestino) ??
      null;
    const detOrigenLabel = formatMovimientoLugar(
      det.ubicacionAnterior ?? det.ubicacionOrigen,
      detOrigenId,
      ubicacionEstructuraMap,
    );
    const detDestinoLabel = formatMovimientoLugar(
      det.ubicacionNueva ?? det.ubicacionDestino,
      detDestinoId,
      ubicacionEstructuraMap,
    );
    const detTraslado =
      detOrigenLabel && detDestinoLabel
        ? detOrigenLabel.toLowerCase() === detDestinoLabel.toLowerCase()
          ? `Mismo sector (${detDestinoLabel})`
          : `${detOrigenLabel} → ${detDestinoLabel}`
        : detDestinoLabel
          ? `Destino: ${detDestinoLabel}`
          : detOrigenLabel
            ? `Origen: ${detOrigenLabel}`
            : "";

    events.push({
      id: `remdet-${detId || `${remitoId}-${fecha}`}`,
      _orderId: Number(detId) || 0,
      fecha,
      tipo: "REMITO",
      category: "MOVIMIENTO",
      badgeLabel: "Remito asociado",
      badgeClass: REMITO_BADGE,
      titulo: remito?.numero
        ? `Remito ${remito.numero}`
        : "Remito patrimonial",
      subtitulo: [
        tipoOp ? MOVIMIENTO_TIPO_LABELS[tipoOp] || tipoOp : "",
        estadoRemito ? REMITO_ESTADO_LABELS[estadoRemito] || estadoRemito : "",
        detTraslado,
      ]
        .filter(Boolean)
        .join(" · "),
      detalle: det.observaciones || remito?.observaciones || "",
      remitoId: remitoId !== "" && remitoId != null ? remitoId : null,
      asignacion: null,
      bienId: det.bienId ?? det.bien_id ?? getEntityId(det.bien) ?? null,
      source: det,
    });
  }

  for (const rep of reparaciones) {
    if (!rep || typeof rep !== "object") continue;
    const repId = getEntityId(rep);
    const estado = String(rep.estado ?? "PENDIENTE").toUpperCase();
    const fecha =
      rep.fechaIngreso ??
      rep.fecha_ingreso ??
      rep.fechaInicio ??
      rep.createdAt ??
      null;

    const provId = extractEntityId(rep, "proveedorId", "proveedor_id", "proveedor");
    const hydratedProv = provId ? proveedorMap.get(provId) : null;
    const proveedorNombre =
      rep.proveedor?.razonSocial ||
      rep.proveedor?.nombre ||
      hydratedProv?.razonSocial ||
      hydratedProv?.nombre ||
      rep.taller ||
      "";

    const tecEmpId = extractEntityId(
      rep,
      "tecnicoId",
      "tecnico_id",
      "tecnico",
      "empleadoId",
      "empleado_id",
      "empleado",
    );
    const tecObj = resolveEmpleadoObj(
      rep.tecnico || rep.empleado,
      tecEmpId,
      empleadoMap,
    );
    const tecnicoNombre = tecObj
      ? formatEmpleadoDisplay(tecObj).title
      : rep.tecnico?.nombre ||
        rep.tecnicoNombre ||
        "";

    const ordenCodigo = rep.numeroOrden || rep.numero_orden || rep.codigo || "";

    events.push({
      id: `rep-${repId || fecha}`,
      _orderId: Number(repId) || 0,
      fecha,
      tipo: "REPARACION",
      category: "MOVIMIENTO",
      badgeLabel: `Reparación · ${REPARACION_ESTADO_LABELS[estado] || estado}`,
      badgeClass: REPARACION_ESTADO_BADGE_CLASSES[estado] || NEUTRAL_BADGE,
      titulo: ordenCodigo
        ? `Orden de reparación ${ordenCodigo}`
        : "Orden de reparación",
      subtitulo: [
        proveedorNombre ? `Taller / Proveedor: ${proveedorNombre}` : "",
        tecnicoNombre ? `Técnico: ${tecnicoNombre}` : "",
        rep.fechaFin || rep.fecha_fin
          ? `Finalizada: ${formatDateValue(rep.fechaFin ?? rep.fecha_fin)}`
          : "",
      ]
        .filter(Boolean)
        .join(" · "),
      detalle:
        rep.motivo || rep.descripcionFalla || rep.diagnostico || rep.observaciones || "",
      remitoId: null,
      asignacion: null,
      bienId: rep.bienId ?? rep.bien_id ?? getEntityId(rep.bien) ?? null,
      source: rep,
    });
  }

  events.push(...buildAuditoriaEvents(auditorias, { usuarioMap, entidadLabel }));

  return sortTimelineDesc(events);
}

/**
 * Unifica historial de asignaciones, adscripciones, responsabilidades, reparaciones y auditoría
 * para un EMPLEADO, OFICINA o DIRECCION.
 */
export function buildInsumoTimelineEvents(
  movimientosInsumo = [],
  {
    insumoMap = new Map(),
    empleadoMap = new Map(),
    oficinaMap = new Map(),
    tipoEntidad = "",
  } = {},
) {
  const events = [];
  for (const mov of movimientosInsumo) {
    if (!mov || typeof mov !== "object") continue;
    const movId = getEntityId(mov);
    const fecha = mov.createdAt ?? mov.created_at ?? mov.fecha ?? null;
    const tipo = String(
      mov.tipoMovimiento ?? mov.tipoOperacion ?? "MOVIMIENTO",
    ).toUpperCase();
    const tipoLabel = TIPO_MOVIMIENTO_INSUMO_LABELS[tipo] || tipo;
    const badgeClass =
      TIPO_MOVIMIENTO_INSUMO_BADGE_CLASSES[tipo] || NEUTRAL_BADGE;

    const insumoId = extractEntityId(mov, "insumoId", "insumo_id", "insumo");
    const insumoObj =
      (mov.insumo && (mov.insumo.nombre || mov.insumo.codigo)
        ? mov.insumo
        : null) ||
      (insumoId && insumoMap.get(insumoId)) ||
      mov.insumo ||
      null;
    const insumoNombre = insumoObj
      ? [insumoObj.codigo, insumoObj.nombre].filter(Boolean).join(" — ") ||
        `Insumo #${insumoId}`
      : insumoId
        ? `Insumo #${insumoId}`
        : "Insumo";
    const cantidad = mov.cantidad ?? 0;
    const unidad = insumoObj?.unidadMedida || "UNIDAD";

    const remitoNum =
      mov.remitoInsumo?.numero ||
      (mov.remitoInsumoId ? `Remito #${mov.remitoInsumoId}` : "");
    const origenNombre = mov.ubicacionAnterior?.nombre || "";

    const operadorId = extractEntityId(
      mov,
      "empleadoId",
      "empleado_id",
      "operador",
      "empleado",
    );
    const operadorDisplay = formatEmpleadoLabel(
      mov.empleado ?? mov.operador,
      operadorId,
      empleadoMap,
      "",
    );

    const ofiDestId = extractEntityId(
      mov,
      "oficinaDestinoId",
      "oficina_destino_id",
      "oficinaDestino",
    );
    const resolvedOfiDest =
      tipoEntidad === "DIRECCION"
        ? resolveOficinaObj(mov.oficinaDestino, ofiDestId, oficinaMap)
        : null;

    const subtitulo = [
      remitoNum ? `Comprobante: ${remitoNum}` : "",
      resolvedOfiDest?.nombre ? `Vía oficina: ${resolvedOfiDest.nombre}` : "",
      origenNombre ? `Origen: ${origenNombre}` : "",
      operadorDisplay.title ? `Operador: ${operadorDisplay.title}` : "",
    ]
      .filter(Boolean)
      .join(" · ");

    events.push({
      id: `ins-mov-${movId || fecha || Math.random()}`,
      _orderId: Number(movId) || 0,
      fecha,
      tipo,
      category: "INSUMOS",
      badgeLabel: `Insumo · ${tipoLabel}`,
      badgeClass,
      titulo: `${tipoLabel} de insumo: ${insumoNombre} (${cantidad} ${unidad})`,
      subtitulo,
      detalle: mov.observaciones || mov.descripcion || mov.motivo || "",
      remitoId: null,
      asignacion: null,
      bienId: null,
      source: mov,
    });
  }
  return events;
}

export function mergeEntidadTimeline({
  tipoEntidad = "EMPLEADO",
  asignaciones = [],
  adscripciones = [],
  responsabilidades = [],
  reparaciones = [],
  auditorias = [],
  movimientosInsumo = [],
  bienMap = new Map(),
  insumoMap = new Map(),
  empleadoMap = new Map(),
  oficinaMap = new Map(),
  direccionMap = new Map(),
  usuarioMap = new Map(),
  entidadLabel = "",
} = {}) {
  const events = [];
  const seenAsigIds = new Set();

  for (const rawAsig of asignaciones) {
    if (!rawAsig || typeof rawAsig !== "object") continue;
    const rawAsigId = getEntityId(rawAsig);
    if (rawAsigId !== "" && rawAsigId != null) {
      const key = String(rawAsigId);
      if (seenAsigIds.has(key)) continue;
      seenAsigIds.add(key);
    }

    const { hydratedAsig: asig } = resolveCustodia(rawAsig, {
      empleadoMap,
      oficinaMap,
      direccionMap,
    });

    const asigId = getEntityId(asig);
    const rawBienId = asig.bienId ?? asig.bien_id ?? getEntityId(asig.bien);
    const bienIdStr =
      rawBienId !== "" && rawBienId != null ? String(rawBienId) : "";
    const bienObj =
      (asig.bien && (asig.bien.descripcion || asig.bien.nombre)
        ? asig.bien
        : null) ||
      (bienIdStr && bienMap.get(bienIdStr)) ||
      asig.bien ||
      null;
    const bienInfo = resolveBienLabel(bienObj);
    const fechaDesde =
      asig.fechaDesde ?? asig.fecha_desde ?? asig.createdAt ?? null;
    const fechaHasta = asig.fechaHasta ?? asig.fecha_hasta ?? null;
    const remitoId =
      asig.remitoId ?? asig.remito_id ?? getEntityId(asig.remito) ?? null;
    const vigente = isVigenteRecord(asig);

    const empId = extractEntityId(asig, "empleadoId", "empleado_id", "empleado");
    const ofiId = extractEntityId(asig, "oficinaId", "oficina_id", "oficina");

    const direccionScope =
      tipoEntidad === "DIRECCION"
        ? asig._direccionScope ||
          (empId ? "PERSONAL" : ofiId ? "OFICINA" : "DIRECTA")
        : "";

    const entregaTitulo =
      tipoEntidad === "EMPLEADO"
        ? `Bien recibido: ${bienInfo.title}`
        : tipoEntidad === "DIRECCION" && direccionScope === "PERSONAL"
          ? `Custodia individual: ${bienInfo.title}`
          : `Custodia institucional: ${bienInfo.title}`;

    let contextMeta;
    if (tipoEntidad === "DIRECCION") {
      if (direccionScope === "PERSONAL") {
        const empDisplay = formatEmpleadoLabel(
          asig.empleado,
          empId,
          empleadoMap,
          "Personal adscripto",
        );
        contextMeta = `Vía personal adscripto: ${empDisplay.title}`;
      } else if (direccionScope === "OFICINA") {
        const resolvedOfi = resolveOficinaObj(asig.oficina, ofiId, oficinaMap);
        contextMeta = `Vía oficina: ${resolvedOfi?.nombre || "Oficina dependiente"}`;
      } else {
        contextMeta = "Custodia institucional (Dirección)";
      }
    } else {
      const empCtx =
        tipoEntidad !== "EMPLEADO" && asig.empleado
          ? formatEmpleadoDisplay(asig.empleado).title
          : "";
      const ofiCtx =
        tipoEntidad !== "OFICINA" && asig.oficina?.nombre
          ? asig.oficina.nombre
          : "";
      const dirCtx =
        tipoEntidad === "EMPLEADO" && !ofiCtx && asig.direccion?.nombre
          ? asig.direccion.nombre
          : "";

      contextMeta = [
        empCtx && !/^Empleado\s+#/i.test(empCtx) ? `Empleado: ${empCtx}` : "",
        ofiCtx ? `Oficina: ${ofiCtx}` : "",
        dirCtx ? `Dirección: ${dirCtx}` : "",
      ]
        .filter(Boolean)
        .join(" · ");
    }

    events.push({
      id: `ent-asig-inicio-${asigId || fechaDesde}`,
      _orderId: Number(asigId) || 0,
      fecha: fechaDesde,
      tipo: "ASIGNACION",
      category: "ASIGNACION",
      badgeLabel: vigente ? "Custodia vigente" : "Entrega / Asignación",
      badgeClass: ASIGNACION_BADGE,
      titulo: entregaTitulo,
      subtitulo: [
        bienInfo.subtitle,
        contextMeta,
        vigente ? "Actualmente bajo custodia" : "",
      ]
        .filter(Boolean)
        .join(" · "),
      detalle: asig.observaciones || asig.motivo || "",
      remitoId: remitoId !== "" && remitoId != null ? remitoId : null,
      asignacion: asig,
      bienId: bienIdStr || null,
      bienObj,
      source: asig,
    });

    if (fechaHasta) {
      events.push({
        id: `ent-asig-fin-${asigId || fechaHasta}`,
        _orderId: (Number(asigId) || 0) + 0.5,
        fecha: fechaHasta,
        tipo: "DEVOLUCION",
        category: "ASIGNACION",
        badgeLabel: "Devolución",
        badgeClass: DEVOLUCION_BADGE,
        titulo: `Bien devuelto: ${bienInfo.title}`,
        subtitulo: [
          bienInfo.subtitle,
          contextMeta,
          `Período: ${formatDateValue(fechaDesde)} → ${formatDateValue(fechaHasta)}`,
        ]
          .filter(Boolean)
          .join(" · "),
        detalle:
          asig.motivoFinalizacion ||
          asig.observacionesDevolucion ||
          asig.observaciones ||
          "",
        remitoId: remitoId !== "" && remitoId != null ? remitoId : null,
        asignacion: asig,
        bienId: bienIdStr || null,
        bienObj,
        source: asig,
      });
    }
  }

  // Adscripciones (EMPLEADO: destino funcional; OFICINA / DIRECCION: personal adscripto).
  for (const ads of adscripciones) {
    if (!ads || typeof ads !== "object") continue;
    const adsId = getEntityId(ads);
    const fechaDesde =
      ads.fechaDesde ?? ads.fecha_desde ?? ads.createdAt ?? null;
    const fechaHasta = ads.fechaHasta ?? ads.fecha_hasta ?? null;
    const vigente = isVigenteRecord(ads);

    const ofiId = extractEntityId(ads, "oficinaId", "oficina_id", "oficina");
    const dirId = extractEntityId(ads, "direccionId", "direccion_id", "direccion");
    const empId = extractEntityId(ads, "empleadoId", "empleado_id", "empleado");

    const resolvedOfi = resolveOficinaObj(ads.oficina, ofiId, oficinaMap);
    const ofiDirId = resolvedOfi
      ? extractEntityId(resolvedOfi, "direccionId", "direccion_id", "direccion")
      : "";
    const resolvedDir = resolveDireccionObj(
      ads.direccion || resolvedOfi?.direccion,
      dirId || ofiDirId,
      direccionMap,
    );

    const periodoTexto = fechaHasta
      ? `Período: ${formatDateValue(fechaDesde)} → ${formatDateValue(fechaHasta)}`
      : `Vigente desde ${formatDateValue(fechaDesde)}`;

    if (tipoEntidad === "EMPLEADO") {
      const destinoParts = [];
      if (resolvedOfi?.nombre) destinoParts.push(resolvedOfi.nombre);
      if (
        resolvedDir?.nombre &&
        resolvedDir.nombre !== resolvedOfi?.nombre
      ) {
        destinoParts.push(resolvedDir.nombre);
      }
      const destino = destinoParts.join(" · ");

      events.push({
        id: `ads-${adsId || fechaDesde}`,
        _orderId: Number(adsId) || 0,
        fecha: fechaDesde,
        tipo: "ADSCRIPCION",
        category: "ESTRUCTURA",
        badgeLabel: vigente
          ? "Adscripción vigente (Ubicación de referencia)"
          : "Adscripción histórica",
        badgeClass: ADSCRIPCION_BADGE,
        titulo: destino ? `Adscripto a ${destino}` : "Adscripción registrada",
        subtitulo: periodoTexto,
        detalle: ads.observaciones || ads.cargo || "",
        remitoId: null,
        asignacion: null,
        bienId: null,
        source: ads,
      });
    } else {
      const empDisplay = formatEmpleadoLabel(
        ads.empleado,
        empId,
        empleadoMap,
        "Empleado adscripto",
      );
      const extraMeta =
        tipoEntidad === "DIRECCION"
          ? resolvedOfi?.nombre
            ? `Oficina: ${resolvedOfi.nombre}`
            : ""
          : resolvedDir?.nombre
            ? `Dirección: ${resolvedDir.nombre}`
            : "";

      events.push({
        id: `ads-${adsId || fechaDesde}`,
        _orderId: Number(adsId) || 0,
        fecha: fechaDesde,
        tipo: "ADSCRIPCION",
        category: "ESTRUCTURA",
        badgeLabel: vigente
          ? "Personal adscripto vigente"
          : "Adscripción histórica",
        badgeClass: ADSCRIPCION_BADGE,
        titulo: `Personal adscripto: ${empDisplay.title}`,
        subtitulo: [empDisplay.subtitle, extraMeta, periodoTexto]
          .filter(Boolean)
          .join(" · "),
        detalle: ads.observaciones || ads.cargo || "",
        remitoId: null,
        asignacion: null,
        bienId: null,
        source: ads,
      });
    }
  }

  // Responsabilidades de oficina (Jefaturas — para EMPLEADO y OFICINA, claramente diferenciadas).
  if (tipoEntidad === "EMPLEADO" || tipoEntidad === "OFICINA") {
    for (const resp of responsabilidades) {
      if (!resp || typeof resp !== "object") continue;
      const respId = getEntityId(resp);
      const fechaDesde =
        resp.fechaDesde ?? resp.fecha_desde ?? resp.createdAt ?? null;
      const fechaHasta = resp.fechaHasta ?? resp.fecha_hasta ?? null;
      const vigente = isVigenteRecord(resp);

      let titulo;
      let extraSubtitle = "";
      if (tipoEntidad === "EMPLEADO") {
        const ofiId = extractEntityId(resp, "oficinaId", "oficina_id", "oficina");
        const resolvedOfi = resolveOficinaObj(resp.oficina, ofiId, oficinaMap);
        const ofiNombre = resolvedOfi?.nombre || "Oficina asignada";
        titulo = `Jefatura / Responsable de ${ofiNombre}`;
      } else {
        const empId = extractEntityId(
          resp,
          "empleadoId",
          "empleado_id",
          "empleado",
        );
        const empDisplay = formatEmpleadoLabel(
          resp.empleado,
          empId,
          empleadoMap,
          "Responsable asignado",
        );
        titulo = `Responsable designado: ${empDisplay.title}`;
        extraSubtitle = empDisplay.subtitle;
      }

      const periodoTexto = fechaHasta
        ? `Período: ${formatDateValue(fechaDesde)} → ${formatDateValue(fechaHasta)}`
        : `Vigente desde ${formatDateValue(fechaDesde)}`;

      events.push({
        id: `resp-${respId || fechaDesde}`,
        _orderId: Number(respId) || 0,
        fecha: fechaDesde,
        tipo: "RESPONSABILIDAD",
        category: "ESTRUCTURA",
        badgeLabel: vigente
          ? "Jefatura de oficina vigente"
          : "Jefatura de oficina histórica",
        badgeClass: JEFATURA_BADGE,
        titulo,
        subtitulo: [extraSubtitle, periodoTexto].filter(Boolean).join(" · "),
        detalle: resp.observaciones || resp.resolucion || "",
        remitoId: null,
        asignacion: null,
        bienId: null,
        source: resp,
      });
    }
  }

  for (const rep of reparaciones) {
    if (!rep || typeof rep !== "object") continue;
    const repId = getEntityId(rep);
    const estado = String(rep.estado ?? "PENDIENTE").toUpperCase();
    const fecha =
      rep.fechaIngreso ??
      rep.fecha_ingreso ??
      rep.fechaInicio ??
      rep.createdAt ??
      null;
    const rawBienId = rep.bienId ?? rep.bien_id ?? getEntityId(rep.bien);
    const bienIdStr =
      rawBienId !== "" && rawBienId != null ? String(rawBienId) : "";
    const bienObj =
      (rep.bien && (rep.bien.descripcion || rep.bien.nombre) ? rep.bien : null) ||
      (bienIdStr && bienMap.get(bienIdStr)) ||
      rep.bien ||
      null;
    const bienInfo = resolveBienLabel(bienObj);

    events.push({
      id: `ent-rep-${repId || fecha}`,
      _orderId: Number(repId) || 0,
      fecha,
      tipo: "REPARACION",
      category: "ASIGNACION",
      badgeLabel: `Reparación · ${REPARACION_ESTADO_LABELS[estado] || estado}`,
      badgeClass: REPARACION_ESTADO_BADGE_CLASSES[estado] || NEUTRAL_BADGE,
      titulo: `Reparación: ${bienInfo.title}`,
      subtitulo: [
        bienInfo.subtitle,
        rep.fechaFin || rep.fecha_fin
          ? `Finalizada: ${formatDateValue(rep.fechaFin ?? rep.fecha_fin)}`
          : "",
      ]
        .filter(Boolean)
        .join(" · "),
      detalle:
        rep.motivo || rep.descripcionFalla || rep.diagnostico || rep.observaciones || "",
      remitoId: null,
      asignacion: null,
      bienId: bienIdStr || null,
      bienObj,
      source: rep,
    });
  }

  events.push(...buildAuditoriaEvents(auditorias, { usuarioMap, entidadLabel }));
  events.push(
    ...buildInsumoTimelineEvents(movimientosInsumo, {
      insumoMap,
      empleadoMap,
      oficinaMap,
      tipoEntidad,
    }),
  );

  return sortTimelineDesc(events);
}
