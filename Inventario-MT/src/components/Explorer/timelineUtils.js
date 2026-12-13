// Utilidades puras de formato y construcción de líneas de tiempo unificadas para Modo Fácil.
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

function resolveBienLabel(bienObj, bienId) {
  if (bienObj && typeof bienObj === "object") {
    const summary = formatBienSummary(bienObj);
    const codes = [
      summary.mt ? `MT ${summary.mt}` : "",
      summary.patrimonio ? `Pat. ${summary.patrimonio}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      title: summary.descripcion,
      subtitle: codes,
    };
  }
  if (bienId !== "" && bienId != null) {
    return {
      title: `Bien #${bienId}`,
      subtitle: "",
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

function formatUsuarioActor(usuarioObj, fallbackId = null) {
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
  return fallbackId ? `Usuario #${fallbackId}` : "";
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
    const resolvedUsuario =
      aud.usuario || (uId != null ? usuarioMap.get(String(uId)) : null);
    const actor = formatUsuarioActor(resolvedUsuario, uId);

    const cambiosResumen = summarizeAuditChanges(aud);
    const destinoTexto = entidadLabel
      ? `sobre ${entidadLabel}`
      : aud.entidadTipo
        ? `sobre ${aud.entidadTipo}${aud.entidadId ? ` #${aud.entidadId}` : ""}`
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
      mov.remito || (remitoId ? remitoInfoById.get(String(remitoId)) : null);
    const remitoNumero = remitoObj?.numero || (remitoId ? `#${remitoId}` : "");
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
        remitoNumero ? `Remito ${remitoNumero}` : "",
        trasladoDesc,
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
    const empId = rawAsig.empleadoId ?? rawAsig.empleado_id ?? getEntityId(rawAsig.empleado);
    const ofiId = rawAsig.oficinaId ?? rawAsig.oficina_id ?? getEntityId(rawAsig.oficina);
    const dirId = rawAsig.direccionId ?? rawAsig.direccion_id ?? getEntityId(rawAsig.direccion);

    const hydratedEmp =
      !rawAsig.empleado && empId != null ? empleadoMap.get(String(empId)) : null;
    const hydratedOfi =
      !rawAsig.oficina && ofiId != null ? oficinaMap.get(String(ofiId)) : null;
    const hydratedDir =
      !rawAsig.direccion && dirId != null ? direccionMap.get(String(dirId)) : null;

    const asig =
      hydratedEmp || hydratedOfi || hydratedDir
        ? {
            ...rawAsig,
            ...(hydratedEmp ? { empleado: hydratedEmp } : {}),
            ...(hydratedOfi ? { oficina: hydratedOfi } : {}),
            ...(hydratedDir ? { direccion: hydratedDir } : {}),
          }
        : rawAsig;

    const asigId = getEntityId(asig);
    const custodia = describeAsignacionCustodia(asig);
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
        : `Asignación #${asigId}`,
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
          : `Finalización de asignación #${asigId}`,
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
    const remito = det.remito || null;
    const fecha =
      remito?.fecha ?? det.fecha ?? det.createdAt ?? det.created_at ?? null;
    const estadoRemito = String(remito?.estado ?? "").toUpperCase();
    const tipoOp = String(
      det.tipoOperacion ?? det.tipo_operacion ?? "",
    ).toUpperCase();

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
        : `Remito #${remitoId ?? detId}`,
      subtitulo: [
        tipoOp ? MOVIMIENTO_TIPO_LABELS[tipoOp] || tipoOp : "",
        estadoRemito ? REMITO_ESTADO_LABELS[estadoRemito] || estadoRemito : "",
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
    const proveedorNombre =
      rep.proveedor?.razonSocial ||
      rep.proveedor?.nombre ||
      rep.taller ||
      "";

    events.push({
      id: `rep-${repId || fecha}`,
      _orderId: Number(repId) || 0,
      fecha,
      tipo: "REPARACION",
      category: "MOVIMIENTO",
      badgeLabel: `Reparación · ${REPARACION_ESTADO_LABELS[estado] || estado}`,
      badgeClass: REPARACION_ESTADO_BADGE_CLASSES[estado] || NEUTRAL_BADGE,
      titulo: `Orden de reparación #${repId || "—"}`,
      subtitulo: [
        proveedorNombre ? `Taller / Proveedor: ${proveedorNombre}` : "",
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
 * Unifica historial de asignaciones, adscripciones, responsabilidades y auditoría
 * para un EMPLEADO, OFICINA o DIRECCION.
 */
export function mergeEntidadTimeline({
  tipoEntidad = "EMPLEADO",
  asignaciones = [],
  adscripciones = [],
  responsabilidades = [],
  auditorias = [],
  bienMap = new Map(),
  usuarioMap = new Map(),
  entidadLabel = "",
} = {}) {
  const events = [];

  for (const asig of asignaciones) {
    if (!asig || typeof asig !== "object") continue;
    const asigId = getEntityId(asig);
    const rawBienId = asig.bienId ?? asig.bien_id ?? getEntityId(asig.bien);
    const bienIdStr =
      rawBienId !== "" && rawBienId != null ? String(rawBienId) : "";
    const bienObj =
      (bienIdStr && bienMap.get(bienIdStr)) || asig.bien || null;
    const bienInfo = resolveBienLabel(bienObj, bienIdStr);
    const fechaDesde =
      asig.fechaDesde ?? asig.fecha_desde ?? asig.createdAt ?? null;
    const fechaHasta = asig.fechaHasta ?? asig.fecha_hasta ?? null;
    const remitoId =
      asig.remitoId ?? asig.remito_id ?? getEntityId(asig.remito) ?? null;
    const vigente = isVigenteRecord(asig);

    const entregaTitulo =
      tipoEntidad === "EMPLEADO"
        ? `Bien recibido: ${bienInfo.title}`
        : `Custodia institucional: ${bienInfo.title}`;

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

  // Adscripciones (solo relevante para EMPLEADO: ubicación de referencia / dependencia funcional).
  if (tipoEntidad === "EMPLEADO") {
    for (const ads of adscripciones) {
      if (!ads || typeof ads !== "object") continue;
      const adsId = getEntityId(ads);
      const fechaDesde =
        ads.fechaDesde ?? ads.fecha_desde ?? ads.createdAt ?? null;
      const fechaHasta = ads.fechaHasta ?? ads.fecha_hasta ?? null;
      const vigente = isVigenteRecord(ads);
      const destino = [
        ads.oficina?.nombre ||
          (ads.oficinaId ? `Oficina #${ads.oficinaId}` : ""),
        ads.direccion?.nombre ||
          (ads.direccionId ? `Dirección #${ads.direccionId}` : ""),
      ]
        .filter(Boolean)
        .join(" · ");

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
        titulo: destino
          ? `Adscripto a ${destino}`
          : `Adscripción #${adsId || "—"}`,
        subtitulo: fechaHasta
          ? `Período: ${formatDateValue(fechaDesde)} → ${formatDateValue(fechaHasta)}`
          : `Vigente desde ${formatDateValue(fechaDesde)}`,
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
      if (tipoEntidad === "EMPLEADO") {
        const ofiNombre =
          resp.oficina?.nombre ||
          (resp.oficinaId ? `Oficina #${resp.oficinaId}` : "Oficina");
        titulo = `Jefatura / Responsable de ${ofiNombre}`;
      } else {
        const empId =
          resp.empleadoId ?? resp.empleado_id ?? getEntityId(resp.empleado);
        const empDisplay = formatEmpleadoDisplay(resp.empleado, empId);
        titulo = `Responsable designado: ${empDisplay.title}`;
      }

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
        subtitulo: fechaHasta
          ? `Período: ${formatDateValue(fechaDesde)} → ${formatDateValue(fechaHasta)}`
          : `Vigente desde ${formatDateValue(fechaDesde)}`,
        detalle: resp.observaciones || resp.resolucion || "",
        remitoId: null,
        asignacion: null,
        bienId: null,
        source: resp,
      });
    }
  }

  events.push(...buildAuditoriaEvents(auditorias, { usuarioMap, entidadLabel }));

  return sortTimelineDesc(events);
}
