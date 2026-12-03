// Catálogo centralizado de permisos RBAC alineado con el formato "<accion> <recurso>" del backend.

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

export function permiso(accion, recurso) {
  return `${accion} ${recurso}`;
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
