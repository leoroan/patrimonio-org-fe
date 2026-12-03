// Punto único de reexportación de los servicios de infraestructura HTTP y de los 26 recursos de dominio.
export { createCrudService, serializeParams } from "@/services/createCrudService";
export { authService } from "@/services/authService";
export { usuarioService } from "@/services/usuarioService";

// Organización (5)
export { empresaService } from "@/services/organizacion/empresaService";
export { direccionService } from "@/services/organizacion/direccionService";
export { empleadoService } from "@/services/organizacion/empleadoService";
export { adscripcionEmpleadoService } from "@/services/organizacion/adscripcionEmpleadoService";
export { responsabilidadOficinaService } from "@/services/organizacion/responsabilidadOficinaService";

// Infraestructura (4)
export { edificioService } from "@/services/infraestructura/edificioService";
export { ubicacionService } from "@/services/infraestructura/ubicacionService";
export { oficinaService } from "@/services/infraestructura/oficinaService";
export { depositoService } from "@/services/infraestructura/depositoService";

// Inventario y Trazabilidad (10)
export { categoriaBienService } from "@/services/inventario/categoriaBienService";
export { bienService } from "@/services/inventario/bienService";
export { asignacionService } from "@/services/inventario/asignacionService";
export { autorizacionUsoService } from "@/services/inventario/autorizacionUsoService";
export { remitoService } from "@/services/inventario/remitoService";
export { remitoDetalleService } from "@/services/inventario/remitoDetalleService";
export { movimientoBienService } from "@/services/inventario/movimientoBienService";
export { componenteBienService } from "@/services/inventario/componenteBienService";
export { reparacionBienService } from "@/services/inventario/reparacionBienService";
export { lineaMovilBienService } from "@/services/inventario/lineaMovilBienService";

// Acceso y Auditoría (6 + usuarioService = 7)
export { rolService } from "@/services/acceso/rolService";
export { permisoService } from "@/services/acceso/permisoService";
export { usuarioRolService } from "@/services/acceso/usuarioRolService";
export { rolPermisoService } from "@/services/acceso/rolPermisoService";
export { sessionService } from "@/services/acceso/sessionService";
export { auditoriaService } from "@/services/acceso/auditoriaService";

// Catálogo base (2)
export { marcaService } from "@/services/catalogo/marcaService";
export { modeloService } from "@/services/catalogo/modeloService";

// Compras (2)
export { proveedorService } from "@/services/compras/proveedorService";
export { ordenCompraService } from "@/services/compras/ordenCompraService";

// Insumos (6)
export { insumoService } from "@/services/insumos/insumoService";
export { compatibilidadModeloInsumoService } from "@/services/insumos/compatibilidadModeloInsumoService";
export { stockInsumoService } from "@/services/insumos/stockInsumoService";
export { remitoInsumoService } from "@/services/insumos/remitoInsumoService";
export { remitoInsumoDetalleService } from "@/services/insumos/remitoInsumoDetalleService";
export { movimientoInsumoService } from "@/services/insumos/movimientoInsumoService";
