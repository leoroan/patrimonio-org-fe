// Vista operativa transversal: asignaciones vigentes, autorizaciones activas, reparaciones abiertas y componentes instalados.
import { useEffect, useState } from "react";
import { Link } from "react-router";
import {
  useAsignacion,
  useAutorizacionUso,
  useComponenteBien,
  useReparacionBien,
} from "@/hooks";
import { ESTADOS_REPARACION } from "@/domain";
import {
  extractErrorMessage,
  formatDateValue,
  formatEstadoActivo,
  getEntityId,
} from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import LoadingSpinner from "@/components/LoadingSpinner";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import TabBar from "@/components/base/TabBar";
import DataTable from "@/components/base/DataTable";
import { confirmAction, showSuccess, showError } from "../../utils/alerts";

export function Component() {
  const asignaciones = useAsignacion();
  const autorizaciones = useAutorizacionUso();
  const reparaciones = useReparacionBien();
  const componentes = useComponenteBien();

  const [activeTab, setActiveTab] = useState("asignaciones");
  const [estadoRepFiltro, setEstadoRepFiltro] = useState("");

  const { fetchVigentes: fetchAsigVigentes } = asignaciones;
  const { fetchActivas: fetchAutActivas } = autorizaciones;
  const { fetchAbiertas: fetchRepAbiertas } = reparaciones;
  const { fetchVigentes: fetchCompVigentes } = componentes;

  useEffect(() => {
    fetchAsigVigentes().catch(() => {});
    fetchAutActivas().catch(() => {});
    fetchRepAbiertas().catch(() => {});
    fetchCompVigentes().catch(() => {});
  }, [
    fetchAsigVigentes,
    fetchAutActivas,
    fetchRepAbiertas,
    fetchCompVigentes,
  ]);

  const tabs = [
    {
      key: "asignaciones",
      label: "Asignaciones vigentes",
      count: asignaciones.data.length,
    },
    {
      key: "autorizaciones",
      label: "Autorizaciones activas",
      count: autorizaciones.data.length,
    },
    {
      key: "reparaciones",
      label: "Reparaciones",
      count: reparaciones.data.length,
    },
    {
      key: "componentes",
      label: "Componentes vigentes",
      count: componentes.data.length,
    },
  ];

  const isLoading =
    asignaciones.loading ||
    autorizaciones.loading ||
    reparaciones.loading ||
    componentes.loading;

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Inventario · Tablero operativo"
        title="Operaciones vigentes sobre bienes"
        description="Consulta consolidada de tenencias activas, permisos de uso, órdenes de mantenimiento abiertas y composición técnica vigente."
        backTo="/inventario/bienes"
        backLabel="Volver a bienes"
      />

      <ErrorMessage
        message={extractErrorMessage(
          asignaciones.error ||
            autorizaciones.error ||
            reparaciones.error ||
            componentes.error,
        )}
      />
      {isLoading && <LoadingSpinner label="Consultando estado operativo..." />}

      <TabBar tabs={tabs} activeTab={activeTab} onSelect={setActiveTab} />

      {activeTab === "asignaciones" && (
        <SectionCard title="Asignaciones vigentes (/asignacion/vigentes)">
          <DataTable
            columns={[
              { key: "id", label: "ID", render: (r) => getEntityId(r) },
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
              {
                key: "destino",
                label: "Destinatario",
                render: (r) => {
                  if (r.empleadoId) return `Empleado #${r.empleadoId}`;
                  if (r.oficinaId) return `Oficina #${r.oficinaId}`;
                  if (r.direccionId) return `Dirección #${r.direccionId}`;
                  return "—";
                },
              },
              {
                key: "fechaDesde",
                label: "Desde",
                render: (r) => formatDateValue(r.fechaDesde),
              },
            ]}
            rows={asignaciones.data}
            renderActions={(r) => (
              <button
                type="button"
                onClick={async () => {
                  const ok = await confirmAction({
                    title: "¿Finalizar asignación?",
                    text: "Se dará por finalizada esta asignación vigente.",
                    confirmText: "Sí, finalizar",
                    icon: "warning",
                    danger: true,
                  });
                  if (!ok) return;
                  try {
                    await asignaciones.finalizar(getEntityId(r), {});
                    showSuccess("Asignación finalizada correctamente");
                  } catch (err) {
                    showError(
                      "Error al finalizar asignación",
                      extractErrorMessage(err),
                    );
                  }
                }}
                className="rounded border border-outline px-2 py-1 text-xs"
              >
                Finalizar
              </button>
            )}
          />
        </SectionCard>
      )}

      {activeTab === "autorizaciones" && (
        <SectionCard title="Autorizaciones de uso activas (/autorizacionuso/activas)">
          <DataTable
            columns={[
              { key: "id", label: "ID", render: (r) => getEntityId(r) },
              { key: "bienId", label: "Bien ID" },
              { key: "empleadoId", label: "Empleado ID" },
              { key: "estado", label: "Estado", render: formatEstadoActivo },
            ]}
            rows={autorizaciones.data}
          />
        </SectionCard>
      )}

      {activeTab === "reparaciones" && (
        <SectionCard
          title="Órdenes de reparación"
          actions={
            <div className="flex gap-2">
              <select
                value={estadoRepFiltro}
                onChange={(e) => {
                  const val = e.target.value;
                  setEstadoRepFiltro(val);
                  if (val) reparaciones.fetchPorEstado(val).catch(() => {});
                  else reparaciones.fetchAbiertas().catch(() => {});
                }}
                className="h-8 rounded border border-outline bg-surface px-2 text-xs"
              >
                <option value="">Solo abiertas (/abiertas)</option>
                {ESTADOS_REPARACION.map((est) => (
                  <option key={est} value={est}>
                    Estado: {est}
                  </option>
                ))}
              </select>
            </div>
          }
        >
          <DataTable
            columns={[
              { key: "id", label: "ID", render: (r) => getEntityId(r) },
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
              {
                key: "motivo",
                label: "Motivo",
                render: (r) => r.motivo || "—",
              },
              {
                key: "proveedor",
                label: "Proveedor / Taller",
                render: (r) =>
                  r.proveedorRegistrado?.razonSocial || r.proveedor || "—",
              },
              { key: "estado", label: "Estado" },
            ]}
            rows={reparaciones.data}
          />
        </SectionCard>
      )}

      {activeTab === "componentes" && (
        <SectionCard title="Componentes instalados vigentes (/componentebien/vigentes)">
          <DataTable
            columns={[
              { key: "id", label: "ID", render: (r) => getEntityId(r) },
              { key: "bienPadreId", label: "Bien Padre ID" },
              { key: "bienComponenteId", label: "Bien Componente ID" },
              {
                key: "fecha",
                label: "Instalación",
                render: (r) =>
                  formatDateValue(r.fechaInstalacion ?? r.fechaDesde),
              },
            ]}
            rows={componentes.data}
          />
        </SectionCard>
      )}
    </div>
  );
}

