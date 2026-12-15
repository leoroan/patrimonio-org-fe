// Utilidades compartidas para el formulario de alta y edición de insumos.
import { getEntityId } from "@/lib/formatters";

export const INITIAL_INSUMO_FORM = {
  codigo: "",
  nombre: "",
  descripcion: "",
  categoriaBienId: "",
  marcaId: "",
  modeloId: "",
  unidadMedida: "UNIDAD",
  tipoInsumo: "GENERAL",
  tipoImpresion: "",
  colorToner: "",
  esGenerico: false,
  stockMinimo: 0,
  activo: true,
};

export function inferTipoInsumoFromCategoria(nombre) {
  if (!nombre) return null;
  const normalized = String(nombre)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (/toner|cartucho|tinta/.test(normalized)) return "TONER_CARTUCHO";
  if (/librer|papeler/.test(normalized)) return "LIBRERIA";
  if (/merchandis/.test(normalized)) return "MERCHANDISING";
  if (/accesorio/.test(normalized)) return "ACCESORIO_CONSUMIBLE";
  return null;
}

export function extractCreatedEntityId(res) {
  if (!res) return "";
  if (Array.isArray(res)) return getEntityId(res[0]);
  return (
    getEntityId(res) ||
    getEntityId(res?.payload) ||
    getEntityId(res?.data) ||
    getEntityId(res?.payload?.data) ||
    ""
  );
}

export function validateAndBuildInsumoPayload(form) {
  const codigo = String(form.codigo ?? "").trim().toUpperCase();
  const nombre = String(form.nombre ?? "").trim();
  if (!codigo || !nombre) {
    return { error: "Código y nombre son obligatorios." };
  }

  if (!form.categoriaBienId) {
    return { error: "La categoría del bien es obligatoria." };
  }

  const stockMinimo = Number(form.stockMinimo);
  if (Number.isNaN(stockMinimo) || stockMinimo < 0) {
    return {
      error: "El stock mínimo debe ser un número mayor o igual a 0.",
    };
  }

  const esToner = form.tipoInsumo === "TONER_CARTUCHO";
  const requiereColorToner =
    esToner &&
    (form.tipoImpresion === "COLOR" || form.tipoImpresion === "AMBOS");

  if (esToner && !form.tipoImpresion) {
    return {
      error:
        "El tipo de impresión es obligatorio para insumos de tipo Tóner / Cartucho.",
    };
  }

  const descripcion = String(form.descripcion ?? "").trim();
  const colorToner = String(form.colorToner ?? "").trim();
  const unidadMedida = String(form.unidadMedida ?? "").trim() || "UNIDAD";

  const payload = {
    codigo,
    nombre,
    descripcion: descripcion || null,
    categoriaBienId: Number(form.categoriaBienId) || form.categoriaBienId,
    marcaId: form.marcaId ? Number(form.marcaId) || form.marcaId : null,
    modeloId: form.modeloId ? Number(form.modeloId) || form.modeloId : null,
    unidadMedida,
    tipoInsumo: form.tipoInsumo,
    tipoImpresion: esToner ? form.tipoImpresion : null,
    colorToner: requiereColorToner && colorToner ? colorToner : null,
    esGenerico: Boolean(form.esGenerico),
    stockMinimo,
    activo: Boolean(form.activo),
  };

  return { payload, codigo, nombre };
}
