// Bitácora técnica inmutable de auditoría: filtros avanzados, fechas legibles y comparador visual de cambios.
import { useMemo, useState } from "react";
import { useAuditoria, useUsuario } from "@/hooks";
import { useAuth } from "@/hooks/useAuth";
import { ACCIONES, RECURSOS, permiso } from "@/domain/permissions";
import {
  extractErrorMessage,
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
import SearchableSelect from "@/components/base/SearchableSelect";
import { AuditoriaRetentionBanner } from "@/features/auditoria";
import { showSuccess, showError } from "../../utils/alerts";

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

function formatAuditDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return DATE_TIME_FORMATTER.format(date);
}

const ACCION_OPTIONS = [
  { value: "CREATE", label: "Alta (CREATE)" },
  { value: "UPDATE", label: "Modificación (UPDATE)" },
  { value: "DELETE", label: "Baja (DELETE)" },
  { value: "RESTORE", label: "Restauración (RESTORE)" },
  { value: "LOGIN", label: "Inicio de sesión (LOGIN)" },
  { value: "LOGOUT", label: "Cierre de sesión (LOGOUT)" },
];

function getAccionBadge(accion) {
  const norm = String(accion || "").toUpperCase();
  if (norm.includes("CREATE") || norm.includes("ALTA") || norm.includes("CREAR")) {
    return {
      label: accion || "CREATE",
      className:
        "border border-success/30 bg-success-container text-on-success-container",
    };
  }
  if (norm.includes("DELETE") || norm.includes("BAJA") || norm.includes("ELIMINAR")) {
    return {
      label: accion || "DELETE",
      className:
        "border border-error/30 bg-error-container text-on-error-container",
    };
  }
  if (norm.includes("UPDATE") || norm.includes("EDIT") || norm.includes("ACTUALIZAR")) {
    return {
      label: accion || "UPDATE",
      className:
        "border border-primary/30 bg-primary-container text-on-primary-container",
    };
  }
  if (norm.includes("RESTORE") || norm.includes("ACTIV")) {
    return {
      label: accion || "RESTORE",
      className:
        "border border-warning/30 bg-warning-container text-on-warning-container",
    };
  }
  return {
    label: accion || "—",
    className: "border border-outline bg-surface-container text-on-surface",
  };
}

function normalizeAuditObject(raw) {
  if (!raw) return null;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? parsed
        : null;
    } catch {
      return null;
    }
  }
  if (typeof raw === "object" && !Array.isArray(raw)) return raw;
  return null;
}

function formatFieldLabel(key) {
  const spaced = String(key)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : key;
}

function formatDiffValue(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (typeof value === "number") return String(value);
  if (typeof value === "string") {
    // Detect ISO timestamp strings and format them legibly
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) {
      return formatAuditDateTime(value);
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.length === 0 ? "[]" : `${value.length} elemento(s)`;
  }
  if (typeof value === "object") {
    return value.nombre || value.descripcion || value.username || `Objeto (#${value.id ?? "—"})`;
  }
  return String(value);
}

function buildAuditDiffRows(valoresAnteriores, valoresNuevos) {
  const prevObj = normalizeAuditObject(valoresAnteriores) || {};
  const nextObj = normalizeAuditObject(valoresNuevos) || {};
  const keys = Array.from(
    new Set([...Object.keys(prevObj), ...Object.keys(nextObj)]),
  );

  return keys.map((key) => {
    const prevVal = prevObj[key];
    const nextVal = nextObj[key];
    const changed = JSON.stringify(prevVal) !== JSON.stringify(nextVal);
    return {
      key,
      label: formatFieldLabel(key),
      prevDisplay: formatDiffValue(prevVal),
      nextDisplay: formatDiffValue(nextVal),
      changed,
      isAdded: prevVal === undefined && nextVal !== undefined,
      isRemoved: prevVal !== undefined && nextVal === undefined,
    };
  });
}

function summarizeChanges(row) {
  const prevObj = normalizeAuditObject(row.valoresAnteriores);
  const nextObj = normalizeAuditObject(row.valoresNuevos);
  if (!prevObj && !nextObj) return "Sin detalle de cambios";
  if (!prevObj && nextObj) {
    const count = Object.keys(nextObj).length;
    return `Alta (${count} ${count === 1 ? "campo" : "campos"})`;
  }
  if (prevObj && !nextObj) {
    const count = Object.keys(prevObj).length;
    return `Baja (${count} ${count === 1 ? "campo" : "campos"})`;
  }
  const diffRows = buildAuditDiffRows(prevObj, nextObj);
  const changedCount = diffRows.filter((d) => d.changed).length;
  if (changedCount === 0) return "Sin cambios detectados";
  return `${changedCount} ${changedCount === 1 ? "campo modificado" : "campos modificados"}`;
}

export function Component() {
  const { can } = useAuth();
  const auditoria = useAuditoria({
    autoFetch: true,
    initialParams: { page: 1, limit: 10, order: "createdAt", direction: "DESC" },
  });
  const usuarios = useUsuario({
    autoFetch: true,
    initialParams: { noPagination: true },
  });

  const usuarioMap = useMemo(() => {
    const map = new Map();
    for (const u of usuarios.data) {
      map.set(String(getEntityId(u)), u);
    }
    return map;
  }, [usuarios.data]);

  const usuariosOptions = useMemo(
    () =>
      usuarios.data.map((u) => {
        const uId = getEntityId(u);
        return {
          value: String(uId),
          label: u.username || u.email || `Usuario #${uId}`,
          sublabel: u.email && u.username ? u.email : `#${uId}`,
        };
      }),
    [usuarios.data],
  );

  const [filtros, setFiltros] = useState({
    entidadTipo: "",
    entidadId: "",
    accion: "",
    usuarioId: "",
    fechaDesde: "",
    fechaHasta: "",
    order: "createdAt",
    direction: "DESC",
  });
  const [selectedLog, setSelectedLog] = useState(null);
  const [onlyChangedFields, setOnlyChangedFields] = useState(false);
  const [manualForm, setManualForm] = useState({
    entidadTipo: "",
    entidadId: "",
    accion: "",
    valoresNuevosText: "",
  });
  const [formError, setFormError] = useState("");

  function aplicarFiltros(next = filtros) {
    auditoria
      .setFilters({
        entidadTipo__contains: next.entidadTipo.trim() || undefined,
        entidadId: next.entidadId.trim()
          ? Number(next.entidadId.trim()) || next.entidadId.trim()
          : undefined,
        accion: next.accion || undefined,
        usuarioId: next.usuarioId
          ? Number(next.usuarioId) || next.usuarioId
          : undefined,
        createdAt__gte: next.fechaDesde
          ? `${next.fechaDesde}T00:00:00`
          : undefined,
        createdAt__lte: next.fechaHasta
          ? `${next.fechaHasta}T23:59:59`
          : undefined,
        order: next.order || "createdAt",
        direction: next.direction || "DESC",
      })
      .catch(() => {});
  }

  function handleFiltrar(event) {
    event.preventDefault();
    aplicarFiltros(filtros);
  }

  function handleLimpiarFiltros() {
    const reset = {
      entidadTipo: "",
      entidadId: "",
      accion: "",
      usuarioId: "",
      fechaDesde: "",
      fechaHasta: "",
      order: "createdAt",
      direction: "DESC",
    };
    setFiltros(reset);
    aplicarFiltros(reset);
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

  const hayFiltrosActivos = Boolean(
    filtros.entidadTipo ||
      filtros.entidadId ||
      filtros.accion ||
      filtros.usuarioId ||
      filtros.fechaDesde ||
      filtros.fechaHasta,
  );

  const selectedDiffRows = useMemo(() => {
    if (!selectedLog) return [];
    const all = buildAuditDiffRows(
      selectedLog.valoresAnteriores,
      selectedLog.valoresNuevos,
    );
    return onlyChangedFields ? all.filter((r) => r.changed) : all;
  }, [selectedLog, onlyChangedFields]);

  function resolveUsuarioLabel(row) {
    if (row.usuario?.username) return row.usuario.username;
    if (!row.usuarioId) return "Sistema";
    const found = usuarioMap.get(String(row.usuarioId));
    return found?.username || found?.email || `Usuario #${row.usuarioId}`;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        subdomain="Acceso y auditoría"
        title="Auditoría técnica del sistema"
        description="Registro transversal inmutable de eventos sobre entidades del sistema. No admite edición ni borrado."
        backTo="/panel"
        backLabel="Panel de dominio"
      />

      <AuditoriaRetentionBanner usuarioMap={usuarioMap} />

      <ErrorMessage message={formError || extractErrorMessage(auditoria.error)} />
      {auditoria.mutating && <LoadingSpinner label="Procesando auditoría..." />}

      <SectionCard title="Filtros de búsqueda">
        <form onSubmit={handleFiltrar} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-on-surface-variant">
                Tipo de entidad
              </span>
              <input
                placeholder="Ej. Bien, Usuario, Oficina..."
                value={filtros.entidadTipo}
                onChange={(e) =>
                  setFiltros({ ...filtros, entidadTipo: e.target.value })
                }
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-on-surface-variant">
                ID de entidad
              </span>
              <input
                placeholder="Ej. 42"
                value={filtros.entidadId}
                onChange={(e) =>
                  setFiltros({ ...filtros, entidadId: e.target.value })
                }
                className="h-9 w-full rounded border border-outline bg-surface px-2.5 text-xs"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-on-surface-variant">Acción</span>
              <select
                value={filtros.accion}
                onChange={(e) =>
                  setFiltros({ ...filtros, accion: e.target.value })
                }
                className="h-9 w-full rounded border border-outline bg-surface px-2 text-xs"
              >
                <option value="">Todas las acciones</option>
                {ACCION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-on-surface-variant">Usuario</span>
              <SearchableSelect
                value={filtros.usuarioId}
                onChange={(val) => setFiltros({ ...filtros, usuarioId: val })}
                options={usuariosOptions}
                placeholder="Todos los usuarios"
                emptyMessage="Sin usuarios coincidentes"
              />
            </div>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-on-surface-variant">Desde</span>
              <input
                type="date"
                value={filtros.fechaDesde}
                onChange={(e) =>
                  setFiltros({ ...filtros, fechaDesde: e.target.value })
                }
                className="h-9 w-full rounded border border-outline bg-surface px-2 text-xs"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-on-surface-variant">Hasta</span>
              <input
                type="date"
                value={filtros.fechaHasta}
                onChange={(e) =>
                  setFiltros({ ...filtros, fechaHasta: e.target.value })
                }
                className="h-9 w-full rounded border border-outline bg-surface px-2 text-xs"
              />
            </label>
            <div className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-on-surface-variant">
                Ordenar por
              </span>
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Ordenar auditoría por"
                  value={filtros.order}
                  onChange={(e) => {
                    const next = { ...filtros, order: e.target.value };
                    setFiltros(next);
                    aplicarFiltros(next);
                  }}
                  className="h-9 min-w-0 flex-1 rounded border border-outline bg-surface px-2 text-xs"
                >
                  <option value="createdAt">Fecha</option>
                  <option value="entidadTipo">Entidad</option>
                  <option value="accion">Acción</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const next = {
                      ...filtros,
                      direction: filtros.direction === "DESC" ? "ASC" : "DESC",
                    };
                    setFiltros(next);
                    aplicarFiltros(next);
                  }}
                  title={
                    filtros.direction === "DESC"
                      ? "Más recientes primero"
                      : "Más antiguos primero"
                  }
                  className="h-9 shrink-0 rounded border border-outline bg-surface px-2.5 text-xs text-on-surface hover:bg-surface-container"
                >
                  <i
                    className={`bi ${filtros.direction === "DESC" ? "bi-sort-down" : "bi-sort-up"}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            </div>
            <div className="flex items-end gap-2">
              <button
                type="submit"
                className="h-9 flex-1 rounded bg-primary px-3 text-xs font-semibold text-on-primary"
              >
                Aplicar filtros
              </button>
              {hayFiltrosActivos && (
                <button
                  type="button"
                  onClick={handleLimpiarFiltros}
                  className="h-9 shrink-0 rounded border border-outline bg-surface px-3 text-xs text-on-surface-variant hover:bg-surface-container"
                >
                  Limpiar
                </button>
              )}
            </div>
          </div>
        </form>
      </SectionCard>

      <SectionCard
        title="Eventos auditados"
        subtitle={`${auditoria.pagination?.total ?? auditoria.data.length} registros`}
      >
        <DataTable
          actionsWidthClass="w-32"
          columns={[
            {
              key: "fecha",
              label: "Fecha y hora",
              widthClass: "w-40",
              render: (r) => (
                <span className="font-mono text-xs tabular-nums">
                  {formatAuditDateTime(r.fecha ?? r.createdAt)}
                </span>
              ),
            },
            {
              key: "accion",
              label: "Acción",
              widthClass: "w-36",
              render: (r) => {
                const badge = getAccionBadge(r.accion);
                return (
                  <span
                    title={badge.label}
                    className={`inline-block max-w-full truncate rounded px-1.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                  >
                    {badge.label}
                  </span>
                );
              },
            },
            {
              key: "entidad",
              label: "Entidad",
              render: (r) => (
                <span className="font-medium text-on-surface">
                  {r.entidadTipo || r.entidad || "—"}
                  {r.entidadId != null ? ` #${r.entidadId}` : ""}
                </span>
              ),
            },
            {
              key: "usuarioId",
              label: "Usuario",
              render: (r) => resolveUsuarioLabel(r),
            },
            {
              key: "resumen",
              label: "Resumen",
              render: (r) => (
                <span className="text-xs text-on-surface-variant">
                  {summarizeChanges(r)}
                </span>
              ),
            },
          ]}
          rows={auditoria.data}
          loading={auditoria.loading}
          renderActions={(r) => (
            <button
              type="button"
              onClick={() => {
                setSelectedLog(r);
                setOnlyChangedFields(false);
              }}
              className="rounded border border-primary px-2 py-1 text-xs text-primary hover:bg-primary-container"
            >
              Ver detalle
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
          title={`Evento de auditoría #${getEntityId(selectedLog)}`}
          subtitle={`${selectedLog.entidadTipo || selectedLog.entidad || "Entidad"} #${selectedLog.entidadId ?? "—"} · ${formatAuditDateTime(selectedLog.fecha ?? selectedLog.createdAt)}`}
          focusKey={getEntityId(selectedLog) || true}
          actions={
            <div className="flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-on-surface-variant">
                <input
                  type="checkbox"
                  checked={onlyChangedFields}
                  onChange={(e) => setOnlyChangedFields(e.target.checked)}
                />
                <span>Solo campos modificados</span>
              </label>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="rounded border border-outline bg-surface px-2.5 py-1 text-xs"
              >
                Cerrar
              </button>
            </div>
          }
        >
          <div className="grid gap-3 md:grid-cols-4">
            <div className="rounded border border-outline-variant bg-surface-container-low p-3">
              <p className="text-[11px] text-on-surface-variant">Fecha y hora</p>
              <p className="font-mono text-xs font-semibold tabular-nums text-on-surface">
                {formatAuditDateTime(selectedLog.fecha ?? selectedLog.createdAt)}
              </p>
            </div>
            <div className="rounded border border-outline-variant bg-surface-container-low p-3">
              <p className="text-[11px] text-on-surface-variant">Acción</p>
              <div className="mt-0.5">
                {(() => {
                  const badge = getAccionBadge(selectedLog.accion);
                  return (
                    <span
                      className={`inline-block max-w-full break-words rounded px-1.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  );
                })()}
              </div>
            </div>
            <div className="rounded border border-outline-variant bg-surface-container-low p-3">
              <p className="text-[11px] text-on-surface-variant">Entidad</p>
              <p className="text-xs font-semibold text-on-surface">
                {selectedLog.entidadTipo || selectedLog.entidad || "—"}
                {selectedLog.entidadId != null
                  ? ` #${selectedLog.entidadId}`
                  : ""}
              </p>
            </div>
            <div className="rounded border border-outline-variant bg-surface-container-low p-3">
              <p className="text-[11px] text-on-surface-variant">Usuario</p>
              <p className="text-xs font-semibold text-on-surface">
                {resolveUsuarioLabel(selectedLog)}
              </p>
            </div>
          </div>

          {selectedDiffRows.length === 0 ? (
            <p className="rounded border border-outline-variant bg-surface-container-low p-3 text-xs text-on-surface-variant">
              No hay diferencias de campos registradas para este evento.
            </p>
          ) : (
            <div className="overflow-x-auto rounded border border-outline-variant">
              <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-outline bg-surface-container-low text-on-surface-variant">
                    <th className="w-44 px-3 py-2 font-semibold">Campo</th>
                    <th className="px-3 py-2 font-semibold">Valor anterior</th>
                    <th className="px-3 py-2 font-semibold">Valor nuevo</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {selectedDiffRows.map((row) => (
                    <tr
                      key={row.key}
                      className={
                        row.changed ? "bg-surface" : "bg-surface-container-low/40"
                      }
                    >
                      <td className="px-3 py-2 font-medium text-on-surface">
                        {row.label}
                      </td>
                      <td
                        className={`px-3 py-2 break-words ${
                          row.changed && row.prevDisplay !== "—"
                            ? "bg-error-container/50 text-on-error-container"
                            : "text-on-surface-variant"
                        }`}
                      >
                        {row.prevDisplay}
                      </td>
                      <td
                        className={`px-3 py-2 break-words ${
                          row.changed && row.nextDisplay !== "—"
                            ? "bg-success-container/50 font-medium text-on-success-container"
                            : "text-on-surface-variant"
                        }`}
                      >
                        {row.nextDisplay}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}

      {can(permiso(ACCIONES.CREAR, RECURSOS.AUDITORIA)) && (
        <details className="rounded border border-outline bg-surface p-4">
          <summary className="cursor-pointer text-xs font-semibold">
            Registro manual de evento de auditoría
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
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            />
            <input
              placeholder="Entidad ID"
              value={manualForm.entidadId}
              onChange={(e) =>
                setManualForm({ ...manualForm, entidadId: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
            />
            <input
              placeholder="Acción *"
              value={manualForm.accion}
              onChange={(e) =>
                setManualForm({ ...manualForm, accion: e.target.value })
              }
              className="h-9 rounded border border-outline bg-surface px-2 text-xs"
              required
            />
            <button
              type="submit"
              disabled={auditoria.mutating}
              className="inline-flex items-center justify-center gap-1.5 rounded bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
            >
              {auditoria.mutating && <ButtonSpinner />}
              <span>
                {auditoria.mutating ? "Registrando..." : "Registrar"}
              </span>
            </button>
            <textarea
              rows={2}
              placeholder='Detalle opcional en JSON (ej. {"motivo": "Control anual"})'
              value={manualForm.valoresNuevosText}
              onChange={(e) =>
                setManualForm({
                  ...manualForm,
                  valoresNuevosText: e.target.value,
                })
              }
              className="rounded border border-outline bg-surface p-2 font-mono text-xs md:col-span-4"
            />
          </form>
        </details>
      )}
    </div>
  );
}
