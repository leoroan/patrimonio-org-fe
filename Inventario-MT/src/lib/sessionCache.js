// Caché en sessionStorage por recurso y parámetros de consulta, con TTL y evicción segura.

const CACHE_PREFIX = "patrimonio_cache:";
const DEFAULT_TTL_MS = 5 * 60 * 1000;
const MAX_ENTRIES = 120;

function getStorage() {
  try {
    if (typeof window !== "undefined" && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // Entornos sin acceso a sessionStorage (modo privado restringido, SSR).
  }
  return null;
}

function stableStringify(value) {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  if (typeof value === "object") {
    const keys = Object.keys(value).sort();
    const pairs = [];
    for (const key of keys) {
      const entry = value[key];
      if (entry === undefined || entry === null || entry === "") continue;
      pairs.push(`${JSON.stringify(key)}:${stableStringify(entry)}`);
    }
    return `{${pairs.join(",")}}`;
  }
  return JSON.stringify(value);
}

function normalizeParams(params) {
  if (!params) return {};
  if (params instanceof URLSearchParams) {
    const obj = {};
    for (const [key, value] of params.entries()) {
      if (value === undefined || value === null || value === "") continue;
      if (Object.prototype.hasOwnProperty.call(obj, key)) {
        obj[key] = Array.isArray(obj[key]) ? [...obj[key], value] : [obj[key], value];
      } else {
        obj[key] = value;
      }
    }
    return obj;
  }
  return params;
}

function listCacheEntries(storage) {
  const entries = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (!key || !key.startsWith(CACHE_PREFIX)) continue;
    try {
      const raw = storage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : null;
      entries.push({
        key,
        savedAt: typeof parsed?.savedAt === "number" ? parsed.savedAt : 0,
        expiresAt: typeof parsed?.expiresAt === "number" ? parsed.expiresAt : 0,
        resource: parsed?.resource ?? null,
      });
    } catch {
      entries.push({ key, savedAt: 0, expiresAt: 0, resource: null });
    }
  }
  return entries;
}

function evictOldest(storage, count) {
  if (count <= 0) return;
  const entries = listCacheEntries(storage);
  entries.sort((a, b) => a.savedAt - b.savedAt);
  const toRemove = entries.slice(0, count);
  for (const entry of toRemove) {
    try {
      storage.removeItem(entry.key);
    } catch {
      // Ignorar errores puntuales de eliminación.
    }
  }
}

/**
 * Construye una clave determinística a partir del recurso y los parámetros ordenados.
 * @param {string} resource
 * @param {Record<string, unknown>|URLSearchParams} [params]
 * @returns {string}
 */
export function buildCacheKey(resource, params = {}) {
  const cleanResource = String(resource ?? "").replace(/^\/+|\/+$/g, "");
  const serialized = stableStringify(normalizeParams(params));
  return `${CACHE_PREFIX}${cleanResource}:${serialized}`;
}

/**
 * Obtiene un valor cacheado si existe y no expiró; en caso contrario devuelve null.
 * @param {string} key
 * @returns {unknown | null}
 */
export function getCached(key) {
  const storage = getStorage();
  if (!storage || !key) return null;

  try {
    const raw = storage.getItem(key);
    if (!raw) return null;

    const entry = JSON.parse(raw);
    if (!entry || typeof entry !== "object") {
      storage.removeItem(key);
      return null;
    }

    if (typeof entry.expiresAt === "number" && Date.now() > entry.expiresAt) {
      storage.removeItem(key);
      return null;
    }

    return entry.value ?? null;
  } catch {
    try {
      storage.removeItem(key);
    } catch {
      // Ignorar fallo secundario.
    }
    return null;
  }
}

/**
 * Guarda un valor en sessionStorage con TTL, metadatos de recurso y protección de cuota.
 * @param {string} key
 * @param {unknown} value
 * @param {{ ttlMs?: number, resource?: string | null }} [options]
 */
export function setCached(key, value, { ttlMs = DEFAULT_TTL_MS, resource = null } = {}) {
  const storage = getStorage();
  if (!storage || !key) return;

  const now = Date.now();
  const payload = JSON.stringify({
    value,
    expiresAt: now + ttlMs,
    resource: resource ? String(resource).replace(/^\/+|\/+$/g, "") : null,
    savedAt: now,
  });

  try {
    const entries = listCacheEntries(storage);
    const exists = entries.some((entry) => entry.key === key);
    if (!exists && entries.length >= MAX_ENTRIES) {
      evictOldest(storage, entries.length - MAX_ENTRIES + 1);
    }

    storage.setItem(key, payload);
  } catch (err) {
    if (err?.name === "QuotaExceededError" || err?.code === 22) {
      try {
        const entries = listCacheEntries(storage);
        const half = Math.max(1, Math.ceil(entries.length / 2));
        evictOldest(storage, half);
        storage.setItem(key, payload);
      } catch {
        // Falla en silencio si el almacenamiento sigue sin cuota disponible.
      }
    }
  }
}

/**
 * Invalida todas las entradas asociadas a uno o varios recursos.
 * @param {string | string[] | null | undefined} resource
 */
export function invalidateResource(resource) {
  const storage = getStorage();
  if (!storage || !resource) return;

  const targets = (Array.isArray(resource) ? resource : [resource])
    .filter(Boolean)
    .map((item) => String(item).replace(/^\/+|\/+$/g, ""));

  if (targets.length === 0) return;

  const entries = listCacheEntries(storage);
  for (const entry of entries) {
    const matchesMeta = entry.resource && targets.includes(entry.resource);
    const matchesPrefix = targets.some((target) =>
      entry.key.startsWith(`${CACHE_PREFIX}${target}:`),
    );

    if (matchesMeta || matchesPrefix) {
      try {
        storage.removeItem(entry.key);
      } catch {
        // Ignorar errores de almacenamiento.
      }
    }
  }
}

/**
 * Limpia todas las claves de caché gestionadas por el prefijo patrimonio_cache:.
 */
export function clearAllCache() {
  const storage = getStorage();
  if (!storage) return;

  const keys = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key && key.startsWith(CACHE_PREFIX)) {
      keys.push(key);
    }
  }

  for (const key of keys) {
    try {
      storage.removeItem(key);
    } catch {
      // Ignorar errores de almacenamiento.
    }
  }
}
