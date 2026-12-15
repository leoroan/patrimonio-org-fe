// Sección de insumos y consumibles para Step 3 del Explorador (oficinas y depósitos/ubicaciones).
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  TIPO_MOVIMIENTO_INSUMO_BADGE_CLASSES,
  TIPO_MOVIMIENTO_INSUMO_LABELS,
} from "@/domain";
import { queryKeys } from "@/lib/queryClient";
import {
  extractErrorMessage,
  formatDateTimeValue,
  getEntityId,
} from "@/lib/formatters";
import {
  insumoService,
  movimientoInsumoService,
  stockInsumoService,
} from "@/services";
import { normalizeCollection } from "@/features/ui-mode/easyCatalog";
import ErrorMessage from "@/components/ErrorMessage";
import {
  CardListSkeleton,
  FetchingBadge,
} from "@/components/Explorer/ExplorerSkeletons";

const FORTY_FIVE_DAYS_MS = 45 * 24 * 60 * 60 * 1000;

const MOV_INSUMO_PARAMS = Object.freeze({
  noPagination: true,
  order: "createdAt",
  direction: "DESC",
});

function parseTimestamp(value) {
  if (!value) return 0;
  const parsed = Date.parse(String(value));
  return Number.isNaN(parsed) ? 0 : parsed;
}

function getIdStr(record, ...keys) {
  if (!record || typeof record !== "object") return "";
  for (const key of keys) {
    const val = record[key];
    if (val === "" || val == null) continue;
    if (typeof val === "object") {
      const nested = getEntityId(val);
      if (nested !== "" && nested != null) return String(nested);
    } else {
      return String(val);
    }
  }
  return "";
}

export default function EspacioInsumosSection({
  ubicacionId = "",
  oficinaId = "",
  isDeposito = false,
  espacioNombre = "",
}) {
  const { can } = useAuth();
  const canVerStock = can(permiso(ACCIONES.VER, RECURSOS.STOCK_INSUMO));
  const canVerMovimientos = can(
    permiso(ACCIONES.VER, RECURSOS.MOVIMIENTO_INSUMO),
  );
  const canVerInsumo = can(permiso(ACCIONES.VER, RECURSOS.INSUMO));

  const [cutoffMs] = useState(() => Date.now() - FORTY_FIVE_DAYS_MS);

  const strUbId = ubicacionId ? String(ubicacionId) : "";
  const strOfiId = oficinaId ? String(oficinaId) : "";
  const isOficina = Boolean(strOfiId);
  const showStockBlock = Boolean(!isOficina && strUbId && canVerStock);
  const showMovBlock = Boolean((isOficina || strUbId) && canVerMovimientos);

  const stockQuery = useQuery({
    queryKey: queryKeys.custom("stockinsumo", "por-ubicacion", strUbId),
    queryFn: ({ signal }) =>
      stockInsumoService
        .getPorUbicacion(strUbId, { signal })
        .catch(() =>
          stockInsumoService.getAll(
            { ubicacionId: strUbId, noPagination: true },
            { signal },
          ),
        ),
    enabled: showStockBlock,
    staleTime: 1000 * 30,
  });

  const movQuery = useQuery({
    queryKey: queryKeys.list("movimientoinsumo", MOV_INSUMO_PARAMS),
    queryFn: ({ signal }) =>
      movimientoInsumoService.getAll(MOV_INSUMO_PARAMS, { signal }),
    enabled: showMovBlock,
    staleTime: 1000 * 30,
  });

  const insumoCatalogQuery = useQuery({
    queryKey: queryKeys.list("insumo", { noPagination: true }),
    queryFn: ({ signal }) =>
      insumoService.getAll({ noPagination: true }, { signal }),
    enabled: Boolean((showStockBlock || showMovBlock) && canVerInsumo),
    staleTime: 1000 * 60 * 5,
  });

  const insumoMap = useMemo(() => {
    const map = new Map();
    for (const ins of normalizeCollection(insumoCatalogQuery.data).items) {
      const id = getEntityId(ins);
      if (id !== "" && id != null) map.set(String(id), ins);
    }
    return map;
  }, [insumoCatalogQuery.data]);

  const stockItems = useMemo(() => {
    if (!showStockBlock) return [];
    return normalizeCollection(stockQuery.data).items.filter((row) => {
      const rowUbId = getIdStr(row, "ubicacionId", "ubicacion_id", "ubicacion");
      return !rowUbId || rowUbId === strUbId;
    });
  }, [showStockBlock, stockQuery.data, strUbId]);

  const recentMovimientos = useMemo(() => {
    if (!showMovBlock) return [];
    const items = normalizeCollection(movQuery.data).items;
    return items
      .filter((mov) => {
        if (!mov || typeof mov !== "object") return false;
        const ts = parseTimestamp(mov.createdAt ?? mov.created_at ?? mov.fecha);
        if (ts > 0 && ts < cutoffMs) return false;

        const ubAnt = getIdStr(
          mov,
          "ubicacionAnteriorId",
          "ubicacion_anterior_id",
          "ubicacionAnterior",
        );
        const ubNue = getIdStr(
          mov,
          "ubicacionNuevaId",
          "ubicacion_nueva_id",
          "ubicacionNueva",
        );

        if (isOficina) {
          const ofiDest = getIdStr(
            mov,
            "oficinaDestinoId",
            "oficina_destino_id",
            "oficinaDestino",
          );
          if (ofiDest === strOfiId) return true;
          return Boolean(strUbId && (ubAnt === strUbId || ubNue === strUbId));
        }

        return Boolean(strUbId && (ubAnt === strUbId || ubNue === strUbId));
      })
      .sort((a, b) => {
        const tsA = parseTimestamp(a.createdAt ?? a.created_at ?? a.fecha);
        const tsB = parseTimestamp(b.createdAt ?? b.created_at ?? b.fecha);
        return tsB - tsA;
      });
  }, [showMovBlock, movQuery.data, cutoffMs, isOficina, strOfiId, strUbId]);

  if (!canVerStock && !canVerMovimientos) {
    return null;
  }

  if (!showStockBlock && !showMovBlock) {
    return null;
  }

  function resolveInsumoInfo(row) {
    const insId = getIdStr(row, "insumoId", "insumo_id", "insumo");
    const insObj =
      (row.insumo && (row.insumo.nombre || row.insumo.codigo)
        ? row.insumo
        : null) ||
      (insId && insumoMap.get(insId)) ||
      row.insumo ||
      null;
    const label = insObj
      ? [insObj.codigo, insObj.nombre].filter(Boolean).join(" — ") ||
        `Insumo #${insId}`
      : insId
        ? `Insumo #${insId}`
        : "Insumo";
    return {
      insObj,
      label,
      unidad: insObj?.unidadMedida || "UNIDAD",
    };
  }

  return (
    <div className="mt-6 space-y-5 border-t border-outline-variant pt-5">
      {/* Stock actual de insumos (solo Depósito / Ubicación sin oficina) */}
      {showStockBlock && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-on-surface">
                <i
                  className="bi bi-box-seam text-primary"
                  aria-hidden="true"
                />
                <span>
                  Stock actual de insumos{" "}
                  {isDeposito ? "en este depósito" : "en este espacio"}
                </span>
              </h3>
              <p className="text-xs text-on-surface-variant">
                Existencias disponibles de consumibles en{" "}
                {espacioNombre || "esta ubicación"}.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {stockQuery.isFetching && !stockQuery.isLoading && (
                <FetchingBadge />
              )}
              <Link
                to="/facil/insumos"
                className="inline-flex h-8 items-center gap-1.5 rounded border border-primary bg-primary-container px-2.5 text-xs font-semibold text-primary hover:opacity-90 focus-ring"
              >
                <i className="bi bi-box-seam" aria-hidden="true" />
                <span>Ir a Insumos y Stock</span>
              </Link>
            </div>
          </div>

          {stockQuery.isLoading ? (
            <CardListSkeleton
              count={2}
              variant="bien"
              label="Consultando stock de insumos..."
            />
          ) : stockQuery.error ? (
            <ErrorMessage message={extractErrorMessage(stockQuery.error)} />
          ) : stockItems.length === 0 ? (
            <p className="rounded border border-outline-variant bg-surface-container-low p-3 text-xs text-on-surface-variant">
              No hay existencias de insumos registradas en este espacio.
            </p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {stockItems.map((row) => {
                const rowId = getEntityId(row) || `${row.insumoId}-${row.ubicacionId}`;
                const { insObj, label, unidad } = resolveInsumoInfo(row);
                const cantidad = Number(row.cantidad ?? 0);
                const stockMinimo = Number(
                  row.stockMinimo ?? insObj?.stockMinimo ?? 0,
                );
                const bajoMinimo = stockMinimo > 0 && cantidad <= stockMinimo;

                return (
                  <li
                    key={rowId}
                    className="flex items-center justify-between gap-2 rounded border border-outline-variant bg-surface-container-low px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate font-semibold text-on-surface">
                        {label}
                      </p>
                      <p className="text-[11px] text-on-surface-variant">
                        Mínimo: {stockMinimo} {unidad}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="font-semibold text-on-surface tabular-nums">
                        {cantidad} {unidad}
                      </span>
                      {bajoMinimo && (
                        <span className="rounded-full border border-error/30 bg-error/10 px-2 py-0.5 text-[10px] font-semibold text-error">
                          Bajo mínimo
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* Movimientos recientes de insumos (últimos 45 días) */}
      {showMovBlock && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-on-surface">
                <i
                  className="bi bi-arrow-left-right text-primary"
                  aria-hidden="true"
                />
                <span>
                  {isOficina
                    ? "Insumos entregados / movimientos (últimos 45 días)"
                    : "Movimientos de insumos (últimos 45 días)"}
                </span>
              </h3>
              <p className="text-xs text-on-surface-variant">
                {isOficina
                  ? "Últimos movimientos de consumibles registrados para esta oficina."
                  : "Ingresos, entregas, traslados y ajustes recientes en este espacio."}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {movQuery.isFetching && !movQuery.isLoading && <FetchingBadge />}
              {isOficina && (
                <Link
                  to={`/facil/historial?tipo=OFICINA&id=${encodeURIComponent(strOfiId)}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                >
                  <i className="bi bi-clock-history" aria-hidden="true" />
                  <span>Ver historial completo</span>
                </Link>
              )}
            </div>
          </div>

          {movQuery.isLoading ? (
            <CardListSkeleton
              count={2}
              variant="timeline"
              label="Consultando movimientos de insumos..."
            />
          ) : movQuery.error ? (
            <ErrorMessage message={extractErrorMessage(movQuery.error)} />
          ) : recentMovimientos.length === 0 ? (
            <p className="rounded border border-outline-variant bg-surface-container-low p-3 text-xs text-on-surface-variant">
              No se registran movimientos de insumos en los últimos 45 días.
            </p>
          ) : (
            <ul className="space-y-2">
              {recentMovimientos.map((mov) => {
                const movId =
                  getEntityId(mov) ||
                  `${mov.insumoId}-${mov.createdAt ?? mov.fecha}`;
                const tipo = String(
                  mov.tipoMovimiento ?? mov.tipoOperacion ?? "",
                ).toUpperCase();
                const tipoLabel = TIPO_MOVIMIENTO_INSUMO_LABELS[tipo] || tipo;
                const badgeClass =
                  TIPO_MOVIMIENTO_INSUMO_BADGE_CLASSES[tipo] ||
                  "border border-outline bg-surface-container text-on-surface-variant";
                const { label, unidad } = resolveInsumoInfo(mov);
                const remitoNum =
                  mov.remitoInsumo?.numero ||
                  (mov.remitoInsumoId ? `Remito #${mov.remitoInsumoId}` : "");

                return (
                  <li
                    key={movId}
                    className="flex flex-col justify-between gap-2 rounded border border-outline-variant bg-surface-container-low px-3 py-2.5 text-xs sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-block rounded px-2 py-0.5 text-[10px] font-semibold ${badgeClass}`}
                        >
                          {tipoLabel || "Movimiento"}
                        </span>
                        <span className="text-[11px] text-on-surface-variant tabular-nums">
                          {formatDateTimeValue(mov.createdAt ?? mov.fecha)}
                        </span>
                        {remitoNum && (
                          <span className="text-[11px] text-on-surface-variant">
                            · {remitoNum}
                          </span>
                        )}
                      </div>
                      <p className="font-medium text-on-surface">{label}</p>
                      {(mov.observaciones || mov.motivo) && (
                        <p className="text-[11px] text-on-surface-variant">
                          {mov.observaciones || mov.motivo}
                        </p>
                      )}
                    </div>
                    <span className="shrink-0 font-semibold text-on-surface tabular-nums">
                      {mov.cantidad ?? 0} {unidad}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
