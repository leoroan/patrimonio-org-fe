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
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  extractErrorMessage,
  formatBienOption,
  formatDateValue,
  formatEstadoActivo,
  getEntityId,
} from "@/lib/formatters";
import ErrorMessage from "@/components/ErrorMessage";
import PageHeader from "@/components/base/PageHeader";
import SectionCard from "@/components/base/SectionCard";
import TabBar from "@/components/base/TabBar";
import DataTable from "@/components/base/DataTable";
import Pagination from "@/components/base/Pagination";
import SearchableSelect from "@/components/base/SearchableSelect";
import TableToolbar from "@/components/base/TableToolbar";
import {
  ModalComprobantePdf,
  ModalDevolucionPatrimonial,
  ModalEntregaPatrimonial,
} from "@/features/comprobantes";

export function Component() {
  const { can } = useAuth();
  const canCrearAsignacion = can(permiso(ACCIONES.CREAR, RECURSOS.ASIGNACION));
  const canEditarAsignacion = can(permiso(ACCIONES.EDITAR, RECURSOS.ASIGNACION));
  const [activeTab, setActiveTab] = useState("asignaciones");

  // Filtros inline por pestaña
  const [asigBienId, setAsigBienId] = useState("");
  const [asigEmpleadoId, setAsigEmpleadoId] = useState("");
  const [autBienId, setAutBienId] = useState("");
  const [autEmpleadoId, setAutEmpleadoId] = useState("");
  const [autActiva, setAutActiva] = useState("true");
  const [estadoRepFiltro, setEstadoRepFiltro] = useState("");
  const [repBienId, setRepBienId] = useState("");
  const [compPadreId, setCompPadreId] = useState("");
  const [compHijoId, setCompHijoId] = useState("");

  const [entregaModalOpen, setEntregaModalOpen] = useState(false);
  const [devolucionTarget, setDevolucionTarget] = useState(null);
  const [pdfModalTarget, setPdfModalTarget] = useState(null);

  const asignaciones = useAsignacion({
    autoFetch: activeTab === "asignaciones",
    initialParams: {
      page: 1,
      limit: 10,
      order: "fechaDesde",
      direction: "DESC",
    },
  });
  const autorizaciones = useAutorizacionUso({
    autoFetch: activeTab === "autorizaciones",
    initialParams: {
      activa: true,
      page: 1,
      limit: 10,
      order: "createdAt",
      direction: "DESC",
    },
  });
  const reparaciones = useReparacionBien({
    autoFetch: activeTab === "reparaciones",
    initialParams: {
      page: 1,
      limit: 10,
      order: "createdAt",
      direction: "DESC",
    },
  });
  const componentes = useComponenteBien({
    autoFetch: activeTab === "componentes",
    initialParams: {
      page: 1,
      limit: 10,
      order: "fechaDesde",
      direction: "DESC",
    },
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

  const bienMap = useMemo(() => {
    const map = new Map();
    for (const b of bienes.data) map.set(String(getEntityId(b)), b);
    return map;
  }, [bienes.data]);

  const bienOptions = useMemo(
    () => bienes.data.map(formatBienOption),
    [bienes.data],
  );

  const empleadoMap = useMemo(() => {
    const map = new Map();
    for (const e of empleados.data) map.set(String(getEntityId(e)), e);
    return map;
  }, [empleados.data]);

  const empleadoOptions = useMemo(
    () =>
      empleados.data.map((e) => {
        const eId = getEntityId(e);
        return {
          value: String(eId),
          label:
            [e.apellido, e.nombre].filter(Boolean).join(", ") ||
            `Empleado #${eId}`,
          sublabel: [e.legajo ? `Leg. ${e.legajo}` : null, e.dni]
            .filter(Boolean)
            .join(" · "),
        };
      }),
    [empleados.data],
  );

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
      count: asignaciones.pagination?.total ?? undefined,
    },
    {
      key: "autorizaciones",
      label: "Autorizaciones de uso",
      count: autorizaciones.pagination?.total ?? undefined,
    },
    {
      key: "reparaciones",
      label: "Reparaciones",
      count: reparaciones.pagination?.total ?? undefined,
    },
    {
      key: "componentes",
      label: "Componentes vigentes",
      count: componentes.pagination?.total ?? undefined,
    },
  ];

  const activeError =
    activeTab === "asignaciones"
      ? asignaciones.error
      : activeTab === "autorizaciones"
        ? autorizaciones.error
        : activeTab === "reparaciones"
          ? reparaciones.error
          : componentes.error;

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Inventario · Tablero operativo"
        title="Operaciones vigentes sobre bienes"
        description="Consulta consolidada de tenencias activas, permisos de uso, órdenes de mantenimiento abiertas y composición técnica vigente."
        backTo="/inventario/bienes"
        backLabel="Volver a bienes"
        actions={
          canCrearAsignacion ? (
            <button
              type="button"
              onClick={() => setEntregaModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-hover"
            >
              <i className="bi bi-plus-lg" aria-hidden="true" />
              <span>Nueva entrega</span>
            </button>
          ) : null
        }
      />

      <ErrorMessage message={extractErrorMessage(activeError)} />

      <TabBar tabs={tabs} activeTab={activeTab} onSelect={setActiveTab} />

      {activeTab === "asignaciones" && (
        <SectionCard
          title="Asignaciones de custodia"
          subtitle="Entregas vigentes e históricas respaldadas por remito o acta de constancia en PDF"
          actions={
            canCrearAsignacion ? (
              <button
                type="button"
                onClick={() => setEntregaModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary hover:bg-primary-hover"
              >
                <i className="bi bi-plus-lg" aria-hidden="true" />
                <span>Nueva entrega</span>
              </button>
            ) : null
          }
        >
          <TableToolbar
            crud={asignaciones}
            searchFields={["observaciones"]}
            searchPlaceholder="Buscar por observaciones..."
            sortOptions={[
              { value: "fechaDesde", label: "Fecha desde" },
              { value: "fechaHasta", label: "Fecha hasta" },
              { value: "id", label: "ID" },
            ]}
            defaultOrder="fechaDesde"
            defaultDirection="DESC"
            extraFilters={{
              bienId: asigBienId || undefined,
              empleadoId: asigEmpleadoId || undefined,
            }}
            hasExtraFilters={Boolean(asigBienId || asigEmpleadoId)}
            onResetExtraFilters={() => {
              setAsigBienId("");
              setAsigEmpleadoId("");
            }}
          >
            <SearchableSelect
              value={asigBienId}
              onChange={(val) => {
                setAsigBienId(val);
                asignaciones
                  .setFilters({ bienId: val || undefined })
                  .catch(() => {});
              }}
              options={bienOptions}
              placeholder="Filtrar por bien..."
              className="w-60"
            />
            <SearchableSelect
              value={asigEmpleadoId}
              onChange={(val) => {
                setAsigEmpleadoId(val);
                asignaciones
                  .setFilters({ empleadoId: val || undefined })
                  .catch(() => {});
              }}
              options={empleadoOptions}
              placeholder="Filtrar por empleado..."
              className="w-56"
            />
          </TableToolbar>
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
              {
                key: "fechaHasta",
                label: "Estado / Hasta",
                render: (r) =>
                  r.fechaHasta ? formatDateValue(r.fechaHasta) : "Vigente",
              },
            ]}
            rows={asignaciones.data}
            loading={asignaciones.loading}
            actionsWidthClass="w-72"
            renderActions={(r) => {
              const bienRow = r.bien || bienMap.get(String(r.bienId ?? ""));
              return (
                <div className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() =>
                      setPdfModalTarget({
                        asignacion: r,
                        bien: bienRow,
                        tipoOperacion: "ASIGNACION",
                        tituloModal: "Comprobante de entrega patrimonial",
                      })
                    }
                    className="inline-flex items-center gap-1 rounded border border-primary px-2 py-1 text-xs text-primary hover:bg-primary-container"
                  >
                    <i className="bi bi-file-earmark-pdf" aria-hidden="true" />
                    <span>PDF Entrega</span>
                  </button>
                  {r.fechaHasta ? (
                    <button
                      type="button"
                      onClick={() =>
                        setPdfModalTarget({
                          asignacion: r,
                          bien: bienRow,
                          tipoOperacion: "DEVOLUCION",
                          tituloModal: "Comprobante de devolución patrimonial",
                        })
                      }
                      className="inline-flex items-center gap-1 rounded border border-outline bg-surface px-2 py-1 text-xs text-on-surface hover:bg-surface-container"
                    >
                      <i
                        className="bi bi-file-earmark-pdf"
                        aria-hidden="true"
                      />
                      <span>PDF Devolución</span>
                    </button>
                  ) : (
                    canEditarAsignacion && (
                      <button
                        type="button"
                        onClick={() => setDevolucionTarget(r)}
                        className="inline-flex items-center gap-1 rounded border border-outline bg-surface px-2 py-1 text-xs font-medium text-on-surface hover:bg-surface-container"
                      >
                        <i
                          className="bi bi-arrow-return-left"
                          aria-hidden="true"
                        />
                        <span>Registrar devolución</span>
                      </button>
                    )
                  )}
                </div>
              );
            }}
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
        <SectionCard title="Autorizaciones de uso">
          <TableToolbar
            crud={autorizaciones}
            sortOptions={[
              { value: "createdAt", label: "Fecha de creación" },
              { value: "id", label: "ID" },
            ]}
            defaultOrder="createdAt"
            defaultDirection="DESC"
            extraFilters={{
              bienId: autBienId || undefined,
              empleadoId: autEmpleadoId || undefined,
              activa: autActiva === "" ? undefined : autActiva === "true",
            }}
            hasExtraFilters={Boolean(
              autBienId || autEmpleadoId || autActiva !== "",
            )}
            onResetExtraFilters={() => {
              setAutBienId("");
              setAutEmpleadoId("");
              setAutActiva("");
            }}
          >
            <SearchableSelect
              value={autBienId}
              onChange={(val) => {
                setAutBienId(val);
                autorizaciones
                  .setFilters({ bienId: val || undefined })
                  .catch(() => {});
              }}
              options={bienOptions}
              placeholder="Filtrar por bien..."
              className="w-60"
            />
            <SearchableSelect
              value={autEmpleadoId}
              onChange={(val) => {
                setAutEmpleadoId(val);
                autorizaciones
                  .setFilters({ empleadoId: val || undefined })
                  .catch(() => {});
              }}
              options={empleadoOptions}
              placeholder="Filtrar por empleado..."
              className="w-56"
            />
            <select
              aria-label="Filtrar por estado de autorización"
              value={autActiva}
              onChange={(e) => {
                const val = e.target.value;
                setAutActiva(val);
                autorizaciones
                  .setFilters({
                    activa: val === "" ? undefined : val === "true",
                  })
                  .catch(() => {});
              }}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            >
              <option value="">Todas</option>
              <option value="true">Solo activas</option>
              <option value="false">Solo inactivas</option>
            </select>
          </TableToolbar>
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
        <SectionCard title="Órdenes de reparación">
          <TableToolbar
            crud={reparaciones}
            searchFields={["motivo", "proveedor"]}
            searchPlaceholder="Buscar por motivo o proveedor..."
            sortOptions={[
              { value: "createdAt", label: "Fecha de creación" },
              { value: "estado", label: "Estado" },
              { value: "id", label: "ID" },
            ]}
            defaultOrder="createdAt"
            defaultDirection="DESC"
            extraFilters={{
              estado: estadoRepFiltro || undefined,
              bienId: repBienId || undefined,
            }}
            hasExtraFilters={Boolean(estadoRepFiltro || repBienId)}
            onResetExtraFilters={() => {
              setEstadoRepFiltro("");
              setRepBienId("");
            }}
          >
            <select
              aria-label="Filtrar por estado de reparación"
              value={estadoRepFiltro}
              onChange={(e) => {
                const val = e.target.value;
                setEstadoRepFiltro(val);
                reparaciones
                  .setFilters({ estado: val || undefined })
                  .catch(() => {});
              }}
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            >
              <option value="">Todos los estados</option>
              {ESTADOS_REPARACION.map((est) => (
                <option key={est} value={est}>
                  Estado: {est}
                </option>
              ))}
            </select>
            <SearchableSelect
              value={repBienId}
              onChange={(val) => {
                setRepBienId(val);
                reparaciones
                  .setFilters({ bienId: val || undefined })
                  .catch(() => {});
              }}
              options={bienOptions}
              placeholder="Filtrar por bien..."
              className="w-60"
            />
          </TableToolbar>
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
        <SectionCard title="Componentes instalados vigentes">
          <TableToolbar
            crud={componentes}
            searchFields={["tipoRelacion", "observaciones"]}
            searchPlaceholder="Buscar por tipo de relación u observaciones..."
            sortOptions={[
              { value: "fechaDesde", label: "Fecha de instalación" },
              { value: "fechaHasta", label: "Fecha de desvinculación" },
              { value: "id", label: "ID" },
            ]}
            defaultOrder="fechaDesde"
            defaultDirection="DESC"
            extraFilters={{
              bienPadreId: compPadreId || undefined,
              bienComponenteId: compHijoId || undefined,
            }}
            hasExtraFilters={Boolean(compPadreId || compHijoId)}
            onResetExtraFilters={() => {
              setCompPadreId("");
              setCompHijoId("");
            }}
          >
            <SearchableSelect
              value={compPadreId}
              onChange={(val) => {
                setCompPadreId(val);
                componentes
                  .setFilters({ bienPadreId: val || undefined })
                  .catch(() => {});
              }}
              options={bienOptions}
              placeholder="Filtrar por bien padre..."
              className="w-60"
            />
            <SearchableSelect
              value={compHijoId}
              onChange={(val) => {
                setCompHijoId(val);
                componentes
                  .setFilters({ bienComponenteId: val || undefined })
                  .catch(() => {});
              }}
              options={bienOptions}
              placeholder="Filtrar por bien componente..."
              className="w-60"
            />
          </TableToolbar>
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

      <ModalEntregaPatrimonial
        open={entregaModalOpen}
        onClose={() => setEntregaModalOpen(false)}
        onSuccess={() => {
          asignaciones.refreshList();
          bienes.refreshList();
        }}
      />

      <ModalDevolucionPatrimonial
        open={Boolean(devolucionTarget)}
        onClose={() => setDevolucionTarget(null)}
        asignacion={devolucionTarget}
        bien={
          devolucionTarget
            ? devolucionTarget.bien ||
              bienMap.get(String(devolucionTarget.bienId ?? ""))
            : null
        }
        onSuccess={() => {
          asignaciones.refreshList();
          bienes.refreshList();
        }}
      />

      <ModalComprobantePdf
        open={Boolean(pdfModalTarget)}
        onClose={() => setPdfModalTarget(null)}
        asignacion={pdfModalTarget?.asignacion}
        bien={pdfModalTarget?.bien}
        tipoOperacion={pdfModalTarget?.tipoOperacion}
        tituloModal={pdfModalTarget?.tituloModal}
        catalogos={{
          bienes: bienMap,
          empleados: empleadoMap,
          oficinas: oficinaMap,
          direcciones: direccionMap,
        }}
      />
    </div>
  );
}

