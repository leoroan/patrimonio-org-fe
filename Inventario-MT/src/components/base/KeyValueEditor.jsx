// Editor visual de atributos clave-valor y notas libres que serializa a un objeto JSON limpio.
import { useEffect, useRef, useState } from "react";

let nextRowId = 1;

function parseObjectToState(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return { rows: [], notes: "" };
  }
  const notes = typeof obj.notas === "string" ? obj.notas : "";
  const rows = Object.entries(obj)
    .filter(([k]) => k !== "notas")
    .map(([k, v]) => ({
      id: nextRowId++,
      key: String(k),
      value:
        v === null || v === undefined
          ? ""
          : typeof v === "object"
            ? JSON.stringify(v)
            : String(v),
    }));
  return { rows, notes };
}

function serializeStateToObject(rows, notes) {
  const result = {};
  for (const row of rows) {
    const cleanKey = row.key.trim();
    if (!cleanKey) continue;
    result[cleanKey] = row.value.trim();
  }
  const cleanNotes = notes.trim();
  if (cleanNotes) {
    result.notas = cleanNotes;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

export default function KeyValueEditor({
  label,
  value,
  onChange,
  keyPlaceholder = "Ej: RAM",
  valuePlaceholder = "Ej: 16GB",
  notesPlaceholder = "Notas o descripción libre (opcional)",
  className = "",
}) {
  const initial = parseObjectToState(value);
  const [rows, setRows] = useState(initial.rows);
  const [notes, setNotes] = useState(initial.notes);
  const lastEmittedRef = useRef(JSON.stringify(value ?? null));

  useEffect(() => {
    const incoming = JSON.stringify(value ?? null);
    if (incoming !== lastEmittedRef.current) {
      const parsed = parseObjectToState(value);
      setRows(parsed.rows);
      setNotes(parsed.notes);
      lastEmittedRef.current = incoming;
    }
  }, [value]);

  function emit(nextRows, nextNotes) {
    const serialized = serializeStateToObject(nextRows, nextNotes);
    lastEmittedRef.current = JSON.stringify(serialized ?? null);
    onChange?.(serialized);
  }

  function handleAddRow() {
    const nextRows = [...rows, { id: nextRowId++, key: "", value: "" }];
    setRows(nextRows);
  }

  function handleRowChange(rowId, field, fieldValue) {
    const nextRows = rows.map((r) =>
      r.id === rowId ? { ...r, [field]: fieldValue } : r,
    );
    setRows(nextRows);
    emit(nextRows, notes);
  }

  function handleRemoveRow(rowId) {
    const nextRows = rows.filter((r) => r.id !== rowId);
    setRows(nextRows);
    emit(nextRows, notes);
  }

  function handleNotesChange(nextNotes) {
    setNotes(nextNotes);
    emit(rows, nextNotes);
  }

  return (
    <div
      className={`space-y-2 rounded border border-outline bg-surface p-3 text-xs ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        {label && (
          <span className="font-medium text-on-surface">{label}</span>
        )}
        <button
          type="button"
          onClick={handleAddRow}
          className="rounded border border-primary px-2.5 py-1 text-xs font-medium text-primary hover:bg-primary/5"
        >
          + Agregar atributo
        </button>
      </div>

      {rows.length > 0 && (
        <div className="space-y-1.5">
          {rows.map((row) => (
            <div key={row.id} className="flex items-center gap-2">
              <input
                type="text"
                placeholder={keyPlaceholder}
                value={row.key}
                onChange={(e) => handleRowChange(row.id, "key", e.target.value)}
                className="h-8 flex-1 rounded border border-outline bg-surface px-2 text-xs"
              />
              <input
                type="text"
                placeholder={valuePlaceholder}
                value={row.value}
                onChange={(e) =>
                  handleRowChange(row.id, "value", e.target.value)
                }
                className="h-8 flex-1 rounded border border-outline bg-surface px-2 text-xs"
              />
              <button
                type="button"
                onClick={() => handleRemoveRow(row.id)}
                className="h-8 rounded border border-error/50 px-2 text-xs text-error hover:bg-error/5"
                title="Quitar atributo"
              >
                Quitar
              </button>
            </div>
          ))}
        </div>
      )}

      <input
        type="text"
        placeholder={notesPlaceholder}
        value={notes}
        onChange={(e) => handleNotesChange(e.target.value)}
        className="h-8 w-full rounded border border-outline bg-surface px-2 text-xs"
      />
    </div>
  );
}
