// Vista operativa transversal: asignaciones vigentes, autorizaciones activas, reparaciones abiertas y componentes instalados.
import { useMemo, useState } from "react";
import { Link } from "react-router";
import {
  useAsignacion,
  useAutorizacionUso,
  useBien,
  useComponenteBien,
  useDireccion,
  useEmpleado,
  useOficina,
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
import Pagination from "@/components/base/Pagination";
import { confirmAction, showSuccess, showError } from "../../utils/alerts";

export function Component() {
  const asignaciones = useAsignacion({
    autoFetch: true,
    initialParams: { page: 1, limit: 10 },
  });
  const autorizaciones = useAutorizacionUso({
    autoFetch: true,
    initialParams: { activa: true, page: 1, limit: 10 },
  });
  const reparaciones = useReparacionBien({
    autoFetch: true,
    initialParams: { page: 1, limit: 10 },
  });
  const componentes = useComponenteBien({
    autoFetch: true,
    initialParams: { page: 1, limit: 10 },
  });
  const bienes = useBien({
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

  const [activeTab, setActiveTab] = useState("asignaciones");
  const [estadoRepFiltro, setEstadoRepFiltro] = useState("");

  const bienMap = useMemo(() => {
    const map = new Map();
    for (const b of bienes.data) map.set(String(getEntityId(b)), b);
    return map;
  }, [bienes.data]);

  const empleadoMap = useMemo(() => {
    const map = new Map();
    for (const e of empleados.data) map.set(String(getEntityId(e)), e);
    return map;
  }, [empleados.data]);

  const oficinaMap = useMemo(() => {
    const map = new Map();
    for (const o of oficinas.data) map.set(String(getEntityId(o)), o);
    return map;
  }, [oficinas.data]);

  const direccionMap = useMemo(() => {
    const map = new Map();
    for (const d of direcciones.data) map.set(String(getEntityId(d)), d);
    return map;
  }, [direcciones.data]);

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

  function renderEmpleadoLink(empId, empObj) {
    if (!empId && !empObj) return "—";
    const e = empObj || empleadoMap.get(String(empId));
    const label = e
      ? [e.apellido, e.nombre].filter(Boolean).join(", ") ||
        `Empleado #${empId}`
      : `Empleado #${empId}`;
    return empId ? (
      <Link
        to={`/organizacion/empleados/${empId}`}
        className="text-primary underline"
      >
        {label}
      </Link>
    ) : (
      label
    );
  }

  const tabs = [
    {
      key: "asignaciones",
      label: "Asignaciones vigentes",
      count: asignaciones.pagination?.total ?? asignaciones.data.length,
    },
    {
      key: "autorizaciones",
      label: "Autorizaciones activas",
      count: autorizaciones.pagination?.total ?? autorizaciones.data.length,
    },
    {
      key: "reparaciones",
      label: "Reparaciones",
      count: reparaciones.pagination?.total ?? reparaciones.data.length,
    },
    {
      key: "componentes",
      label: "Componentes vigentes",
      count: componentes.pagination?.total ?? componentes.data.length,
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
              {
                key: "bien",
                label: "Bien",
                render: (r) => renderBienLink(r.bienId, r.bien),
              },
              {
                key: "destino",
                label: "Destinatario",
                render: (r) => {
                  if (r.empleadoId || r.empleado) {
                    return renderEmpleadoLink(r.empleadoId, r.empleado);
                  }
                  if (r.oficinaId || r.oficina) {
                    const ofi =
                      r.oficina || oficinaMap.get(String(r.oficinaId));
                    return ofi?.nombre || `Oficina #${r.oficinaId}`;
                  }
                  if (r.direccionId || r.direccion) {
                    const dir =
                      r.direccion || direccionMap.get(String(r.direccionId));
                    return dir?.nombre || `Dirección #${r.direccionId}`;
                  }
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
            loading={asignaciones.loading}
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
          <Pagination
            size="small"
            pagination={asignaciones.pagination}
            onPageChange={asignaciones.setPage}
            loading={asignaciones.loading}
          />
        </SectionCard>
      )}

      {activeTab === "autorizaciones" && (
        <SectionCard title="Autorizaciones de uso activas (/autorizacionuso/activas)">
          <DataTable
            columns={[
              {
                key: "bien",
                label: "Bien",
                render: (r) => renderBienLink(r.bienId, r.bien),
              },
              {
                key: "empleado",
                label: "Empleado",
                render: (r) => renderEmpleadoLink(r.empleadoId, r.empleado),
              },
              { key: "estado", label: "Estado", render: formatEstadoActivo },
            ]}
            rows={autorizaciones.data}
            loading={autorizaciones.loading}
          />
          <Pagination
            size="small"
            pagination={autorizaciones.pagination}
            onPageChange={autorizaciones.setPage}
            loading={autorizaciones.loading}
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
                  reparaciones
                    .setFilters({ estado: val || undefined })
                    .catch(() => {});
                }}
                className="h-8 rounded border border-outline bg-surface px-2 text-xs"
              >
                <option value="">Todos los estados</option>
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
              {
                key: "bien",
                label: "Bien",
                render: (r) => renderBienLink(r.bienId, r.bien),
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
            loading={reparaciones.loading}
          />
          <Pagination
            size="small"
            pagination={reparaciones.pagination}
            onPageChange={reparaciones.setPage}
            loading={reparaciones.loading}
          />
        </SectionCard>
      )}

      {activeTab === "componentes" && (
        <SectionCard title="Componentes instalados vigentes (/componentebien/vigentes)">
          <DataTable
            columns={[
              {
                key: "bienPadre",
                label: "Bien padre",
                render: (r) => renderBienLink(r.bienPadreId, r.bienPadre),
              },
              {
                key: "bienComponente",
                label: "Bien componente",
                render: (r) =>
                  renderBienLink(r.bienComponenteId, r.bienComponente),
              },
              {
                key: "fecha",
                label: "Instalación",
                render: (r) =>
                  formatDateValue(r.fechaInstalacion ?? r.fechaDesde),
              },
            ]}
            rows={componentes.data}
            loading={componentes.loading}
          />
          <Pagination
            size="small"
            pagination={componentes.pagination}
            onPageChange={componentes.setPage}
            loading={componentes.loading}
          />
        </SectionCard>
      )}
    </div>
  );
}

