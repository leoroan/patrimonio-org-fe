// Bitácora inmutable de movimientos de insumos: consulta de solo lectura con filtros por tipo e insumo.
import { useMemo, useState } from "react";
import { Link } from "react-router";
import {
  useDireccion,
  useEmpleado,
  useInsumo,
  useMovimientoInsumo,
  useOficina,
  useUbicacion,
} from "@/hooks";
import {
  TIPO_MOVIMIENTO_INSUMO_BADGE_CLASSES,
  TIPO_MOVIMIENTO_INSUMO_LABELS,
  TIPO_MOVIMIENTO_INSUMO_OPTIONS,
} from "@/domain";
import {
  extractErrorMessage,
  formatDateTimeValue,
  getEntityId,
} from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
import Pagination from "@/components/base/Pagination";
import SearchableSelect from "@/components/base/SearchableSelect";

function formatInsumoNombre(ins, fallbackId) {
  if (ins) {
    return [ins.codigo, ins.nombre].filter(Boolean).join(" — ") || `#${getEntityId(ins)}`;
  }
  return fallbackId ? `Insumo #${fallbackId}` : "—";
}

function formatUbicacionNombre(ub, fallbackId) {
  if (ub) {
    return ub.nombre || ub.descripcion || ub.codigo || `#${getEntityId(ub)}`;
  }
  return fallbackId ? `#${fallbackId}` : null;
}

function formatEmpleadoNombre(emp, fallbackId) {
  if (emp) {
    const nombre = [emp.apellido, emp.nombre].filter(Boolean).join(", ");
    return nombre || `#${getEntityId(emp)}`;
  }
  return fallbackId ? `#${fallbackId}` : null;
}

export function Component() {
  const movimientos = useMovimientoInsumo({
    autoFetch: true,
    initialParams: { page: 1, limit: 10, order: "createdAt", direction: "DESC" },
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
  const oficinas = useOficina({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const direcciones = useDireccion({
    autoFetch: true,
    initialParams: { noPagination: true },
  });

  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroInsumoId, setFiltroInsumoId] = useState("");

  const insumosById = useMemo(() => {
    const map = new Map();
    for (const item of insumos.data) map.set(String(getEntityId(item)), item);
    return map;
  }, [insumos.data]);

  const insumosOptions = useMemo(
    () =>
      insumos.data.map((ins) => {
        const insId = getEntityId(ins);
        return {
          value: String(insId),
          label: formatInsumoNombre(ins, insId),
        };
      }),
    [insumos.data],
  );

  const ubicacionesById = useMemo(() => {
    const map = new Map();
    for (const item of ubicaciones.data) map.set(String(getEntityId(item)), item);
    return map;
  }, [ubicaciones.data]);

  const empleadosById = useMemo(() => {
    const map = new Map();
    for (const item of empleados.data) map.set(String(getEntityId(item)), item);
    return map;
  }, [empleados.data]);

  const oficinasById = useMemo(() => {
    const map = new Map();
    for (const item of oficinas.data) map.set(String(getEntityId(item)), item);
    return map;
  }, [oficinas.data]);

  const direccionesById = useMemo(() => {
    const map = new Map();
    for (const item of direcciones.data) map.set(String(getEntityId(item)), item);
    return map;
  }, [direcciones.data]);

  const sortedMovimientos = useMemo(() => {
    const parseTs = (row) => {
      const raw = row?.createdAt ?? row?.fecha ?? "";
      const ts = raw ? Date.parse(raw) : Number.NaN;
      return Number.isNaN(ts) ? 0 : ts;
    };
    return [...movimientos.data].sort((a, b) => {
      const diff = parseTs(b) - parseTs(a);
      if (diff !== 0) return diff;
      return (Number(getEntityId(b)) || 0) - (Number(getEntityId(a)) || 0);
    });
  }, [movimientos.data]);

  function handleVerTodos() {
    setFiltroTipo("");
    setFiltroInsumoId("");
    movimientos
      .setFilters({ tipoMovimiento: undefined, insumoId: undefined })
      .catch(() => {});
  }

  function handleFiltrarTipo(tipo) {
    setFiltroTipo(tipo);
    setFiltroInsumoId("");
    movimientos
      .setFilters({
        tipoMovimiento: tipo || undefined,
        insumoId: undefined,
      })
      .catch(() => {});
  }

  function handleFiltrarInsumo(insumoId) {
    setFiltroInsumoId(insumoId);
    setFiltroTipo("");
    movimientos
      .setFilters({
        insumoId: insumoId || undefined,
        tipoMovimiento: undefined,
      })
      .catch(() => {});
  }

  function formatOrigenDestino(r) {
    const origen =
      formatUbicacionNombre(
        r.ubicacionAnterior ??
          ubicacionesById.get(String(r.ubicacionAnteriorId ?? "")),
        r.ubicacionAnteriorId,
      ) ?? "—";

    const destUb = formatUbicacionNombre(
      r.ubicacionNueva ?? ubicacionesById.get(String(r.ubicacionNuevaId ?? "")),
      r.ubicacionNuevaId,
    );
    const destEmp =
      r.empleadoDestino || r.empleadoDestinoId
        ? formatEmpleadoNombre(
            r.empleadoDestino ??
              empleadosById.get(String(r.empleadoDestinoId ?? "")),
            r.empleadoDestinoId,
          )
        : null;
    const destOfi =
      r.oficinaDestino || r.oficinaDestinoId
        ? (r.oficinaDestino?.nombre ??
          oficinasById.get(String(r.oficinaDestinoId ?? ""))?.nombre ??
          `Oficina #${r.oficinaDestinoId}`)
        : null;
    const destDir =
      r.direccionDestino || r.direccionDestinoId
        ? (r.direccionDestino?.nombre ??
          direccionesById.get(String(r.direccionDestinoId ?? ""))?.nombre ??
          `Dirección #${r.direccionDestinoId}`)
        : null;

    const destino = destUb ?? destEmp ?? destOfi ?? destDir ?? "—";
    return `${origen} -> ${destino}`;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Insumos"
        title="Movimientos de insumos"
        description="Historial inmutable de ingresos, entregas, traslados, devoluciones, bajas y ajustes de stock. Solo lectura."
        backTo="/panel"
        backLabel="Panel de dominio"
      />

      <ErrorMessage message={extractErrorMessage(movimientos.error)} />
      {movimientos.loading && (
        <LoadingSpinner label="Consultando movimientos de insumos..." />
      )}

      <SectionCard title="Filtros de consulta">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleVerTodos}
            className={`h-9 rounded border px-3 text-xs ${
              !filtroTipo && !filtroInsumoId
                ? "border-primary bg-primary-container font-semibold text-primary"
                : "border-outline bg-surface"
            }`}
          >
            Todos
          </button>

          <select
            value={filtroTipo}
            onChange={(e) => handleFiltrarTipo(e.target.value)}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          >
            <option value="">Filtrar por tipo de movimiento</option>
            {TIPO_MOVIMIENTO_INSUMO_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <SearchableSelect
            value={filtroInsumoId}
            onChange={(val) => handleFiltrarInsumo(val)}
            options={insumosOptions}
            placeholder="Filtrar por insumo"
            emptyMessage="Sin insumos coincidentes"
            className="w-60"
          />
        </div>
      </SectionCard>

      <SectionCard title="Historial de movimientos (solo lectura)">
        <DataTable
          columns={[
            {
              key: "fecha",
              label: "Fecha y hora",
              render: (r) => formatDateTimeValue(r.createdAt ?? r.fecha),
            },
            {
              key: "tipoMovimiento",
              label: "Tipo",
              render: (r) => {
                const tipo = r.tipoMovimiento ?? r.tipoOperacion ?? "";
                return (
                  <span
                    className={`inline-block rounded px-2 py-0.5 text-[11px] font-medium ${
                      TIPO_MOVIMIENTO_INSUMO_BADGE_CLASSES[tipo] ??
                      "border border-outline bg-surface-container text-on-surface-variant"
                    }`}
                  >
                    {TIPO_MOVIMIENTO_INSUMO_LABELS[tipo] ?? (tipo || "—")}
                  </span>
                );
              },
            },
            {
              key: "insumo",
              label: "Insumo",
              render: (r) =>
                formatInsumoNombre(
                  r.insumo ?? insumosById.get(String(r.insumoId ?? "")),
                  r.insumoId,
                ),
            },
            { key: "cantidad", label: "Cantidad" },
            {
              key: "trayecto",
              label: "Origen -> Destino",
              render: (r) => formatOrigenDestino(r),
            },
            {
              key: "operador",
              label: "Operador",
              render: (r) =>
                formatEmpleadoNombre(
                  r.empleado ??
                    r.operador ??
                    empleadosById.get(String(r.empleadoId ?? "")),
                  r.empleadoId,
                ) ?? "—",
            },
            {
              key: "comprobante",
              label: "Remito / OC",
              render: (r) => {
                const remitoId = r.remitoInsumoId ?? r.remitoInsumo?.id;
                const ocLabel =
                  r.ordenCompra?.numero ||
                  (r.ordenCompraId ? `OC #${r.ordenCompraId}` : null);
                if (remitoId) {
                  return (
                    <span className="flex items-center gap-1">
                      <Link
                        to={`/insumos/remitos/${remitoId}`}
                        className="text-primary underline"
                      >
                        {r.remitoInsumo?.numero || `Remito #${remitoId}`}
                      </Link>
                      {ocLabel ? <span>· {ocLabel}</span> : null}
                    </span>
                  );
                }
                return ocLabel || "—";
              },
            },
            {
              key: "descripcion",
              label: "Descripción",
              render: (r) => r.descripcion || r.observaciones || r.motivo || "—",
            },
          ]}
          rows={sortedMovimientos}
          loading={movimientos.loading}
        />
        <Pagination
          pagination={movimientos.pagination}
          onPageChange={movimientos.setPage}
          onLimitChange={movimientos.setLimit}
          loading={movimientos.loading}
        />
      </SectionCard>
    </div>
  );
}
