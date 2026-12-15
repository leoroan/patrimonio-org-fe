// Centraliza las variables Vite para evitar que cada módulo interprete su configuración por separado.
const backendValue = import.meta.env.VITE_BACKEND_URL?.trim();
const apiValue = import.meta.env.VITE_API_BASE_URL?.trim();
const appNameValue = import.meta.env.VITE_APP_NAME?.trim();
const rawAuditRetentionDays = import.meta.env.VITE_AUDIT_RETENTION_DAYS?.trim();

// Avisa si falta el destino del proxy y mantiene un valor local útil para empezar a desarrollar.
if (!backendValue) {
  console.warn("Falta VITE_BACKEND_URL.");
}
if (!apiValue) {
  console.warn("Falta VITE_API_BASE_URL; el cliente HTTP usará /api.");
}
if (!appNameValue) {
  console.warn("Falta VITE_APP_NAME; la aplicación usará Inventario MT.");
}

// Comprueba las URLs absolutas, pero admite el prefijo relativo habitual /api.
function isValidApiBase(value) {
  if (!value) return true;
  if (value.startsWith("/")) return true;

  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function parsePositiveInteger(value, fallback) {
  if (!value) return fallback;
  if (!/^\d+$/.test(value)) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

const apiBaseUrl = isValidApiBase(apiValue) ? apiValue || "/api" : "/api";
if (apiValue && !isValidApiBase(apiValue)) {
  console.warn("VITE_API_BASE_URL no es válida; se usará /api.");
}

const auditRetentionDays = parsePositiveInteger(rawAuditRetentionDays, 60);
if (rawAuditRetentionDays && parsePositiveInteger(rawAuditRetentionDays, null) === null) {
  console.warn("VITE_AUDIT_RETENTION_DAYS no es válida; se usará 60.");
}

// Único objeto público de configuración del cliente.
export const env = Object.freeze({
  backendUrl: backendValue,
  apiBaseUrl: apiBaseUrl.replace(/\/+$/, ""),
  appName: appNameValue || "app-name",
  auditRetentionDays,
});
