// Módulo de Insumos y Consumibles en Modo Fácil: stock, remitos guiados sin salir de la vista, catálogo y movimientos.
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { PERMISOS } from "@/domain/permissions";
import PageHeader from "@/components/base/PageHeader";
import TabBar from "@/components/base/TabBar";
import StockActualTab from "@/pages/explorer/insumos/StockActualTab";
import OperarStockTab from "@/pages/explorer/insumos/OperarStockTab";
import CatalogoInsumosTab from "@/pages/explorer/insumos/CatalogoInsumosTab";
import MovimientosInsumosTab from "@/pages/explorer/insumos/MovimientosInsumosTab";

export function Component() {
  const { can } = useAuth();

  const canVerStock = can(PERMISOS.STOCK_INSUMO.VER);
  const canAjustarStock = can(PERMISOS.STOCK_INSUMO.AJUSTAR);
  const canVerRemito = can(PERMISOS.REMITO_INSUMO.VER);
  const canCrearRemito = can(PERMISOS.REMITO_INSUMO.CREAR);
  const canConfirmarRemito = can(PERMISOS.REMITO_INSUMO.CONFIRMAR);
  const canAnularRemito = can(PERMISOS.REMITO_INSUMO.ANULAR);
  const canVerDetalle = can(PERMISOS.REMITO_INSUMO_DETALLE.VER);
  const canCrearDetalle = can(PERMISOS.REMITO_INSUMO_DETALLE.CREAR);
  const canBorrarDetalle = can(PERMISOS.REMITO_INSUMO_DETALLE.BORRAR);
  const canVerInsumo = can(PERMISOS.INSUMO.VER);
  const canCrearInsumo = can(PERMISOS.INSUMO.CREAR);
  const canEditarInsumo = can(PERMISOS.INSUMO.EDITAR);
  const canCambiarEstadoInsumo = can(PERMISOS.INSUMO.CAMBIAR_ESTADO);
  const canVerMovimientos = can(PERMISOS.MOVIMIENTO_INSUMO.VER);
  const canVerOrdenCompra = can(PERMISOS.ORDEN_COMPRA.VER);
  const canCrearOrdenCompra = can(PERMISOS.ORDEN_COMPRA.CREAR);

  const tabs = useMemo(() => {
    const list = [];
    if (canVerStock) {
      list.push({ key: "stock", label: "Stock actual" });
    }
    if (canVerRemito || canCrearRemito) {
      list.push({ key: "operar", label: "Operar stock (Remitos)" });
    }
    if (canVerInsumo) {
      list.push({ key: "catalogo", label: "Catálogo de insumos" });
    }
    if (canVerMovimientos) {
      list.push({ key: "movimientos", label: "Movimientos (Historial)" });
    }
    return list;
  }, [
    canVerStock,
    canVerRemito,
    canCrearRemito,
    canVerInsumo,
    canVerMovimientos,
  ]);

  const [selectedTab, setSelectedTab] = useState("");
  const [defaultOperacion, setDefaultOperacion] = useState("INGRESO");

  const activeTab = useMemo(() => {
    if (tabs.some((t) => t.key === selectedTab)) return selectedTab;
    return tabs[0]?.key ?? "";
  }, [tabs, selectedTab]);

  function handleStartOperacion(tipoOperacion) {
    setDefaultOperacion(tipoOperacion);
    setSelectedTab("operar");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Modo Fácil"
        title="Insumos y consumibles"
        description="Consultá el stock por ubicación, cargá remitos de ingreso o entrega sin salir de la vista y gestioná el catálogo."
        backTo="/facil"
        backLabel="Volver a Modo Fácil"
        actions={
          canVerStock ? (
            <Link
              to="/insumos/stock"
              className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
            >
              <span>Abrir vista clásica</span>
              <i
                className="bi bi-box-arrow-up-right text-[11px]"
                aria-hidden="true"
              />
            </Link>
          ) : null
        }
      />

      {/* Guía compacta del proceso */}
      <div
        role="note"
        aria-label="Guía del proceso de insumos"
        className="flex flex-wrap items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-low px-3.5 py-2.5 text-xs text-on-surface-variant"
      >
        <span className="inline-flex items-center gap-1.5 font-semibold text-on-surface">
          <i className="bi bi-signpost-split text-primary" aria-hidden="true" />
          <span>Flujo:</span>
        </span>
        <span className="rounded bg-surface px-2 py-0.5 text-[11px] font-medium text-on-surface">
          1. Catálogo (insumos)
        </span>
        <i className="bi bi-arrow-right text-[10px]" aria-hidden="true" />
        <span className="rounded bg-surface px-2 py-0.5 text-[11px] font-medium text-on-surface">
          2. Remito (Ingreso / Entrega, con OC y Proveedor opcionales)
        </span>
        <i className="bi bi-arrow-right text-[10px]" aria-hidden="true" />
        <span className="rounded bg-surface px-2 py-0.5 text-[11px] font-medium text-on-surface">
          3. Confirmar → impacta en Stock y Movimientos
        </span>
      </div>

      {tabs.length === 0 ? (
        <div className="flex items-start gap-3 rounded border border-primary/30 bg-primary-container p-4 text-xs text-on-primary-container">
          <i
            className="bi bi-info-circle mt-0.5 shrink-0 text-sm text-primary"
            aria-hidden="true"
          />
          <p>
            No hay pestañas operativas de insumos habilitadas para tu perfil.
          </p>
        </div>
      ) : (
        <TabBar
          tabs={tabs}
          activeTab={activeTab}
          onSelect={setSelectedTab}
          ariaLabel="Secciones de insumos y consumibles"
        />
      )}

      {activeTab === "stock" && canVerStock && (
        <StockActualTab
          canCrearRemito={canCrearRemito}
          canCrearDetalle={canCrearDetalle}
          canConfirmarRemito={canConfirmarRemito}
          canAjustarStock={canAjustarStock}
          onStartOperacion={handleStartOperacion}
        />
      )}

      {activeTab === "operar" && (canVerRemito || canCrearRemito) && (
        <OperarStockTab
          key={defaultOperacion}
          defaultOperacion={defaultOperacion}
          canVerRemito={canVerRemito}
          canCrearRemito={canCrearRemito}
          canConfirmarRemito={canConfirmarRemito}
          canAnularRemito={canAnularRemito}
          canVerDetalle={canVerDetalle}
          canCrearDetalle={canCrearDetalle}
          canBorrarDetalle={canBorrarDetalle}
          canVerOrdenCompra={canVerOrdenCompra}
          canCrearOrdenCompra={canCrearOrdenCompra}
          canCrearInsumo={canCrearInsumo}
          onGoToStock={canVerStock ? () => setSelectedTab("stock") : undefined}
        />
      )}

      {activeTab === "catalogo" && canVerInsumo && (
        <CatalogoInsumosTab
          canCrearInsumo={canCrearInsumo}
          canEditarInsumo={canEditarInsumo}
          canCambiarEstadoInsumo={canCambiarEstadoInsumo}
        />
      )}

      {activeTab === "movimientos" && canVerMovimientos && (
        <MovimientosInsumosTab />
      )}
    </div>
  );
}
