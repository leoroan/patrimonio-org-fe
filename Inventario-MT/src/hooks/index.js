// Punto único de reexportación de hooks transversales y de los 26 recursos de dominio.
export { useAuth } from "@/hooks/useAuth";
export { useCrud, useResourceExtras } from "@/hooks/useCrud";
export { useUsuario } from "@/hooks/useUsuario";

// Organización (5)
export { useEmpresa } from "@/hooks/organizacion/useEmpresa";
export { useDireccion } from "@/hooks/organizacion/useDireccion";
export { useEmpleado } from "@/hooks/organizacion/useEmpleado";
export { useAdscripcionEmpleado } from "@/hooks/organizacion/useAdscripcionEmpleado";
export { useResponsabilidadOficina } from "@/hooks/organizacion/useResponsabilidadOficina";

// Infraestructura (4)
export { useEdificio } from "@/hooks/infraestructura/useEdificio";
export { useUbicacion } from "@/hooks/infraestructura/useUbicacion";
export { useOficina } from "@/hooks/infraestructura/useOficina";
export { useDeposito } from "@/hooks/infraestructura/useDeposito";

// Inventario y Trazabilidad (10)
export { useCategoriaBien } from "@/hooks/inventario/useCategoriaBien";
export { useBien } from "@/hooks/inventario/useBien";
export { useAsignacion } from "@/hooks/inventario/useAsignacion";
export { useAutorizacionUso } from "@/hooks/inventario/useAutorizacionUso";
export { useRemito } from "@/hooks/inventario/useRemito";
export { useRemitoDetalle } from "@/hooks/inventario/useRemitoDetalle";
export { useMovimientoBien } from "@/hooks/inventario/useMovimientoBien";
export { useComponenteBien } from "@/hooks/inventario/useComponenteBien";
export { useReparacionBien } from "@/hooks/inventario/useReparacionBien";
export { useLineaMovilBien } from "@/hooks/inventario/useLineaMovilBien";

// Acceso y Auditoría (6 + useUsuario = 7)
export { useRol } from "@/hooks/acceso/useRol";
export { usePermiso } from "@/hooks/acceso/usePermiso";
export { useUsuarioRol } from "@/hooks/acceso/useUsuarioRol";
export { useRolPermiso } from "@/hooks/acceso/useRolPermiso";
export { useSession } from "@/hooks/acceso/useSession";
export { useAuditoria } from "@/hooks/acceso/useAuditoria";

// Catálogo base (2)
export { useMarca } from "@/hooks/catalogo/useMarca";
export { useModelo } from "@/hooks/catalogo/useModelo";

// Compras (2)
export { useProveedor } from "@/hooks/compras/useProveedor";
export { useOrdenCompra } from "@/hooks/compras/useOrdenCompra";

// Insumos (6)
export { useInsumo } from "@/hooks/insumos/useInsumo";
export { useCompatibilidadModeloInsumo } from "@/hooks/insumos/useCompatibilidadModeloInsumo";
export { useStockInsumo } from "@/hooks/insumos/useStockInsumo";
export { useRemitoInsumo } from "@/hooks/insumos/useRemitoInsumo";
export { useRemitoInsumoDetalle } from "@/hooks/insumos/useRemitoInsumoDetalle";
export { useMovimientoInsumo } from "@/hooks/insumos/useMovimientoInsumo";
