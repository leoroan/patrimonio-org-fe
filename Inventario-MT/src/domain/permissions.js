// Catálogo centralizado de permisos RBAC, roles base y sub-roles funcionales alineados con el backend.

export const ACCIONES = Object.freeze({
  VER: "ver",
  CREAR: "crear",
  EDITAR: "editar",
  BORRAR: "borrar",
});

export const RECURSOS = Object.freeze({
  ADSCRIPCION_EMPLEADO: "adscripcionempleado",
  ASIGNACION: "asignacion",
  AUDITORIA: "auditoria",
  AUTORIZACION_USO: "autorizacionuso",
  BIEN: "bien",
  CATEGORIA_BIEN: "categoriabien",
  COMPATIBILIDAD_MODELO_INSUMO: "compatibilidadmodeloinsumo",
  COMPONENTE_BIEN: "componentebien",
  DEPOSITO: "deposito",
  DIRECCION: "direccion",
  EDIFICIO: "edificio",
  EMPLEADO: "empleado",
  EMPRESA: "empresa",
  INSUMO: "insumo",
  LINEA_MOVIL_BIEN: "lineamovilbien",
  LOG: "log",
  MARCA: "marca",
  MODELO: "modelo",
  MOVIMIENTO_BIEN: "movimientobien",
  MOVIMIENTO_INSUMO: "movimientoinsumo",
  OFICINA: "oficina",
  ORDEN_COMPRA: "ordencompra",
  PERMISO: "permiso",
  PROVEEDOR: "proveedor",
  REMITO: "remito",
  REMITO_DETALLE: "remitodetalle",
  REMITO_INSUMO: "remitoinsumo",
  REMITO_INSUMO_DETALLE: "remitoinsumodetalle",
  REPARACION_BIEN: "reparacionbien",
  RESPONSABILIDAD_OFICINA: "responsabilidadoficina",
  ROL: "rol",
  ROL_PERMISO: "rolpermiso",
  STOCK_INSUMO: "stockinsumo",
  UBICACION: "ubicacion",
  USUARIO: "usuario",
  USUARIO_ROL: "usuariorol",
});

export const ROLES_BASE = Object.freeze({
  ADMIN: "ADMIN",
  DIRECTOR: "DIRECTOR",
  ENCARGADO: "ENCARGADO",
  EMPLEADO: "EMPLEADO",
});

export const SUB_ROLES = Object.freeze({
  AUDITOR: "AUDITOR",
  GESTOR_PATRIMONIO: "GESTOR_PATRIMONIO",
  GESTOR_INSUMOS: "GESTOR_INSUMOS",
  GESTOR_COMPRAS: "GESTOR_COMPRAS",
  GESTOR_ESTRUCTURA: "GESTOR_ESTRUCTURA",
  GESTOR_SEGURIDAD: "GESTOR_SEGURIDAD",
});

export const ROLES = Object.freeze({
  ...ROLES_BASE,
  ...SUB_ROLES,
});

export const HIDDEN_ROLES = new Set([ROLES.ADMIN]);

export const PERMISOS = Object.freeze({
  ADSCRIPCION_EMPLEADO: Object.freeze({
    VER: "ver adscripcionempleado",
    VER_DETALLE: "ver adscripcionempleado detalle",
    CREAR: "crear adscripcionempleado",
    INCORPORAR: "incorporar adscripcionempleado",
    EDITAR: "editar adscripcionempleado",
    FINALIZAR: "finalizar adscripcionempleado",
    BORRAR: "borrar adscripcionempleado",
  }),
  ASIGNACION: Object.freeze({
    VER: "ver asignacion",
    VER_DETALLE: "ver asignacion detalle",
    CREAR: "crear asignacion",
    EDITAR: "editar asignacion",
    FINALIZAR: "finalizar asignacion",
    BORRAR: "borrar asignacion",
  }),
  AUDITORIA: Object.freeze({
    VER: "ver auditoria",
    VER_DETALLE: "ver auditoria detalle",
  }),
  AUTORIZACION_USO: Object.freeze({
    VER: "ver autorizacionuso",
    VER_DETALLE: "ver autorizacionuso detalle",
    CREAR: "crear autorizacionuso",
    EDITAR: "editar autorizacionuso",
    ACTIVAR: "activar autorizacionuso",
    DESACTIVAR: "desactivar autorizacionuso",
    BORRAR: "borrar autorizacionuso",
  }),
  BIEN: Object.freeze({
    VER: "ver bien",
    VER_DETALLE: "ver bien detalle",
    CREAR: "crear bien",
    EDITAR: "editar bien",
    CAMBIAR_ESTADO: "cambiar estado bien",
    DAR_DE_BAJA: "dar de baja bien",
    RESTAURAR: "restaurar bien",
    BORRAR: "borrar bien",
  }),
  CATEGORIA_BIEN: Object.freeze({
    VER: "ver categoriabien",
    VER_DETALLE: "ver categoriabien detalle",
    CREAR: "crear categoriabien",
    CREAR_SUBCATEGORIA: "crear subcategoria categoriabien",
    CREAR_BIEN: "crear bien categoriabien",
    EDITAR: "editar categoriabien",
    ACTIVAR: "activar categoriabien",
    DESACTIVAR: "desactivar categoriabien",
    RESTAURAR: "restaurar categoriabien",
    BORRAR: "borrar categoriabien",
  }),
  COMPATIBILIDAD_MODELO_INSUMO: Object.freeze({
    VER: "ver compatibilidadmodeloinsumo",
    VER_DETALLE: "ver compatibilidadmodeloinsumo detalle",
    CREAR: "crear compatibilidadmodeloinsumo",
    EDITAR: "editar compatibilidadmodeloinsumo",
    BORRAR: "borrar compatibilidadmodeloinsumo",
  }),
  COMPONENTE_BIEN: Object.freeze({
    VER: "ver componentebien",
    VER_DETALLE: "ver componentebien detalle",
    CREAR: "crear componentebien",
    EDITAR: "editar componentebien",
    DESINSTALAR: "desinstalar componentebien",
    BORRAR: "borrar componentebien",
  }),
  DEPOSITO: Object.freeze({
    VER: "ver deposito",
    VER_DETALLE: "ver deposito detalle",
    CREAR: "crear deposito",
    EDITAR: "editar deposito",
    ACTIVAR: "activar deposito",
    DESACTIVAR: "desactivar deposito",
    RESTAURAR: "restaurar deposito",
    BORRAR: "borrar deposito",
  }),
  DIRECCION: Object.freeze({
    VER: "ver direccion",
    VER_DETALLE: "ver direccion detalle",
    CREAR: "crear direccion",
    CREAR_SUBDIRECCION: "crear subdireccion direccion",
    CREAR_OFICINA: "crear oficina direccion",
    CREAR_ADSCRIPCION: "crear adscripcion direccion",
    CREAR_ASIGNACION: "crear asignacion direccion",
    TRASPASAR_DIRECTOR: "traspasar director direccion",
    EDITAR: "editar direccion",
    ACTIVAR: "activar direccion",
    DESACTIVAR: "desactivar direccion",
    RESTAURAR: "restaurar direccion",
    BORRAR: "borrar direccion",
  }),
  EDIFICIO: Object.freeze({
    VER: "ver edificio",
    VER_DETALLE: "ver edificio detalle",
    CREAR: "crear edificio",
    CREAR_ESTRUCTURA: "crear estructura edificio",
    EDITAR: "editar edificio",
    CAMBIAR_ESTADO: "cambiar estado edificio",
    RESTAURAR: "restaurar edificio",
    BORRAR: "borrar edificio",
  }),
  EMPLEADO: Object.freeze({
    VER: "ver empleado",
    VER_DETALLE: "ver empleado detalle",
    CREAR: "crear empleado",
    GESTIONAR_RELACIONES: "gestionar relaciones empleado",
    EDITAR: "editar empleado",
    CAMBIAR_ESTADO: "cambiar estado empleado",
    RESTAURAR: "restaurar empleado",
    BORRAR: "borrar empleado",
  }),
  EMPRESA: Object.freeze({
    VER: "ver empresa",
    VER_DETALLE: "ver empresa detalle",
    CREAR: "crear empresa",
    CREAR_ESTRUCTURA: "crear estructura empresa",
    EDITAR: "editar empresa",
    CAMBIAR_ESTADO: "cambiar estado empresa",
    RESTAURAR: "restaurar empresa",
    BORRAR: "borrar empresa",
  }),
  INSUMO: Object.freeze({
    VER: "ver insumo",
    VER_DETALLE: "ver insumo detalle",
    VER_STOCK: "ver stock insumo",
    CREAR: "crear insumo",
    EDITAR: "editar insumo",
    CAMBIAR_ESTADO: "cambiar estado insumo",
    RESTAURAR: "restaurar insumo",
    BORRAR: "borrar insumo",
  }),
  LINEA_MOVIL_BIEN: Object.freeze({
    VER: "ver lineamovilbien",
    VER_DETALLE: "ver lineamovilbien detalle",
    CREAR: "crear lineamovilbien",
    EDITAR: "editar lineamovilbien",
    CAMBIAR_ESTADO: "cambiar estado lineamovilbien",
    BORRAR: "borrar lineamovilbien",
  }),
  LOG: Object.freeze({
    VER: "ver log",
    VER_ARCHIVO: "ver archivo log",
    DESCARGAR: "descargar log",
  }),
  MARCA: Object.freeze({
    VER: "ver marca",
    VER_DETALLE: "ver marca detalle",
    CREAR: "crear marca",
    CREAR_MODELO: "crear modelo marca",
    EDITAR: "editar marca",
    CAMBIAR_ESTADO: "cambiar estado marca",
    RESTAURAR: "restaurar marca",
    BORRAR: "borrar marca",
  }),
  MODELO: Object.freeze({
    VER: "ver modelo",
    VER_DETALLE: "ver modelo detalle",
    CREAR: "crear modelo",
    EDITAR: "editar modelo",
    CAMBIAR_ESTADO: "cambiar estado modelo",
    RESTAURAR: "restaurar modelo",
    BORRAR: "borrar modelo",
  }),
  MOVIMIENTO_BIEN: Object.freeze({
    VER: "ver movimientobien",
    VER_DETALLE: "ver movimientobien detalle",
  }),
  MOVIMIENTO_INSUMO: Object.freeze({
    VER: "ver movimientoinsumo",
    VER_DETALLE: "ver movimientoinsumo detalle",
  }),
  OFICINA: Object.freeze({
    VER: "ver oficina",
    VER_DETALLE: "ver oficina detalle",
    CREAR: "crear oficina",
    GESTIONAR_ADSCRIPCION: "gestionar oficina adscripcion",
    GESTIONAR_RESPONSABILIDAD: "gestionar oficina responsabilidad",
    GESTIONAR_ASIGNACION: "gestionar oficina asignacion",
    TRASPASAR_RESPONSABLE: "traspasar oficina responsable",
    ACTIVAR: "activar oficina",
    DESACTIVAR: "desactivar oficina",
    RESTAURAR: "restaurar oficina",
    EDITAR: "editar oficina",
    BORRAR: "borrar oficina",
  }),
  ORDEN_COMPRA: Object.freeze({
    VER: "ver ordencompra",
    VER_DETALLE: "ver ordencompra detalle",
    CREAR: "crear ordencompra",
    CERRAR: "cerrar ordencompra",
    ANULAR: "anular ordencompra",
    EDITAR: "editar ordencompra",
    BORRAR: "borrar ordencompra",
  }),
  PERMISO: Object.freeze({
    VER: "ver permiso",
    VER_DETALLE: "ver permiso detalle",
    CREAR: "crear permiso",
    EDITAR: "editar permiso",
    BORRAR: "borrar permiso",
  }),
  PROVEEDOR: Object.freeze({
    VER: "ver proveedor",
    VER_DETALLE: "ver proveedor detalle",
    CREAR: "crear proveedor",
    ACTIVAR: "activar proveedor",
    DESACTIVAR: "desactivar proveedor",
    ALTERNAR_ESTADO: "alternar estado proveedor",
    RESTAURAR: "restaurar proveedor",
    EDITAR: "editar proveedor",
    BORRAR: "borrar proveedor",
  }),
  REMITO: Object.freeze({
    VER: "ver remito",
    VER_DETALLE: "ver remito detalle",
    CREAR: "crear remito",
    CONFIRMAR: "confirmar remito",
    ANULAR: "anular remito",
    EDITAR: "editar remito",
    BORRAR: "borrar remito",
  }),
  REMITO_DETALLE: Object.freeze({
    VER: "ver remitodetalle",
    VER_DETALLE: "ver remitodetalle detalle",
    CREAR: "crear remitodetalle",
    EDITAR: "editar remitodetalle",
    BORRAR: "borrar remitodetalle",
  }),
  REMITO_INSUMO: Object.freeze({
    VER: "ver remitoinsumo",
    VER_DETALLE: "ver remitoinsumo detalle",
    CREAR: "crear remitoinsumo",
    CONFIRMAR: "confirmar remitoinsumo",
    ANULAR: "anular remitoinsumo",
    EDITAR: "editar remitoinsumo",
    BORRAR: "borrar remitoinsumo",
  }),
  REMITO_INSUMO_DETALLE: Object.freeze({
    VER: "ver remitoinsumodetalle",
    VER_DETALLE: "ver remitoinsumodetalle detalle",
    CREAR: "crear remitoinsumodetalle",
    EDITAR: "editar remitoinsumodetalle",
    BORRAR: "borrar remitoinsumodetalle",
  }),
  REPARACION_BIEN: Object.freeze({
    VER: "ver reparacionbien",
    VER_DETALLE: "ver reparacionbien detalle",
    CREAR: "crear reparacionbien",
    INICIAR: "iniciar reparacionbien",
    FINALIZAR: "finalizar reparacionbien",
    CANCELAR: "cancelar reparacionbien",
    EDITAR: "editar reparacionbien",
    BORRAR: "borrar reparacionbien",
  }),
  RESPONSABILIDAD_OFICINA: Object.freeze({
    VER: "ver responsabilidadoficina",
    VER_DETALLE: "ver responsabilidadoficina detalle",
    CREAR: "crear responsabilidadoficina",
    EDITAR: "editar responsabilidadoficina",
    FINALIZAR: "finalizar responsabilidadoficina",
    BORRAR: "borrar responsabilidadoficina",
  }),
  ROL: Object.freeze({
    VER: "ver rol",
    VER_DETALLE: "ver rol detalle",
    VER_DEPENDENCIAS: "ver rol dependencias",
    CREAR: "crear rol",
    EDITAR: "editar rol",
    ACTIVAR: "activar rol",
    DESACTIVAR: "desactivar rol",
    RESTAURAR: "restaurar rol",
    BORRAR: "borrar rol",
  }),
  ROL_PERMISO: Object.freeze({
    VER: "ver rolpermiso",
    VER_DETALLE: "ver rolpermiso detalle",
    CREAR: "crear rolpermiso",
    BORRAR: "borrar rolpermiso",
  }),
  STOCK_INSUMO: Object.freeze({
    VER: "ver stockinsumo",
    VER_DETALLE: "ver stockinsumo detalle",
    AJUSTAR: "ajustar stockinsumo",
  }),
  UBICACION: Object.freeze({
    VER: "ver ubicacion",
    VER_DETALLE: "ver ubicacion detalle",
    VER_ESTRUCTURA: "ver ubicacion estructura",
    VER_DEPENDENCIAS: "ver ubicacion dependencias",
    CREAR: "crear ubicacion",
    CREAR_OFICINA: "crear ubicacion oficina",
    CREAR_DEPOSITO: "crear ubicacion deposito",
    CREAR_BIEN: "crear ubicacion bien",
    EDITAR: "editar ubicacion",
    ACTIVAR: "activar ubicacion",
    DESACTIVAR: "desactivar ubicacion",
    RESTAURAR: "restaurar ubicacion",
    BORRAR: "borrar ubicacion",
  }),
  USUARIO: Object.freeze({
    VER: "ver usuario",
    VER_PERFIL: "ver usuario perfil",
    VER_DETALLE: "ver usuario detalle",
    CREAR: "crear usuario",
    EDITAR: "editar usuario",
    DESHABILITAR: "deshabilitar usuario",
    REHABILITAR: "rehabilitar usuario",
    BORRAR: "borrar usuario",
  }),
  USUARIO_ROL: Object.freeze({
    VER: "ver usuariorol",
    VER_DETALLE: "ver usuariorol detalle",
    CREAR: "crear usuariorol",
    BORRAR: "borrar usuariorol",
  }),
});

export const PERMISOS_GRANULARES = PERMISOS;

// Índice inverso permiso -> recursoCode para clasificación confiable en UI.
export const PERMISO_A_RECURSO = Object.freeze(
  Object.entries(PERMISOS).reduce((acc, [resourceKey, perms]) => {
    const resourceCode = RECURSOS[resourceKey];
    for (const accion of Object.values(perms)) {
      acc[accion] = resourceCode;
    }
    return acc;
  }, {}),
);

export function permiso(accion, recurso) {
  return `${accion} ${recurso}`;
}

export function isHiddenRole(role) {
  const rawName = typeof role === "string" ? role : role?.nombre;
  if (!rawName) return false;
  return HIDDEN_ROLES.has(String(rawName).trim().toUpperCase());
}

export function normalizeRoleNames(user) {
  if (!user) return [];
  const rawList = [];

  if (Array.isArray(user.roles)) {
    rawList.push(...user.roles);
  }
  if (user.rol) {
    rawList.push(user.rol);
  }

  const seen = new Set();
  const normalized = [];

  for (const item of rawList) {
    const rawName = typeof item === "string" ? item : item?.nombre;
    if (!rawName) continue;
    const upper = String(rawName).trim().toUpperCase();
    if (!upper || seen.has(upper)) continue;
    seen.add(upper);
    normalized.push(upper);
  }

  return normalized;
}

export function hasPermission(permissions, required) {
  if (!required) return true;
  if (!Array.isArray(permissions)) return false;
  if (typeof required === "string") {
    return permissions.includes(required);
  }
  if (Array.isArray(required)) {
    if (required.length === 0) return true;
    return required.some((item) => permissions.includes(item));
  }
  return false;
}

export function hasAllPermissions(permissions, required) {
  if (!required) return true;
  if (!Array.isArray(permissions)) return false;
  if (typeof required === "string") {
    return permissions.includes(required);
  }
  if (Array.isArray(required)) {
    if (required.length === 0) return true;
    return required.every((item) => permissions.includes(item));
  }
  return false;
}
