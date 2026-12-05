// Detalle documental de remito: renglones validados por tipo de operación, confirmación/anulación y movimientos asociados.
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  useBien,
  useMovimientoBien,
  useRemito,
  useRemitoDetalle,
  useUbicacion,
} from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  ESTADOS_BIEN,
  obtenerErroresRemitoDetalle,
  TIPOS_OPERACION_PATRIMONIAL,
  validarAnulacionRemito,
  validarConfirmacionRemito,
} from "@/domain";
import {
  confirmAction,
  confirmDelete,
  showError,
  showSuccess,
} from "@/utils/alerts";
import {
  extractErrorMessage,
  formatBienOption,
  formatDateValue,
  getEntityId,
} from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
import SearchableSelect from "@/components/base/SearchableSelect";
import DetailSkeleton from "@/components/base/DetailSkeleton";

const INITIAL_DETALLE = {
  bienId: "",
  tipoOperacion: "TRASLADO",
  ubicacionOrigenId: "",
  ubicacionDestinoId: "",
  asignacionAnteriorId: "",
  asignacionNuevaId: "",
  estadoAnterior: "",
  estadoNuevo: "",
  observaciones: "",
};

export function Component() {
  const { can } = useAuth();
  const { id } = useParams();
  const navigate = useNavigate();
  const remito = useRemito();
  const detalles = useRemitoDetalle();
  const movimientos = useMovimientoBien();
  const bienes = useBien({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const ubicaciones = useUbicacion({
    autoFetch: true,
    initialParams: { noPagination: true },
  });

  const bienMap = useMemo(() => {
    const map = new Map();
    for (const b of bienes.data) map.set(String(getEntityId(b)), b);
    return map;
  }, [bienes.data]);

  const bienOptions = useMemo(
    () => bienes.data.map(formatBienOption),
    [bienes.data],
  );

  const ubicacionMap = useMemo(() => {
    const map = new Map();
    for (const u of ubicaciones.data) map.set(String(getEntityId(u)), u);
    return map;
  }, [ubicaciones.data]);

  function renderBienLink(bienId, bienObj) {
    if (!bienId) return "—";
    const b = bienObj || bienMap.get(String(bienId));
    const label = b
      ? [b.numeroPatrimonio || `#${bienId}`, b.descripcion || b.nombre]
          .filter(Boolean)
          .join(" — ")
      : `Bien #${bienId}`;
    return (
      <Link
        to={`/inventario/bienes/${bienId}`}
        className="text-primary underline"
      >
        {label}
      </Link>
    );
  }

  function formatUbicacion(ubicObj, fallbackId) {
    if (ubicObj?.nombre) return ubicObj.nombre;
    const found = fallbackId ? ubicacionMap.get(String(fallbackId)) : null;
    if (found?.nombre) return found.nombre;
    return fallbackId ? `Ubicación #${fallbackId}` : "—";
  }

  const [detalleForm, setDetalleForm] = useState(INITIAL_DETALLE);
  const [motivoAnulacion, setMotivoAnulacion] = useState("");
  const [obsEdicion, setObsEdicion] = useState("");
  const [formError, setFormError] = useState("");

  const { fetchOne } = remito;
  const { fetchPorRemito: fetchDetRemito } = detalles;
  const { fetchPorRemito: fetchMovRemito } = movimientos;

  useEffect(() => {
    if (!id) return;
    fetchOne(id).catch(() => {});
    fetchDetRemito(id).catch(() => {});
    fetchMovRemito(id).catch(() => {});
  }, [id, fetchOne, fetchDetRemito, fetchMovRemito]);

  const reg = remito.item;
  const estadoActual = reg?.estado ?? "PENDIENTE";
  const esPendiente = estadoActual === "PENDIENTE";

  async function handleAgregarDetalle(event) {
    event.preventDefault();
    setFormError("");

    const errores = obtenerErroresRemitoDetalle(detalleForm);
    if (errores.length > 0) {
      setFormError(errores.join(" "));
      return;
    }

    const payload = {
      remitoId: Number(id) || id,
      bienId: Number(detalleForm.bienId) || detalleForm.bienId,
      tipoOperacion: detalleForm.tipoOperacion,
      ...(detalleForm.ubicacionOrigenId
        ? {
            ubicacionOrigenId:
              Number(detalleForm.ubicacionOrigenId) ||
              detalleForm.ubicacionOrigenId,
          }
        : {}),
      ...(detalleForm.ubicacionDestinoId
        ? {
            ubicacionDestinoId:
              Number(detalleForm.ubicacionDestinoId) ||
              detalleForm.ubicacionDestinoId,
          }
        : {}),
      ...(detalleForm.asignacionAnteriorId
        ? {
            asignacionAnteriorId:
              Number(detalleForm.asignacionAnteriorId) ||
              detalleForm.asignacionAnteriorId,
          }
        : {}),
      ...(detalleForm.asignacionNuevaId
        ? {
            asignacionNuevaId:
              Number(detalleForm.asignacionNuevaId) ||
              detalleForm.asignacionNuevaId,
          }
        : {}),
      ...(detalleForm.estadoAnterior
        ? { estadoAnterior: detalleForm.estadoAnterior }
        : {}),
      ...(detalleForm.estadoNuevo
        ? { estadoNuevo: detalleForm.estadoNuevo }
        : {}),
      ...(detalleForm.observaciones.trim()
        ? { observaciones: detalleForm.observaciones.trim() }
        : {}),
    };

    try {
      await detalles.create(payload);
      setDetalleForm(INITIAL_DETALLE);
      await detalles.fetchPorRemito(id);
    } catch {
      // Error gestionado por el hook.
    }
  }

  async function handleConfirmar() {
    setFormError("");
    if (!validarConfirmacionRemito(estadoActual, detalles.data.length)) {
      setFormError(
        "Solo puede confirmarse un remito en estado PENDIENTE con al menos un detalle.",
      );
      return;
    }
    const ok = await confirmAction({
      title: "¿Confirmar remito?",
      text: "Esta acción impactará los movimientos patrimoniales y no podrá revertirse.",
      confirmText: "Sí, confirmar",
    });
    if (!ok) return;
    try {
      await remito.confirmar(id, {});
      await movimientos.fetchPorRemito(id);
      showSuccess("Remito confirmado");
    } catch {
      // Error gestionado por el hook.
    }
  }

  async function handleAnular(event) {
    event.preventDefault();
    setFormError("");
    if (!validarAnulacionRemito(estadoActual, motivoAnulacion)) {
      setFormError(
        "Solo puede anularse un remito PENDIENTE informando el motivo de anulación.",
      );
      return;
    }
    const ok = await confirmAction({
      title: "¿Anular remito?",
      text: "El remito quedará anulado permanentemente.",
      confirmText: "Sí, anular",
      icon: "warning",
      danger: true,
    });
    if (!ok) return;
    try {
      await remito.anular(id, { motivoAnulacion: motivoAnulacion.trim() });
      setMotivoAnulacion("");
      showSuccess("Remito anulado");
    } catch {
      // Error gestionado por el hook.
    }
  }

  if (!reg && !remito.error) {
    return <DetailSkeleton cards={3} />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Trazabilidad documental"
        title={
          reg
            ? `Remito ${reg.numero || `#${id}`} (${estadoActual})`
            : `Remito #${id}`
        }
        description="Administración de renglones de detalle (RemitoDetalle), transiciones de estado del comprobante y movimientos patrimoniales respaldados."
        backTo="/trazabilidad/remitos"
        backLabel="Volver a remitos"
      />

      <ErrorMessage
        message={
          formError ||
          extractErrorMessage(
            remito.error || detalles.error || movimientos.error,
          )
        }
      />
      {remito.loading && <LoadingSpinner label="Procesando remito..." />}

      <SectionCard
        title={`Cabecera del remito — Estado: ${estadoActual}`}
        subtitle={
          esPendiente
            ? "Mientras permanece PENDIENTE admite edición, baja y gestión de renglones."
            : "Comprobante cerrado documentalmente (CONFIRMADO o ANULADO): no admite modificaciones."
        }
      >
        {reg && (
          <dl className="grid gap-3 text-xs md:grid-cols-3">
            <div>
              <dt className="text-on-surface-variant">Número</dt>
              <dd className="font-medium">{reg.numero || "—"}</dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Fecha</dt>
              <dd className="font-medium">
                {formatDateValue(reg.fecha ?? reg.createdAt)}
              </dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Emisor / Receptor</dt>
              <dd className="font-medium">
                {reg.empleadoEmisorId ?? "—"} / {reg.empleadoReceptorId ?? "—"}
              </dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Orden de compra</dt>
              <dd className="font-medium">
                {reg.ordenCompra?.numero ||
                  (reg.ordenCompraId ? `#${reg.ordenCompraId}` : "—")}
              </dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Remito proveedor</dt>
              <dd className="font-medium">{reg.remitoProveedor || "—"}</dd>
            </div>
            <div>
              <dt className="text-on-surface-variant">Observaciones</dt>
              <dd className="font-medium">
                {reg.observaciones || reg.motivoAnulacion || "—"}
              </dd>
            </div>
          </dl>
        )}

        {esPendiente &&
          (can(permiso(ACCIONES.EDITAR, RECURSOS.REMITO)) ||
            can(permiso(ACCIONES.BORRAR, RECURSOS.REMITO))) && (
          <div className="grid gap-3 border-t border-outline-variant pt-3 md:grid-cols-3">
            <div className="flex flex-wrap items-center gap-2">
              {can(permiso(ACCIONES.EDITAR, RECURSOS.REMITO)) && (
                <button
                  type="button"
                  onClick={handleConfirmar}
                  className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
                >
                  Confirmar remito ({detalles.data.length} renglones)
                </button>
              )}
              {can(permiso(ACCIONES.BORRAR, RECURSOS.REMITO)) && (
                <button
                  type="button"
                  onClick={() =>
                    remito
                      .remove(id)
                      .then(() => navigate("/trazabilidad/remitos"))
                      .catch(() => {})
                  }
                  className="rounded border border-error px-3 py-1.5 text-xs text-error"
                >
                  Eliminar borrador
                </button>
              )}
            </div>

            {can(permiso(ACCIONES.EDITAR, RECURSOS.REMITO)) && (
              <form
              onSubmit={(e) => {
                e.preventDefault();
                remito
                  .update(id, { observaciones: obsEdicion.trim() })
                  .then(() => setObsEdicion(""))
                  .catch(() => {});
              }}
              className="flex gap-2"
            >
              <input
                placeholder="Actualizar observaciones"
                value={obsEdicion}
                onChange={(e) => setObsEdicion(e.target.value)}
                className="h-9 flex-1 rounded border border-outline bg-surface px-2 text-xs"
                required
              />
              <button
                type="submit"
                className="rounded border border-outline px-3 py-1.5 text-xs"
              >
                Guardar
              </button>
            </form>
            )}

            {can(permiso(ACCIONES.EDITAR, RECURSOS.REMITO)) && (
              <form onSubmit={handleAnular} className="flex gap-2">
              <input
                placeholder="Motivo de anulación *"
                value={motivoAnulacion}
                onChange={(e) => setMotivoAnulacion(e.target.value)}
                className="h-9 flex-1 rounded border border-outline bg-surface px-2 text-xs"
                required
              />
              <button
                type="submit"
                className="rounded border border-error px-3 py-1.5 text-xs text-error"
              >
                Anular
              </button>
            </form>
            )}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Renglones de detalle (RemitoDetalle)"
        subtitle="Valida campos requeridos por tipoOperacion y coherencia de origen/destino y asignaciones"
      >
        {esPendiente && can(permiso(ACCIONES.CREAR, RECURSOS.REMITO_DETALLE)) && (
          <form
            onSubmit={handleAgregarDetalle}
            className="grid gap-2 md:grid-cols-4"
          >
            <SearchableSelect
              value={detalleForm.bienId}
              onChange={(val) =>
                setDetalleForm({ ...detalleForm, bienId: val })
              }
              options={bienOptions}
              placeholder="Bien * (MT equipo, patrimonio o descripción)"
              required
            />
            <select
              value={detalleForm.tipoOperacion}
              onChange={(e) =>
                setDetalleForm({
                  ...detalleForm,
                  tipoOperacion: e.target.value,
                })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            >
              {TIPOS_OPERACION_PATRIMONIAL.map((op) => (
                <option key={op} value={op}>
                  {op}
                </option>
              ))}
            </select>
            <input
              placeholder="Ubicación origen ID"
              value={detalleForm.ubicacionOrigenId}
              onChange={(e) =>
                setDetalleForm({
                  ...detalleForm,
                  ubicacionOrigenId: e.target.value,
                })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              placeholder="Ubicación destino ID"
              value={detalleForm.ubicacionDestinoId}
              onChange={(e) =>
                setDetalleForm({
                  ...detalleForm,
                  ubicacionDestinoId: e.target.value,
                })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              placeholder="Asignación anterior ID"
              value={detalleForm.asignacionAnteriorId}
              onChange={(e) =>
                setDetalleForm({
                  ...detalleForm,
                  asignacionAnteriorId: e.target.value,
                })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              placeholder="Asignación nueva ID"
              value={detalleForm.asignacionNuevaId}
              onChange={(e) =>
                setDetalleForm({
                  ...detalleForm,
                  asignacionNuevaId: e.target.value,
                })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <select
              value={detalleForm.estadoAnterior}
              onChange={(e) =>
                setDetalleForm({
                  ...detalleForm,
                  estadoAnterior: e.target.value,
                })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            >
              <option value="">Estado anterior (opcional)</option>
              {ESTADOS_BIEN.map((est) => (
                <option key={est} value={est}>
                  {est}
                </option>
              ))}
            </select>
            <select
              value={detalleForm.estadoNuevo}
              onChange={(e) =>
                setDetalleForm({ ...detalleForm, estadoNuevo: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            >
              <option value="">Estado nuevo (según op.)</option>
              {ESTADOS_BIEN.map((est) => (
                <option key={est} value={est}>
                  {est}
                </option>
              ))}
            </select>
            <div className="flex gap-2 md:col-span-4">
              <input
                placeholder="Observaciones del renglón"
                value={detalleForm.observaciones}
                onChange={(e) =>
                  setDetalleForm({
                    ...detalleForm,
                    observaciones: e.target.value,
                  })
                }
                className="h-9 flex-1 rounded border border-outline bg-surface px-2 text-xs"
              />
              <button
                type="submit"
                className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
              >
                Agregar renglón
              </button>
            </div>
          </form>
        )}

        <DataTable
          columns={[
            {
              key: "bien",
              label: "Bien",
              render: (r) => renderBienLink(r.bienId, r.bien),
            },
            { key: "tipoOperacion", label: "Operación" },
            {
              key: "ubicaciones",
              label: "Origen → Destino",
              render: (r) =>
                `${formatUbicacion(r.ubicacionOrigen, r.ubicacionOrigenId)} → ${formatUbicacion(r.ubicacionDestino, r.ubicacionDestinoId)}`,
            },
            {
              key: "estados",
              label: "Estados",
              render: (r) =>
                `${r.estadoAnterior ?? "—"} → ${r.estadoNuevo ?? "—"}`,
            },
          ]}
          rows={detalles.data}
          loading={detalles.loading}
          renderActions={
            esPendiente && can(permiso(ACCIONES.BORRAR, RECURSOS.REMITO_DETALLE))
              ? (r) => (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await confirmDelete("este detalle del remito");
                      if (!ok) return;
                      try {
                        await detalles.remove(getEntityId(r));
                        showSuccess("Detalle quitado");
                      } catch {
                        showError("Error al quitar detalle");
                      }
                    }}
                    className="rounded border border-error px-2 py-1 text-xs text-error"
                  >
                    Quitar
                  </button>
                )
              : undefined
          }
        />
      </SectionCard>

      <SectionCard
        title="Movimientos patrimoniales respaldados por este remito"
        subtitle="Consulta inmutable GET /movimientobien/remito/:id"
      >
        <DataTable
          columns={[
            {
              key: "bien",
              label: "Bien",
              render: (r) => renderBienLink(r.bienId, r.bien),
            },
            { key: "tipoOperacion", label: "Operación" },
            {
              key: "fecha",
              label: "Fecha",
              render: (r) => formatDateValue(r.fecha ?? r.createdAt),
            },
          ]}
          rows={movimientos.data}
          loading={movimientos.loading}
        />
      </SectionCard>
    </div>
  );
}

