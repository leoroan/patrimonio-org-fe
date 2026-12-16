// Catálogo declarativo de perfiles sugeridos, módulos de Modo Fácil y utilidades puras de resolución RBAC.
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";

export const UI_MODES = Object.freeze({
  EASY: "easy",
  LEGACY: "legacy",
});

export const PROFILE_IDS = Object.freeze({
  OPERATIVO: "operativo",
  MANTENIMIENTO: "mantenimiento",
  ESTRUCTURA: "estructura",
  PATRIMONIO_CONSULTA: "consulta",
});

export const PROFILES = Object.freeze({
  [PROFILE_IDS.OPERATIVO]: Object.freeze({
    id: PROFILE_IDS.OPERATIVO,
    label: "Gestión operativa y entregas",
    shortLabel: "Operativo",
    description:
      "Prioriza la búsqueda inmediata, entregas y devoluciones con comprobante PDF y consulta por edificio.",
    icon: "bi-arrow-left-right",
    defaultModuleIds: Object.freeze([
      "buscar",
      "explorar",
      "movimientos",
      "altas-bajas",
      "insumos",
      "mantenimiento",
      "historial",
      "reportes",
    ]),
  }),
  [PROFILE_IDS.MANTENIMIENTO]: Object.freeze({
    id: PROFILE_IDS.MANTENIMIENTO,
    label: "Soporte y mantenimiento",
    shortLabel: "Mantenimiento",
    description:
      "Enfocado en órdenes de reparación abiertas, localización técnica por serie o MT e historial de equipos.",
    icon: "bi-tools",
    defaultModuleIds: Object.freeze([
      "buscar",
      "mantenimiento",
      "explorar",
      "historial",
      "movimientos",
      "reportes",
    ]),
  }),
  [PROFILE_IDS.ESTRUCTURA]: Object.freeze({
    id: PROFILE_IDS.ESTRUCTURA,
    label: "Gestión de sedes, oficinas y personal",
    shortLabel: "Sedes y oficinas",
    description:
      "Organiza el recorrido por edificio, piso y oficina para verificar responsables vigentes y bienes ubicados.",
    icon: "bi-building",
    defaultModuleIds: Object.freeze([
      "buscar",
      "explorar",
      "movimientos",
      "historial",
      "reportes",
    ]),
  }),
  [PROFILE_IDS.PATRIMONIO_CONSULTA]: Object.freeze({
    id: PROFILE_IDS.PATRIMONIO_CONSULTA,
    label: "Consulta y control patrimonial",
    shortLabel: "Consulta patrimonial",
    description:
      "Vista simplificada de consulta para ubicar activos, verificar custodia vigente y descargar actas o remitos.",
    icon: "bi-shield-check",
    defaultModuleIds: Object.freeze([
      "buscar",
      "explorar",
      "historial",
      "movimientos",
      "insumos",
      "mantenimiento",
      "reportes",
    ]),
  }),
});

export const PROFILE_LIST = Object.freeze([
  PROFILES[PROFILE_IDS.OPERATIVO],
  PROFILES[PROFILE_IDS.MANTENIMIENTO],
  PROFILES[PROFILE_IDS.ESTRUCTURA],
  PROFILES[PROFILE_IDS.PATRIMONIO_CONSULTA],
]);

export const EASY_MODULES = Object.freeze([
  Object.freeze({
    id: "buscar",
    to: "/facil",
    end: true,
    label: "Inicio y búsqueda rápida",
    shortLabel: "Inicio / Buscar",
    description:
      "Buscá por N.º MT, patrimonio o serie, ubicá bienes y operá en un clic.",
    icon: "bi-search",
    permiso: null,
    alwaysVisible: true,
    phase: 1,
  }),
  Object.freeze({
    id: "explorar",
    to: "/facil/explorar",
    end: false,
    label: "Edificios y oficinas",
    shortLabel: "Edificios y oficinas",
    description:
      "Navegá en cascada por sede, piso y oficina para ver bienes y responsables.",
    icon: "bi-building",
    permiso: Object.freeze([
      permiso(ACCIONES.VER, RECURSOS.EDIFICIO),
      permiso(ACCIONES.VER, RECURSOS.UBICACION),
      permiso(ACCIONES.VER, RECURSOS.OFICINA),
    ]),
    alwaysVisible: false,
    phase: 1,
  }),
  Object.freeze({
    id: "movimientos",
    to: "/facil/movimientos",
    end: false,
    label: "Asignaciones y comprobantes",
    shortLabel: "Bienes y remitos",
    description:
      "Entregá o retirá equipos, consultá disponibles y descargá remitos PDF.",
    icon: "bi-arrow-left-right",
    permiso: Object.freeze([
      permiso(ACCIONES.VER, RECURSOS.ASIGNACION),
      permiso(ACCIONES.VER, RECURSOS.REMITO),
      permiso(ACCIONES.VER, RECURSOS.BIEN),
    ]),
    alwaysVisible: false,
    phase: 2,
    fallbackLegacyTo: "/trazabilidad/remitos",
    fallbackPermiso: permiso(ACCIONES.VER, RECURSOS.REMITO),
  }),
  Object.freeze({
    id: "altas-bajas",
    to: "/facil/altas-bajas",
    end: false,
    label: "Altas, lotes y bajas",
    shortLabel: "Altas y bajas de bienes",
    description:
      "Cargá bienes individuales o por lote y registrá modificaciones o bajas.",
    icon: "bi-plus-square",
    permiso: Object.freeze([
      permiso(ACCIONES.CREAR, RECURSOS.BIEN),
      permiso(ACCIONES.EDITAR, RECURSOS.BIEN),
    ]),
    alwaysVisible: false,
    phase: 3,
    fallbackLegacyTo: "/inventario/bienes",
    fallbackPermiso: permiso(ACCIONES.VER, RECURSOS.BIEN),
  }),
  Object.freeze({
    id: "mantenimiento",
    to: "/facil/mantenimiento",
    end: false,
    label: "Mantenimiento de equipos",
    shortLabel: "Mantenimiento",
    description:
      "Seguimiento directo de equipos en reparación, ingresos y finalizaciones.",
    icon: "bi-tools",
    permiso: permiso(ACCIONES.VER, RECURSOS.REPARACION_BIEN),
    alwaysVisible: false,
    phase: 3,
    fallbackLegacyTo: "/inventario/operaciones",
    fallbackPermiso: Object.freeze([
      permiso(ACCIONES.VER, RECURSOS.ASIGNACION),
      permiso(ACCIONES.VER, RECURSOS.AUTORIZACION_USO),
      permiso(ACCIONES.VER, RECURSOS.REPARACION_BIEN),
      permiso(ACCIONES.VER, RECURSOS.COMPONENTE_BIEN),
    ]),
  }),
  Object.freeze({
    id: "historial",
    to: "/facil/historial",
    end: false,
    label: "Historia",
    shortLabel: "Historia",
    description:
      "Línea de tiempo completa de un bien, empleado, oficina o dirección.",
    icon: "bi-clock-history",
    permiso: Object.freeze([
      permiso(ACCIONES.VER, RECURSOS.MOVIMIENTO_BIEN),
      permiso(ACCIONES.VER, RECURSOS.ASIGNACION),
      permiso(ACCIONES.VER, RECURSOS.AUDITORIA),
    ]),
    alwaysVisible: false,
    phase: 2,
    fallbackLegacyTo: "/trazabilidad/movimientos",
    fallbackPermiso: permiso(ACCIONES.VER, RECURSOS.MOVIMIENTO_BIEN),
  }),
  Object.freeze({
    id: "insumos",
    to: "/facil/insumos",
    end: false,
    label: "Insumos y stock",
    shortLabel: "Insumos y stock",
    description:
      "Consultá existencias, cargá remitos guiados de ingreso o entrega y gestioná el catálogo de consumibles.",
    icon: "bi-box-seam",
    permiso: Object.freeze([
      permiso(ACCIONES.VER, RECURSOS.INSUMO),
      permiso(ACCIONES.VER, RECURSOS.STOCK_INSUMO),
      permiso(ACCIONES.VER, RECURSOS.REMITO_INSUMO),
      permiso(ACCIONES.VER, RECURSOS.MOVIMIENTO_INSUMO),
    ]),
    alwaysVisible: false,
    phase: 3,
    fallbackLegacyTo: "/insumos/stock",
    fallbackPermiso: permiso(ACCIONES.VER, RECURSOS.STOCK_INSUMO),
  }),
  Object.freeze({
    id: "reportes",
    to: "/facil/reportes",
    end: false,
    label: "Reportes",
    shortLabel: "Reportes",
    description:
      "Generá y descargá reportes PDF del estado actual de bienes patrimoniales y stock de insumos.",
    icon: "bi-file-earmark-bar-graph",
    permiso: Object.freeze([
      permiso(ACCIONES.VER, RECURSOS.BIEN),
      permiso(ACCIONES.VER, RECURSOS.STOCK_INSUMO),
      permiso(ACCIONES.VER, RECURSOS.INSUMO),
    ]),
    alwaysVisible: false,
    phase: 3,
  }),
]);

export function inferEffectiveProfile(can) {
  if (typeof can !== "function") {
    return PROFILES[PROFILE_IDS.PATRIMONIO_CONSULTA];
  }

  const canOperatePatrimonio = can([
    permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION),
    permiso(ACCIONES.CREAR, RECURSOS.BIEN),
    permiso(ACCIONES.CREAR, RECURSOS.REMITO),
    permiso(ACCIONES.CREAR, RECURSOS.REMITO_INSUMO),
    permiso(ACCIONES.CREAR, RECURSOS.INSUMO),
  ]);
  if (canOperatePatrimonio) {
    return PROFILES[PROFILE_IDS.OPERATIVO];
  }

  const canMantenimiento = can([
    permiso(ACCIONES.CREAR, RECURSOS.REPARACION_BIEN),
    permiso(ACCIONES.EDITAR, RECURSOS.REPARACION_BIEN),
  ]);
  if (canMantenimiento) {
    return PROFILES[PROFILE_IDS.MANTENIMIENTO];
  }

  const canEstructura = can([
    permiso(ACCIONES.EDITAR, RECURSOS.EDIFICIO),
    permiso(ACCIONES.EDITAR, RECURSOS.UBICACION),
    permiso(ACCIONES.EDITAR, RECURSOS.OFICINA),
    permiso(ACCIONES.EDITAR, RECURSOS.EMPLEADO),
    permiso(ACCIONES.CREAR, RECURSOS.RESPONSABILIDAD_OFICINA),
  ]);
  if (canEstructura) {
    return PROFILES[PROFILE_IDS.ESTRUCTURA];
  }

  return PROFILES[PROFILE_IDS.PATRIMONIO_CONSULTA];
}

export function getPermittedModules(can) {
  if (typeof can !== "function") {
    return EASY_MODULES.filter((mod) => mod.alwaysVisible || !mod.permiso);
  }
  return EASY_MODULES.filter(
    (mod) => mod.alwaysVisible || !mod.permiso || can(mod.permiso),
  );
}

export function resolveEffectiveProfile(can, profileOverride) {
  if (profileOverride && PROFILES[profileOverride]) {
    return PROFILES[profileOverride];
  }
  return inferEffectiveProfile(can);
}

export function sortModulesByOrder(
  modules,
  customOrder = [],
  profileOrder = [],
) {
  const byId = new Map(modules.map((mod) => [mod.id, mod]));
  const result = [];
  const seen = new Set();

  // El buscador de inicio permanece fijo en la primera posición.
  if (byId.has("buscar")) {
    result.push(byId.get("buscar"));
    seen.add("buscar");
  }

  for (const id of customOrder) {
    if (byId.has(id) && !seen.has(id)) {
      result.push(byId.get(id));
      seen.add(id);
    }
  }

  for (const id of profileOrder) {
    if (byId.has(id) && !seen.has(id)) {
      result.push(byId.get(id));
      seen.add(id);
    }
  }

  for (const mod of modules) {
    if (!seen.has(mod.id)) {
      result.push(mod);
      seen.add(mod.id);
    }
  }

  return result;
}

export function resolveOrderedPermittedModules({
  can,
  moduleOrder = [],
  profileOverride = null,
}) {
  const permitted = getPermittedModules(can);
  const effectiveProfile = resolveEffectiveProfile(can, profileOverride);
  return sortModulesByOrder(
    permitted,
    Array.isArray(moduleOrder) ? moduleOrder : [],
    effectiveProfile.defaultModuleIds,
  );
}

export function resolveVisibleModules({
  can,
  hiddenModuleIds = [],
  moduleOrder = [],
  profileOverride = null,
}) {
  const ordered = resolveOrderedPermittedModules({
    can,
    moduleOrder,
    profileOverride,
  });
  const hiddenSet = new Set(
    Array.isArray(hiddenModuleIds) ? hiddenModuleIds : [],
  );
  return ordered.filter((mod) => mod.alwaysVisible || !hiddenSet.has(mod.id));
}

// Desenvuelve respuestas HTTP con o sin sobre { payload, data, items, rows, pagination }.
export function unwrapPayload(raw) {
  let current = raw;
  for (
    let depth = 0;
    depth < 3 &&
    current &&
    typeof current === "object" &&
    !Array.isArray(current);
    depth += 1
  ) {
    if (Object.prototype.hasOwnProperty.call(current, "payload")) {
      current = current.payload;
    } else if (
      Object.prototype.hasOwnProperty.call(current, "data") &&
      !Array.isArray(current.data) &&
      (Object.prototype.hasOwnProperty.call(current, "status") ||
        Object.prototype.hasOwnProperty.call(current, "success"))
    ) {
      current = current.data;
    } else {
      break;
    }
  }
  return current;
}

export function normalizeCollection(response) {
  const payload = unwrapPayload(response);

  if (Array.isArray(payload)) {
    return { items: payload, pagination: null };
  }
  if (Array.isArray(payload?.data)) {
    return { items: payload.data, pagination: payload.pagination ?? null };
  }
  if (Array.isArray(payload?.items)) {
    return { items: payload.items, pagination: payload.pagination ?? null };
  }
  if (Array.isArray(payload?.rows)) {
    return { items: payload.rows, pagination: payload.pagination ?? null };
  }
  return { items: [], pagination: null };
}
