// Bitácora patrimonial inmutable de movimientos de bienes: filtros por bien/remito y alta directa.
import { useState } from "react";
import { Link } from "react-router";
import { useMovimientoBien } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ESTADOS_BIEN, TIPOS_OPERACION_PATRIMONIAL } from "@/domain";
import {
  extractErrorMessage,
  formatDateValue,
  getEntityId,
} from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
import { showSuccess, showError } from "../../utils/alerts";

const INITIAL_FORM = {
  bienId: "",
  tipoOperacion: "TRASLADO",
  remitoId: "",
  ubicacionOrigenId: "",
  ubicacionDestinoId: "",
  estadoAnterior: "",
  estadoNuevo: "",
  observaciones: "",
};

export function Component() {
  const { can } = useAuth();
  const movimientos = useMovimientoBien({ autoFetch: true });
  const [filtroBienId, setFiltroBienId] = useState("");
  const [filtroRemitoId, setFiltroRemitoId] = useState("");
  const [form, setForm] = useState(INITIAL_FORM);

  async function handleCrear(event) {
    event.preventDefault();
    try {
      await movimientos.create({
        bienId: Number(form.bienId) || form.bienId,
        tipoOperacion: form.tipoOperacion,
        ...(form.remitoId
          ? { remitoId: Number(form.remitoId) || form.remitoId }
          : {}),
        ...(form.ubicacionOrigenId
          ? {
              ubicacionOrigenId:
                Number(form.ubicacionOrigenId) || form.ubicacionOrigenId,
            }
          : {}),
        ...(form.ubicacionDestinoId
          ? {
              ubicacionDestinoId:
                Number(form.ubicacionDestinoId) || form.ubicacionDestinoId,
            }
          : {}),
        ...(form.estadoAnterior ? { estadoAnterior: form.estadoAnterior } : {}),
        ...(form.estadoNuevo ? { estadoNuevo: form.estadoNuevo } : {}),
        ...(form.observaciones.trim()
          ? { observaciones: form.observaciones.trim() }
          : {}),
      });
      showSuccess("Movimiento asentado correctamente");
      setForm(INITIAL_FORM);
    } catch (err) {
      showError("Error al asentar movimiento", extractErrorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Trazabilidad histórica"
        title="Movimientos de bienes"
        description="Línea de tiempo patrimonial inmutable. Registra eventos reales sobre los bienes sin admitir edición ni eliminación."
        backTo="/panel"
        backLabel="Panel de dominio"
      />

      <ErrorMessage message={extractErrorMessage(movimientos.error)} />
      {movimientos.loading && <LoadingSpinner label="Consultando movimientos..." />}

      <SectionCard title="Consultas focalizadas">
        <div className="flex flex-wrap items-end gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (filtroBienId.trim()) {
                movimientos.fetchPorBien(filtroBienId.trim()).catch(() => {});
              }
            }}
            className="flex gap-2"
          >
            <input
              placeholder="Filtrar por Bien ID"
              value={filtroBienId}
              onChange={(e) => setFiltroBienId(e.target.value)}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <button
              type="submit"
              className="rounded border border-primary px-3 py-1.5 text-xs text-primary"
            >
              Por bien
            </button>
          </form>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (filtroRemitoId.trim()) {
                movimientos
                  .fetchPorRemito(filtroRemitoId.trim())
                  .catch(() => {});
              }
            }}
            className="flex gap-2"
          >
            <input
              placeholder="Filtrar por Remito ID"
              value={filtroRemitoId}
              onChange={(e) => setFiltroRemitoId(e.target.value)}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <button
              type="submit"
              className="rounded border border-primary px-3 py-1.5 text-xs text-primary"
            >
              Por remito
            </button>
          </form>

          <button
            type="button"
            onClick={() => movimientos.fetchAll().catch(() => {})}
            className="h-9 rounded border border-outline bg-surface px-3 text-xs"
          >
            Ver todos
          </button>
        </div>
      </SectionCard>

      {can("crear") && (
        <SectionCard
          title="Registrar movimiento patrimonial (POST /movimientobien/nuevo)"
          subtitle="Una vez asentado, el movimiento no puede editarse ni borrarse."
        >
        <form onSubmit={handleCrear} className="grid gap-2 md:grid-cols-4">
          <input
            placeholder="Bien ID *"
            value={form.bienId}
            onChange={(e) => setForm({ ...form, bienId: e.target.value })}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            required
          />
          <select
            value={form.tipoOperacion}
            onChange={(e) =>
              setForm({ ...form, tipoOperacion: e.target.value })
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
            placeholder="Remito ID (opcional)"
            value={form.remitoId}
            onChange={(e) => setForm({ ...form, remitoId: e.target.value })}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          />
          <input
            placeholder="Observaciones"
            value={form.observaciones}
            onChange={(e) =>
              setForm({ ...form, observaciones: e.target.value })
            }
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          />
          <input
            placeholder="Ubicación origen ID"
            value={form.ubicacionOrigenId}
            onChange={(e) =>
              setForm({ ...form, ubicacionOrigenId: e.target.value })
            }
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          />
          <input
            placeholder="Ubicación destino ID"
            value={form.ubicacionDestinoId}
            onChange={(e) =>
              setForm({ ...form, ubicacionDestinoId: e.target.value })
            }
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          />
          <select
            value={form.estadoAnterior}
            onChange={(e) =>
              setForm({ ...form, estadoAnterior: e.target.value })
            }
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          >
            <option value="">Estado anterior</option>
            {ESTADOS_BIEN.map((est) => (
              <option key={est} value={est}>
                {est}
              </option>
            ))}
          </select>
          <select
            value={form.estadoNuevo}
            onChange={(e) => setForm({ ...form, estadoNuevo: e.target.value })}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          >
            <option value="">Estado nuevo</option>
            {ESTADOS_BIEN.map((est) => (
              <option key={est} value={est}>
                {est}
              </option>
            ))}
          </select>
          <div className="md:col-span-4">
            <button
              type="submit"
              disabled={movimientos.mutating || movimientos.loading}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
            >
              Asentar movimiento
            </button>
          </div>
        </form>
      </SectionCard>
      )}

      <SectionCard title="Historial de movimientos (solo lectura)">
        <DataTable
          columns={[
            { key: "id", label: "ID", render: (r) => getEntityId(r) },
            {
              key: "fecha",
              label: "Fecha",
              render: (r) => formatDateValue(r.fecha ?? r.createdAt),
            },
            {
              key: "bienId",
              label: "Bien",
              render: (r) => (
                <Link
                  to={`/inventario/bienes/${r.bienId}`}
                  className="text-primary underline"
                >
                  Bien #{r.bienId}
                </Link>
              ),
            },
            { key: "tipoOperacion", label: "Operación" },
            {
              key: "remitoId",
              label: "Remito",
              render: (r) =>
                r.remitoId ? (
                  <Link
                    to={`/trazabilidad/remitos/${r.remitoId}`}
                    className="text-primary underline"
                  >
                    Remito #{r.remitoId}
                  </Link>
                ) : (
                  "—"
                ),
            },
            {
              key: "detalle",
              label: "Estados / Ubicaciones",
              render: (r) =>
                `${r.estadoAnterior ?? "—"}->${r.estadoNuevo ?? "—"} | Ub: ${r.ubicacionOrigenId ?? "—"}->${r.ubicacionDestinoId ?? "—"}`,
            },
          ]}
          rows={movimientos.data}
        />
      </SectionCard>
    </div>
  );
}

