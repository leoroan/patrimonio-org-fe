// Pestaña de Stock actual en Modo Fácil: filtros rápidos, accesos a remitos y ajuste de inventario inline.
import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useEmpleado,
  useInsumo,
  useStockInsumo,
  useUbicacion,
} from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { PERMISOS } from "@/domain/permissions";
import { TIPO_AJUSTE_STOCK_OPTIONS } from "@/domain";
import { extractErrorMessage, getEntityId } from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
import Pagination from "@/components/base/Pagination";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import SearchableSelect from "@/components/base/SearchableSelect";
import EntregaRapidaInsumoModal from "@/pages/explorer/insumos/EntregaRapidaInsumoModal";
import {
  formatEmpleadoNombre,
  formatInsumoNombre,
  formatUbicacionNombre,
  invalidateInsumosCaches,
} from "@/pages/explorer/insumos/insumosEasyUtils";
import { confirmAction, showError, showSuccess } from "@/utils/alerts";

const INITIAL_AJUSTE_FORM = {
  insumoId: "",
  ubicacionId: "",
  tipoAjuste: "AJUSTE_POSITIVO",
  cantidad: "",
  empleadoId: "",
  motivo: "",
};

export default function StockActualTab({
  canCrearRemito,
  canCrearDetalle,
  canConfirmarRemito,
  canAjustarStock,
  onStartOperacion,
}) {
  const { can } = useAuth();
  const canVerInsumo = can(PERMISOS.INSUMO.VER);
  const canVerUbicacion = can(PERMISOS.UBICACION.VER);
  const canVerEmpleado = can(PERMISOS.EMPLEADO.VER);
  const canEntregaRapida = Boolean(
    canCrearRemito && canCrearDetalle && canConfirmarRemito,
  );

  const queryClient = useQueryClient();
  const stock = useStockInsumo({
    autoFetch: true,
    initialParams: { page: 1, limit: 10 },
  });
  const insumos = useInsumo({
    autoFetch: canVerInsumo,
    initialParams: { noPagination: true },
  });
  const ubicaciones = useUbicacion({
    autoFetch: canVerUbicacion,
    initialParams: { noPagination: true },
  });
  const [showAjusteForm, setShowAjusteForm] = useState(false);
  const empleados = useEmpleado({
    autoFetch: showAjusteForm && canVerEmpleado,
    initialParams: { noPagination: true },
  });

  const [filtroModo, setFiltroModo] = useState("todos");
  const [filtroUbicacionId, setFiltroUbicacionId] = useState("");
  const [filtroInsumoId, setFiltroInsumoId] = useState("");
  const [ajusteForm, setAjusteForm] = useState(INITIAL_AJUSTE_FORM);
  const [formError, setFormError] = useState("");
  const [entregaRow, setEntregaRow] = useState(null);

  const insumosById = useMemo(() => {
    const map = new Map();
    for (const item of insumos.data) map.set(String(getEntityId(item)), item);
    return map;
  }, [insumos.data]);

  const ubicacionesById = useMemo(() => {
    const map = new Map();
    for (const item of ubicaciones.data) {
      map.set(String(getEntityId(item)), item);
    }
    return map;
  }, [ubicaciones.data]);

  const insumosOptions = useMemo(
    () =>
      insumos.data.map((ins) => {
        const id = getEntityId(ins);
        return {
          value: String(id),
          label: formatInsumoNombre(ins, id),
        };
      }),
    [insumos.data],
  );

  const ubicacionesOptions = useMemo(
    () =>
      ubicaciones.data.map((ub) => {
        const id = getEntityId(ub);
        return {
          value: String(id),
          label: formatUbicacionNombre(ub, id),
        };
      }),
    [ubicaciones.data],
  );

  const empleadosOptions = useMemo(
    () =>
      empleados.data.map((emp) => {
        const id = getEntityId(emp);
        return {
          value: String(id),
          label: formatEmpleadoNombre(emp, id),
        };
      }),
    [empleados.data],
  );

  function recargarVista() {
    if (filtroModo === "bajo-minimo") {
      return stock.fetchBajoMinimo().catch(() => {});
    }
    return stock.fetchAll(undefined, { force: true }).catch(() => {});
  }

  function handleTodoElStock() {
    setFiltroModo("todos");
    setFiltroUbicacionId("");
    setFiltroInsumoId("");
    stock
      .setFilters({ ubicacionId: undefined, insumoId: undefined })
      .catch(() => {});
  }

  function handleBajoMinimo() {
    setFiltroModo("bajo-minimo");
    setFiltroUbicacionId("");
    setFiltroInsumoId("");
    stock.fetchBajoMinimo().catch(() => {});
  }

  function handleFiltroUbicacion(ubicacionId) {
    setFiltroModo(ubicacionId ? "ubicacion" : "todos");
    setFiltroUbicacionId(ubicacionId);
    setFiltroInsumoId("");
    stock
      .setFilters({
        ubicacionId: ubicacionId || undefined,
        insumoId: undefined,
      })
      .catch(() => {});
  }

  function handleFiltroInsumo(insumoId) {
    setFiltroModo(insumoId ? "insumo" : "todos");
    setFiltroInsumoId(insumoId);
    setFiltroUbicacionId("");
    stock
      .setFilters({
        insumoId: insumoId || undefined,
        ubicacionId: undefined,
      })
      .catch(() => {});
  }

  function handleCerrarAjuste() {
    setAjusteForm(INITIAL_AJUSTE_FORM);
    setFormError("");
    setShowAjusteForm(false);
  }

  async function handleSubmitAjuste(event) {
    event.preventDefault();
    setFormError("");

    const cantidad = Number(ajusteForm.cantidad);
    if (Number.isNaN(cantidad) || cantidad <= 0) {
      setFormError("La cantidad debe ser un número mayor a 0.");
      return;
    }

    const motivo = ajusteForm.motivo.trim();
    if (!motivo) {
      setFormError("El motivo del ajuste es obligatorio.");
      return;
    }

    const esNegativo = ajusteForm.tipoAjuste === "AJUSTE_NEGATIVO";
    const ok = await confirmAction({
      title: esNegativo
        ? "¿Confirmar ajuste negativo de stock?"
        : "¿Confirmar ajuste positivo de stock?",
      text: `Se registrará un ${
        esNegativo ? "descuento" : "incremento"
      } trazado de ${cantidad} unidad(es).`,
      confirmText: "Sí, registrar ajuste",
      icon: esNegativo ? "warning" : "question",
      danger: esNegativo,
    });
    if (!ok) return;

    const payload = {
      insumoId: Number(ajusteForm.insumoId) || ajusteForm.insumoId,
      ubicacionId: Number(ajusteForm.ubicacionId) || ajusteForm.ubicacionId,
      tipoAjuste: ajusteForm.tipoAjuste,
      cantidad,
      empleadoId: Number(ajusteForm.empleadoId) || ajusteForm.empleadoId,
      motivo,
    };

    try {
      await stock.ajustar(payload);
      await invalidateInsumosCaches(queryClient);
      showSuccess("Ajuste de stock registrado correctamente");
      handleCerrarAjuste();
      await recargarVista();
    } catch (err) {
      showError("Error al ajustar stock", extractErrorMessage(err));
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-outline-variant bg-surface p-3.5">
        <div className="space-y-0.5">
          <h3 className="text-xs font-semibold text-on-surface">
            Acciones rápidas de stock
          </h3>
          <p className="text-[11px] text-on-surface-variant">
            Iniciá un remito de ingreso o entrega, o registrá una corrección por
            recuento físico.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canCrearRemito && (
            <>
              <button
                type="button"
                onClick={() => onStartOperacion("INGRESO")}
                className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
              >
                <i className="bi bi-box-arrow-in-down" aria-hidden="true" />
                <span>+ Ingresar stock</span>
              </button>
              <button
                type="button"
                onClick={() => onStartOperacion("ENTREGA")}
                className="inline-flex h-9 items-center gap-1.5 rounded border border-primary bg-primary-container px-3.5 text-xs font-semibold text-primary hover:opacity-90 focus-ring"
              >
                <i className="bi bi-arrow-left-right" aria-hidden="true" />
                <span>Remito / Traslado</span>
              </button>
            </>
          )}
          {canAjustarStock && (
            <button
              type="button"
              onClick={() => {
                if (showAjusteForm) handleCerrarAjuste();
                else setShowAjusteForm(true);
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
            >
              <i className="bi bi-sliders" aria-hidden="true" />
              <span>
                {showAjusteForm ? "Cerrar ajuste" : "Ajuste de inventario"}
              </span>
            </button>
          )}
        </div>
      </div>

      <ErrorMessage message={formError || extractErrorMessage(stock.error)} />

      {showAjusteForm && canAjustarStock && (
        <SectionCard
          title="Ajuste de inventario (recuento físico)"
          subtitle="Registrá diferencias positivas o negativas con respaldo de empleado y motivo."
          focusKey="easy-ajuste-stock"
          actions={
            <button
              type="button"
              onClick={handleCerrarAjuste}
              className="rounded border border-outline bg-surface px-2 py-1 text-xs"
            >
              Cerrar
            </button>
          }
        >
          <form
            onSubmit={handleSubmitAjuste}
            className="grid gap-3 md:grid-cols-4"
          >
            <SearchableSelect
              value={ajusteForm.insumoId}
              onChange={(val) =>
                setAjusteForm((prev) => ({ ...prev, insumoId: val }))
              }
              options={insumosOptions}
              placeholder="Insumo *"
              emptyMessage="Sin insumos coincidentes"
              required
            />
            <SearchableSelect
              value={ajusteForm.ubicacionId}
              onChange={(val) =>
                setAjusteForm((prev) => ({ ...prev, ubicacionId: val }))
              }
              options={ubicacionesOptions}
              placeholder="Ubicación *"
              emptyMessage="Sin ubicaciones coincidentes"
              required
            />
            <select
              value={ajusteForm.tipoAjuste}
              onChange={(e) =>
                setAjusteForm((prev) => ({
                  ...prev,
                  tipoAjuste: e.target.value,
                }))
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            >
              {TIPO_AJUSTE_STOCK_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <input
              type="number"
              min={1}
              step={1}
              placeholder="Cantidad *"
              value={ajusteForm.cantidad}
              onChange={(e) =>
                setAjusteForm((prev) => ({ ...prev, cantidad: e.target.value }))
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            />
            <SearchableSelect
              value={ajusteForm.empleadoId}
              onChange={(val) =>
                setAjusteForm((prev) => ({ ...prev, empleadoId: val }))
              }
              options={empleadosOptions}
              placeholder={
                empleados.loading
                  ? "Cargando empleados..."
                  : "Empleado responsable *"
              }
              emptyMessage="Sin empleados coincidentes"
              required
            />
            <input
              placeholder="Motivo del ajuste *"
              value={ajusteForm.motivo}
              onChange={(e) =>
                setAjusteForm((prev) => ({ ...prev, motivo: e.target.value }))
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs md:col-span-2"
              required
            />
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={stock.mutating}
                className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                {stock.mutating && <ButtonSpinner />}
                <span>
                  {stock.mutating ? "Registrando..." : "Registrar ajuste"}
                </span>
              </button>
              <button
                type="button"
                onClick={handleCerrarAjuste}
                className="h-9 rounded border border-outline bg-surface px-3 text-xs"
              >
                Cancelar
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      <SectionCard
        title="Existencias por ubicación"
        subtitle={`${stock.pagination?.total ?? stock.data.length} registros`}
      >
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleTodoElStock}
            className={`h-9 rounded border px-3 text-xs ${
              filtroModo === "todos"
                ? "border-primary bg-primary-container font-semibold text-primary"
                : "border-outline bg-surface"
            }`}
          >
            Todo el stock
          </button>
          <button
            type="button"
            onClick={handleBajoMinimo}
            className={`h-9 rounded border px-3 text-xs ${
              filtroModo === "bajo-minimo"
                ? "border-error/40 bg-error/10 font-semibold text-error"
                : "border-outline bg-surface"
            }`}
          >
            Solo bajo mínimo
          </button>
          {canVerUbicacion && (
            <SearchableSelect
              value={filtroUbicacionId}
              onChange={handleFiltroUbicacion}
              options={ubicacionesOptions}
              placeholder="Filtrar por ubicación"
              emptyMessage="Sin ubicaciones coincidentes"
              className="w-52"
            />
          )}
          {canVerInsumo && (
            <SearchableSelect
              value={filtroInsumoId}
              onChange={handleFiltroInsumo}
              options={insumosOptions}
              placeholder="Filtrar por insumo"
              emptyMessage="Sin insumos coincidentes"
              className="w-60"
            />
          )}
        </div>

        <DataTable
          rows={stock.data}
          loading={stock.loading}
          emptyMessage="No hay registros de stock para el filtro seleccionado."
          columns={[
            {
              key: "insumoId",
              header: "Insumo",
              render: (r) => {
                const insumo =
                  r.insumo ?? insumosById.get(String(r.insumoId ?? ""));
                if (!insumo) return r.insumoId ? `#${r.insumoId}` : "—";
                return (
                  <div>
                    <div className="font-medium">{insumo.nombre}</div>
                    <div className="font-mono text-[11px] text-on-surface-variant">
                      {insumo.codigo}
                    </div>
                  </div>
                );
              },
            },
            {
              key: "ubicacionId",
              header: "Ubicación",
              render: (r) =>
                formatUbicacionNombre(
                  r.ubicacion ?? ubicacionesById.get(String(r.ubicacionId ?? "")),
                  r.ubicacionId,
                ),
            },
            {
              key: "cantidad",
              header: "Cantidad",
              render: (r) => {
                const insumo =
                  r.insumo ?? insumosById.get(String(r.insumoId ?? ""));
                return (
                  <span className="font-semibold">
                    {r.cantidad ?? 0} {insumo?.unidadMedida || ""}
                  </span>
                );
              },
            },
            {
              key: "stockMinimo",
              header: "Stock mínimo",
              render: (r) => {
                const insumo =
                  r.insumo ?? insumosById.get(String(r.insumoId ?? ""));
                return Number(r.stockMinimo ?? insumo?.stockMinimo ?? 0);
              },
            },
            {
              key: "estado",
              header: "Estado",
              render: (r) => {
                const insumo =
                  r.insumo ?? insumosById.get(String(r.insumoId ?? ""));
                const cantidad = Number(r.cantidad ?? 0);
                const stockMinimo = Number(
                  r.stockMinimo ?? insumo?.stockMinimo ?? 0,
                );
                const bajoMinimo = stockMinimo > 0 && cantidad <= stockMinimo;
                return bajoMinimo ? (
                  <span className="rounded-full border border-error/30 bg-error/10 px-2 py-0.5 text-[11px] font-medium text-error">
                    Bajo mínimo
                  </span>
                ) : (
                  <span className="rounded-full border border-primary/30 bg-primary-container px-2 py-0.5 text-[11px] font-medium text-primary">
                    Normal
                  </span>
                );
              },
            },
          ]}
          renderActions={
            canEntregaRapida
              ? (r) => {
                  const disponible = Number(r.cantidad ?? 0);
                  if (disponible <= 0) return null;
                  const enrichedRow = {
                    ...r,
                    insumo:
                      r.insumo ?? insumosById.get(String(r.insumoId ?? "")),
                    ubicacion:
                      r.ubicacion ??
                      ubicacionesById.get(String(r.ubicacionId ?? "")),
                  };
                  return (
                    <button
                      type="button"
                      onClick={() => setEntregaRow(enrichedRow)}
                      className="inline-flex items-center gap-1 rounded border border-primary bg-primary-container px-2.5 py-1 text-xs font-semibold text-primary hover:opacity-90 focus-ring"
                    >
                      <i className="bi bi-send" aria-hidden="true" />
                      <span>Entregar</span>
                    </button>
                  );
                }
              : undefined
          }
        />
        <Pagination
          pagination={stock.pagination}
          onPageChange={stock.setPage}
          onLimitChange={stock.setLimit}
          loading={stock.loading}
        />
      </SectionCard>

      <EntregaRapidaInsumoModal
        open={Boolean(entregaRow)}
        stockRow={entregaRow}
        onClose={() => setEntregaRow(null)}
        onSuccess={() => {
          recargarVista();
        }}
      />
    </div>
  );
}
