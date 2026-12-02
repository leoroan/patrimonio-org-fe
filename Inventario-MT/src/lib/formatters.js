// Utilidades puras de presentación y normalización para formularios y tablas base.

export function getEntityId(entity) {
  return entity?.id ?? entity?._id ?? "";
}

export function formatDateValue(value) {
  if (!value) return "—";
  const text = String(value);
  return text.length >= 10 ? text.slice(0, 10) : text;
}

export function formatBooleanFlag(value, trueLabel = "Sí", falseLabel = "No") {
  if (value === undefined || value === null) return "—";
  return value ? trueLabel : falseLabel;
}

export function formatEstadoActivo(entity) {
  if (!entity || typeof entity !== "object") return "—";
  if (entity.deletedAt || entity.eliminadoEn) return "Eliminado (lógico)";
  if (typeof entity.activo === "boolean") {
    return entity.activo ? "Activo" : "Inactivo";
  }
  if (typeof entity.habilitado === "boolean") {
    return entity.habilitado ? "Habilitado" : "Deshabilitado";
  }
  return entity.estado ?? "Registrado";
}

export function extractErrorMessage(error) {
  if (!error) return "";
  if (typeof error === "string") return error;

  const details = Array.isArray(error?.details)
    ? error.details
    : Array.isArray(error?.payload?.details)
      ? error.payload.details
      : [];

  if (details.length > 0) {
    const detailMessages = details
      .map((d) => (typeof d === "string" ? d : d?.message || d?.field))
      .filter(Boolean);
    if (detailMessages.length > 0) {
      return detailMessages.join(" · ");
    }
  }

  return error?.message || "No se pudo completar la operación.";
}

export function parsePlainJsonObject(rawText) {
  const trimmed = String(rawText ?? "").trim();
  if (!trimmed) return { ok: true, value: undefined };
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ok: false,
        error: "El contenido JSON debe ser un objeto clave-valor.",
      };
    }
    return { ok: true, value: parsed };
  } catch {
    return {
      ok: false,
      error: "El formato JSON ingresado no es válido.",
    };
  }
}

