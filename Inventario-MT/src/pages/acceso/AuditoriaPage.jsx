// Bitácora técnica inmutable de auditoría: filtros por entidad/acción/usuario e inspección de valores anteriores/nuevos.
import { useState } from "react";
import { useAuditoria } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  extractErrorMessage,
  formatDateValue,
  getEntityId,
  parsePlainJsonObject,
} from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import DataTable from "@/components/base/DataTable";
import ButtonSpinner from "@/components/base/ButtonSpinner";
import Pagination from "@/components/base/Pagination";
import JsonPreview from "@/components/base/JsonPreview";
import { showSuccess, showError } from "../../utils/alerts";

export function Component() {
  const { can } = useAuth();
  const auditoria = useAuditoria({
    autoFetch: true,
    initialParams: { page: 1, limit: 10 },
  });

  const [filtros, setFiltros] = useState({
    entidadTipo: "",
    entidadId: "",
    accion: "",
    usuarioId: "",
  });
  const [selectedLog, setSelectedLog] = useState(null);
  const [manualForm, setManualForm] = useState({
    entidadTipo: "",
    entidadId: "",
    accion: "",
    valoresNuevosText: "",
  });
  const [formError, setFormError] = useState("");

  function handleFiltrar(event) {
    event.preventDefault();
    auditoria.setFilters({
      entidadTipo: filtros.entidadTipo.trim() || undefined,
      entidadId: filtros.entidadId.trim() || undefined,
      accion: filtros.accion.trim() || undefined,
      usuarioId: filtros.usuarioId.trim() || undefined,
    });
  }

  async function handleCrearEventoManual(event) {
    event.preventDefault();
    setFormError("");
    const parsed = parsePlainJsonObject(manualForm.valoresNuevosText);
    if (!parsed.ok) {
      setFormError(parsed.error);
      return;
    }
    try {
      await auditoria.create({
        entidadTipo: manualForm.entidadTipo.trim(),
        ...(manualForm.entidadId.trim()
          ? {
              entidadId:
                Number(manualForm.entidadId) || manualForm.entidadId.trim(),
            }
          : {}),
        accion: manualForm.accion.trim(),
        ...(parsed.value !== undefined ? { valoresNuevos: parsed.value } : {}),
      });
      setManualForm({
        entidadTipo: "",
        entidadId: "",
        accion: "",
        valoresNuevosText: "",
      });
      showSuccess("Entrada de auditoría registrada");
    } catch (err) {
      showError("Error al registrar entrada", extractErrorMessage(err));
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Acceso y auditoría"
        title="Auditoría técnica del sistema"
        description="Registro transversal inmutable de eventos sobre entidades del sistema (distinto del historial patrimonial MovimientoBien). No admite edición ni borrado."
        backTo="/panel"
        backLabel="Panel de dominio"
      />

      <ErrorMessage message={formError || extractErrorMessage(auditoria.error)} />
      {auditoria.mutating && <LoadingSpinner label="Procesando auditoría..." />}

      <SectionCard title="Filtros de búsqueda">
        <form onSubmit={handleFiltrar} className="grid gap-2 md:grid-cols-5">
          <input
            placeholder="Tipo de entidad (ej. Bien, Usuario)"
            value={filtros.entidadTipo}
            onChange={(e) =>
              setFiltros({ ...filtros, entidadTipo: e.target.value })
            }
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          />
          <input
            placeholder="Entidad ID"
            value={filtros.entidadId}
            onChange={(e) =>
              setFiltros({ ...filtros, entidadId: e.target.value })
            }
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          />
          <input
            placeholder="Acción (CREATE, UPDATE...)"
            value={filtros.accion}
            onChange={(e) => setFiltros({ ...filtros, accion: e.target.value })}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          />
          <input
            placeholder="Usuario ID"
            value={filtros.usuarioId}
            onChange={(e) =>
              setFiltros({ ...filtros, usuarioId: e.target.value })
            }
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              Filtrar
            </button>
            <button
              type="button"
              onClick={() => {
                setFiltros({
                  entidadTipo: "",
                  entidadId: "",
                  accion: "",
                  usuarioId: "",
                });
                auditoria.setFilters({
                  entidadTipo: undefined,
                  entidadId: undefined,
                  accion: undefined,
                  usuarioId: undefined,
                });
              }}
              className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
            >
              Limpiar
            </button>
          </div>
        </form>
      </SectionCard>

      <SectionCard title="Eventos auditados (solo lectura)">
        <DataTable
          columns={[
            { key: "id", label: "ID", render: (r) => getEntityId(r) },
            {
              key: "fecha",
              label: "Fecha",
              render: (r) => formatDateValue(r.fecha ?? r.createdAt),
            },
            {
              key: "entidad",
              label: "Entidad",
              render: (r) =>
                `${r.entidadTipo || r.entidad || "—"} #${r.entidadId ?? "—"}`,
            },
            { key: "accion", label: "Acción", render: (r) => r.accion || "—" },
            {
              key: "usuarioId",
              label: "Usuario ID",
              render: (r) => r.usuarioId ?? "Sistema",
            },
          ]}
          rows={auditoria.data}
          loading={auditoria.loading}
          renderActions={(r) => (
            <button
              type="button"
              onClick={() => setSelectedLog(r)}
              className="rounded border border-primary px-2 py-1 text-xs text-primary"
            >
              Inspeccionar cambios
            </button>
          )}
        />
        <Pagination
          pagination={auditoria.pagination}
          onPageChange={auditoria.setPage}
          onLimitChange={auditoria.setLimit}
          loading={auditoria.loading}
        />
      </SectionCard>

      {selectedLog && (
        <SectionCard
          title={`Detalle de evento de auditoría #${getEntityId(selectedLog)}`}
          focusKey={getEntityId(selectedLog) || true}
          actions={
            <button
              type="button"
              onClick={() => setSelectedLog(null)}
              className="rounded border border-outline px-2 py-1 text-xs"
            >
              Cerrar inspección
            </button>
          }
        >
          <div className="grid gap-3 md:grid-cols-2">
            <JsonPreview
              label="Valores anteriores (valoresAnteriores)"
              data={selectedLog.valoresAnteriores}
              defaultOpen
            />
            <JsonPreview
              label="Valores nuevos (valoresNuevos)"
              data={selectedLog.valoresNuevos}
              defaultOpen
            />
          </div>
        </SectionCard>
      )}

      {can(permiso(ACCIONES.CREAR, RECURSOS.AUDITORIA)) && (
        <details className="rounded border border-outline bg-surface p-4">
          <summary className="cursor-pointer text-xs font-semibold">
            Registro manual de evento de prueba (POST /auditoria/nuevo)
          </summary>
          <form
            onSubmit={handleCrearEventoManual}
            className="mt-3 grid gap-2 md:grid-cols-4"
          >
            <input
              placeholder="Tipo de entidad *"
              value={manualForm.entidadTipo}
              onChange={(e) =>
                setManualForm({ ...manualForm, entidadTipo: e.target.value })
              }
              className="h-8 rounded border border-outline px-2 text-xs"
              required
            />
            <input
              placeholder="Entidad ID"
              value={manualForm.entidadId}
              onChange={(e) =>
                setManualForm({ ...manualForm, entidadId: e.target.value })
              }
              className="h-8 rounded border border-outline px-2 text-xs"
            />
            <input
              placeholder="Acción *"
              value={manualForm.accion}
              onChange={(e) =>
                setManualForm({ ...manualForm, accion: e.target.value })
              }
              className="h-8 rounded border border-outline px-2 text-xs"
              required
            />
            <input
              placeholder='Valores nuevos JSON (ej. {"estado":"OK"})'
              value={manualForm.valoresNuevosText}
              onChange={(e) =>
                setManualForm({
                  ...manualForm,
                  valoresNuevosText: e.target.value,
                })
              }
              className="h-8 rounded border border-outline px-2 font-mono text-xs"
            />
            <div className="md:col-span-4">
              <button
                type="submit"
                disabled={auditoria.mutating}
                className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
              >
                {auditoria.mutating && <ButtonSpinner />}
                <span>
                  {auditoria.mutating
                    ? "Registrando..."
                    : "Registrar entrada de auditoría"}
                </span>
              </button>
            </div>
          </form>
        </details>
      )}
    </div>
  );
}

