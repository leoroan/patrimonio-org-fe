// Bitácora patrimonial inmutable de movimientos de bienes: filtros por bien/remito y alta directa.
import { useMemo, useState } from "react";
import { Link } from "react-router";
import {
  useBien,
  useEmpleado,
  useMovimientoBien,
  useRemito,
  useUbicacion,
} from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  TIPOS_OPERACION_PATRIMONIAL,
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
import ButtonSpinner from "@/components/base/ButtonSpinner";
import Pagination from "@/components/base/Pagination";
import SearchableSelect from "@/components/base/SearchableSelect";
import TableToolbar from "@/components/base/TableToolbar";
import { showSuccess, showError } from "../../utils/alerts";

const INITIAL_FORM = {
  bienId: "",
  tipoMovimiento: "TRASLADO",
  remitoId: "",
  empleadoId: "",
  ubicacionAnteriorId: "",
  ubicacionNuevaId: "",
  descripcion: "",
};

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
  const { can } = useAuth();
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
  const [showForm, setShowForm] = useState(false);
  const [selectedMov, setSelectedMov] = useState(null);
  const [filtroBienId, setFiltroBienId] = useState("");
  const [filtroRemitoId, setFiltroRemitoId] = useState("");
  const [form, setForm] = useState(INITIAL_FORM);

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

  function handleLimpiar() {
    setForm(INITIAL_FORM);
    setShowForm(false);
  }

  function handleNuevoMovimiento() {
    if (showForm) {
      handleLimpiar();
      return;
    }
    setForm(INITIAL_FORM);
    setShowForm(true);
  }

  async function handleCrear(event) {
    event.preventDefault();
    try {
      await movimientos.create({
        bienId: Number(form.bienId) || form.bienId,
        tipoMovimiento: form.tipoMovimiento,
        ...(form.remitoId
          ? { remitoId: Number(form.remitoId) || form.remitoId }
          : {}),
        ...(form.empleadoId
          ? { empleadoId: Number(form.empleadoId) || form.empleadoId }
          : {}),
        ...(form.ubicacionAnteriorId
          ? {
              ubicacionAnteriorId:
                Number(form.ubicacionAnteriorId) || form.ubicacionAnteriorId,
            }
          : {}),
        ...(form.ubicacionNuevaId
          ? {
              ubicacionNuevaId:
                Number(form.ubicacionNuevaId) || form.ubicacionNuevaId,
            }
          : {}),
        ...(form.descripcion.trim()
          ? { descripcion: form.descripcion.trim() }
          : {}),
      });
      showSuccess("Movimiento asentado correctamente");
      handleLimpiar();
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

      {showForm && can(permiso(ACCIONES.CREAR, RECURSOS.MOVIMIENTO_BIEN)) && (
        <SectionCard
          title="Registrar movimiento patrimonial (POST /movimientobien/nuevo)"
          subtitle="Una vez asentado, el movimiento no puede editarse ni borrarse."
          focusKey="nuevo-movimiento"
          actions={
            <button
              type="button"
              onClick={handleLimpiar}
              className="rounded border border-outline bg-surface px-2 py-1 text-xs"
            >
              Cerrar
            </button>
          }
        >
        <form onSubmit={handleCrear} className="grid gap-2 md:grid-cols-4">
          <SearchableSelect
            value={form.bienId}
            onChange={(val) => setForm({ ...form, bienId: val })}
            options={bienOptions}
            placeholder="Bien * (MT equipo, patrimonio o descripción)"
            required
          />
          <select
            value={form.tipoMovimiento}
            onChange={(e) =>
              setForm({ ...form, tipoMovimiento: e.target.value })
            }
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          >
            {TIPOS_OPERACION_PATRIMONIAL.map((op) => (
              <option key={op} value={op}>
                {TIPOS_OPERACION_PATRIMONIAL_LABELS[op] ?? op}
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
            placeholder="Empleado ID (opcional)"
            value={form.empleadoId}
            onChange={(e) => setForm({ ...form, empleadoId: e.target.value })}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          />
          <input
            placeholder="Ubicación anterior ID"
            value={form.ubicacionAnteriorId}
            onChange={(e) =>
              setForm({ ...form, ubicacionAnteriorId: e.target.value })
            }
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          />
          <input
            placeholder="Ubicación nueva ID"
            value={form.ubicacionNuevaId}
            onChange={(e) =>
              setForm({ ...form, ubicacionNuevaId: e.target.value })
            }
            className="h-9 rounded border border-outline bg-surface px-2 text-xs"
          />
          <input
            placeholder="Descripción"
            value={form.descripcion}
            onChange={(e) => setForm({ ...form, descripcion: e.target.value })}
            className="h-9 rounded border border-outline bg-surface px-2 text-xs md:col-span-2"
          />
          <div className="flex gap-2 md:col-span-4">
            <button
              type="submit"
              disabled={movimientos.mutating || movimientos.loading}
              className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
            >
              {movimientos.mutating && <ButtonSpinner />}
              <span>
                {movimientos.mutating ? "Asentando..." : "Asentar movimiento"}
              </span>
            </button>
            <button
              type="button"
              onClick={handleLimpiar}
              className="rounded border border-outline bg-surface px-3 py-1.5 text-xs"
            >
              Cancelar
            </button>
          </div>
        </form>
      </SectionCard>
      )}

      <SectionCard
        title="Historial de movimientos (solo lectura)"
        actions={
          can(permiso(ACCIONES.CREAR, RECURSOS.MOVIMIENTO_BIEN)) ? (
            <button
              type="button"
              onClick={handleNuevoMovimiento}
              className="rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary"
            >
              {showForm ? "Cerrar formulario" : "+ Nuevo movimiento"}
            </button>
          ) : null
        }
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
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${badgeClass}`}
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
              key: "remitoId",
              label: "Remito",
              render: (r) => {
                const remitoId =
                  r.remitoId ?? r.remito_id ?? getEntityId(r.remito);
                if (!remitoId) return "—";
                const remObj = r.remito || remitoMap.get(String(remitoId));
                const label =
                  remObj?.numero ||
                  remObj?.codigo ||
                  remObj?.tipo ||
                  "Ver remito";
                return (
                  <Link
                    to={`/trazabilidad/remitos/${remitoId}`}
                    className="text-primary underline"
                  >
                    {label}
                  </Link>
                );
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
          renderActions={(r) => {
            const mId = getEntityId(r);
            const isSelected =
              selectedMov && String(getEntityId(selectedMov)) === String(mId);
            return (
              <button
                type="button"
                onClick={() => setSelectedMov(isSelected ? null : r)}
                className={`whitespace-nowrap rounded border px-2 py-1 text-xs ${
                  isSelected
                    ? "border-primary bg-primary font-semibold text-on-primary"
                    : "border-primary text-primary hover:bg-primary-container"
                }`}
              >
                {isSelected ? "Ocultar" : "Detalle"}
              </button>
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
              <button
                type="button"
                onClick={() => setSelectedMov(null)}
                className="inline-flex h-8 min-w-24 items-center justify-center rounded border border-outline bg-surface px-3 text-xs font-semibold text-on-surface hover:bg-surface-container"
              >
                Cerrar
              </button>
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
    </div>
  );
}

