// Catálogo declarativo de focos de trabajo, módulos de Modo Fácil y utilidades puras de resolución RBAC.
import { PERMISOS, ROLES } from "@/domain/permissions";

export const UI_MODES = Object.freeze({
  EASY: "easy",
  LEGACY: "legacy",
});

export const WORKSPACE_IDS = Object.freeze({
  ALL: "all",
  PATRIMONIO: "patrimonio",
  INSUMOS: "insumos",
  ESTRUCTURA: "estructura",
  CONSULTA: "consulta",
});

export const EASY_WORKSPACES = Object.freeze({
  [WORKSPACE_IDS.ALL]: Object.freeze({
    id: WORKSPACE_IDS.ALL,
    label: "Todo",
    shortLabel: "Todo",
    pillLabel: "Todo",
    description:
      "Muestra todas las secciones habilitadas para tu cuenta, ordenadas según tus áreas de trabajo.",
    icon: "bi-grid",
    moduleIds: null,
    defaultModuleIds: Object.freeze([
      "buscar",
      "movimientos",
      "explorar",
      "altas-bajas",
      "insumos",
      "mantenimiento",
      "historial",
      "reportes",
    ]),
  }),
  [WORKSPACE_IDS.PATRIMONIO]: Object.freeze({
    id: WORKSPACE_IDS.PATRIMONIO,
    label: "Patrimonio",
    shortLabel: "Patrimonio",
    pillLabel: "Patrimonio",
    description:
      "Enfocado en bienes patrimoniales, entregas, devoluciones, altas, bajas y mantenimiento.",
    icon: "bi-box-seam",
    subRoles: Object.freeze([ROLES.GESTOR_PATRIMONIO]),
    moduleIds: Object.freeze([
      "buscar",
      "movimientos",
      "altas-bajas",
      "mantenimiento",
      "explorar",
      "historial",
      "reportes",
    ]),
    defaultModuleIds: Object.freeze([
      "buscar",
      "movimientos",
      "altas-bajas",
      "mantenimiento",
      "explorar",
      "historial",
      "reportes",
    ]),
  }),
  [WORKSPACE_IDS.INSUMOS]: Object.freeze({
    id: WORKSPACE_IDS.INSUMOS,
    label: "Insumos",
    shortLabel: "Insumos",
    pillLabel: "Insumos",
    description:
      "Prioriza el catálogo de consumibles, control de stock, remitos de insumos y reportes.",
    icon: "bi-droplet-half",
    subRoles: Object.freeze([ROLES.GESTOR_INSUMOS]),
    moduleIds: Object.freeze(["buscar", "insumos", "historial", "reportes"]),
    defaultModuleIds: Object.freeze([
      "buscar",
      "insumos",
      "historial",
      "reportes",
    ]),
  }),
  [WORKSPACE_IDS.ESTRUCTURA]: Object.freeze({
    id: WORKSPACE_IDS.ESTRUCTURA,
    label: "Sedes y personal",
    shortLabel: "Sedes y personal",
    pillLabel: "Sedes",
    description:
      "Organiza el recorrido por edificio, piso y oficina para gestionar responsables y equipamiento.",
    icon: "bi-building",
    subRoles: Object.freeze([ROLES.GESTOR_ESTRUCTURA]),
    moduleIds: Object.freeze([
      "buscar",
      "explorar",
      "movimientos",
      "historial",
      "reportes",
    ]),
    defaultModuleIds: Object.freeze([
      "buscar",
      "explorar",
      "movimientos",
      "historial",
      "reportes",
    ]),
  }),
  [WORKSPACE_IDS.CONSULTA]: Object.freeze({
    id: WORKSPACE_IDS.CONSULTA,
    label: "Consulta y auditoría",
    shortLabel: "Consulta y auditoría",
    pillLabel: "Consulta",
    description:
      "Vista simplificada de consulta para ubicar bienes, revisar trazabilidad y descargar reportes.",
    icon: "bi-shield-check",
    subRoles: Object.freeze([ROLES.AUDITOR]),
    moduleIds: Object.freeze([
      "buscar",
      "historial",
      "reportes",
      "explorar",
      "movimientos",
    ]),
    defaultModuleIds: Object.freeze([
      "buscar",
      "historial",
      "reportes",
      "explorar",
      "movimientos",
    ]),
  }),
});

export const WORKSPACE_LIST = Object.freeze([
  EASY_WORKSPACES[WORKSPACE_IDS.ALL],
  EASY_WORKSPACES[WORKSPACE_IDS.PATRIMONIO],
  EASY_WORKSPACES[WORKSPACE_IDS.INSUMOS],
  EASY_WORKSPACES[WORKSPACE_IDS.ESTRUCTURA],
  EASY_WORKSPACES[WORKSPACE_IDS.CONSULTA],
]);

// Alias de compatibilidad para consumidores previos.
export const PROFILE_IDS = WORKSPACE_IDS;
export const PROFILES = EASY_WORKSPACES;
export const PROFILE_LIST = WORKSPACE_LIST;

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
      PERMISOS.EDIFICIO.VER,
      PERMISOS.UBICACION.VER,
      PERMISOS.OFICINA.VER,
      PERMISOS.DEPOSITO.VER,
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
      PERMISOS.ASIGNACION.VER,
      PERMISOS.REMITO.VER,
      PERMISOS.BIEN.VER,
    ]),
    alwaysVisible: false,
    phase: 2,
    fallbackLegacyTo: "/trazabilidad/remitos",
    fallbackPermiso: PERMISOS.REMITO.VER,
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
      PERMISOS.BIEN.CREAR,
      PERMISOS.BIEN.EDITAR,
      PERMISOS.BIEN.DAR_DE_BAJA,
      PERMISOS.BIEN.CAMBIAR_ESTADO,
    ]),
    alwaysVisible: false,
    phase: 3,
    fallbackLegacyTo: "/inventario/bienes",
    fallbackPermiso: PERMISOS.BIEN.VER,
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
    permiso: PERMISOS.REPARACION_BIEN.VER,
    alwaysVisible: false,
    phase: 3,
    fallbackLegacyTo: "/inventario/operaciones",
    fallbackPermiso: Object.freeze([
      PERMISOS.ASIGNACION.VER,
      PERMISOS.AUTORIZACION_USO.VER,
      PERMISOS.REPARACION_BIEN.VER,
      PERMISOS.COMPONENTE_BIEN.VER,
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
      PERMISOS.MOVIMIENTO_BIEN.VER,
      PERMISOS.MOVIMIENTO_INSUMO.VER,
      PERMISOS.ASIGNACION.VER,
      PERMISOS.AUDITORIA.VER,
    ]),
    alwaysVisible: false,
    phase: 2,
    fallbackLegacyTo: "/trazabilidad/movimientos",
    fallbackPermiso: PERMISOS.MOVIMIENTO_BIEN.VER,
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
      PERMISOS.INSUMO.VER,
      PERMISOS.STOCK_INSUMO.VER,
      PERMISOS.REMITO_INSUMO.VER,
      PERMISOS.MOVIMIENTO_INSUMO.VER,
    ]),
    alwaysVisible: false,
    phase: 3,
    fallbackLegacyTo: "/insumos/stock",
    fallbackPermiso: PERMISOS.STOCK_INSUMO.VER,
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
      PERMISOS.BIEN.VER,
      PERMISOS.STOCK_INSUMO.VER,
      PERMISOS.INSUMO.VER,
    ]),
    alwaysVisible: false,
    phase: 3,
  }),
]);

export const EASY_WRITE_PERMISSIONS = Object.freeze([
  PERMISOS.ASIGNACION.CREAR,
  PERMISOS.ASIGNACION.FINALIZAR,
  PERMISOS.BIEN.CREAR,
  PERMISOS.BIEN.EDITAR,
  PERMISOS.BIEN.DAR_DE_BAJA,
  PERMISOS.BIEN.CAMBIAR_ESTADO,
  PERMISOS.REPARACION_BIEN.CREAR,
  PERMISOS.REPARACION_BIEN.INICIAR,
  PERMISOS.REPARACION_BIEN.FINALIZAR,
  PERMISOS.REPARACION_BIEN.CANCELAR,
  PERMISOS.INSUMO.CREAR,
  PERMISOS.INSUMO.EDITAR,
  PERMISOS.STOCK_INSUMO.AJUSTAR,
  PERMISOS.REMITO_INSUMO.CREAR,
  PERMISOS.REMITO_INSUMO.CONFIRMAR,
  PERMISOS.REMITO.CREAR,
  PERMISOS.REMITO.CONFIRMAR,
  PERMISOS.EMPLEADO.CREAR,
  PERMISOS.EMPLEADO.EDITAR,
  PERMISOS.EDIFICIO.CREAR,
  PERMISOS.EDIFICIO.EDITAR,
  PERMISOS.UBICACION.CREAR,
  PERMISOS.UBICACION.EDITAR,
  PERMISOS.OFICINA.CREAR,
  PERMISOS.OFICINA.EDITAR,
  PERMISOS.RESPONSABILIDAD_OFICINA.CREAR,
]);

const DOMAIN_WORKSPACE_ORDER = Object.freeze([
  WORKSPACE_IDS.PATRIMONIO,
  WORKSPACE_IDS.INSUMOS,
  WORKSPACE_IDS.ESTRUCTURA,
  WORKSPACE_IDS.CONSULTA,
]);

const SUBROLE_TO_WORKSPACE = Object.freeze([
  { role: ROLES.GESTOR_PATRIMONIO, workspaceId: WORKSPACE_IDS.PATRIMONIO },
  { role: ROLES.GESTOR_INSUMOS, workspaceId: WORKSPACE_IDS.INSUMOS },
  { role: ROLES.GESTOR_ESTRUCTURA, workspaceId: WORKSPACE_IDS.ESTRUCTURA },
  { role: ROLES.AUDITOR, workspaceId: WORKSPACE_IDS.CONSULTA },
]);

const EASY_QUICK_ACTIONS = Object.freeze([
  Object.freeze({
    id: "movimientos",
    label: "Entregar o retirar equipo",
    description: "Registrá asignaciones, devoluciones y remitos PDF.",
    to: "/facil/movimientos",
    icon: "bi-arrow-left-right",
    permiso: Object.freeze([
      PERMISOS.ASIGNACION.CREAR,
      PERMISOS.ASIGNACION.FINALIZAR,
    ]),
    workspaces: Object.freeze([
      WORKSPACE_IDS.PATRIMONIO,
      WORKSPACE_IDS.ESTRUCTURA,
    ]),
  }),
  Object.freeze({
    id: "altas-bajas",
    label: "Alta o baja de bienes",
    description: "Cargá bienes individuales o por lote y gestioná bajas.",
    to: "/facil/altas-bajas",
    icon: "bi-plus-square",
    permiso: Object.freeze([
      PERMISOS.BIEN.CREAR,
      PERMISOS.BIEN.DAR_DE_BAJA,
    ]),
    workspaces: Object.freeze([WORKSPACE_IDS.PATRIMONIO]),
  }),
  Object.freeze({
    id: "insumos",
    label: "Gestionar insumos y stock",
    description: "Ajustá stock, emití remitos y cargá consumibles.",
    to: "/facil/insumos",
    icon: "bi-droplet-half",
    permiso: Object.freeze([
      PERMISOS.STOCK_INSUMO.AJUSTAR,
      PERMISOS.REMITO_INSUMO.CREAR,
      PERMISOS.INSUMO.CREAR,
    ]),
    workspaces: Object.freeze([WORKSPACE_IDS.INSUMOS]),
  }),
  Object.freeze({
    id: "mantenimiento",
    label: "Órdenes de reparación",
    description: "Creá, iniciá o finalizá reparaciones de equipos.",
    to: "/facil/mantenimiento",
    icon: "bi-tools",
    permiso: Object.freeze([
      PERMISOS.REPARACION_BIEN.CREAR,
      PERMISOS.REPARACION_BIEN.INICIAR,
      PERMISOS.REPARACION_BIEN.FINALIZAR,
    ]),
    workspaces: Object.freeze([WORKSPACE_IDS.PATRIMONIO]),
  }),
  Object.freeze({
    id: "explorar",
    label: "Explorar sedes y oficinas",
    description: "Recorré edificios, pisos, oficinas y responsables.",
    to: "/facil/explorar",
    icon: "bi-building",
    permiso: Object.freeze([PERMISOS.EDIFICIO.VER, PERMISOS.OFICINA.VER]),
    workspaces: Object.freeze([
      WORKSPACE_IDS.ESTRUCTURA,
      WORKSPACE_IDS.CONSULTA,
      WORKSPACE_IDS.PATRIMONIO,
    ]),
  }),
  Object.freeze({
    id: "historial",
    label: "Trazabilidad y auditoría",
    description: "Consultá movimientos históricos de bienes e insumos.",
    to: "/facil/historial",
    icon: "bi-clock-history",
    permiso: Object.freeze([
      PERMISOS.AUDITORIA.VER,
      PERMISOS.MOVIMIENTO_BIEN.VER,
      PERMISOS.MOVIMIENTO_INSUMO.VER,
    ]),
    workspaces: Object.freeze([
      WORKSPACE_IDS.CONSULTA,
      WORKSPACE_IDS.PATRIMONIO,
      WORKSPACE_IDS.INSUMOS,
      WORKSPACE_IDS.ESTRUCTURA,
    ]),
  }),
  Object.freeze({
    id: "reportes",
    label: "Reportes PDF",
    description: "Descargá informes del estado de bienes y stock.",
    to: "/facil/reportes",
    icon: "bi-file-earmark-bar-graph",
    permiso: Object.freeze([
      PERMISOS.BIEN.VER,
      PERMISOS.STOCK_INSUMO.VER,
      PERMISOS.INSUMO.VER,
    ]),
    workspaces: Object.freeze([
      WORKSPACE_IDS.CONSULTA,
      WORKSPACE_IDS.INSUMOS,
      WORKSPACE_IDS.PATRIMONIO,
      WORKSPACE_IDS.ESTRUCTURA,
    ]),
  }),
]);

function normalizeRolesSet(roles) {
  if (!Array.isArray(roles)) return new Set();
  return new Set(
    roles
      .map((r) => (typeof r === "string" ? r.trim().toUpperCase() : ""))
      .filter(Boolean),
  );
}

export function getPermittedModules(can) {
  if (typeof can !== "function") {
    return EASY_MODULES.filter((mod) => mod.alwaysVisible || !mod.permiso);
  }
  return EASY_MODULES.filter(
    (mod) => mod.alwaysVisible || !mod.permiso || can(mod.permiso),
  );
}

export function isReadOnlyEasyUser(can) {
  if (typeof can !== "function") return true;
  return !can(EASY_WRITE_PERMISSIONS);
}

function hasPermittedDomainModule(workspace, permittedNonSearchIds) {
  if (!workspace || !Array.isArray(workspace.moduleIds)) {
    return permittedNonSearchIds.size > 0;
  }
  return workspace.moduleIds.some(
    (id) => id !== "buscar" && permittedNonSearchIds.has(id),
  );
}

function inferDomainWorkspacesFromPermissions(can) {
  if (typeof can !== "function") return [WORKSPACE_IDS.CONSULTA];

  const matched = [];
  if (
    can([
      PERMISOS.ASIGNACION.CREAR,
      PERMISOS.ASIGNACION.FINALIZAR,
      PERMISOS.BIEN.CREAR,
      PERMISOS.BIEN.EDITAR,
      PERMISOS.BIEN.DAR_DE_BAJA,
      PERMISOS.BIEN.CAMBIAR_ESTADO,
      PERMISOS.REPARACION_BIEN.CREAR,
      PERMISOS.REPARACION_BIEN.INICIAR,
      PERMISOS.REPARACION_BIEN.FINALIZAR,
    ])
  ) {
    matched.push(WORKSPACE_IDS.PATRIMONIO);
  }
  if (
    can([
      PERMISOS.INSUMO.CREAR,
      PERMISOS.INSUMO.EDITAR,
      PERMISOS.STOCK_INSUMO.AJUSTAR,
      PERMISOS.REMITO_INSUMO.CREAR,
      PERMISOS.REMITO_INSUMO.CONFIRMAR,
    ])
  ) {
    matched.push(WORKSPACE_IDS.INSUMOS);
  }
  if (
    can([
      PERMISOS.EDIFICIO.CREAR,
      PERMISOS.EDIFICIO.EDITAR,
      PERMISOS.UBICACION.CREAR,
      PERMISOS.UBICACION.EDITAR,
      PERMISOS.OFICINA.CREAR,
      PERMISOS.OFICINA.EDITAR,
      PERMISOS.EMPLEADO.CREAR,
      PERMISOS.EMPLEADO.EDITAR,
      PERMISOS.RESPONSABILIDAD_OFICINA.CREAR,
    ])
  ) {
    matched.push(WORKSPACE_IDS.ESTRUCTURA);
  }

  return matched.length > 0 ? matched : [WORKSPACE_IDS.CONSULTA];
}

export function resolveAvailableWorkspaces({
  roles = [],
  can,
  isAdmin = false,
} = {}) {
  const permittedNonSearchIds = new Set(
    getPermittedModules(can)
      .filter((mod) => mod.id !== "buscar")
      .map((mod) => mod.id),
  );

  if (permittedNonSearchIds.size === 0) {
    return [EASY_WORKSPACES[WORKSPACE_IDS.CONSULTA]];
  }

  const roleSet = normalizeRolesSet(roles);
  const subRoleWorkspaceIds = SUBROLE_TO_WORKSPACE.filter(({ role }) =>
    roleSet.has(role),
  ).map(({ workspaceId }) => workspaceId);

  let candidateIds;

  if (isAdmin || roleSet.has(ROLES.ENCARGADO)) {
    const ordered = [
      ...subRoleWorkspaceIds,
      ...DOMAIN_WORKSPACE_ORDER.filter(
        (id) => !subRoleWorkspaceIds.includes(id),
      ),
    ];
    candidateIds = ordered;
  } else if (subRoleWorkspaceIds.length > 0) {
    candidateIds = subRoleWorkspaceIds;
  } else if (isReadOnlyEasyUser(can)) {
    candidateIds = [WORKSPACE_IDS.CONSULTA];
  } else {
    candidateIds = inferDomainWorkspacesFromPermissions(can);
  }

  const validDomainWorkspaces = candidateIds
    .map((id) => EASY_WORKSPACES[id])
    .filter((ws) => hasPermittedDomainModule(ws, permittedNonSearchIds));

  if (validDomainWorkspaces.length === 0) {
    return [EASY_WORKSPACES[WORKSPACE_IDS.CONSULTA]];
  }

  if (validDomainWorkspaces.length === 1) {
    const onlyWorkspace = validDomainWorkspaces[0];
    const allowedIds = Array.isArray(onlyWorkspace.moduleIds)
      ? new Set(onlyWorkspace.moduleIds)
      : null;
    const hasExtraPermittedModules =
      allowedIds !== null &&
      Array.from(permittedNonSearchIds).some((id) => !allowedIds.has(id));

    if (
      hasExtraPermittedModules &&
      onlyWorkspace.id !== WORKSPACE_IDS.CONSULTA
    ) {
      return [onlyWorkspace, EASY_WORKSPACES[WORKSPACE_IDS.ALL]];
    }

    return validDomainWorkspaces;
  }

  return [EASY_WORKSPACES[WORKSPACE_IDS.ALL], ...validDomainWorkspaces];
}

export function resolveDefaultModuleOrder({
  roles = [],
  can,
  activeFocus = WORKSPACE_IDS.ALL,
} = {}) {
  if (
    activeFocus &&
    activeFocus !== WORKSPACE_IDS.ALL &&
    EASY_WORKSPACES[activeFocus]?.defaultModuleIds
  ) {
    return [...EASY_WORKSPACES[activeFocus].defaultModuleIds];
  }

  const roleSet = normalizeRolesSet(roles);
  const orderedIds = ["buscar"];
  const seen = new Set(orderedIds);

  for (const { role, workspaceId } of SUBROLE_TO_WORKSPACE) {
    if (!roleSet.has(role)) continue;
    const ws = EASY_WORKSPACES[workspaceId];
    for (const modId of ws?.defaultModuleIds ?? []) {
      if (!seen.has(modId)) {
        orderedIds.push(modId);
        seen.add(modId);
      }
    }
  }

  const baseOrder = isReadOnlyEasyUser(can)
    ? EASY_WORKSPACES[WORKSPACE_IDS.CONSULTA].defaultModuleIds
    : EASY_WORKSPACES[WORKSPACE_IDS.ALL].defaultModuleIds;

  for (const modId of baseOrder) {
    if (!seen.has(modId)) {
      orderedIds.push(modId);
      seen.add(modId);
    }
  }

  return orderedIds;
}

export function getEasyQuickActions({
  can,
  activeFocus = WORKSPACE_IDS.ALL,
} = {}) {
  if (typeof can !== "function") return [];

  const permittedActions = EASY_QUICK_ACTIONS.filter((action) =>
    can(action.permiso),
  );
  if (permittedActions.length === 0) return [];

  if (activeFocus && activeFocus !== WORKSPACE_IDS.ALL) {
    const focusMatched = permittedActions.filter((action) =>
      action.workspaces.includes(activeFocus),
    );
    if (focusMatched.length >= 2) {
      return focusMatched.slice(0, 4);
    }
    const rest = permittedActions.filter(
      (action) => !action.workspaces.includes(activeFocus),
    );
    return [...focusMatched, ...rest].slice(0, 4);
  }

  return permittedActions.slice(0, 4);
}

export function sortModulesByOrder(
  modules,
  customOrder = [],
  defaultOrder = [],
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

  for (const id of defaultOrder) {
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
  roles = [],
  moduleOrder = [],
  activeFocus = WORKSPACE_IDS.ALL,
  profileOverride = null,
}) {
  const effectiveFocus =
    activeFocus && EASY_WORKSPACES[activeFocus]
      ? activeFocus
      : profileOverride && EASY_WORKSPACES[profileOverride]
        ? profileOverride
        : WORKSPACE_IDS.ALL;

  const permitted = getPermittedModules(can);
  const defaultOrder = resolveDefaultModuleOrder({
    roles,
    can,
    activeFocus: effectiveFocus,
  });

  return sortModulesByOrder(
    permitted,
    Array.isArray(moduleOrder) ? moduleOrder : [],
    defaultOrder,
  );
}

export function resolveVisibleModules({
  can,
  roles = [],
  hiddenModuleIds = [],
  moduleOrder = [],
  activeFocus = WORKSPACE_IDS.ALL,
  profileOverride = null,
  restrictToFocus = true,
}) {
  const effectiveFocus =
    activeFocus && EASY_WORKSPACES[activeFocus]
      ? activeFocus
      : profileOverride && EASY_WORKSPACES[profileOverride]
        ? profileOverride
        : WORKSPACE_IDS.ALL;

  const ordered = resolveOrderedPermittedModules({
    can,
    roles,
    moduleOrder,
    activeFocus: effectiveFocus,
  });

  const activeWorkspace = EASY_WORKSPACES[effectiveFocus];
  const focusAllowedSet =
    restrictToFocus && Array.isArray(activeWorkspace?.moduleIds)
      ? new Set(activeWorkspace.moduleIds)
      : null;
  const hiddenSet = new Set(
    Array.isArray(hiddenModuleIds) ? hiddenModuleIds : [],
  );

  return ordered.filter((mod) => {
    if (mod.alwaysVisible) return true;
    if (focusAllowedSet && !focusAllowedSet.has(mod.id)) return false;
    return !hiddenSet.has(mod.id);
  });
}

// Helpers de compatibilidad con consumidores previos.
export function inferEffectiveProfile(can, roles = [], isAdmin = false) {
  const workspaces = resolveAvailableWorkspaces({ roles, can, isAdmin });
  return workspaces[0] ?? EASY_WORKSPACES[WORKSPACE_IDS.CONSULTA];
}

export function resolveEffectiveProfile(
  can,
  profileOverride,
  roles = [],
  isAdmin = false,
) {
  if (profileOverride && EASY_WORKSPACES[profileOverride]) {
    return EASY_WORKSPACES[profileOverride];
  }
  return inferEffectiveProfile(can, roles, isAdmin);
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
