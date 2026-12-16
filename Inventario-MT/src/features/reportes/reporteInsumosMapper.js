// Mapper puro de dominio para el Reporte de Stock de Insumos (sin dependencias de React).
import { getEntityId } from "@/lib/formatters";
import {
  buildCategoriaMap,
  matchesCategoriaFilter,
  resolveCategoriaDisplay,
} from "@/components/base/categoriaFilterUtils";

export const ESTADO_STOCK_LABELS = Object.freeze({
  CON_STOCK: "Con stock",
  BAJO_MINIMO: "Bajo mínimo",
  SIN_STOCK: "Sin stock",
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

function resolveStockUbicacionInfo(
  stock,
  { ubicacionMap, edificioMap, depositoByUbMap, oficinaByUbMap },
) {
  if (!stock) {
    return {
      edificioId: "",
      edificioNombre: "",
      ubicacionPrincipal: "Sin ubicación registrada",
      ubicacionSecundaria: "",
      ubicacionTexto: "Sin ubicación registrada",
    };
  }

  const ubicacionId = getFk(stock, "ubicacionId", "ubicacion_id", "ubicacion");
  const embeddedUb =
    stock.ubicacion && typeof stock.ubicacion === "object"
      ? stock.ubicacion
      : null;
  const ub = (ubicacionId ? ubicacionMap.get(ubicacionId) : null) || embeddedUb;

  const depObj =
    (ub?.deposito && typeof ub.deposito === "object" ? ub.deposito : null) ||
    (ubicacionId ? depositoByUbMap.get(ubicacionId) : null) ||
    null;

  const ofiObj =
    (ub?.oficina && typeof ub.oficina === "object" ? ub.oficina : null) ||
    (ubicacionId ? oficinaByUbMap.get(ubicacionId) : null) ||
    null;

  const edificioId =
    getFk(ub, "edificioId", "edificio_id", "edificio") ||
    getFk(depObj, "edificioId", "edificio_id", "edificio") ||
    getFk(ofiObj, "edificioId", "edificio_id", "edificio");

  const edifObj =
    (ub?.edificio && typeof ub.edificio === "object" ? ub.edificio : null) ||
    (depObj?.edificio && typeof depObj.edificio === "object"
      ? depObj.edificio
      : null) ||
    (ofiObj?.edificio && typeof ofiObj.edificio === "object"
      ? ofiObj.edificio
      : null) ||
    (edificioId ? edificioMap.get(edificioId) : null) ||
    null;

  const edificioNombre = String(edifObj?.nombre ?? "").trim();

  let spaceLabel = "";
  if (depObj?.nombre) {
    const n = String(depObj.nombre).trim();
    spaceLabel = /^dep[oó]sito\b/i.test(n) ? n : `Depósito ${n}`;
  } else if (ofiObj?.nombre) {
    const n = String(ofiObj.nombre).trim();
    spaceLabel = /^oficina\b/i.test(n) ? n : `Oficina ${n}`;
  } else if (ub?.nombre) {
    spaceLabel = String(ub.nombre).trim();
  } else if (ubicacionId) {
    spaceLabel = `Ubicación #${ubicacionId}`;
  }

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

  const detailParts = [edificioNombre, pisoLabel, sectorLabel].filter(Boolean);
  const ubicacionPrincipal =
    spaceLabel || edificioNombre || "Sin ubicación registrada";
  const ubicacionSecundaria = spaceLabel
    ? detailParts.join(" · ")
    : [pisoLabel, sectorLabel].filter(Boolean).join(" · ");
  const ubicacionTexto = [edificioNombre, pisoLabel, spaceLabel, sectorLabel]
    .filter(Boolean)
    .join(" · ");

  return {
    edificioId,
    edificioNombre,
    ubicacionPrincipal,
    ubicacionSecundaria,
    ubicacionTexto: ubicacionTexto || ubicacionPrincipal,
  };
}

function resolveEstadoStock(cantidad, stockMinimo) {
  if (cantidad <= 0) return "SIN_STOCK";
  if (stockMinimo > 0 && cantidad <= stockMinimo) return "BAJO_MINIMO";
  return "CON_STOCK";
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
    cmp(a.nombre, b.nombre) ||
    cmp(a.codigo, b.codigo) ||
    cmp(a.ubicacionTexto, b.ubicacionTexto)
  );
}

/**
 * Construye el modelo filtrado, enriquecido y resumido para el PDF
 * del Reporte de Stock de Insumos.
 */
export function buildReporteInsumosModel({
  stockInsumos = [],
  insumos = [],
  categorias = [],
  ubicaciones = [],
  edificios = [],
  depositos = [],
  oficinas = [],
  filters = {},
} = {}) {
  const stockList = toArray(stockInsumos);
  const insumosList = toArray(insumos);
  const categoriasList = toArray(categorias);

  const insumoMap = buildLookupMap(insumosList);
  const categoriaMap = buildCategoriaMap(categoriasList);
  const ubicacionMap = buildLookupMap(ubicaciones);
  const edificioMap = buildLookupMap(edificios);
  const depositoByUbMap = indexByUbicacionId(depositos);
  const oficinaByUbMap = indexByUbicacionId(oficinas);

  const filterCategoriaId = String(filters?.categoriaId ?? "").trim();
  const filterSubcategoriaId = String(filters?.subcategoriaId ?? "").trim();
  const filterEstadoStock = String(filters?.estadoStock ?? "")
    .trim()
    .toUpperCase();
  const filterEdificioId = String(filters?.edificioId ?? "").trim();

  const rows = [];
  const seenInsumoIds = new Set();

  function buildRow(insumo, stock) {
    const insumoId = String(
      getEntityId(insumo) ?? getFk(stock, "insumoId", "insumo_id") ?? "",
    );
    const categoriaBienId = getFk(
      insumo,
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
      return null;
    }

    const loc = resolveStockUbicacionInfo(stock, {
      ubicacionMap,
      edificioMap,
      depositoByUbMap,
      oficinaByUbMap,
    });

    if (filterEdificioId && loc.edificioId !== filterEdificioId) {
      return null;
    }

    const cantidad = Math.max(0, Number(stock?.cantidad ?? 0) || 0);
    const stockMinimo = Math.max(
      0,
      Number(stock?.stockMinimo ?? insumo?.stockMinimo ?? insumo?.stock_minimo ?? 0) || 0,
    );
    const estadoStock = resolveEstadoStock(cantidad, stockMinimo);

    if (filterEstadoStock && estadoStock !== filterEstadoStock) {
      return null;
    }

    const catDisplay = resolveCategoriaDisplay(insumo ?? {}, categoriaMap);
    const categoriaNombre = catDisplay.categoriaGeneral || "Sin categoría";
    const subcategoriaNombre = catDisplay.subcategoria || "";

    const codigo = String(insumo?.codigo ?? "").trim();
    const nombre =
      String(insumo?.nombre ?? "").trim() ||
      (insumoId ? `Insumo #${insumoId}` : "Insumo");
    const descripcion = String(insumo?.descripcion ?? "").trim();
    const unidadMedida =
      String(insumo?.unidadMedida ?? insumo?.unidad_medida ?? "UNIDAD").trim() ||
      "UNIDAD";

    return {
      id: stock ? String(getEntityId(stock) ?? `${insumoId}-${loc.ubicacionTexto}`) : `insumo-${insumoId}`,
      insumoId,
      codigo,
      nombre,
      descripcion,
      categoriaNombre,
      subcategoriaNombre,
      edificioId: loc.edificioId,
      edificioNombre: loc.edificioNombre,
      ubicacionPrincipal: loc.ubicacionPrincipal,
      ubicacionSecundaria: loc.ubicacionSecundaria,
      ubicacionTexto: loc.ubicacionTexto,
      cantidad,
      stockMinimo,
      unidadMedida,
      estadoStock,
      estadoStockLabel: ESTADO_STOCK_LABELS[estadoStock] ?? estadoStock,
    };
  }

  for (const stock of stockList) {
    if (!stock || typeof stock !== "object") continue;
    const insumoId = getFk(stock, "insumoId", "insumo_id", "insumo");
    if (insumoId) seenInsumoIds.add(insumoId);

    const insumoObj =
      (stock.insumo && typeof stock.insumo === "object" ? stock.insumo : null) ||
      (insumoId ? insumoMap.get(insumoId) : null) ||
      null;

    const row = buildRow(insumoObj, stock);
    if (row) rows.push(row);
  }

  // Insumos activos del catálogo sin registros de stock (aparecen con stock 0 si no se filtró edificio).
  for (const insumo of insumosList) {
    if (!insumo || typeof insumo !== "object") continue;
    if (insumo.activo === false || insumo.deletedAt) continue;
    const insumoId = String(getEntityId(insumo) ?? "");
    if (!insumoId || seenInsumoIds.has(insumoId)) continue;

    const row = buildRow(insumo, null);
    if (row) rows.push(row);
  }

  rows.sort(compareRows);

  const summary = {
    total: rows.length,
    conStock: 0,
    bajoMinimo: 0,
    sinStock: 0,
  };

  for (const row of rows) {
    if (row.estadoStock === "CON_STOCK") summary.conStock += 1;
    else if (row.estadoStock === "BAJO_MINIMO") summary.bajoMinimo += 1;
    else if (row.estadoStock === "SIN_STOCK") summary.sinStock += 1;
  }

  const selectedCategoriaNombre = filterCategoriaId
    ? String(categoriaMap.get(filterCategoriaId)?.nombre ?? "").trim()
    : "";
  const selectedSubcategoriaNombre = filterSubcategoriaId
    ? String(categoriaMap.get(filterSubcategoriaId)?.nombre ?? "").trim()
    : "";
  const selectedEstadoStockLabel = filterEstadoStock
    ? ESTADO_STOCK_LABELS[filterEstadoStock] ?? filterEstadoStock
    : "";
  const selectedEdificioNombre = filterEdificioId
    ? String(edificioMap.get(filterEdificioId)?.nombre ?? "").trim()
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
  if (selectedEstadoStockLabel) {
    filterParts.push(`Estado de stock: ${selectedEstadoStockLabel}`);
  }
  if (selectedEdificioNombre) {
    filterParts.push(`Edificio: ${selectedEdificioNombre}`);
  }

  const filtrosResumen = {
    categoriaId: filterCategoriaId,
    categoriaNombre: selectedCategoriaNombre || "Todas",
    subcategoriaId: filterSubcategoriaId,
    subcategoriaNombre: selectedSubcategoriaNombre || "Todas",
    estadoStock: filterEstadoStock,
    estadoStockLabel: selectedEstadoStockLabel || "Todos",
    edificioId: filterEdificioId,
    edificioNombre: selectedEdificioNombre || "Todos",
    hasActiveFilters: filterParts.length > 0,
    texto:
      filterParts.length > 0
        ? filterParts.join(" · ")
        : "Sin filtros (stock completo)",
  };

  return {
    rows,
    summary,
    filtrosResumen,
  };
}
