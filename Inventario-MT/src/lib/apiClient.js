// Cliente HTTP compartido: incluye cookies, normaliza respuestas y convierte errores HTTP a ApiError.
import { env } from "@/lib/env";

const TECHNICAL_ERROR_PREFIXES =
  /^(?:SequelizeValidationError|SequelizeUniqueConstraintError|SequelizeForeignKeyConstraintError|SequelizeDatabaseError|notNull Violation|Validation error)\s*:\s*/i;

function sanitizeDetailText(raw) {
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
    .join(" ");
}

function extractDetailsArray(data) {
  if (!isObject(data)) return [];
  if (Array.isArray(data.details) && data.details.length > 0) {
    return data.details;
  }
  if (isObject(data.error) && Array.isArray(data.error.details) && data.error.details.length > 0) {
    return data.error.details;
  }
  for (const key of ["payload", "data", "result", "response"]) {
    if (isObject(data[key])) {
      const nested = extractDetailsArray(data[key]);
      if (nested.length > 0) return nested;
    }
  }
  return [];
}

function formatDetailsMessage(details) {
  if (!Array.isArray(details) || details.length === 0) return "";
  const seen = new Set();
  const parts = [];
  for (const item of details) {
    const raw =
      typeof item === "string"
        ? item
        : item?.message || item?.msg || item?.error || item?.field || "";
    const cleaned = sanitizeDetailText(raw).replace(/\.+$/, "").trim();
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      parts.push(cleaned);
    }
  }
  if (parts.length === 0) return "";
  const joined = parts.join(". ");
  return /[.!?]$/.test(joined) ? joined : `${joined}.`;
}

// Conserva el status y el cuerpo recibido para que las capas superiores puedan decidir cómo responder.
export class ApiError extends Error {
  constructor(status, message, data) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
    this.payload = data;
    const details = extractDetailsArray(data);
    if (details.length > 0) {
      this.details = details;
    }
  }
}

// Reconoce objetos planos para no alterar valores primitivos, arreglos ni respuestas no convencionales.
function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// Retira envoltorios comunes de res.sendSuccess sin asumir una única forma del backend.
function unwrapSuccess(data) {
  let value = data;
  const carriers = ["payload", "data", "result", "response"];
  const markers = [
    "status",
    "success",
    "message",
    "error",
    "errors",
    "meta",
    "code",
    "requester",
    "timestamp",
  ];

  for (let depth = 0; depth < 5 && isObject(value); depth += 1) {
    const carrier = carriers.find((key) =>
      Object.prototype.hasOwnProperty.call(value, key),
    );
    if (!carrier) break;

    const remainingKeys = Object.keys(value).filter(
      (key) => key !== carrier && !markers.includes(key),
    );
    if (remainingKeys.length > 0) break;
    value = value[carrier];
  }

  return value;
}

// Busca mensajes frecuentes de error sin exigir el formato de un middleware concreto.
function findErrorMessage(data) {
  if (typeof data === "string" && data.trim()) return data;
  if (!isObject(data)) return "";
  const detailsMessage = formatDetailsMessage(extractDetailsArray(data));
  if (detailsMessage) return detailsMessage;
  if (typeof data.message === "string" && data.message.trim())
    return data.message;
  if (typeof data.error === "string" && data.error.trim()) return data.error;
  if (isObject(data.error)) {
    const nestedMessage = findErrorMessage(data.error);
    if (nestedMessage) return nestedMessage;
  }
  for (const key of ["payload", "data", "result", "response"]) {
    if (isObject(data[key])) {
      const nestedMessage = findErrorMessage(data[key]);
      if (nestedMessage) return nestedMessage;
    }
  }
  if (Array.isArray(data.errors) && data.errors.length > 0) {
    const firstError = data.errors[0];
    if (typeof firstError === "string") return firstError;
    const nestedMessage = findErrorMessage(firstError);
    if (nestedMessage) return nestedMessage;
  }
  return "";
}

// Une una ruta de servicio con la base configurable y conserva prefijos relativos como /api.
function buildUrl(path) {
  const base = env.apiBaseUrl.replace(/\/+$/, "");
  const suffix = String(path).replace(/^\/+/, "");
  return `${base}/${suffix}`;
}

/**
 * Ejecuta una llamada fetch con cookies httpOnly y acepta un AbortSignal opcional.
 * @param {string} path Ruta relativa al prefijo de API configurado.
 * @param {{method?: string, body?: unknown, headers?: HeadersInit, signal?: AbortSignal}} options
 * @returns {Promise<unknown>} El cuerpo útil, ya desenvuelto cuando tiene formato de envoltorio.
 */
export async function request(
  path,
  { method = "GET", body, headers = {}, signal } = {},
) {
  const requestHeaders = new Headers(headers);
  const hasBody = body !== undefined;
  if (hasBody && !requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
  }

  let response;
  try {
    response = await fetch(buildUrl(path), {
      method,
      headers: requestHeaders,
      credentials: "include",
      signal,
      ...(hasBody ? { body: JSON.stringify(body) } : {}),
    });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new ApiError(
      0,
      "No se pudo conectar con el servidor. Revisá tu conexión e intentá nuevamente.",
      null,
    );
  }

  let rawData = null;
  if (response.status !== 204 && response.status !== 205) {
    try {
      rawData = await response.json();
    } catch {
      // Respuestas vacías o no JSON son válidas; el status HTTP sigue siendo la fuente del resultado.
      rawData = null;
    }
  }

  if (!response.ok) {
    if (response.status === 429) {
      throw new ApiError(
        429,
        "Demasiados intentos en poco tiempo. Por seguridad, esperá unos minutos y volvé a intentarlo.",
        rawData,
      );
    }
    const message =
      findErrorMessage(rawData) ||
      response.statusText ||
      "La solicitud no pudo completarse.";
    throw new ApiError(response.status, message, rawData);
  }

  return unwrapSuccess(rawData);
}

// Métodos convenientes que mantienen un único camino de autenticación y parseo.
export const api = Object.freeze({
  get: (path, options) => request(path, { ...options, method: "GET" }),
  post: (path, body, options) =>
    request(path, { ...options, method: "POST", body }),
  put: (path, body, options) =>
    request(path, { ...options, method: "PUT", body }),
  patch: (path, body, options) =>
    request(path, { ...options, method: "PATCH", body }),
  delete: (path, options) => request(path, { ...options, method: "DELETE" }),
});
