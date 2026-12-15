// Utilidades puras para filtrado jerárquico Categoría → Subcategoría y ordenamiento de bienes e insumos.
import { getEntityId } from "@/lib/formatters";

export const NATURALEZAS_BIEN = Object.freeze(["PATRIMONIAL", "MIXTA"]);
export const NATURALEZAS_INSUMO = Object.freeze(["CONSUMIBLE", "MIXTA"]);

export const BIEN_SORT_OPTIONS = Object.freeze([
  { value: "numeroPatrimonio", label: "N.º Patrimonio" },
  { value: "mtEquipo", label: "MT Equipo" },
  { value: "numeroSerie", label: "N.º Serie" },
  { value: "descripcion", label: "Descripción" },
  { value: "estado", label: "Estado patrimonial" },
]);

export const INSUMO_SORT_OPTIONS = Object.freeze([
  { value: "nombre", label: "Nombre" },
  { value: "codigo", label: "Código" },
  { value: "tipoInsumo", label: "Tipo de insumo" },
  { value: "stockMinimo", label: "Stock mínimo" },
  { value: "unidadMedida", label: "Unidad de medida" },
]);

function normalizeCategoriasList(categorias) {
  if (Array.isArray(categorias)) return categorias;
  if (Array.isArray(categorias?.data)) return categorias.data;
  return [];
}

function getParentId(cat) {
  if (!cat || typeof cat !== "object") return "";
  const raw =
    cat.categoriaPadreId ??
    cat.categoria_padre_id ??
    getEntityId(cat.categoriaPadre);
  return raw !== undefined && raw !== null && raw !== "" ? String(raw) : "";
}

function compareNames(a, b) {
  return String(a?.nombre || "").localeCompare(String(b?.nombre || ""), "es", {
    numeric: true,
    sensitivity: "base",
  });
}

/**
 * Divide un listado de categorías según naturaleza permitida en categorías generales (padres)
 * y subcategorías hijas para la categoría padre seleccionada.
 */
export function splitCategoriasByNaturaleza(
  categorias = [],
  naturalezas = null,
  selectedParentId = "",
) {
  const list = normalizeCategoriasList(categorias);
  const allowed =
    Array.isArray(naturalezas) && naturalezas.length > 0
      ? new Set(naturalezas.map((n) => String(n).toUpperCase()))
      : null;
  const hasNaturaleza = Boolean(
    allowed && list.some((cat) => Boolean(cat?.naturaleza)),
  );

  const matchesNaturaleza = (cat) => {
    if (!hasNaturaleza) return true;
    const nat = cat?.naturaleza ? String(cat.naturaleza).toUpperCase() : "";
    return !nat || allowed.has(nat);
  };

  const parentIdsWithMatchingChildren = new Set();
  for (const cat of list) {
    const parentId = getParentId(cat);
    if (parentId && matchesNaturaleza(cat)) {
      parentIdsWithMatchingChildren.add(parentId);
    }
  }

  const categoriasGenerales = list
    .filter((cat) => {
      if (getParentId(cat)) return false;
      const id = String(getEntityId(cat) ?? "");
      return (
        matchesNaturaleza(cat) ||
        (id && parentIdsWithMatchingChildren.has(id))
      );
    })
    .sort(compareNames);

  const targetParent = selectedParentId ? String(selectedParentId) : "";
  const subcategorias = targetParent
    ? list
        .filter(
          (cat) =>
            getParentId(cat) === targetParent && matchesNaturaleza(cat),
        )
        .sort(compareNames)
    : [];

  return { categoriasGenerales, subcategorias };
}

/**
 * Devuelve todos los IDs de categoría cubiertos por el filtro activo
 * (subcategoría exacta, o categoría general + todas sus subcategorías hijas).
 */
export function getCategoriaIdsForFilter(
  { categoriaId = "", subcategoriaId = "" } = {},
  categorias = [],
) {
  const subId = subcategoriaId ? String(subcategoriaId) : "";
  if (subId) return [subId];

  const parentId = categoriaId ? String(categoriaId) : "";
  if (!parentId) return [];

  const list = normalizeCategoriasList(categorias);
  const ids = [parentId];
  const seen = new Set(ids);

  for (const cat of list) {
    if (getParentId(cat) !== parentId) continue;
    const childId = String(getEntityId(cat) ?? "");
    if (childId && !seen.has(childId)) {
      seen.add(childId);
      ids.push(childId);
    }
  }

  return ids;
}

/**
 * Construye los parámetros de filtro server-side (`categoriaBienId` o `categoriaBienId__in`).
 * Con `includeUndefined: true` incluye claves en `undefined` para limpiar filtros previos en `useCrud.setFilters`.
 */
export function buildCategoriaFilterParams(
  filter = {},
  categorias = [],
  { includeUndefined = false } = {},
) {
  const ids = getCategoriaIdsForFilter(filter, categorias);

  if (ids.length === 0) {
    return includeUndefined
      ? { categoriaBienId: undefined, categoriaBienId__in: undefined }
      : {};
  }

  if (ids.length === 1) {
    return includeUndefined
      ? { categoriaBienId: ids[0], categoriaBienId__in: undefined }
      : { categoriaBienId: ids[0] };
  }

  return includeUndefined
    ? { categoriaBienId: undefined, categoriaBienId__in: ids.join(",") }
    : { categoriaBienId__in: ids.join(",") };
}

/**
 * Predicado client-side para validar si un `categoriaBienId` coincide con el filtro Categoría → Subcategoría.
 */
export function matchesCategoriaFilter(
  categoriaBienId,
  filter = {},
  categorias = [],
) {
  const ids = getCategoriaIdsForFilter(filter, categorias);
  if (ids.length === 0) return true;
  if (
    categoriaBienId === undefined ||
    categoriaBienId === null ||
    categoriaBienId === ""
  ) {
    return false;
  }
  return ids.includes(String(categoriaBienId));
}

/**
 * Crea un Map id -> categoría para resoluciones O(1) en tablas y listas.
 */
export function buildCategoriaMap(categorias = []) {
  const map = new Map();
  for (const cat of normalizeCategoriasList(categorias)) {
    const id = getEntityId(cat);
    if (id !== undefined && id !== null && id !== "") {
      map.set(String(id), cat);
    }
  }
  return map;
}

/**
 * Resuelve la jerarquía visual (`Categoría General · Subcategoría`) para un bien, insumo o ID de categoría.
 */
export function resolveCategoriaDisplay(entityOrId, categorias = []) {
  const isObj =
    entityOrId !== null &&
    typeof entityOrId === "object" &&
    !Array.isArray(entityOrId);

  const embeddedCat = isObj
    ? entityOrId.categoriaBien && typeof entityOrId.categoriaBien === "object"
      ? entityOrId.categoriaBien
      : entityOrId.categoria && typeof entityOrId.categoria === "object"
        ? entityOrId.categoria
        : null
    : null;

  const rawId = isObj
    ? (entityOrId.categoriaBienId ??
      entityOrId.categoria_bien_id ??
      getEntityId(embeddedCat))
    : entityOrId;

  const catIdStr =
    rawId !== undefined && rawId !== null && rawId !== "" ? String(rawId) : "";

  const lookup = (id) => {
    if (!id) return null;
    if (categorias instanceof Map) {
      return categorias.get(String(id)) ?? null;
    }
    const list = normalizeCategoriasList(categorias);
    return list.find((c) => String(getEntityId(c) ?? "") === String(id)) ?? null;
  };

  const cat = (catIdStr ? lookup(catIdStr) : null) || embeddedCat;

  if (!cat) {
    if (isObj && typeof entityOrId.categoriaBien === "string" && entityOrId.categoriaBien.trim()) {
      const text = entityOrId.categoriaBien.trim();
      return { categoriaGeneral: text, subcategoria: "", label: text };
    }
    const fallback = catIdStr ? `#${catIdStr}` : "";
    return { categoriaGeneral: "", subcategoria: "", label: fallback };
  }

  const parentId = getParentId(cat);
  if (parentId) {
    const parent = lookup(parentId) || cat.categoriaPadre || null;
    const categoriaGeneral = String(parent?.nombre || "").trim();
    const subcategoria = String(cat.nombre || "").trim();
    const label = [categoriaGeneral, subcategoria].filter(Boolean).join(" · ");
    return { categoriaGeneral, subcategoria, label };
  }

  const categoriaGeneral = String(cat.nombre || "").trim();
  return {
    categoriaGeneral,
    subcategoria: "",
    label: categoriaGeneral || (catIdStr ? `#${catIdStr}` : ""),
  };
}

/**
 * Devuelve la etiqueta formateada `Categoría · Subcategoría` (o `""` si no existe).
 */
export function formatCategoriaLabel(entityOrId, categorias = []) {
  return resolveCategoriaDisplay(entityOrId, categorias).label;
}

/**
 * Ordenamiento client-side de bienes (o contenedores que exponen un bien vía `getBien`).
 */
export function sortBienesClientSide(
  items = [],
  { order = "numeroPatrimonio", direction = "ASC", getBien = (x) => x } = {},
) {
  if (!Array.isArray(items) || items.length <= 1) return items;
  const dir = String(direction).toUpperCase() === "DESC" ? -1 : 1;

  const getFieldValue = (bien) => {
    if (!bien || typeof bien !== "object") return "";
    switch (order) {
      case "mtEquipo":
        return String(bien.mtEquipo ?? bien.mt_equipo ?? "").trim();
      case "numeroSerie":
        return String(bien.numeroSerie ?? bien.numero_serie ?? "").trim();
      case "descripcion":
        return String(bien.descripcion ?? bien.nombre ?? "").trim();
      case "estado":
        return String(bien.estado ?? "").trim();
      case "numeroPatrimonio":
      default:
        return String(
          bien.numeroPatrimonio ?? bien.numero_patrimonio ?? "",
        ).trim();
    }
  };

  return [...items].sort((a, b) => {
    const va = getFieldValue(getBien(a));
    const vb = getFieldValue(getBien(b));
    if (!va && !vb) return 0;
    if (!va) return 1;
    if (!vb) return -1;
    return va.localeCompare(vb, "es", { numeric: true, sensitivity: "base" }) * dir;
  });
}
