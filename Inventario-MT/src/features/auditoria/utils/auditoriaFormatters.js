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

const ACTION_LABELS = Object.freeze({
  CREATE: "Alta (CREATE)",
  UPDATE: "Modificación (UPDATE)",
  DELETE: "Baja (DELETE)",
  RESTORE: "Restauración (RESTORE)",
  LOGIN: "Inicio de sesión (LOGIN)",
  LOGOUT: "Cierre de sesión (LOGOUT)",
});

export function formatAuditDateTime(value) {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return DATE_TIME_FORMATTER.format(date);
}

export function formatAuditDate(value) {
  if (!value) return "—";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return DATE_ONLY_FORMATTER.format(date);
}

export function formatAuditAction(accion) {
  if (!accion) return "—";
  const key = String(accion).trim().toUpperCase();
  return ACTION_LABELS[key] || String(accion).trim();
}

export function formatAuditEntity(row) {
  if (!row || typeof row !== "object") return "—";
  const tipo = row.entidadTipo || row.entidad || "—";
  return row.entidadId != null && row.entidadId !== ""
    ? `${tipo} #${row.entidadId}`
    : String(tipo);
}

export function formatAuditUser(row, usuarioMap) {
  if (!row || typeof row !== "object") return "Sistema";
  if (row.usuario?.username) return row.usuario.username;
  if (row.usuario?.email) return row.usuario.email;
  if (row.usuarioId == null || row.usuarioId === "") return "Sistema";

  const key = String(row.usuarioId);
  const found =
    usuarioMap instanceof Map
      ? usuarioMap.get(key)
      : usuarioMap && typeof usuarioMap === "object"
        ? usuarioMap[key]
        : null;

  return found?.username || found?.email || `Usuario #${row.usuarioId}`;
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
  const spaced = String(key)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : key;
}

export function formatDiffValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") {
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
      return formatAuditDateTime(value);
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.length === 0 ? "[]" : `${value.length} elemento(s)`;
  }
  if (typeof value === "object") {
    return (
      value.nombre ||
      value.descripcion ||
      value.username ||
      `Objeto (#${value.id ?? "—"})`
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
    const keys = Object.keys(nextObj);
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
    const keys = Object.keys(prevObj);
    const count = keys.length;
    const base = `Baja (${count} ${count === 1 ? "campo" : "campos"})`;
    if (count === 0) return base;
    const preview = keys
      .slice(0, 3)
      .map((k) => `${formatFieldLabel(k)}: ${truncateText(formatDiffValue(prevObj[k]), 28)}`)
      .join(" · ");
    return count > 3 ? `${base} — ${preview} (+${count - 3})` : `${base} — ${preview}`;
  }

  const diffRows = buildAuditDiffRows(prevObj, nextObj);
  const changedRows = diffRows.filter((d) => d.changed);
  if (changedRows.length === 0) return "Sin cambios detectados";

  const base = `${changedRows.length} ${
    changedRows.length === 1 ? "campo modificado" : "campos modificados"
  }`;
  const preview = changedRows
    .slice(0, 3)
    .map(
      (d) =>
        `${d.label}: ${truncateText(d.prevDisplay, 22)} → ${truncateText(d.nextDisplay, 22)}`,
    )
    .join(" · ");

  return changedRows.length > 3
    ? `${base} — ${preview} (+${changedRows.length - 3})`
    : `${base} — ${preview}`;
}
