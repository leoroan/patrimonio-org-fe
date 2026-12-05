// Vista legible de datos estructurados (objetos/arrays anidados) sin mostrar JSON crudo.
import { formatDateValue } from "@/lib/formatters";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?$/;
const HIDDEN_KEYS = new Set(["createdAt", "updatedAt", "deletedAt"]);

function humanize(key) {
  const spaced = String(key)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim()
    .toLowerCase();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function renderScalar(value) {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Sí" : "No";
  if (typeof value === "string" && ISO_DATE.test(value)) {
    return formatDateValue(value);
  }
  return String(value);
}

function Node({ value, depth }) {
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return <span className="text-on-surface-variant">Sin elementos</span>;
    }
    return (
      <ul className="space-y-2">
        {value.map((item, idx) => (
          <li
            key={idx}
            className="rounded border border-outline-variant bg-surface p-2"
          >
            <Node value={item} depth={depth + 1} />
          </li>
        ))}
      </ul>
    );
  }

  if (isPlainObject(value)) {
    const entries = Object.entries(value).filter(
      ([k]) => !HIDDEN_KEYS.has(k),
    );
    if (entries.length === 0) {
      return <span className="text-on-surface-variant">—</span>;
    }
    return (
      <dl className="grid gap-x-3 gap-y-1.5 sm:grid-cols-[minmax(7rem,max-content)_1fr]">
        {entries.map(([k, v]) => {
          const nested = v !== null && typeof v === "object";
          return (
            <div key={k} className={nested ? "sm:col-span-2" : "contents"}>
              <dt className="text-xs font-semibold text-on-surface-variant">
                {humanize(k)}
              </dt>
              <dd
                className={`text-xs text-on-surface break-words ${
                  nested ? "ml-2 border-l-2 border-outline-variant pl-3" : ""
                }`}
              >
                <Node value={v} depth={depth + 1} />
              </dd>
            </div>
          );
        })}
      </dl>
    );
  }

  return <span>{renderScalar(value)}</span>;
}

export default function DataView({ title, data, emptyMessage }) {
  return (
    <div className="rounded border border-outline-variant bg-surface-container-low p-3">
      {title && (
        <h3 className="mb-2 text-sm font-semibold text-on-surface">{title}</h3>
      )}
      {data === undefined || data === null ? (
        <p className="text-xs text-on-surface-variant">
          {emptyMessage || "Sin información disponible."}
        </p>
      ) : (
        <Node value={data} depth={0} />
      )}
    </div>
  );
}
