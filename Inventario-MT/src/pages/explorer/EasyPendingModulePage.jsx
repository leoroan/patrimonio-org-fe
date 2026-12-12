// Vistas operativas ligeras para módulos de Modo Fácil en expansión gradual (Movimientos, Altas/Bajas, Mantenimiento e Historia).
import { useMemo, useState } from "react";
import { Link, useLocation } from "react-router";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  TIPOS_OPERACION_PATRIMONIAL_BADGE_CLASSES,
  TIPOS_OPERACION_PATRIMONIAL_LABELS,
} from "@/domain/patrimonioConstants";
import { queryKeys } from "@/lib/queryClient";
import {
  extractErrorMessage,
  formatDateValue,
  getEntityId,
} from "@/lib/formatters";
import {
  movimientoBienService,
  remitoService,
  reparacionBienService,
} from "@/services";
import {
  ModalComprobantePdf,
  ModalDevolucionPatrimonial,
  ModalEntregaPatrimonial,
} from "@/features/comprobantes";
import { EASY_MODULES, normalizeCollection } from "@/features/ui-mode";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import BienQuickModal from "@/components/Explorer/BienQuickModal";

const RECENT_SLICE_PARAMS = Object.freeze({ page: 1, limit: 10 });

export function Component() {
  const location = useLocation();
  const { can } = useAuth();

  const activeModule = useMemo(
    () =>
      EASY_MODULES.find(
        (mod) => mod.id !== "buscar" && location.pathname.startsWith(mod.to),
      ) ?? EASY_MODULES[0],
    [location.pathname],
  );

  const [entregaOpen, setEntregaOpen] = useState(false);
  const [entregaBien, setEntregaBien] = useState(null);
  const [devolucionState, setDevolucionState] = useState(null);
  const [pdfModalState, setPdfModalState] = useState(null);
  const [quickBienTarget, setQuickBienTarget] = useState(null);

  const canCrearAsignacion = can(permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION));
  const canVerRemito = can(permiso(ACCIONES.VER, RECURSOS.REMITO));
  const canVerAsignacion = can(permiso(ACCIONES.VER, RECURSOS.ASIGNACION));
  const canVerReparacion = can(permiso(ACCIONES.VER, RECURSOS.REPARACION_BIEN));
  const canVerMovimientos = can(
    permiso(ACCIONES.VER, RECURSOS.MOVIMIENTO_BIEN),
  );
  const canVerAuditoria = can(permiso(ACCIONES.VER, RECURSOS.AUDITORIA));
  const canVerBien = can(permiso(ACCIONES.VER, RECURSOS.BIEN));
  const canVerCategoria = can(permiso(ACCIONES.VER, RECURSOS.CATEGORIA_BIEN));
  const canVerOrdenCompra = can(permiso(ACCIONES.VER, RECURSOS.ORDEN_COMPRA));

  const remitosQuery = useQuery({
    queryKey: queryKeys.list("remito", RECENT_SLICE_PARAMS, "getAll"),
    queryFn: ({ signal }) =>
      remitoService.getAll(RECENT_SLICE_PARAMS, { signal }),
    enabled: activeModule.id === "movimientos" && canVerRemito,
  });

  const reparacionesQuery = useQuery({
    queryKey: queryKeys.list(
      "reparacionbien",
      RECENT_SLICE_PARAMS,
      "getAbiertas",
    ),
    queryFn: ({ signal }) =>
      reparacionBienService.getAbiertas(RECENT_SLICE_PARAMS, { signal }),
    enabled: activeModule.id === "mantenimiento" && canVerReparacion,
  });

  const movimientosQuery = useQuery({
    queryKey: queryKeys.list("movimientobien", RECENT_SLICE_PARAMS, "getAll"),
    queryFn: ({ signal }) =>
      movimientoBienService.getAll(RECENT_SLICE_PARAMS, { signal }),
    enabled: activeModule.id === "historial" && canVerMovimientos,
  });

  const remitosItems = useMemo(
    () => normalizeCollection(remitosQuery.data).items,
    [remitosQuery.data],
  );
  const reparacionesItems = useMemo(
    () => normalizeCollection(reparacionesQuery.data).items,
    [reparacionesQuery.data],
  );
  const movimientosItems = useMemo(
    () => normalizeCollection(movimientosQuery.data).items,
    [movimientosQuery.data],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Modo Fácil · Acceso operativo"
        title={activeModule.label}
        description={activeModule.description}
        backTo="/facil"
        backLabel="Volver al inicio fácil"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {activeModule.id === "movimientos" && canCrearAsignacion && (
              <button
                type="button"
                onClick={() => {
                  setEntregaBien(null);
                  setEntregaOpen(true);
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
              >
                <span aria-hidden="true" className="bi bi-plus-circle" />
                <span>Nueva entrega / asignación</span>
              </button>
            )}

            {activeModule.fallbackLegacyTo &&
              (!activeModule.fallbackPermiso ||
                can(activeModule.fallbackPermiso)) && (
                <Link
                  to={activeModule.fallbackLegacyTo}
                  className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                >
                  <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
                  <span>Abrir gestión avanzada completa</span>
                </Link>
              )}
          </div>
        }
      />

      {activeModule.id === "movimientos" && (
        <>
          <SectionCard
            title="Operaciones rápidas de entrega y devolución"
            subtitle="Emití entregas con comprobante PDF o buscá un equipo asignado para registrar su retiro."
          >
            <div className="flex flex-wrap items-center gap-2.5">
              {canCrearAsignacion && (
                <button
                  type="button"
                  onClick={() => {
                    setEntregaBien(null);
                    setEntregaOpen(true);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
                >
                  <i className="bi bi-arrow-right-circle" aria-hidden="true" />
                  <span>Registrar entrega patrimonial</span>
                </button>
              )}

              <Link
                to="/facil"
                className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
              >
                <i className="bi bi-search" aria-hidden="true" />
                <span>Buscar bien o empleado para retirar</span>
              </Link>

              {canVerAsignacion && (
                <Link
                  to="/inventario/operaciones"
                  className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                >
                  <i className="bi bi-list-check" aria-hidden="true" />
                  <span>Ver padrón de asignaciones vigentes</span>
                </Link>
              )}

              {canVerRemito && (
                <Link
                  to="/trazabilidad/remitos"
                  className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                >
                  <i className="bi bi-file-earmark-text" aria-hidden="true" />
                  <span>Padrón completo de remitos</span>
                </Link>
              )}
            </div>
          </SectionCard>

          {canVerRemito && (
            <SectionCard
              title="Últimos comprobantes emitidos"
              subtitle="Acceso directo a la previsualización e impresión PDF de los 10 remitos más recientes."
            >
              {remitosQuery.isLoading ? (
                <LoadingSpinner label="Consultando últimos remitos..." />
              ) : remitosQuery.error ? (
                <ErrorMessage
                  message={extractErrorMessage(remitosQuery.error)}
                />
              ) : remitosItems.length === 0 ? (
                <p className="text-xs text-on-surface-variant">
                  Todavía no hay remitos patrimoniales registrados.
                </p>
              ) : (
                <ul className="divide-y divide-outline-variant text-xs">
                  {remitosItems.map((rem) => {
                    const remId = getEntityId(rem);
                    return (
                      <li
                        key={remId}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                      >
                        <div className="space-y-0.5">
                          <p className="font-semibold text-on-surface tabular-nums">
                            {rem.numero ||
                              rem.numeroRemito ||
                              `Remito #${remId}`}
                            {rem.estado ? ` · ${rem.estado}` : ""}
                          </p>
                          <p className="text-on-surface-variant tabular-nums">
                            Fecha:{" "}
                            {formatDateValue(
                              rem.fecha ?? rem.fechaEmision ?? rem.createdAt,
                            )}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setPdfModalState({
                                remitoId: remId,
                                remito: rem,
                              })
                            }
                            className="inline-flex h-8 items-center gap-1 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                          >
                            <i
                              className="bi bi-file-earmark-pdf text-error"
                              aria-hidden="true"
                            />
                            <span>Ver PDF</span>
                          </button>

                          <Link
                            to={`/trazabilidad/remitos/${remId}`}
                            className="inline-flex h-8 items-center rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                          >
                            Detalle
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </SectionCard>
          )}
        </>
      )}

      {activeModule.id === "mantenimiento" && (
        <SectionCard
          title="Equipos con orden de reparación abierta"
          subtitle="Primeros 10 equipos actualmente en soporte técnico. Usá la vista de operaciones para registrar ingresos o finalizaciones."
          actions={
            <Link
              to="/inventario/operaciones"
              className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
            >
              <i className="bi bi-tools" aria-hidden="true" />
              <span>Gestionar órdenes de reparación</span>
            </Link>
          }
        >
          {reparacionesQuery.isLoading ? (
            <LoadingSpinner label="Consultando órdenes de reparación abiertas..." />
          ) : reparacionesQuery.error ? (
            <ErrorMessage
              message={extractErrorMessage(reparacionesQuery.error)}
            />
          ) : reparacionesItems.length === 0 ? (
            <p className="text-xs text-on-surface-variant">
              No hay órdenes de reparación abiertas en este momento.
            </p>
          ) : (
            <ul className="divide-y divide-outline-variant text-xs">
              {reparacionesItems.map((rep) => {
                const repId = getEntityId(rep);
                const bienId =
                  rep.bienId ?? rep.bien_id ?? getEntityId(rep.bien);
                const bienLabel =
                  rep.bien?.descripcion ||
                  rep.bien?.mtEquipo ||
                  rep.bien?.numeroPatrimonio ||
                  (bienId ? `Bien #${bienId}` : "Equipo");

                return (
                  <li
                    key={repId}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-semibold text-on-surface">
                        {bienLabel}{" "}
                        <span className="rounded border border-warning/40 bg-warning-container px-1.5 py-0.5 text-[10px] font-semibold text-on-warning-container">
                          {rep.estado || "ABIERTA"}
                        </span>
                      </p>
                      <p className="text-on-surface-variant">
                        {[
                          rep.motivo || rep.descripcionFalla || rep.diagnostico,
                          `Ingreso: ${formatDateValue(
                            rep.fechaIngreso ?? rep.createdAt,
                          )}`,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>

                    {bienId && (
                      <button
                        type="button"
                        onClick={() =>
                          setQuickBienTarget(rep.bien || { id: bienId })
                        }
                        className="inline-flex h-8 items-center gap-1 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                      >
                        <i className="bi bi-eye" aria-hidden="true" />
                        <span>Ver equipo</span>
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </SectionCard>
      )}

      {activeModule.id === "altas-bajas" && (
        <SectionCard
          title="Gestión de altas, modificaciones y bajas patrimoniales"
          subtitle="Seleccioná la operación de padrón que necesitás realizar."
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {canVerBien && (
              <Link
                to="/inventario/bienes"
                className="group rounded border border-outline-variant bg-surface-container-low p-4 transition-colors hover:border-outline hover:bg-surface-container focus-ring"
              >
                <p className="flex items-center gap-2 text-sm font-semibold text-on-surface group-hover:text-primary">
                  <i
                    className="bi bi-box-seam text-primary"
                    aria-hidden="true"
                  />
                  <span>Padrón y alta de bienes</span>
                </p>
                <p className="mt-1 text-xs text-on-surface-variant">
                  Registrá nuevos activos, editá atributos técnicos o tramitá
                  bajas patrimoniales.
                </p>
              </Link>
            )}

            {canVerCategoria && (
              <Link
                to="/inventario/categorias"
                className="group rounded border border-outline-variant bg-surface-container-low p-4 transition-colors hover:border-outline hover:bg-surface-container focus-ring"
              >
                <p className="flex items-center gap-2 text-sm font-semibold text-on-surface group-hover:text-primary">
                  <i
                    className="bi bi-diagram-2 text-primary"
                    aria-hidden="true"
                  />
                  <span>Categorías de bien</span>
                </p>
                <p className="mt-1 text-xs text-on-surface-variant">
                  Consultá y organizá la clasificación jerárquica del
                  inventario.
                </p>
              </Link>
            )}

            {canVerOrdenCompra && (
              <Link
                to="/compras/ordenes-compra"
                className="group rounded border border-outline-variant bg-surface-container-low p-4 transition-colors hover:border-outline hover:bg-surface-container focus-ring"
              >
                <p className="flex items-center gap-2 text-sm font-semibold text-on-surface group-hover:text-primary">
                  <i
                    className="bi bi-cart-check text-primary"
                    aria-hidden="true"
                  />
                  <span>Órdenes de compra</span>
                </p>
                <p className="mt-1 text-xs text-on-surface-variant">
                  Vinculá incorporaciones con expedientes y proveedores.
                </p>
              </Link>
            )}
          </div>
        </SectionCard>
      )}

      {activeModule.id === "historial" && (
        <>
          <SectionCard
            title="Accesos de trazabilidad e historia"
            subtitle="Consultá eventos históricos por activo, remito o registro de auditoría."
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <Link
                to="/facil"
                className="inline-flex h-9 items-center gap-1.5 rounded bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
              >
                <i className="bi bi-search" aria-hidden="true" />
                <span>Buscar un bien para ver su ficha 360°</span>
              </Link>

              {canVerMovimientos && (
                <Link
                  to="/trazabilidad/movimientos"
                  className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                >
                  <i className="bi bi-clock-history" aria-hidden="true" />
                  <span>Registro completo de movimientos</span>
                </Link>
              )}

              {canVerAuditoria && (
                <Link
                  to="/acceso/auditoria"
                  className="inline-flex h-9 items-center gap-1.5 rounded border border-outline bg-surface px-3 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                >
                  <i className="bi bi-shield-lock" aria-hidden="true" />
                  <span>Auditoría del sistema</span>
                </Link>
              )}
            </div>
          </SectionCard>

          {canVerMovimientos && (
            <SectionCard
              title="Últimos 10 movimientos patrimoniales"
              subtitle="Eventos recientes registrados de forma inmutable."
            >
              {movimientosQuery.isLoading ? (
                <LoadingSpinner label="Consultando últimos movimientos..." />
              ) : movimientosQuery.error ? (
                <ErrorMessage
                  message={extractErrorMessage(movimientosQuery.error)}
                />
              ) : movimientosItems.length === 0 ? (
                <p className="text-xs text-on-surface-variant">
                  No se registran movimientos patrimoniales todavía.
                </p>
              ) : (
                <ul className="divide-y divide-outline-variant text-xs">
                  {movimientosItems.map((mov) => {
                    const movId = getEntityId(mov);
                    const tipo = String(
                      mov.tipoMovimiento ?? mov.tipoOperacion ?? mov.tipo ?? "",
                    ).toUpperCase();
                    const tipoLabel =
                      TIPOS_OPERACION_PATRIMONIAL_LABELS[tipo] ||
                      tipo ||
                      "Movimiento";
                    const badgeCls =
                      TIPOS_OPERACION_PATRIMONIAL_BADGE_CLASSES[tipo] ||
                      "border border-outline bg-surface-container text-on-surface-variant";
                    const bienId =
                      mov.bienId ?? mov.bien_id ?? getEntityId(mov.bien);
                    const remitoId =
                      mov.remitoId ?? mov.remito_id ?? getEntityId(mov.remito);

                    return (
                      <li
                        key={movId}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold ${badgeCls}`}
                            >
                              {tipoLabel}
                            </span>
                            <span className="font-semibold text-on-surface">
                              {mov.bien?.descripcion ||
                                mov.bien?.mtEquipo ||
                                (bienId ? `Bien #${bienId}` : "Movimiento")}
                            </span>
                            <span className="text-on-surface-variant tabular-nums">
                              {formatDateValue(mov.fecha ?? mov.createdAt)}
                            </span>
                          </div>
                          {(mov.motivo || mov.observaciones) && (
                            <p className="truncate text-on-surface-variant">
                              {mov.motivo || mov.observaciones}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {remitoId && (
                            <button
                              type="button"
                              onClick={() =>
                                setPdfModalState({
                                  remitoId,
                                  movimiento: mov,
                                  bien: mov.bien ?? null,
                                  tipoOperacion: tipo,
                                })
                              }
                              className="inline-flex h-8 items-center gap-1 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                            >
                              <i
                                className="bi bi-file-earmark-pdf text-error"
                                aria-hidden="true"
                              />
                              <span>PDF</span>
                            </button>
                          )}

                          {bienId && (
                            <button
                              type="button"
                              onClick={() =>
                                setQuickBienTarget(mov.bien || { id: bienId })
                              }
                              className="inline-flex h-8 items-center gap-1 rounded border border-outline bg-surface px-2.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
                            >
                              <i className="bi bi-eye" aria-hidden="true" />
                              <span>Bien</span>
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </SectionCard>
          )}
        </>
      )}

      <BienQuickModal
        open={Boolean(quickBienTarget)}
        bienId={quickBienTarget ? getEntityId(quickBienTarget) : null}
        initialBien={quickBienTarget}
        onClose={() => setQuickBienTarget(null)}
        onAssign={(bien) => {
          setQuickBienTarget(null);
          setEntregaBien(bien);
          setEntregaOpen(true);
        }}
        onReturn={({ asignacion, bien }) => {
          setQuickBienTarget(null);
          setDevolucionState({ asignacion, bien });
        }}
        onOpenPdf={(payload) => {
          setQuickBienTarget(null);
          setPdfModalState(payload);
        }}
      />

      <ModalEntregaPatrimonial
        open={entregaOpen}
        onClose={() => {
          setEntregaOpen(false);
          setEntregaBien(null);
        }}
        bienPreseleccionado={entregaBien}
      />

      <ModalDevolucionPatrimonial
        open={Boolean(devolucionState?.asignacion)}
        onClose={() => setDevolucionState(null)}
        asignacion={devolucionState?.asignacion ?? null}
        bien={devolucionState?.bien ?? null}
      />

      <ModalComprobantePdf
        open={Boolean(pdfModalState)}
        onClose={() => setPdfModalState(null)}
        remitoId={pdfModalState?.remitoId ?? null}
        remito={pdfModalState?.remito ?? null}
        asignacion={pdfModalState?.asignacion ?? null}
        movimiento={pdfModalState?.movimiento ?? null}
        bien={pdfModalState?.bien ?? null}
        tipoOperacion={pdfModalState?.tipoOperacion ?? ""}
      />
    </div>
  );
}
