// Inspector plegable de estructuras JSON (estructura, dependencias, atributos o auditoría).
export default function JsonPreview({
  label = "Ver detalle estructurado",
  data,
  defaultOpen = false,
}) {
  if (data === undefined || data === null) {
    return (
      <p className="text-xs text-on-surface-variant">
        Sin información cargada para {label.toLowerCase()}.
      </p>
    );
  }

  return (
    <details
      open={defaultOpen}
      className="rounded border border-outline-variant bg-surface-container-low p-2 text-xs"
    >
      <summary className="cursor-pointer font-medium text-on-surface">
        {label}
      </summary>
      <pre className="mt-2 max-h-72 overflow-auto rounded border border-outline bg-surface p-2 text-xs tabular-nums text-on-surface">
        {typeof data === "string" ? data : JSON.stringify(data, null, 2)}
      </pre>
    </details>
  );
}

