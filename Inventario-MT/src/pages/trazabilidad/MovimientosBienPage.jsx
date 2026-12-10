// Bitácora patrimonial inmutable de movimientos de bienes: consulta histórica y emisión de comprobantes PDF.
import { useMemo, useState } from "react";
import { Link } from "react-router";
import {
  useBien,
  useEmpleado,
  useMovimientoBien,
  useRemito,
  useUbicacion,
} from "@/hooks";
import {
  TIPOS_OPERACION_PATRIMONIAL_BADGE_CLASSES,
  TIPOS_OPERACION_PATRIMONIAL_LABELS,
} from "@/domain";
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
import Pagination from "@/components/base/Pagination";
import SearchableSelect from "@/components/base/SearchableSelect";
import TableToolbar from "@/components/base/TableToolbar";
import { ModalComprobantePdf } from "@/features/comprobantes";

function formatDateTimeValue(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return formatDateValue(value);
  return date.toLocaleString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getEmpleadoDisplayName(emp, fallbackId) {
  if (emp) {
    const full = [emp.apellido, emp.nombre].filter(Boolean).join(", ");
    if (full) return full;
    if (emp.nombreCompleto) return emp.nombreCompleto;
  }
  return fallbackId ? `Empleado #${fallbackId}` : "—";
}

function getUbicacionDisplayName(ubic, fallbackId) {
  if (ubic?.nombre) return ubic.nombre;
  return fallbackId ? `Ubicación #${fallbackId}` : null;
}

export function Component() {
  const movimientos = useMovimientoBien({
    autoFetch: true,
    initialParams: { page: 1, limit: 10, order: "fecha", direction: "DESC" },
  });
  const bienes = useBien({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const empleados = useEmpleado({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const ubicaciones = useUbicacion({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const remitos = useRemito({
    autoFetch: true,
    initialParams: { noPagination: true },
  });
  const [selectedMov, setSelectedMov] = useState(null);
  const [filtroBienId, setFiltroBienId] = useState("");
  const [filtroRemitoId, setFiltroRemitoId] = useState("");
  const [pdfMovTarget, setPdfMovTarget] = useState(null);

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

  const ubicacionMap = useMemo(() => {
    const map = new Map();
    for (const u of ubicaciones.data) map.set(String(getEntityId(u)), u);
    return map;
  }, [ubicaciones.data]);

  const remitoMap = useMemo(() => {
    const map = new Map();
    for (const r of remitos.data) map.set(String(getEntityId(r)), r);
    return map;
  }, [remitos.data]);

  const remitosOptions = useMemo(
    () =>
      remitos.data.map((r) => {
        const rId = getEntityId(r);
        return {
          value: String(rId),
          label: r.numero || `Remito #${rId}`,
          sublabel: [formatDateValue(r.fecha ?? r.createdAt), r.estado]
            .filter(Boolean)
            .join(" · "),
        };
      }),
    [remitos.data],
  );

  function admiteComprobantePdf(movRow) {
    if (!movRow) return false;
    const remId =
      movRow.remitoId ?? movRow.remito_id ?? getEntityId(movRow.remito);
    const tipo =
      movRow.tipoMovimiento ?? movRow.tipo_movimiento ?? movRow.tipoOperacion;
    return (
      Boolean(remId) ||
      ["ASIGNACION", "DEVOLUCION", "TRASLADO"].includes(tipo)
    );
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
      {movimientos.mutating && <LoadingSpinner label="Procesando movimientos..." />}

      <SectionCard title="Consultas focalizadas">
        <div className="flex flex-wrap items-end gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (filtroBienId.trim()) {
                movimientos.setFilters({
                  bienId: filtroBienId.trim(),
                  remitoId: undefined,
                });
              }
            }}
            className="flex gap-2"
          >
            <SearchableSelect
              value={filtroBienId}
              onChange={(val) => setFiltroBienId(val)}
              options={bienOptions}
              placeholder="Filtrar por MT equipo, patrimonio o descripción..."
              className="w-72"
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
                movimientos.setFilters({
                  remitoId: filtroRemitoId.trim(),
                  bienId: undefined,
                });
              }
            }}
            className="flex gap-2"
          >
            <SearchableSelect
              value={filtroRemitoId}
              onChange={(val) => setFiltroRemitoId(val)}
              options={remitosOptions}
              placeholder="Filtrar por número de remito..."
              className="w-64"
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
            onClick={() => {
              setFiltroBienId("");
              setFiltroRemitoId("");
              movimientos.setFilters({ bienId: undefined, remitoId: undefined });
            }}
            className="h-9 rounded border border-outline bg-surface px-3 text-xs"
          >
            Ver todos
          </button>
        </div>
      </SectionCard>

      <SectionCard
        title="Historial de movimientos (solo lectura)"
        subtitle="Los movimientos se generan automáticamente a partir de entregas, devoluciones, traslados, altas, bajas y cambios de estado."
      >
        <TableToolbar
          crud={movimientos}
          sortOptions={[
            { value: "fecha", label: "Fecha" },
            { value: "tipoMovimiento", label: "Operación" },
            { value: "bienId", label: "Bien" },
            { value: "remitoId", label: "Remito" },
          ]}
          defaultOrder="fecha"
          defaultDirection="DESC"
          extraFilters={{
            bienId: movimientos.params?.bienId,
            remitoId: movimientos.params?.remitoId,
          }}
        />
        <DataTable
          columns={[
            {
              key: "fecha",
              label: "Fecha",
              render: (r) => formatDateTimeValue(r.fecha ?? r.createdAt),
            },
            {
              key: "tipoMovimiento",
              label: "Operación",
              render: (r) => {
                const tipo =
                  r.tipoMovimiento ?? r.tipo_movimiento ?? r.tipoOperacion;
                if (!tipo) return "—";
                const label = TIPOS_OPERACION_PATRIMONIAL_LABELS[tipo] ?? tipo;
                const badgeClass =
                  TIPOS_OPERACION_PATRIMONIAL_BADGE_CLASSES[tipo] ??
                  "border border-outline bg-surface-container text-on-surface-variant";
                return (
                  <span
                    className={`inline-flex items-center whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-medium ${badgeClass}`}
                  >
                    {label}
                  </span>
                );
              },
            },
            {
              key: "bienId",
              label: "Bien",
              render: (r) => {
                const bienId = r.bienId ?? r.bien_id ?? getEntityId(r.bien);
                if (!bienId) return "—";
                const bienObj = r.bien || bienMap.get(String(bienId));
                const label = bienObj
                  ? [
                      bienObj.mtEquipo,
                      bienObj.numeroPatrimonio,
                      bienObj.descripcion || bienObj.nombre,
                    ]
                      .filter(Boolean)
                      .join(" — ")
                  : "Bien sin datos";
                return (
                  <Link
                    to={`/inventario/bienes/${bienId}`}
                    className="text-primary underline"
                  >
                    {label}
                  </Link>
                );
              },
            },
            {
              key: "empleadoId",
              label: "Responsable",
              render: (r) => {
                const empId =
                  r.empleadoId ?? r.empleado_id ?? getEntityId(r.empleado);
                if (!empId && !r.empleado) return "—";
                const empObj = r.empleado || empleadoMap.get(String(empId));
                const label = getEmpleadoDisplayName(empObj, empId);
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
              },
            },
            {
              key: "ubicacion",
              label: "Ubicación (Origen → Destino)",
              render: (r) => {
                const antId =
                  r.ubicacionAnteriorId ??
                  r.ubicacion_anterior_id ??
                  getEntityId(r.ubicacionAnterior);
                const nueId =
                  r.ubicacionNuevaId ??
                  r.ubicacion_nueva_id ??
                  getEntityId(r.ubicacionNueva);
                const antName = getUbicacionDisplayName(
                  r.ubicacionAnterior ||
                    (antId ? ubicacionMap.get(String(antId)) : null),
                  antId,
                );
                const nueName = getUbicacionDisplayName(
                  r.ubicacionNueva ||
                    (nueId ? ubicacionMap.get(String(nueId)) : null),
                  nueId,
                );
                if (antName && nueName) return `${antName} → ${nueName}`;
                if (nueName) return nueName;
                if (antName) return `${antName} → —`;
                return "—";
              },
            },
            {
              key: "descripcion",
              label: "Descripción",
              render: (r) => r.descripcion || "—",
            },
          ]}
          rows={movimientos.data}
          loading={movimientos.loading}
          actionsWidthClass="w-56"
          renderActions={(r) => {
            const mId = getEntityId(r);
            const isSelected =
              selectedMov && String(getEntityId(selectedMov)) === String(mId);
            const tienePdf = admiteComprobantePdf(r);
            return (
              <div className="flex flex-wrap items-center gap-1.5 whitespace-nowrap">
                {tienePdf && (
                  <button
                    type="button"
                    onClick={() => setPdfMovTarget(r)}
                    className="inline-flex items-center gap-1 rounded border border-primary px-2 py-1 text-xs text-primary hover:bg-primary-container"
                  >
                    <i className="bi bi-file-earmark-pdf" aria-hidden="true" />
                    <span>Comprobante PDF</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedMov(isSelected ? null : r)}
                  className={`whitespace-nowrap rounded border px-2 py-1 text-xs ${
                    isSelected
                      ? "border-primary bg-primary font-semibold text-on-primary"
                      : "border-outline bg-surface text-on-surface hover:bg-surface-container"
                  }`}
                >
                  {isSelected ? "Ocultar" : "Detalle"}
                </button>
              </div>
            );
          }}
        />
        <Pagination
          pagination={movimientos.pagination}
          onPageChange={movimientos.setPage}
          onLimitChange={movimientos.setLimit}
          loading={movimientos.loading}
        />
      </SectionCard>

      {selectedMov && (() => {
        const tipo =
          selectedMov.tipoMovimiento ??
          selectedMov.tipo_movimiento ??
          selectedMov.tipoOperacion;
        const tipoLabel = TIPOS_OPERACION_PATRIMONIAL_LABELS[tipo] ?? tipo ?? "—";
        const tipoBadgeClass =
          TIPOS_OPERACION_PATRIMONIAL_BADGE_CLASSES[tipo] ??
          "border border-outline bg-surface-container text-on-surface-variant";

        const bienId =
          selectedMov.bienId ??
          selectedMov.bien_id ??
          getEntityId(selectedMov.bien);
        const bienObj =
          selectedMov.bien || (bienId ? bienMap.get(String(bienId)) : null);
        const bienLabel = bienObj
          ? [
              bienObj.mtEquipo,
              bienObj.numeroPatrimonio,
              bienObj.descripcion || bienObj.nombre,
            ]
              .filter(Boolean)
              .join(" — ")
          : "—";

        const empId =
          selectedMov.empleadoId ??
          selectedMov.empleado_id ??
          getEntityId(selectedMov.empleado);
        const empObj =
          selectedMov.empleado ||
          (empId ? empleadoMap.get(String(empId)) : null);
        const empLabel = empObj
          ? [empObj.apellido, empObj.nombre].filter(Boolean).join(", ") ||
            empObj.nombreCompleto ||
            "—"
          : "—";

        const antId =
          selectedMov.ubicacionAnteriorId ??
          selectedMov.ubicacion_anterior_id ??
          getEntityId(selectedMov.ubicacionAnterior);
        const antObj =
          selectedMov.ubicacionAnterior ||
          (antId ? ubicacionMap.get(String(antId)) : null);
        const antLabel = antObj
          ? [antObj.nombre, antObj.tipo, antObj.piso ? `Piso ${antObj.piso}` : null]
              .filter(Boolean)
              .join(" · ")
          : "—";

        const nueId =
          selectedMov.ubicacionNuevaId ??
          selectedMov.ubicacion_nueva_id ??
          getEntityId(selectedMov.ubicacionNueva);
        const nueObj =
          selectedMov.ubicacionNueva ||
          (nueId ? ubicacionMap.get(String(nueId)) : null);
        const nueLabel = nueObj
          ? [nueObj.nombre, nueObj.tipo, nueObj.piso ? `Piso ${nueObj.piso}` : null]
              .filter(Boolean)
              .join(" · ")
          : "—";

        const remitoId =
          selectedMov.remitoId ??
          selectedMov.remito_id ??
          getEntityId(selectedMov.remito);
        const remObj =
          selectedMov.remito ||
          (remitoId ? remitoMap.get(String(remitoId)) : null);
        const remLabel = remObj
          ? [remObj.numero || remObj.codigo, remObj.tipo, remObj.estado]
              .filter(Boolean)
              .join(" · ") || "Ver remito"
          : "Sin remito asociado";

        const remDetObj =
          selectedMov.remitoDetalle ?? selectedMov.remito_detalle ?? null;
        const hasRemDet = Boolean(
          remDetObj ||
            selectedMov.remitoDetalleId ||
            selectedMov.remito_detalle_id,
        );
        const remDetLabel = remDetObj
          ? [remDetObj.descripcion, remDetObj.observaciones, remDetObj.estado]
              .filter(Boolean)
              .join(" · ") || "Incluido en detalle de remito"
          : hasRemDet
            ? "Incluido en detalle de remito"
            : "—";

        return (
          <SectionCard
            title="Detalle del movimiento"
            focusKey={getEntityId(selectedMov) || selectedMov.fecha}
            actions={
              <div className="flex items-center gap-2">
                {admiteComprobantePdf(selectedMov) && (
                  <button
                    type="button"
                    onClick={() => setPdfMovTarget(selectedMov)}
                    className="inline-flex h-8 items-center gap-1.5 rounded bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover"
                  >
                    <i className="bi bi-printer" aria-hidden="true" />
                    <span>Comprobante PDF</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedMov(null)}
                  className="inline-flex h-8 min-w-24 items-center justify-center rounded border border-outline bg-surface px-3 text-xs font-semibold text-on-surface hover:bg-surface-container"
                >
                  Cerrar
                </button>
              </div>
            }
          >
            <div className="space-y-4">
              <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-3">
                <div className="rounded border border-outline-variant px-3 py-2">
                  <p className="text-on-surface-variant">Operación</p>
                  <div className="mt-1">
                    <span
                      className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold ${tipoBadgeClass}`}
                    >
                      {tipoLabel}
                    </span>
                  </div>
                </div>
                <div className="rounded border border-outline-variant px-3 py-2">
                  <p className="text-on-surface-variant">Fecha del movimiento</p>
                  <p className="text-sm font-medium">
                    {formatDateTimeValue(
                      selectedMov.fecha ?? selectedMov.createdAt,
                    )}
                  </p>
                </div>
                <div className="rounded border border-outline-variant px-3 py-2">
                  <p className="text-on-surface-variant">Bien</p>
                  <p className="text-sm font-medium">
                    {bienId ? (
                      <Link
                        to={`/inventario/bienes/${bienId}`}
                        className="text-primary underline"
                      >
                        {bienLabel}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </p>
                </div>
                <div className="rounded border border-outline-variant px-3 py-2">
                  <p className="text-on-surface-variant">Responsable</p>
                  <p className="text-sm font-medium">
                    {empId && empLabel !== "—" ? (
                      <Link
                        to={`/organizacion/empleados/${empId}`}
                        className="text-primary underline"
                      >
                        {empLabel}
                      </Link>
                    ) : (
                      empLabel
                    )}
                  </p>
                </div>
                <div className="rounded border border-outline-variant px-3 py-2">
                  <p className="text-on-surface-variant">Ubicación anterior</p>
                  <p className="text-sm font-medium">{antLabel}</p>
                </div>
                <div className="rounded border border-outline-variant px-3 py-2">
                  <p className="text-on-surface-variant">Ubicación nueva</p>
                  <p className="text-sm font-medium">{nueLabel}</p>
                </div>
                <div className="rounded border border-outline-variant px-3 py-2">
                  <p className="text-on-surface-variant">Remito</p>
                  <p className="text-sm font-medium">
                    {remitoId ? (
                      <Link
                        to={`/trazabilidad/remitos/${remitoId}`}
                        className="text-primary underline"
                      >
                        {remLabel}
                      </Link>
                    ) : (
                      remLabel
                    )}
                  </p>
                </div>
                <div className="rounded border border-outline-variant px-3 py-2">
                  <p className="text-on-surface-variant">Detalle de remito</p>
                  <p className="text-sm font-medium">{remDetLabel}</p>
                </div>
                <div className="rounded border border-outline-variant px-3 py-2">
                  <p className="text-on-surface-variant">Registrado / Actualizado</p>
                  <p className="text-sm font-medium">
                    {formatDateTimeValue(selectedMov.createdAt)}
                    {selectedMov.updatedAt &&
                    selectedMov.updatedAt !== selectedMov.createdAt
                      ? ` · Act: ${formatDateTimeValue(selectedMov.updatedAt)}`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="rounded border border-outline-variant px-3 py-2 text-xs">
                <p className="text-on-surface-variant">Descripción</p>
                <p className="mt-0.5 text-sm">
                  {selectedMov.descripcion || "Sin descripción."}
                </p>
              </div>
            </div>
          </SectionCard>
        );
      })()}

      <ModalComprobantePdf
        open={Boolean(pdfMovTarget)}
        onClose={() => setPdfMovTarget(null)}
        remitoId={
          pdfMovTarget
            ? pdfMovTarget.remitoId ??
              pdfMovTarget.remito_id ??
              getEntityId(pdfMovTarget.remito)
            : null
        }
        movimiento={pdfMovTarget}
        bien={
          pdfMovTarget
            ? pdfMovTarget.bien ||
              bienMap.get(
                String(
                  pdfMovTarget.bienId ??
                    pdfMovTarget.bien_id ??
                    getEntityId(pdfMovTarget.bien),
                ),
              )
            : null
        }
        tipoOperacion={
          pdfMovTarget
            ? pdfMovTarget.tipoMovimiento ??
              pdfMovTarget.tipo_movimiento ??
              pdfMovTarget.tipoOperacion ??
              ""
            : ""
        }
        tituloModal="Comprobante del movimiento patrimonial"
        catalogos={{
          bienes: bienMap,
          empleados: empleadoMap,
          ubicaciones: ubicacionMap,
        }}
      />
    </div>
  );
}

