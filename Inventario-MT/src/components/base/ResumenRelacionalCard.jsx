// Tarjeta de resumen relacional legible para mostrar estructura y dependencias sin JSON crudo.
import { formatDateValue } from "@/lib/formatters";

const ISO_DATE_RE =
  /^\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

function formatScalarValue(val) {
  if (typeof val === "string" && ISO_DATE_RE.test(val.trim())) {
    return formatDateValue(val);
  }
  return String(val);
}

const IGNORED_SUMMARY_KEYS = new Set([
  "id",
  "empresaId",
  "direccionPadreId",
  "edificioId",
  "ubicacionId",
  "createdAt",
  "updatedAt",
  "deletedAt",
  "created_at",
  "updated_at",
  "deleted_at",
  "eliminado",
]);

const SUMMARY_LABELS = {
  subdirecciones: "Subdirecciones",
  direccionesHijas: "Subdirecciones",
  hijos: "Subdirecciones",
  oficinas: "Oficinas",
  depositos: "Depósitos",
  ubicaciones: "Ubicaciones",
  edificio: "Edificio",
  piso: "Piso",
  tipo: "Tipo",
  adscripciones: "Adscripciones",
  empleados: "Empleados",
  asignaciones: "Asignaciones",
  bienes: "Bienes",
  stocksInsumos: "Stock de insumos",
  total: "Total",
  responsabilidades: "Responsables",
  responsables: "Responsables",
  totalSubdirecciones: "Subdirecciones",
  totalOficinas: "Oficinas",
  totalDepositos: "Depósitos",
  totalEmpleados: "Empleados",
  totalAdscripciones: "Adscripciones",
  totalAsignaciones: "Asignaciones",
  totalBienes: "Bienes",
  puedeEliminar: "Puede eliminarse",
  tieneDependencias: "Tiene dependencias",
  activo: "Activo",
};

function formatSummaryKey(key) {
  if (SUMMARY_LABELS[key]) return SUMMARY_LABELS[key];
  const spaced = String(key)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  return spaced ? spaced.charAt(0).toUpperCase() + spaced.slice(1) : key;
}

function formatItemLabel(item, index) {
  if (item === null || item === undefined) return `Elemento #${index + 1}`;
  if (typeof item !== "object") return String(item);
  const fullName = [item.apellido, item.nombre].filter(Boolean).join(", ");
  if (item.apellido && item.nombre) return fullName;
  if (item.empleado && typeof item.empleado === "object") {
    return formatItemLabel(item.empleado, index);
  }
  if (item.bien && typeof item.bien === "object") {
    return formatItemLabel(item.bien, index);
  }
  return (
    item.nombre ||
    item.descripcion ||
    item.razonSocial ||
    item.codigo ||
    item.mtEquipo ||
    item.numeroPatrimonio ||
    (item.id !== undefined ? `Registro #${item.id}` : `Elemento #${index + 1}`)
  );
}

function isIgnoredKey(key) {
  return (
    IGNORED_SUMMARY_KEYS.has(key) ||
    key.endsWith("Id") ||
    key.endsWith("_id")
  );
}

export default function ResumenRelacionalCard({ title, data }) {
  const isEmpty =
    !data ||
    (Array.isArray(data) && data.length === 0) ||
    (typeof data === "object" &&
      !Array.isArray(data) &&
      Object.keys(data).length === 0);

  if (isEmpty) {
    return (
      <div className="flex h-full flex-col overflow-hidden rounded border border-outline-variant bg-surface">
        <div className="border-b border-outline-variant bg-surface-container-low px-4 py-2.5">
          <p className="text-xs font-semibold text-on-surface">{title}</p>
        </div>
        <p className="p-4 text-xs text-on-surface-variant">
          Sin datos disponibles para mostrar.
        </p>
      </div>
    );
  }

  const normalized = Array.isArray(data) ? { elementos: data } : data;
  const entries = Object.entries(normalized).filter(
    ([key, val]) =>
      !isIgnoredKey(key) &&
      val !== null &&
      val !== undefined &&
      val !== "",
  );

  const rows = [];

  for (const [key, val] of entries) {
    const label = formatSummaryKey(key);
    if (typeof val === "number") {
      rows.push({ key, label, value: String(val) });
    } else if (typeof val === "boolean") {
      rows.push({ key, label, value: val ? "Sí" : "No" });
    } else if (typeof val === "string") {
      rows.push({ key, label, value: formatScalarValue(val) });
    } else if (Array.isArray(val)) {
      const preview = val.slice(0, 5).map((item, idx) => formatItemLabel(item, idx));
      rows.push({
        key,
        label,
        value: String(val.length),
        subItems: preview,
        extraCount: Math.max(0, val.length - 5),
      });
    } else if (typeof val === "object") {
      const nestedNumbers = Object.entries(val).filter(
        ([nKey, v]) => !isIgnoredKey(nKey) && typeof v === "number",
      );
      if (nestedNumbers.length > 0) {
        for (const [nKey, nVal] of nestedNumbers) {
          rows.push({
            key: `${key}-${nKey}`,
            label: formatSummaryKey(nKey),
            value: String(nVal),
          });
        }
      } else {
        rows.push({
          key,
          label,
          value: formatItemLabel(val, 0),
        });
      }
    }
  }

  return (
    <div className="flex h-full flex-col overflow-hidden rounded border border-outline-variant bg-surface">
      <div className="border-b border-outline-variant bg-surface-container-low px-4 py-2.5">
        <p className="text-xs font-semibold text-on-surface">{title}</p>
      </div>
      <dl className="divide-y divide-outline-variant">
        {rows.map((row) => (
          <div key={row.key} className="px-4 py-2.5">
            <div className="flex items-center justify-between gap-4">
              <dt className="text-xs text-on-surface-variant">{row.label}</dt>
              <dd className="text-xs font-semibold tabular-nums text-on-surface">
                {row.value}
              </dd>
            </div>
            {row.subItems && row.subItems.length > 0 && (
              <ul className="mt-2 space-y-1 border-l-2 border-outline-variant pl-2.5">
                {row.subItems.map((itemLabel, idx) => (
                  <li
                    key={`${row.key}-item-${idx}`}
                    className="text-xs text-on-surface"
                  >
                    {itemLabel}
                  </li>
                ))}
                {row.extraCount > 0 && (
                  <li className="text-[11px] font-medium text-on-surface-variant">
                    +{row.extraCount} más
                  </li>
                )}
              </ul>
            )}
          </div>
        ))}
      </dl>
    </div>
  );
}
