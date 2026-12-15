// Utilidades puras de presentación y normalización para formularios y tablas base.

export function getEntityId(entity) {
  return entity?.id ?? entity?._id ?? "";
}

export function formatBienOption(bien) {
  const id = getEntityId(bien);
  const mt = bien?.mtEquipo ?? bien?.mt_equipo ?? "";
  const patrimonio = bien?.numeroPatrimonio ?? bien?.numero_patrimonio ?? "";
  const desc = bien?.descripcion || bien?.nombre || "";
  const serie = bien?.numeroSerie ?? bien?.numero_serie ?? "";

  const mtStr = String(mt).trim();
  const patStr = String(patrimonio).trim();
  const serieStr = String(serie).trim();

  const mtLabel = mtStr ? (/^mt/i.test(mtStr) ? mtStr : `MT: ${mtStr}`) : "";
  const patLabel = patStr ? `Pat. ${patStr}` : "";
  const idPart = [mtLabel, patLabel].filter(Boolean).join(" · ");
  const label = [idPart, desc].filter(Boolean).join(" — ") || `Bien #${id}`;

  const sublabel = [
    mtStr ? `MT: ${mtStr}` : "",
    patStr ? `Patrimonio: ${patStr}` : "",
    serieStr ? `Serie: ${serieStr}` : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return {
    value: String(id),
    label,
    sublabel,
  };
}

export function formatDateValue(value) {
  if (!value) return "—";
  const text = String(value);
  const m = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : text;
}

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function formatDateTimeValue(value) {
  if (!value) return "—";
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) {
    return formatDateValue(text);
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return formatDateValue(text);
  return DATE_TIME_FORMATTER.format(date);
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

const TECHNICAL_ERROR_PREFIXES =
  /^(?:SequelizeValidationError|SequelizeUniqueConstraintError|SequelizeForeignKeyConstraintError|SequelizeDatabaseError|notNull Violation|Validation error)\s*:\s*/i;

function sanitizeErrorMessage(raw) {
  if (!raw) return "";
  return String(raw)
    .split(/\r?\n/)
    .map((line) => {
      let cleaned = line.trim();
      while (TECHNICAL_ERROR_PREFIXES.test(cleaned)) {
        cleaned = cleaned.replace(TECHNICAL_ERROR_PREFIXES, "").trim();
      }
      return cleaned;
    })
    .filter(Boolean)
    .join(" · ");
}

export function extractErrorMessage(error) {
  if (!error) return "";
  if (typeof error === "string") return sanitizeErrorMessage(error);

  const details = Array.isArray(error?.details)
    ? error.details
    : Array.isArray(error?.data?.details)
      ? error.data.details
      : Array.isArray(error?.payload?.details)
        ? error.payload.details
        : Array.isArray(error?.response?.data?.details)
          ? error.response.data.details
          : [];

  if (details.length > 0) {
    const seen = new Set();
    const detailMessages = [];
    for (const d of details) {
      const raw =
        typeof d === "string"
          ? d
          : d?.message || d?.msg || d?.error || d?.field || "";
      const cleaned = sanitizeErrorMessage(raw).replace(/\.+$/, "").trim();
      if (cleaned && !seen.has(cleaned)) {
        seen.add(cleaned);
        detailMessages.push(cleaned);
      }
    }
    if (detailMessages.length > 0) {
      const joined = detailMessages.join(". ");
      return /[.!?]$/.test(joined) ? joined : `${joined}.`;
    }
  }

  return (
    sanitizeErrorMessage(error?.message) || "No se pudo completar la operación."
  );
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

