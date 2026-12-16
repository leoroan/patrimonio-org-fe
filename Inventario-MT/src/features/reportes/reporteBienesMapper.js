// Mapper puro de dominio para el Reporte de Inventario de Bienes (sin dependencias de React).
import { formatDateValue, getEntityId } from "@/lib/formatters";
import {
  buildCategoriaMap,
  matchesCategoriaFilter,
  resolveCategoriaDisplay,
} from "@/components/base/categoriaFilterUtils";
import {
  ESTADO_BIEN_LABELS,
  describeAsignacionCustodia,
  isReparacionAbierta,
  isVigenteRecord,
} from "@/components/Explorer/explorerUtils";

export const NATURALEZA_LABELS = Object.freeze({
  PATRIMONIAL: "Patrimonial",
  MIXTA: "Mixta",
  CONSUMIBLE: "Consumible",
});

export const REPARACION_ESTADO_LABELS = Object.freeze({
  PENDIENTE: "Pendiente",
  EN_CURSO: "En curso",
  FINALIZADA: "Finalizada",
  CANCELADA: "Cancelada",
});

function toArray(collection) {
  if (Array.isArray(collection)) return collection;
  if (Array.isArray(collection?.items)) return collection.items;
  if (Array.isArray(collection?.data)) return collection.data;
  if (Array.isArray(collection?.rows)) return collection.rows;
  return [];
}

function buildLookupMap(list) {
  const map = new Map();
  for (const item of toArray(list)) {
    const id = getEntityId(item);
    if (id !== undefined && id !== null && id !== "") {
      map.set(String(id), item);
    }
  }
  return map;
}

function getFk(obj, ...keys) {
  if (!obj || typeof obj !== "object") return "";
  for (const key of keys) {
    const val = obj[key];
    if (val !== undefined && val !== null && val !== "") {
      if (typeof val === "object") {
        const nestedId = getEntityId(val);
        if (nestedId !== undefined && nestedId !== null && nestedId !== "") {
          return String(nestedId);
        }
      } else {
        return String(val);
      }
    }
  }
  return "";
}

function getTimestamp(value) {
  if (!value) return 0;
  const ts = new Date(value).getTime();
  return Number.isNaN(ts) ? 0 : ts;
}

function normalizeCompareText(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function truncateText(text, maxLength = 110) {
  const clean = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength - 1).trimEnd()}…`;
}

function buildAsignacionByBienMap(asignaciones) {
  const map = new Map();
  for (const asig of toArray(asignaciones)) {
    if (!isVigenteRecord(asig)) continue;
    const bienId = getFk(asig, "bienId", "bien_id", "bien");
    if (!bienId) continue;

    const existing = map.get(bienId);
    if (!existing) {
      map.set(bienId, asig);
      continue;
    }

    const nextTs = getTimestamp(
      asig.fechaDesde ?? asig.fecha_desde ?? asig.createdAt,
    );
    const prevTs = getTimestamp(
      existing.fechaDesde ?? existing.fecha_desde ?? existing.createdAt,
    );
    if (nextTs >= prevTs) {
      map.set(bienId, asig);
    }
  }
  return map;
}

function buildReparacionByBienMap(reparaciones) {
  const map = new Map();
  for (const rep of toArray(reparaciones)) {
    if (!isReparacionAbierta(rep)) continue;
    const bienId = getFk(rep, "bienId", "bien_id", "bien");
    if (!bienId) continue;

    const existing = map.get(bienId);
    if (!existing) {
      map.set(bienId, rep);
      continue;
    }

    const nextEnCurso = String(rep.estado ?? "").toUpperCase() === "EN_CURSO";
    const prevEnCurso =
      String(existing.estado ?? "").toUpperCase() === "EN_CURSO";
    if (nextEnCurso && !prevEnCurso) {
      map.set(bienId, rep);
      continue;
    }
    if (nextEnCurso === prevEnCurso) {
      const nextTs = getTimestamp(
        rep.fechaInicio ?? rep.fecha_inicio ?? rep.createdAt,
      );
      const prevTs = getTimestamp(
        existing.fechaInicio ?? existing.fecha_inicio ?? existing.createdAt,
      );
      if (nextTs >= prevTs) {
        map.set(bienId, rep);
      }
    }
  }
  return map;
}

function indexByUbicacionId(list) {
  const map = new Map();
  for (const item of toArray(list)) {
    const ubId = getFk(item, "ubicacionId", "ubicacion_id", "ubicacion");
    if (ubId && !map.has(ubId)) {
      map.set(ubId, item);
    }
  }
  return map;
}

function formatEmpleadoInline(empleado, fallbackId = "") {
  if (empleado && typeof empleado === "object") {
    const apellido = String(empleado.apellido ?? "").trim();
    const nombre = String(empleado.nombre ?? "").trim();
    const fullName =
      apellido && nombre
        ? `${apellido}, ${nombre}`
        : apellido || nombre || "";
    const legajo = String(empleado.legajo ?? "").trim();
    const base =
      fullName || `Empleado #${getEntityId(empleado) || fallbackId || ""}`;
    return legajo ? `${base} (Leg. ${legajo})` : base;
  }
  return fallbackId ? `Empleado #${fallbackId}` : "";
}

function resolveUbicacionInfo(
  bien,
  { ubicacionMap, edificioMap, oficinaMap, depositoMap, oficinaByUbMap, depositoByUbMap },
) {
  const ubicacionId = getFk(bien, "ubicacionId", "ubicacion_id", "ubicacion");
  const embeddedUb =
    bien.ubicacion && typeof bien.ubicacion === "object" ? bien.ubicacion : null;
  const ub = (ubicacionId ? ubicacionMap.get(ubicacionId) : null) || embeddedUb;

  const ofiId =
    getFk(ub, "oficinaId", "oficina_id", "oficina") ||
    getFk(bien, "oficinaId", "oficina_id");
  const ofiObj =
    (ub?.oficina && typeof ub.oficina === "object" ? ub.oficina : null) ||
    (ofiId ? oficinaMap.get(ofiId) : null) ||
    (ubicacionId ? oficinaByUbMap.get(ubicacionId) : null) ||
    null;

  const depId =
    getFk(ub, "depositoId", "deposito_id", "deposito") ||
    getFk(bien, "depositoId", "deposito_id");
  const depObj =
    (ub?.deposito && typeof ub.deposito === "object" ? ub.deposito : null) ||
    (depId ? depositoMap.get(depId) : null) ||
    (ubicacionId ? depositoByUbMap.get(ubicacionId) : null) ||
    null;

  const edifId =
    getFk(ub, "edificioId", "edificio_id", "edificio") ||
    getFk(ofiObj, "edificioId", "edificio_id", "edificio") ||
    getFk(depObj, "edificioId", "edificio_id", "edificio") ||
    getFk(bien, "edificioId", "edificio_id", "edificio");
  const edifObj =
    (ub?.edificio && typeof ub.edificio === "object" ? ub.edificio : null) ||
    (ofiObj?.edificio && typeof ofiObj.edificio === "object"
      ? ofiObj.edificio
      : null) ||
    (depObj?.edificio && typeof depObj.edificio === "object"
      ? depObj.edificio
      : null) ||
    (bien.edificio && typeof bien.edificio === "object" ? bien.edificio : null) ||
    (edifId ? edificioMap.get(edifId) : null) ||
    null;

  const physicalDireccionId = getFk(
    ofiObj,
    "direccionId",
    "direccion_id",
    "direccion",
  );

  let spaceLabel = "";
  if (ofiObj?.nombre) {
    const n = String(ofiObj.nombre).trim();
    spaceLabel = /^oficina\b/i.test(n) ? n : `Oficina ${n}`;
  } else if (depObj?.nombre) {
    const n = String(depObj.nombre).trim();
    spaceLabel = /^dep[oó]sito\b/i.test(n) ? n : `Depósito ${n}`;
  } else if (ub?.nombre) {
    spaceLabel = String(ub.nombre).trim();
  }

  const edificioNombre = String(edifObj?.nombre ?? "").trim();

  const pisoRaw = ub?.piso ?? "";
  const pisoLabel =
    pisoRaw !== "" && pisoRaw != null
      ? /^piso\b/i.test(String(pisoRaw).trim())
        ? String(pisoRaw).trim()
        : `Piso ${String(pisoRaw).trim()}`
      : "";

  const sectorRaw = String(ub?.sector ?? "").trim();
  const sectorLabel = sectorRaw
    ? /^sector\b/i.test(sectorRaw)
      ? sectorRaw
      : `Sector ${sectorRaw}`
    : "";

  const ubicacionTexto = [edificioNombre, pisoLabel, spaceLabel, sectorLabel]
    .filter(Boolean)
    .join(" · ");

  return {
    ubicacionTexto,
    physicalEdificioId: edifId,
    physicalDireccionId,
  };
}

function resolveAsignacionLocationIds(asignacion, { oficinaMap, ubicacionMap }) {
  if (!asignacion) {
    return { asigEdificioId: "", asigDireccionId: "" };
  }

  const oficinaId = getFk(asignacion, "oficinaId", "oficina_id", "oficina");
  const ofiObj =
    (asignacion.oficina && typeof asignacion.oficina === "object"
      ? asignacion.oficina
      : null) || (oficinaId ? oficinaMap.get(oficinaId) : null);

  const ofiUbId = getFk(ofiObj, "ubicacionId", "ubicacion_id", "ubicacion");
  const ofiUb =
    (ofiObj?.ubicacion && typeof ofiObj.ubicacion === "object"
      ? ofiObj.ubicacion
      : null) || (ofiUbId ? ubicacionMap.get(ofiUbId) : null);

  const asigEdificioId =
    getFk(ofiObj, "edificioId", "edificio_id", "edificio") ||
    getFk(ofiUb, "edificioId", "edificio_id", "edificio");

  const asigDireccionId =
    getFk(asignacion, "direccionId", "direccion_id", "direccion") ||
    getFk(ofiObj, "direccionId", "direccion_id", "direccion");

  return { asigEdificioId, asigDireccionId };
}

function resolveCustodiaInfo(
  asignacion,
  ubicacionTexto,
  { empleadoMap, oficinaMap, direccionMap },
) {
  if (!asignacion) {
    return {
      custodiaPrincipal: ubicacionTexto || "Sin ubicación registrada",
      custodiaSecundaria: "",
      custodiaLabel: ubicacionTexto || "Sin ubicación registrada",
      asignacionDesde: "",
    };
  }

  const empleadoId = getFk(asignacion, "empleadoId", "empleado_id", "empleado");
  const oficinaId = getFk(asignacion, "oficinaId", "oficina_id", "oficina");
  const direccionId = getFk(
    asignacion,
    "direccionId",
    "direccion_id",
    "direccion",
  );

  const empObj =
    (asignacion.empleado && typeof asignacion.empleado === "object"
      ? asignacion.empleado
      : null) || (empleadoId ? empleadoMap.get(empleadoId) : null);

  const ofiObj =
    (asignacion.oficina && typeof asignacion.oficina === "object"
      ? asignacion.oficina
      : null) || (oficinaId ? oficinaMap.get(oficinaId) : null);

  const resolvedDirId =
    direccionId || getFk(ofiObj, "direccionId", "direccion_id", "direccion");
  const dirObj =
    (asignacion.direccion && typeof asignacion.direccion === "object"
      ? asignacion.direccion
      : null) ||
    (ofiObj?.direccion && typeof ofiObj.direccion === "object"
      ? ofiObj.direccion
      : null) ||
    (resolvedDirId ? direccionMap.get(resolvedDirId) : null);

  const empText =
    empObj || empleadoId ? formatEmpleadoInline(empObj, empleadoId) : "";
  const ofiText = ofiObj?.nombre
    ? String(ofiObj.nombre).trim()
    : oficinaId
      ? `Oficina #${oficinaId}`
      : "";
  const dirText = dirObj?.nombre
    ? String(dirObj.nombre).trim()
    : direccionId
      ? `Dirección #${direccionId}`
      : "";

  let principal;
  const orgParts = [];
  if (ofiText) orgParts.push(ofiText);
  if (dirText && dirText !== ofiText) orgParts.push(dirText);

  if (empText) {
    principal = empText;
  } else if (orgParts.length > 0) {
    principal = orgParts.join(" · ");
  } else {
    const fallback = describeAsignacionCustodia(asignacion);
    principal = fallback?.title || "Asignado";
  }

  const secundariaParts = [];
  if (empText && orgParts.length > 0) {
    secundariaParts.push(orgParts.join(" · "));
  }
  if (ubicacionTexto) {
    const normPrincipal = normalizeCompareText(principal);
    const normSec = normalizeCompareText(secundariaParts.join(" "));
    const normUb = normalizeCompareText(ubicacionTexto);
    if (normUb && !normPrincipal.includes(normUb) && !normSec.includes(normUb)) {
      secundariaParts.push(ubicacionTexto);
    }
  }

  const secundaria = secundariaParts.join(" · ");
  const asignacionDesde = formatDateValue(
    asignacion.fechaDesde ?? asignacion.fecha_desde ?? asignacion.createdAt,
  );

  return {
    custodiaPrincipal: principal,
    custodiaSecundaria: secundaria,
    custodiaLabel: secundaria ? `${principal} — ${secundaria}` : principal,
    asignacionDesde: asignacionDesde === "—" ? "" : asignacionDesde,
  };
}

function resolveReparacionResumen(reparacion, { proveedorMap }) {
  if (!reparacion) return null;

  const estado = String(reparacion.estado ?? "PENDIENTE").toUpperCase();
  const estadoLabel = REPARACION_ESTADO_LABELS[estado] ?? estado;

  const motivo = truncateText(
    reparacion.motivo ??
      reparacion.descripcionProblema ??
      reparacion.descripcion_problema ??
      reparacion.problema ??
      "",
    90,
  );
  const diagnostico = truncateText(reparacion.diagnostico ?? "", 90);

  const proveedorId = getFk(
    reparacion,
    "proveedorId",
    "proveedor_id",
    "proveedorRegistrado",
  );
  const proveedorObj =
    (reparacion.proveedorRegistrado &&
    typeof reparacion.proveedorRegistrado === "object"
      ? reparacion.proveedorRegistrado
      : null) ||
    (reparacion.proveedor && typeof reparacion.proveedor === "object"
      ? reparacion.proveedor
      : null) ||
    (proveedorId ? proveedorMap.get(proveedorId) : null);

  const taller = String(
    proveedorObj?.razonSocial ??
      proveedorObj?.razon_social ??
      proveedorObj?.nombre ??
      (typeof reparacion.proveedor === "string" ? reparacion.proveedor : "") ??
      reparacion.tecnico ??
      "",
  ).trim();

  const fechaInicioRaw = formatDateValue(
    reparacion.fechaInicio ??
      reparacion.fecha_inicio ??
      reparacion.fechaIngreso ??
      reparacion.fecha_ingreso ??
      reparacion.createdAt,
  );
  const fechaInicio = fechaInicioRaw === "—" ? "" : fechaInicioRaw;

  const summaryParts = [
    estadoLabel,
    motivo || diagnostico,
    taller ? `Taller: ${taller}` : "",
    fechaInicio ? `Desde ${fechaInicio}` : "",
  ].filter(Boolean);

  return {
    estado,
    estadoLabel,
    motivo,
    diagnostico,
    taller,
    fechaInicio,
    texto: summaryParts.join(" · "),
  };
}

function buildDetalleTexto({
  bien,
  estado,
  asignacionDesde,
  reparacionResumen,
  ubicacionTexto,
}) {
  const observaciones = truncateText(bien.observaciones ?? "", 95);

  if (estado === "EN_REPARACION" || reparacionResumen) {
    if (reparacionResumen?.texto) {
      return reparacionResumen.texto;
    }
    return observaciones
      ? `En reparación · ${observaciones}`
      : "En reparación (sin orden abierta detallada)";
  }

  if (estado === "ASIGNADO") {
    const parts = [
      asignacionDesde ? `Asignado desde ${asignacionDesde}` : "Asignado",
      observaciones,
    ].filter(Boolean);
    return parts.join(" · ");
  }

  if (estado === "BAJA") {
    const fechaBaja = formatDateValue(
      bien.fechaBaja ?? bien.fecha_baja ?? bien.updatedAt,
    );
    const extra =
      observaciones ||
      (fechaBaja && fechaBaja !== "—" ? `Actualizado el ${fechaBaja}` : "");
    return extra ? `Baja · ${extra}` : "Baja patrimonial";
  }

  if (observaciones) {
    return observaciones;
  }

  return ubicacionTexto
    ? "Disponible en depósito / sede"
    : "Disponible en depósito/sede";
}

function compareRows(a, b) {
  const cmp = (x, y) => {
    const vx = String(x || "").trim();
    const vy = String(y || "").trim();
    if (!vx && !vy) return 0;
    if (!vx) return 1;
    if (!vy) return -1;
    return vx.localeCompare(vy, "es", { numeric: true, sensitivity: "base" });
  };

  return (
    cmp(a.numeroPatrimonio, b.numeroPatrimonio) ||
    cmp(a.mtEquipo, b.mtEquipo) ||
    cmp(a.descripcion, b.descripcion)
  );
}

/**
 * Construye el modelo filtrado, enriquecido y resumido para el PDF
 * del Reporte de Inventario de Bienes.
 */
export function buildReporteBienesModel({
  bienes = [],
  categorias = [],
  asignacionesVigentes = [],
  reparacionesAbiertas = [],
  marcas = [],
  modelos = [],
  direcciones = [],
  oficinas = [],
  empleados = [],
  ubicaciones = [],
  edificios = [],
  depositos = [],
  proveedores = [],
  filters = {},
} = {}) {
  const bienesList = toArray(bienes);
  const categoriasList = toArray(categorias);

  const categoriaMap = buildCategoriaMap(categoriasList);
  const marcaMap = buildLookupMap(marcas);
  const modeloMap = buildLookupMap(modelos);
  const direccionMap = buildLookupMap(direcciones);
  const oficinaMap = buildLookupMap(oficinas);
  const empleadoMap = buildLookupMap(empleados);
  const ubicacionMap = buildLookupMap(ubicaciones);
  const edificioMap = buildLookupMap(edificios);
  const depositoMap = buildLookupMap(depositos);
  const proveedorMap = buildLookupMap(proveedores);

  const oficinaByUbMap = indexByUbicacionId(oficinas);
  const depositoByUbMap = indexByUbicacionId(depositos);
  const asignacionByBienMap = buildAsignacionByBienMap(asignacionesVigentes);
  const reparacionByBienMap = buildReparacionByBienMap(reparacionesAbiertas);

  const filterCategoriaId = String(filters?.categoriaId ?? "").trim();
  const filterSubcategoriaId = String(filters?.subcategoriaId ?? "").trim();
  const filterEstado = String(filters?.estado ?? "")
    .trim()
    .toUpperCase();
  const filterEdificioId = String(filters?.edificioId ?? "").trim();
  const filterDireccionId = String(filters?.direccionId ?? "").trim();

  const rows = [];

  for (const bien of bienesList) {
    if (!bien || typeof bien !== "object") continue;

    const id = String(getEntityId(bien) ?? "");
    const categoriaBienId = getFk(
      bien,
      "categoriaBienId",
      "categoria_bien_id",
      "categoriaBien",
      "categoria",
    );

    if (
      (filterCategoriaId || filterSubcategoriaId) &&
      !matchesCategoriaFilter(
        categoriaBienId,
        {
          categoriaId: filterCategoriaId,
          subcategoriaId: filterSubcategoriaId,
        },
        categoriasList,
      )
    ) {
      continue;
    }

    const estado = String(bien.estado ?? "DISPONIBLE")
      .trim()
      .toUpperCase();

    if (filterEstado && estado !== filterEstado) {
      continue;
    }

    const asignacion = id ? asignacionByBienMap.get(id) ?? null : null;

    const { ubicacionTexto, physicalEdificioId, physicalDireccionId } =
      resolveUbicacionInfo(bien, {
        ubicacionMap,
        edificioMap,
        oficinaMap,
        depositoMap,
        oficinaByUbMap,
        depositoByUbMap,
      });

    const { asigEdificioId, asigDireccionId } = resolveAsignacionLocationIds(
      asignacion,
      { oficinaMap, ubicacionMap },
    );

    if (filterEdificioId) {
      const matchesEdificio =
        physicalEdificioId === filterEdificioId ||
        asigEdificioId === filterEdificioId;
      if (!matchesEdificio) {
        continue;
      }
    }

    if (filterDireccionId) {
      const matchesDireccion =
        asigDireccionId === filterDireccionId ||
        physicalDireccionId === filterDireccionId;
      if (!matchesDireccion) {
        continue;
      }
    }

    const mtEquipo = String(bien.mtEquipo ?? bien.mt_equipo ?? "").trim();
    const numeroPatrimonio = String(
      bien.numeroPatrimonio ?? bien.numero_patrimonio ?? "",
    ).trim();
    const numeroSerie = String(
      bien.numeroSerie ?? bien.numero_serie ?? "",
    ).trim();

    const marcaId = getFk(bien, "marcaId", "marca_id", "marca");
    const modeloId = getFk(bien, "modeloId", "modelo_id", "modelo");
    const marcaObj =
      (bien.marca && typeof bien.marca === "object" ? bien.marca : null) ||
      (marcaId ? marcaMap.get(marcaId) : null);
    const modeloObj =
      (bien.modelo && typeof bien.modelo === "object" ? bien.modelo : null) ||
      (modeloId ? modeloMap.get(modeloId) : null);

    const marcaNombre = String(
      marcaObj?.nombre ?? (typeof bien.marca === "string" ? bien.marca : ""),
    ).trim();
    const modeloNombre = String(
      modeloObj?.nombre ?? (typeof bien.modelo === "string" ? bien.modelo : ""),
    ).trim();
    const marcaModelo = [marcaNombre, modeloNombre].filter(Boolean).join(" ");

    const catDisplay = resolveCategoriaDisplay(bien, categoriaMap);
    const categoriaNombre = catDisplay.categoriaGeneral || "Sin categoría";
    const subcategoriaNombre = catDisplay.subcategoria || "";

    const descripcion =
      String(bien.descripcion ?? bien.nombre ?? "").trim() ||
      marcaModelo ||
      catDisplay.label ||
      `Bien #${id}`;

    const estadoLabel = ESTADO_BIEN_LABELS[estado] ?? estado;

    const {
      custodiaPrincipal,
      custodiaSecundaria,
      custodiaLabel,
      asignacionDesde,
    } = resolveCustodiaInfo(asignacion, ubicacionTexto, {
      empleadoMap,
      oficinaMap,
      direccionMap,
    });

    const reparacion = id ? reparacionByBienMap.get(id) ?? null : null;
    const reparacionResumen = resolveReparacionResumen(reparacion, {
      proveedorMap,
    });

    const detalleTexto = buildDetalleTexto({
      bien,
      estado,
      asignacionDesde,
      reparacionResumen,
      ubicacionTexto,
    });

    rows.push({
      id,
      mtEquipo,
      numeroPatrimonio,
      numeroSerie,
      descripcion,
      marcaModelo,
      categoriaNombre,
      subcategoriaNombre,
      estado,
      estadoLabel,
      ubicacionTexto,
      custodiaPrincipal,
      custodiaSecundaria,
      custodiaLabel,
      asignacionDesde,
      reparacionResumen,
      detalleTexto,
    });
  }

  rows.sort(compareRows);

  const summary = {
    total: rows.length,
    disponibles: 0,
    asignados: 0,
    enReparacion: 0,
    baja: 0,
  };

  for (const row of rows) {
    if (row.estado === "DISPONIBLE") summary.disponibles += 1;
    else if (row.estado === "ASIGNADO") summary.asignados += 1;
    else if (row.estado === "EN_REPARACION") summary.enReparacion += 1;
    else if (row.estado === "BAJA") summary.baja += 1;
  }

  const selectedCategoriaNombre = filterCategoriaId
    ? String(categoriaMap.get(filterCategoriaId)?.nombre ?? "").trim()
    : "";
  const selectedSubcategoriaNombre = filterSubcategoriaId
    ? String(categoriaMap.get(filterSubcategoriaId)?.nombre ?? "").trim()
    : "";
  const selectedEstadoLabel = filterEstado
    ? ESTADO_BIEN_LABELS[filterEstado] ?? filterEstado
    : "";
  const selectedEdificioNombre = filterEdificioId
    ? String(edificioMap.get(filterEdificioId)?.nombre ?? "").trim()
    : "";
  const selectedDireccionNombre = filterDireccionId
    ? String(direccionMap.get(filterDireccionId)?.nombre ?? "").trim()
    : "";

  const filterParts = [];
  if (selectedCategoriaNombre) {
    filterParts.push(
      selectedSubcategoriaNombre
        ? `Categoría: ${selectedCategoriaNombre} · ${selectedSubcategoriaNombre}`
        : `Categoría: ${selectedCategoriaNombre}`,
    );
  } else if (selectedSubcategoriaNombre) {
    filterParts.push(`Subcategoría: ${selectedSubcategoriaNombre}`);
  }
  if (selectedEstadoLabel) filterParts.push(`Estado: ${selectedEstadoLabel}`);
  if (selectedEdificioNombre) {
    filterParts.push(`Edificio: ${selectedEdificioNombre}`);
  }
  if (selectedDireccionNombre) {
    filterParts.push(`Dirección: ${selectedDireccionNombre}`);
  }

  const filtrosResumen = {
    categoriaId: filterCategoriaId,
    categoriaNombre: selectedCategoriaNombre || "Todas",
    subcategoriaId: filterSubcategoriaId,
    subcategoriaNombre: selectedSubcategoriaNombre || "Todas",
    estado: filterEstado,
    estadoLabel: selectedEstadoLabel || "Todos",
    edificioId: filterEdificioId,
    edificioNombre: selectedEdificioNombre || "Todos",
    direccionId: filterDireccionId,
    direccionNombre: selectedDireccionNombre || "Todas",
    hasActiveFilters: filterParts.length > 0,
    texto:
      filterParts.length > 0
        ? filterParts.join(" · ")
        : "Sin filtros (inventario completo)",
  };

  return {
    rows,
    summary,
    filtrosResumen,
  };
}
