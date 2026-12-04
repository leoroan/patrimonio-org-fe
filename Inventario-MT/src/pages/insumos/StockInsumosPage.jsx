// Consulta de stock de insumos por ubicación con alertas de bajo mínimo y ajuste trazado.
import { useState } from "react";
import {
  useEmpleado,
  useInsumo,
  useStockInsumo,
  useUbicacion,
} from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import { TIPO_AJUSTE_STOCK_OPTIONS } from "@/domain";
import { extractErrorMessage, getEntityId } from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
import Pagination from "@/components/base/Pagination";
import { confirmAction, showError, showSuccess } from "@/utils/alerts";

const INITIAL_AJUSTE_FORM = {
  insumoId: "",
  ubicacionId: "",
  tipoAjuste: "AJUSTE_POSITIVO",
  cantidad: "",
  empleadoId: "",
  motivo: "",
};

export function Component() {
  const { can } = useAuth();
  const stock = useStockInsumo({
    autoFetch: true,
    initialParams: { page: 1, limit: 10 },
  });
  const insumos = useInsumo({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const ubicaciones = useUbicacion({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const empleados = useEmpleado({
    autoFetch: true,
    initialParams: { noPagination: true },
  });

  const [filtroModo, setFiltroModo] = useState("todos");
  const [filtroUbicacionId, setFiltroUbicacionId] = useState("");
  const [filtroInsumoId, setFiltroInsumoId] = useState("");

  const [ajusteForm, setAjusteForm] = useState(INITIAL_AJUSTE_FORM);
  const [formError, setFormError] = useState("");

  function recargarStockActual() {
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

  async function handleAjustarStock(event) {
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
      showSuccess("Ajuste de stock registrado correctamente");
      setAjusteForm(INITIAL_AJUSTE_FORM);
      await recargarStockActual();
    } catch (err) {
      showError("Error al ajustar stock", extractErrorMessage(err));
    }
  }

  function getInsumoInfo(row) {
    if (row.insumo) return row.insumo;
    return (
      insumos.data.find(
        (i) => String(getEntityId(i)) === String(row.insumoId),
      ) || null
    );
  }

  function getUbicacionNombre(row) {
    if (row.ubicacion?.nombre) return row.ubicacion.nombre;
    const found = ubicaciones.data.find(
      (u) => String(getEntityId(u)) === String(row.ubicacionId),
    );
    return found?.nombre || (row.ubicacionId ? `#${row.ubicacionId}` : "—");
  }

  function getEmpleadoLabel(emp) {
    const nombre = [emp.apellido, emp.nombre].filter(Boolean).join(", ");
    return nombre || emp.legajo || `#${getEntityId(emp)}`;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Insumos"
        title="Stock de Insumos"
        description="Existencias consolidadas por ubicación, alertas de stock bajo mínimo y ajustes trazados."
        backTo="/panel"
        backLabel="Panel de dominio"
        actions={
          <>
            <button
              type="button"
              onClick={handleTodoElStock}
              className={`rounded border px-3 py-1.5 text-xs ${
                filtroModo === "todos"
                  ? "border-primary bg-primary-container text-primary font-semibold"
                  : "border-outline bg-surface"
              }`}
            >
              Todo el stock
            </button>
            <button
              type="button"
              onClick={handleBajoMinimo}
              className={`rounded border px-3 py-1.5 text-xs ${
                filtroModo === "bajo-minimo"
                  ? "border-error/40 bg-error/10 text-error font-semibold"
                  : "border-outline bg-surface"
              }`}
            >
              Bajo mínimo
            </button>
            <select
              aria-label="Filtrar por ubicación"
              value={filtroUbicacionId}
              onChange={(e) => handleFiltroUbicacion(e.target.value)}
              className="h-8 rounded border border-outline bg-surface px-2 text-xs"
            >
              <option value="">Todas las ubicaciones</option>
              {ubicaciones.data.map((u) => {
                const uId = getEntityId(u);
                return (
                  <option key={uId} value={uId}>
                    {u.nombre}
                  </option>
                );
              })}
            </select>
            <select
              aria-label="Filtrar por insumo"
              value={filtroInsumoId}
              onChange={(e) => handleFiltroInsumo(e.target.value)}
              className="h-8 rounded border border-outline bg-surface px-2 text-xs"
            >
              <option value="">Todos los insumos</option>
              {insumos.data.map((i) => {
                const iId = getEntityId(i);
                return (
                  <option key={iId} value={iId}>
                    {i.codigo} — {i.nombre}
                  </option>
                );
              })}
            </select>
          </>
        }
      />

      <ErrorMessage message={formError || extractErrorMessage(stock.error)} />
      {stock.loading && <LoadingSpinner label="Actualizando stock..." />}

      {can(permiso(ACCIONES.EDITAR, RECURSOS.STOCK_INSUMO)) && (
        <SectionCard
          title="Ajuste trazado de stock"
          subtitle="Registra un ajuste positivo o negativo con respaldo de empleado y motivo."
        >
          <form
            onSubmit={handleAjustarStock}
            className="grid gap-3 md:grid-cols-4"
          >
            <select
              value={ajusteForm.insumoId}
              onChange={(e) =>
                setAjusteForm({ ...ajusteForm, insumoId: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            >
              <option value="">Insumo *</option>
              {insumos.data.map((i) => {
                const iId = getEntityId(i);
                return (
                  <option key={iId} value={iId}>
                    {i.codigo} — {i.nombre}
                  </option>
                );
              })}
            </select>
            <select
              value={ajusteForm.ubicacionId}
              onChange={(e) =>
                setAjusteForm({ ...ajusteForm, ubicacionId: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            >
              <option value="">Ubicación *</option>
              {ubicaciones.data.map((u) => {
                const uId = getEntityId(u);
                return (
                  <option key={uId} value={uId}>
                    {u.nombre}
                  </option>
                );
              })}
            </select>
            <select
              value={ajusteForm.tipoAjuste}
              onChange={(e) =>
                setAjusteForm({ ...ajusteForm, tipoAjuste: e.target.value })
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
              placeholder="Cantidad *"
              value={ajusteForm.cantidad}
              onChange={(e) =>
                setAjusteForm({ ...ajusteForm, cantidad: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            />
            <select
              value={ajusteForm.empleadoId}
              onChange={(e) =>
                setAjusteForm({ ...ajusteForm, empleadoId: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            >
              <option value="">Empleado responsable *</option>
              {empleados.data.map((emp) => {
                const empId = getEntityId(emp);
                return (
                  <option key={empId} value={empId}>
                    {getEmpleadoLabel(emp)}
                  </option>
                );
              })}
            </select>
            <input
              placeholder="Motivo del ajuste *"
              value={ajusteForm.motivo}
              onChange={(e) =>
                setAjusteForm({ ...ajusteForm, motivo: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs md:col-span-2"
              required
            />
            <button
              type="submit"
              className="h-9 rounded bg-primary px-4 text-xs font-semibold text-on-primary"
            >
              Registrar ajuste
            </button>
          </form>
        </SectionCard>
      )}

      <SectionCard
        title="Existencias actuales"
        subtitle={`${stock.pagination?.total ?? stock.data.length} registros`}
      >
        <DataTable
          rows={stock.data}
          emptyMessage="No hay registros de stock para el filtro seleccionado."
          columns={[
            {
              key: "insumoId",
              header: "Insumo",
              render: (r) => {
                const insumo = getInsumoInfo(r);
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
              render: (r) => getUbicacionNombre(r),
            },
            {
              key: "cantidad",
              header: "Cantidad",
              render: (r) => {
                const insumo = getInsumoInfo(r);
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
                const insumo = getInsumoInfo(r);
                const stockMinimo = Number(
                  r.stockMinimo ?? insumo?.stockMinimo ?? 0,
                );
                return stockMinimo;
              },
            },
            {
              key: "estado",
              header: "Estado",
              render: (r) => {
                const insumo = getInsumoInfo(r);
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
        />
        <Pagination
          pagination={stock.pagination}
          onPageChange={stock.setPage}
          onLimitChange={stock.setLimit}
          loading={stock.loading}
        />
      </SectionCard>
    </div>
  );
}
