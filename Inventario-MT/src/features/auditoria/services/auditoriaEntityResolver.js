// Resolvedor bajo demanda de catálogos de dominio para enriquecer reportes PDF de auditoría.
import { getEntityId } from "@/lib/formatters";
import {
  adscripcionEmpleadoService,
  asignacionService,
  autorizacionUsoService,
  bienService,
  categoriaBienService,
  componenteBienService,
  depositoService,
  direccionService,
  edificioService,
  empleadoService,
  empresaService,
  insumoService,
  lineaMovilBienService,
  marcaService,
  modeloService,
  movimientoBienService,
  oficinaService,
  ordenCompraService,
  permisoService,
  proveedorService,
  remitoInsumoService,
  remitoService,
  reparacionBienService,
  responsabilidadOficinaService,
  rolService,
  ubicacionService,
  usuarioService,
} from "@/services";
import {
  formatAuditEntityType,
  formatAuditUser,
  formatDiffValue,
  formatEnumValue,
  normalizeAuditObject,
  normalizeEntityKey,
} from "@/features/auditoria/utils/auditoriaFormatters";

const ENTITY_ALIASES = Object.freeze({
  bienes: "bien",
  reparacion: "reparacionbien",
  reparaciones: "reparacionbien",
  reparacionesbien: "reparacionbien",
  movimiento: "movimientobien",
  movimientos: "movimientobien",
  movimientosbien: "movimientobien",
  asignaciones: "asignacion",
  remitos: "remito",
  remitosinsumo: "remitoinsumo",
  remitoinsumos: "remitoinsumo",
  ubicaciones: "ubicacion",
  oficinas: "oficina",
  edificios: "edificio",
  direcciones: "direccion",
  depositos: "deposito",
  empleados: "empleado",
  usuarios: "usuario",
  marcas: "marca",
  modelos: "modelo",
  categoria: "categoriabien",
  categorias: "categoriabien",
  categoriasbien: "categoriabien",
  proveedores: "proveedor",
  insumos: "insumo",
  empresas: "empresa",
  ordenescompra: "ordencompra",
  roles: "rol",
  permisos: "permiso",
  componentesbien: "componentebien",
  lineasmovilbien: "lineamovilbien",
  autorizacionesuso: "autorizacionuso",
  adscripcionesempleado: "adscripcionempleado",
  responsabilidadesoficina: "responsabilidadoficina",
});

const SERVICE_BY_ENTITY = Object.freeze({
  bien: bienService,
  reparacionbien: reparacionBienService,
  movimientobien: movimientoBienService,
  asignacion: asignacionService,
  remito: remitoService,
  remitoinsumo: remitoInsumoService,
  ubicacion: ubicacionService,
  oficina: oficinaService,
  edificio: edificioService,
  direccion: direccionService,
  deposito: depositoService,
  empleado: empleadoService,
  usuario: usuarioService,
  marca: marcaService,
  modelo: modeloService,
  categoriabien: categoriaBienService,
  proveedor: proveedorService,
  insumo: insumoService,
  empresa: empresaService,
  ordencompra: ordenCompraService,
  rol: rolService,
  permiso: permisoService,
  componentebien: componenteBienService,
  lineamovilbien: lineaMovilBienService,
  autorizacionuso: autorizacionUsoService,
  adscripcionempleado: adscripcionEmpleadoService,
  responsabilidadoficina: responsabilidadOficinaService,
});

const FK_FIELD_TO_ENTITY = Object.freeze({
  bienid: "bien",
  empleadoid: "empleado",
  responsableid: "empleado",
  tecnicoid: "empleado",
  titularid: "empleado",
  jefeid: "empleado",
  oficinaid: "oficina",
  oficinaorigenid: "oficina",
  oficinadestinoid: "oficina",
  ubicacionid: "ubicacion",
  ubicacionorigenid: "ubicacion",
  ubicaciondestinoid: "ubicacion",
  ubicacionactualid: "ubicacion",
  ubicacionanteriorid: "ubicacion",
  ubicacionnuevaid: "ubicacion",
  edificioid: "edificio",
  direccionid: "direccion",
  depositoid: "deposito",
  depositoorigenid: "deposito",
  depositodestinoid: "deposito",
  marcaid: "marca",
  modeloid: "modelo",
  categoriaid: "categoriabien",
  categoriabienid: "categoriabien",
  proveedorid: "proveedor",
  insumoid: "insumo",
  empresaid: "empresa",
  reparacionid: "reparacionbien",
  reparacionbienid: "reparacionbien",
  asignacionid: "asignacion",
  remitoid: "remito",
  remitoinsumoid: "remitoinsumo",
  ordencompraid: "ordencompra",
  usuarioid: "usuario",
  rolid: "rol",
  permisoid: "permiso",
  componentebienid: "componentebien",
  lineamovilbienid: "lineamovilbien",
  autorizacionusoid: "autorizacionuso",
  adscripcionempleadoid: "adscripcionempleado",
  responsabilidadoficinaid: "responsabilidadoficina",
});

const SECONDARY_DEPENDENCIES = Object.freeze({
  bien: ["marca", "modelo", "categoriabien", "ubicacion", "edificio"],
  reparacionbien: ["bien", "empleado", "oficina", "ubicacion", "proveedor"],
  asignacion: ["bien", "empleado", "oficina", "ubicacion", "direccion"],
  movimientobien: ["bien", "empleado", "oficina", "ubicacion", "deposito", "edificio", "remito"],
  modelo: ["marca"],
  ubicacion: ["edificio", "oficina", "deposito"],
  oficina: ["direccion", "ubicacion", "edificio"],
  deposito: ["ubicacion", "edificio"],
  componentebien: ["bien", "marca", "modelo"],
  lineamovilbien: ["bien", "empleado"],
  autorizacionuso: ["bien", "empleado"],
  adscripcionempleado: ["empleado", "oficina", "direccion"],
  responsabilidadoficina: ["empleado", "oficina", "direccion"],
  ordencompra: ["proveedor"],
  remito: ["empleado", "oficina", "ubicacion"],
  remitoinsumo: ["empleado", "oficina", "deposito"],
  usuario: ["empleado"],
});

export function resolveCanonicalEntityType(rawType) {
  const norm = normalizeEntityKey(rawType);
  if (!norm) return "";
  return ENTITY_ALIASES[norm] || norm;
}

function getFkEntityType(fieldKey) {
  const norm = normalizeEntityKey(fieldKey);
  if (!norm) return "";
  return FK_FIELD_TO_ENTITY[norm] || "";
}

function normalizeList(result) {
  const payload = result?.payload ?? result;
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.rows)) return payload.rows;
  return [];
}

function toIdMap(items) {
  const map = new Map();
  if (items instanceof Map) {
    for (const [k, v] of items.entries()) {
      if (k !== "" && k != null && v) map.set(String(k), v);
    }
    return map;
  }
  if (Array.isArray(items)) {
    for (const item of items) {
      const id = getEntityId(item);
      if (id !== "" && id != null) {
        map.set(String(id), item);
      }
    }
    return map;
  }
  if (items && typeof items === "object") {
    for (const [k, v] of Object.entries(items)) {
      if (k !== "" && v) map.set(String(k), v);
    }
  }
  return map;
}

function collectNeededCatalogs(rows) {
  const needed = new Set();

  for (const row of rows) {
    if (!row || typeof row !== "object") continue;

    const entityType = resolveCanonicalEntityType(row.entidadTipo || row.entidad);
    if (entityType) needed.add(entityType);

    if (
      row.usuarioId != null &&
      row.usuarioId !== "" &&
      !row.usuario?.username &&
      !row.usuario?.email
    ) {
      needed.add("usuario");
    }

    const prevObj = normalizeAuditObject(row.valoresAnteriores);
    const nextObj = normalizeAuditObject(row.valoresNuevos);
    for (const obj of [prevObj, nextObj]) {
      if (!obj) continue;
      for (const [key, value] of Object.entries(obj)) {
        if (value === null || value === undefined || value === "") continue;
        const fkType = getFkEntityType(key);
        if (fkType) needed.add(fkType);
      }
    }
  }

  // Expandir dependencias secundarias (2 pasadas para cubrir reparacionbien -> bien -> marca/modelo).
  for (let pass = 0; pass < 2; pass += 1) {
    for (const type of Array.from(needed)) {
      const deps = SECONDARY_DEPENDENCIES[type];
      if (!deps) continue;
      for (const dep of deps) {
        needed.add(dep);
      }
    }
  }

  return needed;
}

function lookupRecord(catalogs, entityType, id) {
  if (!entityType || id === null || id === undefined || id === "") return null;
  const map = catalogs.get(entityType);
  if (!map) return null;
  return map.get(String(id)) || null;
}

function cleanStr(val) {
  if (val === null || val === undefined) return "";
  return String(val).trim();
}

function getNestedOrCatalog(record, nestedKey, idKeys, catalogType, catalogs) {
  const nested = record?.[nestedKey];
  if (nested && typeof nested === "object") return nested;
  for (const k of idKeys) {
    const id = record?.[k];
    if (id !== null && id !== undefined && id !== "") {
      const found = lookupRecord(catalogs, catalogType, id);
      if (found) return found;
    }
  }
  return null;
}

function formatBienLabel(record, catalogs) {
  if (!record || typeof record !== "object") return "";

  const marcaObj = getNestedOrCatalog(
    record,
    "marca",
    ["marcaId", "marca_id"],
    "marca",
    catalogs,
  );
  const modeloObj = getNestedOrCatalog(
    record,
    "modelo",
    ["modeloId", "modelo_id"],
    "modelo",
    catalogs,
  );
  const catObj = getNestedOrCatalog(
    record,
    "categoriaBien",
    ["categoriaBienId", "categoria_bien_id", "categoriaId", "categoria_id"],
    "categoriabien",
    catalogs,
  );

  const marcaNombre =
    cleanStr(marcaObj?.nombre) ||
    (typeof record.marca === "string" ? cleanStr(record.marca) : "");
  const modeloNombre =
    cleanStr(modeloObj?.nombre) ||
    (typeof record.modelo === "string" ? cleanStr(record.modelo) : "");
  const marcaModelo = [marcaNombre, modeloNombre].filter(Boolean).join(" ");
  const categoriaNombre = cleanStr(catObj?.nombre || record.categoria?.nombre);

  const desc = cleanStr(record.descripcion || record.nombre);
  let main = desc || marcaModelo || categoriaNombre;
  if (
    desc &&
    marcaModelo &&
    !desc.toLowerCase().includes(marcaModelo.toLowerCase()) &&
    desc.length < 48
  ) {
    main = `${desc} ${marcaModelo}`;
  }

  const inv = cleanStr(record.numeroInventario ?? record.numero_inventario);
  const pat = cleanStr(record.numeroPatrimonio ?? record.numero_patrimonio);
  const mt = cleanStr(record.mtEquipo ?? record.mt_equipo);
  const serie = cleanStr(record.numeroSerie ?? record.numero_serie);
  const patente = cleanStr(record.patente);

  const code = inv
    ? `Inv. ${inv}`
    : pat
      ? `Pat. ${pat}`
      : mt
        ? `MT ${mt}`
        : serie
          ? `S/N ${serie}`
          : patente
            ? `Patente ${patente}`
            : "";

  if (main && code) return `${main} (${code})`;
  return main || code || "";
}

function formatEmpleadoLabel(record) {
  if (!record || typeof record !== "object") return "";
  const apellido = cleanStr(record.apellido);
  const nombre = cleanStr(record.nombre);
  const fullName =
    apellido && nombre ? `${apellido}, ${nombre}` : apellido || nombre;

  const legajo = cleanStr(record.legajo);
  const dni = cleanStr(record.dni || record.documento);
  const meta = legajo ? `Leg. ${legajo}` : dni ? `DNI ${dni}` : "";

  if (fullName && meta) return `${fullName} (${meta})`;
  return fullName || meta || "";
}

function formatOficinaLabel(record) {
  if (!record || typeof record !== "object") return "";
  const nombre = cleanStr(record.nombre);
  const numero = cleanStr(record.numero);
  const piso = cleanStr(record.piso);
  const meta = [numero ? `N° ${numero}` : "", piso ? `Piso ${piso}` : ""]
    .filter(Boolean)
    .join(" · ");

  if (nombre && meta) return `${nombre} (${meta})`;
  return nombre || meta || "";
}

function formatUbicacionLabel(record, catalogs) {
  if (!record || typeof record !== "object") return "";
  const nombre = cleanStr(record.nombre);
  const piso = cleanStr(record.piso);
  const sector = cleanStr(record.sector);
  const edificioObj = getNestedOrCatalog(
    record,
    "edificio",
    ["edificioId", "edificio_id"],
    "edificio",
    catalogs,
  );
  const edificioNombre = cleanStr(edificioObj?.nombre);

  const metaParts = [
    piso ? `Piso ${piso}` : "",
    sector ? `Sector ${sector}` : "",
    edificioNombre &&
    (!nombre || !nombre.toLowerCase().includes(edificioNombre.toLowerCase()))
      ? edificioNombre
      : "",
  ].filter(Boolean);

  if (nombre && metaParts.length > 0) {
    return `${nombre} (${metaParts.join(" · ")})`;
  }
  if (nombre) return nombre;
  if (metaParts.length > 0) return metaParts.join(" · ");
  const tipo = cleanStr(record.tipo || record.tipoUbicacion);
  return tipo ? formatEnumValue(tipo) : "";
}

function formatNamedCodeLabel(record) {
  if (!record || typeof record !== "object") return "";
  const nombre = cleanStr(record.nombre || record.descripcion);
  const codigo = cleanStr(record.codigo || record.sigla);
  if (
    nombre &&
    codigo &&
    !nombre.toLowerCase().includes(codigo.toLowerCase())
  ) {
    return `${nombre} (${codigo})`;
  }
  return nombre || codigo || "";
}

function formatModeloLabel(record, catalogs) {
  if (!record || typeof record !== "object") return "";
  const marcaObj = getNestedOrCatalog(
    record,
    "marca",
    ["marcaId", "marca_id"],
    "marca",
    catalogs,
  );
  const marcaNombre = cleanStr(marcaObj?.nombre);
  const nombre = cleanStr(record.nombre);
  if (
    marcaNombre &&
    nombre &&
    !nombre.toLowerCase().includes(marcaNombre.toLowerCase())
  ) {
    return `${marcaNombre} ${nombre}`;
  }
  return nombre || marcaNombre || "";
}

function formatProveedorEmpresaLabel(record) {
  if (!record || typeof record !== "object") return "";
  return cleanStr(record.razonSocial || record.razon_social || record.nombre);
}

function formatUsuarioLabel(record) {
  if (!record || typeof record !== "object") return "";
  return cleanStr(record.username || record.email || record.nombre);
}

function formatEntityLabel(entityType, record, catalogs) {
  if (!record || typeof record !== "object") return "";

  switch (entityType) {
    case "bien":
      return formatBienLabel(record, catalogs);
    case "empleado":
      return formatEmpleadoLabel(record);
    case "oficina":
      return formatOficinaLabel(record);
    case "ubicacion":
      return formatUbicacionLabel(record, catalogs);
    case "edificio":
    case "direccion":
    case "deposito":
    case "marca":
    case "categoriabien":
    case "insumo":
    case "rol":
    case "permiso":
      return formatNamedCodeLabel(record);
    case "modelo":
      return formatModeloLabel(record, catalogs);
    case "proveedor":
    case "empresa":
      return formatProveedorEmpresaLabel(record);
    case "usuario":
      return formatUsuarioLabel(record);
    case "remito":
    case "remitoinsumo": {
      const num = cleanStr(record.numero || record.codigo);
      return num ? `Remito ${num}` : "";
    }
    case "ordencompra": {
      const num = cleanStr(
        record.numero || record.numeroOrden || record.codigo,
      );
      return num ? `Orden de compra ${num}` : "";
    }
    case "reparacionbien": {
      const bienObj = getNestedOrCatalog(
        record,
        "bien",
        ["bienId", "bien_id"],
        "bien",
        catalogs,
      );
      const bienLabel = formatBienLabel(bienObj, catalogs);
      const provObj = getNestedOrCatalog(
        record,
        "proveedor",
        ["proveedorId", "proveedor_id"],
        "proveedor",
        catalogs,
      );
      const provLabel = formatProveedorEmpresaLabel(provObj) || cleanStr(record.taller);
      if (bienLabel && provLabel) return `Reparación - ${bienLabel} (${provLabel})`;
      if (bienLabel) return `Reparación - ${bienLabel}`;
      return provLabel ? `Reparación (${provLabel})` : "";
    }
    case "asignacion": {
      const bienObj = getNestedOrCatalog(
        record,
        "bien",
        ["bienId", "bien_id"],
        "bien",
        catalogs,
      );
      const bienLabel = formatBienLabel(bienObj, catalogs);
      const empObj = getNestedOrCatalog(
        record,
        "empleado",
        ["empleadoId", "empleado_id"],
        "empleado",
        catalogs,
      );
      const ofiObj = getNestedOrCatalog(
        record,
        "oficina",
        ["oficinaId", "oficina_id"],
        "oficina",
        catalogs,
      );
      const dirObj = getNestedOrCatalog(
        record,
        "direccion",
        ["direccionId", "direccion_id"],
        "direccion",
        catalogs,
      );
      const recipient =
        formatEmpleadoLabel(empObj) ||
        formatOficinaLabel(ofiObj) ||
        formatNamedCodeLabel(dirObj);
      if (bienLabel && recipient) return `Asignación - ${bienLabel} (${recipient})`;
      if (bienLabel) return `Asignación - ${bienLabel}`;
      return recipient ? `Asignación (${recipient})` : "";
    }
    case "movimientobien": {
      const bienObj = getNestedOrCatalog(
        record,
        "bien",
        ["bienId", "bien_id"],
        "bien",
        catalogs,
      );
      const bienLabel = formatBienLabel(bienObj, catalogs);
      return bienLabel ? `Movimiento - ${bienLabel}` : "";
    }
    case "componentebien": {
      const nombre = cleanStr(record.nombre || record.descripcion);
      const bienObj = getNestedOrCatalog(
        record,
        "bien",
        ["bienId", "bien_id"],
        "bien",
        catalogs,
      );
      const bienLabel = formatBienLabel(bienObj, catalogs);
      if (nombre && bienLabel) return `${nombre} (${bienLabel})`;
      return nombre || bienLabel || "";
    }
    case "lineamovilbien": {
      const linea = cleanStr(record.numeroLinea || record.numero_linea || record.numero);
      const bienObj = getNestedOrCatalog(
        record,
        "bien",
        ["bienId", "bien_id"],
        "bien",
        catalogs,
      );
      const bienLabel = formatBienLabel(bienObj, catalogs);
      if (linea && bienLabel) return `Línea ${linea} (${bienLabel})`;
      return linea ? `Línea ${linea}` : bienLabel || "";
    }
    case "autorizacionuso": {
      const bienObj = getNestedOrCatalog(
        record,
        "bien",
        ["bienId", "bien_id"],
        "bien",
        catalogs,
      );
      const empObj = getNestedOrCatalog(
        record,
        "empleado",
        ["empleadoId", "empleado_id"],
        "empleado",
        catalogs,
      );
      const bienLabel = formatBienLabel(bienObj, catalogs);
      const empLabel = formatEmpleadoLabel(empObj);
      if (bienLabel && empLabel) return `${bienLabel} (${empLabel})`;
      return bienLabel || empLabel || "";
    }
    case "adscripcionempleado":
    case "responsabilidadoficina": {
      const empObj = getNestedOrCatalog(
        record,
        "empleado",
        ["empleadoId", "empleado_id"],
        "empleado",
        catalogs,
      );
      const ofiObj = getNestedOrCatalog(
        record,
        "oficina",
        ["oficinaId", "oficina_id"],
        "oficina",
        catalogs,
      );
      const dirObj = getNestedOrCatalog(
        record,
        "direccion",
        ["direccionId", "direccion_id"],
        "direccion",
        catalogs,
      );
      const empLabel = formatEmpleadoLabel(empObj);
      const areaLabel = formatOficinaLabel(ofiObj) || formatNamedCodeLabel(dirObj);
      if (empLabel && areaLabel) return `${empLabel} (${areaLabel})`;
      return empLabel || areaLabel || "";
    }
    default:
      return cleanStr(
        record.razonSocial ||
          record.nombre ||
          record.descripcion ||
          record.titulo ||
          record.numero ||
          record.codigo ||
          record.username ||
          record.email,
      );
  }
}

function buildEntityHeaderParts(entityType, rawTipo, record, entidadId, catalogs) {
  const typeLabel = formatAuditEntityType(rawTipo || entityType);

  if (entityType === "reparacionbien" && record) {
    const bienObj = getNestedOrCatalog(
      record,
      "bien",
      ["bienId", "bien_id"],
      "bien",
      catalogs,
    );
    const bienLabel = formatBienLabel(bienObj, catalogs);
    const provObj = getNestedOrCatalog(
      record,
      "proveedor",
      ["proveedorId", "proveedor_id"],
      "proveedor",
      catalogs,
    );
    const provLabel = formatProveedorEmpresaLabel(provObj) || cleanStr(record.taller);
    const tipoRep = cleanStr(record.tipoReparacion || record.tipo_reparacion || record.tipo);
    const subtitleParts = [
      provLabel ? `Proveedor: ${provLabel}` : "",
      tipoRep ? `Tipo: ${formatEnumValue(tipoRep)}` : "",
    ].filter(Boolean);

    if (bienLabel || subtitleParts.length > 0) {
      return {
        typeLabel,
        title: bienLabel || subtitleParts.shift() || "",
        subtitle: subtitleParts.join(" · ") || undefined,
      };
    }
  }

  if (entityType === "asignacion" && record) {
    const bienObj = getNestedOrCatalog(
      record,
      "bien",
      ["bienId", "bien_id"],
      "bien",
      catalogs,
    );
    const bienLabel = formatBienLabel(bienObj, catalogs);
    const empObj = getNestedOrCatalog(
      record,
      "empleado",
      ["empleadoId", "empleado_id"],
      "empleado",
      catalogs,
    );
    const ofiObj = getNestedOrCatalog(
      record,
      "oficina",
      ["oficinaId", "oficina_id"],
      "oficina",
      catalogs,
    );
    const dirObj = getNestedOrCatalog(
      record,
      "direccion",
      ["direccionId", "direccion_id"],
      "direccion",
      catalogs,
    );
    const recipient =
      formatEmpleadoLabel(empObj) ||
      formatOficinaLabel(ofiObj) ||
      formatNamedCodeLabel(dirObj);

    if (bienLabel || recipient) {
      return {
        typeLabel,
        title: bienLabel || recipient,
        subtitle: bienLabel && recipient ? `Destino: ${recipient}` : undefined,
      };
    }
  }

  if (entityType === "movimientobien" && record) {
    const bienObj = getNestedOrCatalog(
      record,
      "bien",
      ["bienId", "bien_id"],
      "bien",
      catalogs,
    );
    const bienLabel = formatBienLabel(bienObj, catalogs);
    const tipoMov = cleanStr(
      record.tipoMovimiento || record.tipoOperacion || record.tipo,
    );
    if (bienLabel || tipoMov) {
      return {
        typeLabel,
        title: bienLabel || formatEnumValue(tipoMov),
        subtitle: bienLabel && tipoMov ? formatEnumValue(tipoMov) : undefined,
      };
    }
  }

  const label = record ? formatEntityLabel(entityType, record, catalogs) : "";
  if (label) {
    return { typeLabel, title: label };
  }

  // Fallback genérico solo si no existe ningún atributo legible ni en catálogo ni en snapshot.
  const fallback =
    entidadId !== null && entidadId !== undefined && entidadId !== ""
      ? `Referencia #${entidadId}`
      : "Sin referencia identificatoria";
  return { typeLabel, title: fallback };
}

/**
 * Carga bajo demanda solo los catálogos referenciados por las filas de auditoría
 * y devuelve utilidades para resolver encabezados, claves foráneas y usuarios.
 * @param {object[]} rows
 * @param {{ usuarioMap?: Map<string, object>|Record<string, object>|null }} [options]
 */
export async function buildAuditEntityResolver(
  rows = [],
  { usuarioMap: providedUsuarioMap = null } = {},
) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const needed = collectNeededCatalogs(safeRows);
  const catalogs = new Map();

  if (providedUsuarioMap) {
    catalogs.set("usuario", toIdMap(providedUsuarioMap));
    needed.delete("usuario");
  }

  const fetchEntries = Array.from(needed)
    .filter((entityType) => Boolean(SERVICE_BY_ENTITY[entityType]))
    .map((entityType) => ({
      entityType,
      service: SERVICE_BY_ENTITY[entityType],
    }));

  if (fetchEntries.length > 0) {
    const results = await Promise.allSettled(
      fetchEntries.map(({ service }) => service.getAll({ noPagination: true })),
    );

    results.forEach((result, index) => {
      if (result.status !== "fulfilled") return;
      const { entityType } = fetchEntries[index];
      const list = normalizeList(result.value);
      catalogs.set(entityType, toIdMap(list));
    });
  }

  function resolveEntityHeader(row) {
    if (!row || typeof row !== "object") {
      return { typeLabel: "Registro", title: "—" };
    }
    const rawTipo = row.entidadTipo || row.entidad || "";
    const entityType = resolveCanonicalEntityType(rawTipo);
    const entidadId = row.entidadId;

    const catalogRecord = lookupRecord(catalogs, entityType, entidadId);
    const snapshot =
      normalizeAuditObject(row.valoresNuevos) ||
      normalizeAuditObject(row.valoresAnteriores) ||
      null;

    // Combinamos snapshot (útil para entidades eliminadas o sin permiso) con el registro vigente del catálogo.
    const mergedRecord =
      snapshot || catalogRecord
        ? { ...(snapshot || {}), ...(catalogRecord || {}) }
        : null;

    return buildEntityHeaderParts(
      entityType,
      rawTipo,
      mergedRecord,
      entidadId,
      catalogs,
    );
  }

  function resolveFieldValue(key, value) {
    if (value === null || value === undefined || value === "") return "—";

    const fkType = getFkEntityType(key);
    if (fkType) {
      if (typeof value === "object" && !Array.isArray(value)) {
        const label = formatEntityLabel(fkType, value, catalogs);
        if (label) return label;
      } else {
        const found = lookupRecord(catalogs, fkType, value);
        if (found) {
          const label = formatEntityLabel(fkType, found, catalogs);
          if (label) return label;
        }
      }
    }

    return formatDiffValue(value);
  }

  function resolveUser(row) {
    return formatAuditUser(row, catalogs.get("usuario") || null);
  }

  return {
    resolveEntityHeader,
    resolveFieldValue,
    resolveUser,
  };
}
