// Utilidades puras para formatear registros de auditoría de forma consistente entre vistas y reportes PDF.

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

const DATE_ONLY_FORMATTER = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export const TECHNICAL_NOISE_FIELDS = new Set([
  "id",
  "createdAt",
  "updatedAt",
  "deletedAt",
  "created_at",
  "updated_at",
  "deleted_at",
]);

export function isTechnicalNoiseField(key) {
  if (!key) return false;
  return TECHNICAL_NOISE_FIELDS.has(String(key));
}

export function normalizeEntityKey(raw) {
  if (!raw) return "";
  return String(raw)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\s_-]+/g, "")
    .trim();
}

export const ENTITY_TYPE_LABELS = Object.freeze({
  bien: "Bien",
  reparacionbien: "Reparación de bien",
  movimientobien: "Movimiento de bien",
  asignacion: "Asignación",
  remito: "Remito",
  remitodetalle: "Detalle de remito",
  remitoinsumo: "Remito de insumos",
  remitoinsumodetalle: "Detalle de remito de insumos",
  movimientoinsumo: "Movimiento de insumo",
  stockinsumo: "Stock de insumo",
  compatibilidadmodeloinsumo: "Compatibilidad modelo-insumo",
  ubicacion: "Ubicación",
  oficina: "Oficina",
  edificio: "Edificio",
  direccion: "Dirección",
  deposito: "Depósito",
  empleado: "Empleado",
  usuario: "Usuario",
  marca: "Marca",
  modelo: "Modelo",
  categoriabien: "Categoría de bien",
  proveedor: "Proveedor",
  insumo: "Insumo",
  empresa: "Empresa",
  ordencompra: "Orden de compra",
  rol: "Rol",
  permiso: "Permiso",
  usuariorol: "Rol de usuario",
  rolpermiso: "Permiso de rol",
  session: "Sesión",
  auditoria: "Auditoría",
  componentebien: "Componente de bien",
  lineamovilbien: "Línea móvil de bien",
  autorizacionuso: "Autorización de uso",
  adscripcionempleado: "Adscripción de empleado",
  responsabilidadoficina: "Responsabilidad de oficina",
});

export const ACTION_LABELS = Object.freeze({
  CREATE: "Alta",
  UPDATE: "Modificación",
  DELETE: "Baja",
  RESTORE: "Restauración",
  LOGIN: "Inicio de sesión",
  LOGOUT: "Cierre de sesión",
  CAMBIO_ESTADO: "Cambio de estado",
  FINALIZAR: "Finalización",
  INICIAR: "Inicio",
  ANULAR: "Anulación",
  APROBAR: "Aprobación",
  RECHAZAR: "Rechazo",
  ASIGNAR: "Asignación",
  DEVOLVER: "Devolución",
  TRANSFERIR: "Transferencia",
  ENTREGAR: "Entrega",
  CONFIRMAR: "Confirmación",
  CANCELAR: "Cancelación",
});

export const FIELD_LABELS = Object.freeze({
  diagnostico: "Diagnóstico",
  observaciones: "Observaciones",
  descripcion: "Descripción",
  nombre: "Nombre",
  apellido: "Apellido",
  numeroInventario: "N° de inventario",
  numero_inventario: "N° de inventario",
  numeroPatrimonio: "N° de patrimonio",
  numero_patrimonio: "N° de patrimonio",
  mtEquipo: "MT de equipo",
  mt_equipo: "MT de equipo",
  numeroSerie: "N° de serie",
  numero_serie: "N° de serie",
  patente: "Patente",
  numero: "Número",
  codigo: "Código",
  sigla: "Sigla",
  legajo: "Legajo",
  dni: "DNI",
  documento: "Documento",
  cuil: "CUIL",
  cuit: "CUIT",
  razonSocial: "Razón social",
  razon_social: "Razón social",
  email: "Correo electrónico",
  telefono: "Teléfono",
  internoTelefonico: "Interno telefónico",
  interno_telefonico: "Interno telefónico",
  cargo: "Cargo",
  funcion: "Función",
  puesto: "Puesto",
  estado: "Estado",
  activo: "Activo",
  vigente: "Vigente",
  tipo: "Tipo",
  tipoUbicacion: "Tipo de ubicación",
  tipo_ubicacion: "Tipo de ubicación",
  tipoMovimiento: "Tipo de movimiento",
  tipo_movimiento: "Tipo de movimiento",
  tipoOperacion: "Tipo de operación",
  tipo_operacion: "Tipo de operación",
  tipoReparacion: "Tipo de reparación",
  tipo_reparacion: "Tipo de reparación",
  piso: "Piso",
  sector: "Sector",
  domicilio: "Domicilio",
  calle: "Calle",
  localidad: "Localidad",
  provincia: "Provincia",
  fecha: "Fecha",
  fechaInicio: "Fecha de inicio",
  fecha_inicio: "Fecha de inicio",
  fechaFin: "Fecha de fin",
  fecha_fin: "Fecha de fin",
  fechaDesde: "Fecha desde",
  fecha_desde: "Fecha desde",
  fechaHasta: "Fecha hasta",
  fecha_hasta: "Fecha hasta",
  fechaIngreso: "Fecha de ingreso",
  fecha_ingreso: "Fecha de ingreso",
  fechaEgreso: "Fecha de egreso",
  fecha_egreso: "Fecha de egreso",
  fechaCompra: "Fecha de compra",
  fecha_compra: "Fecha de compra",
  fechaAdquisicion: "Fecha de adquisición",
  fecha_adquisicion: "Fecha de adquisición",
  fechaVencimiento: "Fecha de vencimiento",
  fecha_vencimiento: "Fecha de vencimiento",
  motivo: "Motivo",
  motivoBaja: "Motivo de baja",
  motivo_baja: "Motivo de baja",
  motivoFinalizacion: "Motivo de finalización",
  motivo_finalizacion: "Motivo de finalización",
  detalle: "Detalle",
  solucion: "Solución",
  taller: "Taller",
  costo: "Costo",
  monto: "Monto",
  precio: "Precio",
  cantidad: "Cantidad",
  stockMinimo: "Stock mínimo",
  stock_minimo: "Stock mínimo",
  stockActual: "Stock actual",
  stock_actual: "Stock actual",
  unidadMedida: "Unidad de medida",
  unidad_medida: "Unidad de medida",
  remitoProveedor: "Remito de proveedor",
  remito_proveedor: "Remito de proveedor",
  numeroFactura: "N° de factura",
  numero_factura: "N° de factura",
  numeroOrden: "N° de orden",
  numero_orden: "N° de orden",
  numeroLinea: "N° de línea",
  numero_linea: "N° de línea",
  imei: "IMEI",
  username: "Usuario",
  edificioId: "Edificio",
  edificio_id: "Edificio",
  direccionId: "Dirección",
  direccion_id: "Dirección",
  ubicacionId: "Ubicación",
  ubicacion_id: "Ubicación",
  ubicacionActualId: "Ubicación actual",
  ubicacion_actual_id: "Ubicación actual",
  ubicacionOrigenId: "Ubicación de origen",
  ubicacion_origen_id: "Ubicación de origen",
  ubicacionDestinoId: "Ubicación de destino",
  ubicacion_destino_id: "Ubicación de destino",
  ubicacionAnteriorId: "Ubicación anterior",
  ubicacion_anterior_id: "Ubicación anterior",
  ubicacionNuevaId: "Ubicación nueva",
  ubicacion_nueva_id: "Ubicación nueva",
  oficinaId: "Oficina",
  oficina_id: "Oficina",
  oficinaOrigenId: "Oficina de origen",
  oficina_origen_id: "Oficina de origen",
  oficinaDestinoId: "Oficina de destino",
  oficina_destino_id: "Oficina de destino",
  depositoId: "Depósito",
  deposito_id: "Depósito",
  depositoOrigenId: "Depósito de origen",
  deposito_origen_id: "Depósito de origen",
  depositoDestinoId: "Depósito de destino",
  deposito_destino_id: "Depósito de destino",
  empleadoId: "Empleado",
  empleado_id: "Empleado",
  responsableId: "Responsable",
  responsable_id: "Responsable",
  tecnicoId: "Técnico",
  tecnico_id: "Técnico",
  bienId: "Bien",
  bien_id: "Bien",
  marcaId: "Marca",
  marca_id: "Marca",
  modeloId: "Modelo",
  modelo_id: "Modelo",
  categoriaId: "Categoría",
  categoria_id: "Categoría",
  categoriaBienId: "Categoría",
  categoria_bien_id: "Categoría",
  proveedorId: "Proveedor",
  proveedor_id: "Proveedor",
  insumoId: "Insumo",
  insumo_id: "Insumo",
  empresaId: "Empresa",
  empresa_id: "Empresa",
  reparacionId: "Reparación",
  reparacion_id: "Reparación",
  reparacionBienId: "Reparación",
  reparacion_bien_id: "Reparación",
  asignacionId: "Asignación",
  asignacion_id: "Asignación",
  remitoId: "Remito",
  remito_id: "Remito",
  remitoInsumoId: "Remito de insumos",
  remito_insumo_id: "Remito de insumos",
  ordenCompraId: "Orden de compra",
  orden_compra_id: "Orden de compra",
  usuarioId: "Usuario",
  usuario_id: "Usuario",
  rolId: "Rol",
  rol_id: "Rol",
  permisoId: "Permiso",
  permiso_id: "Permiso",
});

const ENUM_VALUE_LABELS = Object.freeze({
  EN_REPARACION: "En reparación",
  EN_CURSO: "En curso",
  FINALIZADA: "Finalizada",
  FINALIZADO: "Finalizado",
  CANCELADA: "Cancelada",
  CANCELADO: "Cancelado",
  PENDIENTE: "Pendiente",
  CONFIRMADO: "Confirmado",
  CONFIRMADA: "Confirmada",
  ANULADO: "Anulado",
  ANULADA: "Anulada",
  DISPONIBLE: "Disponible",
  ASIGNADO: "Asignado",
  ASIGNADA: "Asignada",
  BAJA: "Baja",
  OFICINA: "Oficina",
  DEPOSITO: "Depósito",
  EDIFICIO: "Edificio",
  INTERNO: "Interno",
  INTERNA: "Interna",
  EXTERNO: "Externo",
  EXTERNA: "Externa",
  TRASLADO: "Traslado",
  ENTREGA: "Entrega",
  DEVOLUCION: "Devolución",
  INGRESO: "Ingreso",
  EGRESO: "Egreso",
  AJUSTE: "Ajuste",
  ALTA: "Alta",
  PREVENTIVA: "Preventiva",
  CORRECTIVA: "Correctiva",
  GARANTIA: "Garantía",
  ACTIVO: "Activo",
  INACTIVO: "Inactivo",
  EN_TRANSITO: "En tránsito",
  EXTRAVIADO: "Extraviado",
  ROBADO: "Robado",
  DESUSO: "En desuso",
});

function humanizeSnakeCase(value) {
  const cleaned = String(value || "")
    .trim()
    .replace(/[_-]+/g, " ")
    .toLowerCase();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : "";
}

export function formatEnumValue(value) {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (!trimmed) return trimmed;
  if (ENUM_VALUE_LABELS[trimmed]) {
    return ENUM_VALUE_LABELS[trimmed];
  }
  // Solo humanizamos strings claramente UPPER_SNAKE_CASE sin dígitos (evita alterar códigos o series).
  if (/^[A-Z]{2,}(?:_[A-Z]{2,})+$/.test(trimmed)) {
    return humanizeSnakeCase(trimmed);
  }
  return trimmed;
}

export function formatAuditDateTime(value) {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return DATE_TIME_FORMATTER.format(date);
}

export function formatAuditDate(value) {
  if (!value) return "—";
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
    const [y, m, d] = value.trim().split("-");
    return `${d}/${m}/${y}`;
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return DATE_ONLY_FORMATTER.format(date);
}

export function formatAuditAction(accion) {
  if (!accion) return "—";
  const raw = String(accion).trim();
  const key = raw.toUpperCase();
  if (ACTION_LABELS[key]) return ACTION_LABELS[key];
  if (/^[A-Z0-9_-]+$/.test(raw)) return humanizeSnakeCase(raw);
  return raw;
}

export function formatAuditEntityType(entidadTipo) {
  if (!entidadTipo) return "Registro";
  const norm = normalizeEntityKey(entidadTipo);
  if (ENTITY_TYPE_LABELS[norm]) return ENTITY_TYPE_LABELS[norm];
  const spaced = String(entidadTipo)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : "Registro";
}

export function formatAuditEntity(row) {
  if (!row || typeof row !== "object") return "—";
  const rawTipo = row.entidadTipo || row.entidad;
  const tipo = rawTipo ? formatAuditEntityType(rawTipo) : "—";
  return row.entidadId != null && row.entidadId !== ""
    ? `${tipo} #${row.entidadId}`
    : String(tipo);
}

export function formatAuditUser(row, usuarioMap) {
  if (!row || typeof row !== "object") return "Sistema";
  if (row.usuario?.username) return row.usuario.username;
  if (row.usuario?.email) return row.usuario.email;
  if (row.usuario?.nombre) return row.usuario.nombre;
  if (row.usuarioId == null || row.usuarioId === "") return "Sistema";

  const key = String(row.usuarioId);
  const found =
    usuarioMap instanceof Map
      ? usuarioMap.get(key)
      : usuarioMap && typeof usuarioMap === "object"
        ? usuarioMap[key]
        : null;

  return (
    found?.username ||
    found?.email ||
    found?.nombre ||
    `Usuario #${row.usuarioId}`
  );
}

export function normalizeAuditObject(raw) {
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
  if (typeof raw === "object" && !Array.isArray(raw)) return raw;
  return null;
}

export function formatFieldLabel(key) {
  if (!key) return "";
  const strKey = String(key);
  if (FIELD_LABELS[strKey]) return FIELD_LABELS[strKey];

  const stripped = strKey.replace(/(_id|Id)$/, "");
  if (FIELD_LABELS[stripped]) return FIELD_LABELS[stripped];

  const spaced = stripped
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : strKey;
}

export function formatDiffValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return "—";
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed)) {
      return formatAuditDateTime(trimmed);
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      return formatAuditDate(trimmed);
    }
    return formatEnumValue(trimmed);
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return "Sin elementos";
    const primitives = value.filter(
      (item) =>
        typeof item === "string" ||
        typeof item === "number" ||
        typeof item === "boolean",
    );
    if (primitives.length === value.length) {
      return primitives.map((item) => formatDiffValue(item)).join(", ");
    }
    return `${value.length} elemento(s)`;
  }
  if (typeof value === "object") {
    return (
      value.razonSocial ||
      value.nombre ||
      value.descripcion ||
      value.username ||
      value.codigo ||
      value.numero ||
      (value.id != null ? `Registro #${value.id}` : "Objeto")
    );
  }
  return String(value);
}

export function buildAuditDiffRows(valoresAnteriores, valoresNuevos) {
  const prevObj = normalizeAuditObject(valoresAnteriores) || {};
  const nextObj = normalizeAuditObject(valoresNuevos) || {};
  const keys = Array.from(
    new Set([...Object.keys(prevObj), ...Object.keys(nextObj)]),
  );

  return keys.map((key) => {
    const prevVal = prevObj[key];
    const nextVal = nextObj[key];
    const changed = JSON.stringify(prevVal) !== JSON.stringify(nextVal);
    return {
      key,
      label: formatFieldLabel(key),
      prevDisplay: formatDiffValue(prevVal),
      nextDisplay: formatDiffValue(nextVal),
      changed,
      isAdded: prevVal === undefined && nextVal !== undefined,
      isRemoved: prevVal !== undefined && nextVal === undefined,
    };
  });
}

function isMeaningfulValue(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === "string" && value.trim() === "") return false;
  return true;
}

/**
 * Construye el modelo estructurado de detalle de un evento de auditoría para PDF,
 * excluyendo ruido técnico y resolviendo claves foráneas a etiquetas legibles.
 * @param {object} row
 * @param {{ resolveFieldValue?: (key: string, value: any) => string }|null} [resolver]
 * @returns {{
 *   kind: "diff" | "create" | "delete" | "empty",
 *   items?: Array<{ label: string, prev?: string, next?: string, value?: string }>,
 *   message?: string,
 * }}
 */
export function buildAuditDetailModel(row, resolver = null) {
  if (!row || typeof row !== "object") {
    return { kind: "empty", message: "Sin detalle de cambios" };
  }

  const prevObj = normalizeAuditObject(row.valoresAnteriores);
  const nextObj = normalizeAuditObject(row.valoresNuevos);

  if (!prevObj && !nextObj) {
    return { kind: "empty", message: "Sin detalle de cambios" };
  }

  const resolveValue = (key, val) => {
    if (resolver && typeof resolver.resolveFieldValue === "function") {
      return resolver.resolveFieldValue(key, val);
    }
    return formatDiffValue(val);
  };

  if (!prevObj && nextObj) {
    const items = Object.keys(nextObj)
      .filter((key) => !isTechnicalNoiseField(key) && isMeaningfulValue(nextObj[key]))
      .map((key) => ({
        label: formatFieldLabel(key),
        value: resolveValue(key, nextObj[key]),
      }));

    if (items.length === 0) {
      return { kind: "empty", message: "Alta registrada sin datos adicionales" };
    }
    return { kind: "create", items };
  }

  if (prevObj && !nextObj) {
    const items = Object.keys(prevObj)
      .filter((key) => !isTechnicalNoiseField(key) && isMeaningfulValue(prevObj[key]))
      .map((key) => ({
        label: formatFieldLabel(key),
        value: resolveValue(key, prevObj[key]),
      }));

    if (items.length === 0) {
      return { kind: "empty", message: "Baja registrada sin datos adicionales" };
    }
    return { kind: "delete", items };
  }

  const keys = Array.from(
    new Set([...Object.keys(prevObj), ...Object.keys(nextObj)]),
  ).filter((key) => !isTechnicalNoiseField(key));

  const items = [];
  for (const key of keys) {
    const prevVal = prevObj[key];
    const nextVal = nextObj[key];
    if (JSON.stringify(prevVal) === JSON.stringify(nextVal)) continue;
    items.push({
      label: formatFieldLabel(key),
      prev: resolveValue(key, prevVal),
      next: resolveValue(key, nextVal),
    });
  }

  if (items.length === 0) {
    return { kind: "empty", message: "Sin cambios en datos de negocio" };
  }

  return { kind: "diff", items };
}

function truncateText(text, maxLength = 42) {
  const str = String(text ?? "");
  if (str.length <= maxLength) return str;
  return `${str.slice(0, maxLength - 1)}…`;
}

export function summarizeAuditChanges(row) {
  if (!row || typeof row !== "object") return "Sin detalle de cambios";
  const prevObj = normalizeAuditObject(row.valoresAnteriores);
  const nextObj = normalizeAuditObject(row.valoresNuevos);

  if (!prevObj && !nextObj) return "Sin detalle de cambios";

  if (!prevObj && nextObj) {
    const keys = Object.keys(nextObj).filter((k) => !isTechnicalNoiseField(k));
    const count = keys.length;
    const base = `Alta (${count} ${count === 1 ? "campo" : "campos"})`;
    if (count === 0) return base;
    const preview = keys
      .slice(0, 3)
      .map((k) => `${formatFieldLabel(k)}: ${truncateText(formatDiffValue(nextObj[k]), 28)}`)
      .join(" · ");
    return count > 3 ? `${base} — ${preview} (+${count - 3})` : `${base} — ${preview}`;
  }

  if (prevObj && !nextObj) {
    const keys = Object.keys(prevObj).filter((k) => !isTechnicalNoiseField(k));
    const count = keys.length;
    const base = `Baja (${count} ${count === 1 ? "campo" : "campos"})`;
    if (count === 0) return base;
    const preview = keys
      .slice(0, 3)
      .map((k) => `${formatFieldLabel(k)}: ${truncateText(formatDiffValue(prevObj[k]), 28)}`)
      .join(" · ");
    return count > 3 ? `${base} — ${preview} (+${count - 3})` : `${base} — ${preview}`;
  }

  const diffRows = buildAuditDiffRows(prevObj, nextObj).filter(
    (d) => !isTechnicalNoiseField(d.key),
  );
  const changedRows = diffRows.filter((d) => d.changed);
  if (changedRows.length === 0) return "Sin cambios en datos de negocio";

  const base = `${changedRows.length} ${
    changedRows.length === 1 ? "campo modificado" : "campos modificados"
  }`;
  const preview = changedRows
    .slice(0, 3)
    .map(
      (d) =>
        `${d.label}: ${truncateText(d.prevDisplay, 22)} -> ${truncateText(d.nextDisplay, 22)}`,
    )
    .join(" · ");

  return changedRows.length > 3
    ? `${base} — ${preview} (+${changedRows.length - 3})`
    : `${base} — ${preview}`;
}
