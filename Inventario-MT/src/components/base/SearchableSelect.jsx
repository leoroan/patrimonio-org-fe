// Selector buscable reutilizable con filtrado por texto, navegación por teclado y botón para limpiar.
import { useEffect, useMemo, useRef, useState } from "react";

export default function SearchableSelect({
  value = "",
  onChange,
  options = [],
  placeholder = "Seleccionar...",
  disabled = false,
  required = false,
  className = "",
  emptyMessage = "Sin coincidencias",
}) {
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  const selectedOption = useMemo(
    () => options.find((opt) => String(opt.value) === String(value)) || null,
    [options, value],
  );

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const labelMatch = String(opt.label || "").toLowerCase().includes(q);
      const sublabelMatch = String(opt.sublabel || "").toLowerCase().includes(q);
      return labelMatch || sublabelMatch;
    });
  }, [options, query]);

useEffect(() => {
    function handleOutsideClick(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
        setQuery("");
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  function handleSelect(opt) {
    onChange?.(String(opt.value));
    setOpen(false);
    setQuery("");
  }

  function handleClear(event) {
    event.stopPropagation();
    onChange?.("");
    setQuery("");
    setOpen(false);
    inputRef.current?.focus();
  }

  function handleKeyDown(event) {
    if (disabled) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!open) {
        setHighlightedIndex(0);
        setOpen(true);
        return;
      }
      setHighlightedIndex((prev) =>
        filteredOptions.length > 0 ? (prev + 1) % filteredOptions.length : 0,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setHighlightedIndex(0);
        setOpen(true);
        return;
      }
      setHighlightedIndex((prev) =>
        filteredOptions.length > 0
          ? (prev - 1 + filteredOptions.length) % filteredOptions.length
          : 0,
      );
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      const picked = filteredOptions[highlightedIndex];
      if (picked) handleSelect(picked);
    } else if (event.key === "Escape") {
      setOpen(false);
      setQuery("");
    }
  }

  const displayValue = open ? query : selectedOption ? selectedOption.label : "";

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {required && (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={value ? String(value) : ""}
          onChange={() => {}}
          className="pointer-events-none absolute inset-0 h-full w-full opacity-0"
        />
      )}

      <div className="relative flex items-center">
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-autocomplete="list"
          disabled={disabled}
          value={displayValue}
          placeholder={selectedOption ? selectedOption.label : placeholder}
          title={selectedOption ? selectedOption.label : undefined}
          onFocus={() => {
            if (!disabled) {
              setHighlightedIndex(0);
              setOpen(true);
            }
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setHighlightedIndex(0);
            if (!open) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="h-9 w-full text-ellipsis rounded border border-outline bg-surface pl-2 pr-7 text-sm text-on-surface placeholder:text-on-surface-variant/80 disabled:cursor-not-allowed disabled:opacity-50"
        />

        {value && !disabled ? (
          <button
            type="button"
            onClick={handleClear}
            title="Limpiar selección"
            aria-label="Limpiar selección"
            className="absolute right-1.5 rounded px-1 text-xs text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
          >
            ×
          </button>
        ) : (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-2 text-[10px] text-on-surface-variant"
          >
            ▾
          </span>
        )}
      </div>

      {open && !disabled && (
        <ul
          role="listbox"
          className="absolute z-50 mt-1 max-h-64 w-full min-w-64 overflow-auto rounded-md border border-outline bg-surface py-1 text-sm shadow-lg"
        >
          {filteredOptions.length === 0 ? (
            <li className="px-2.5 py-2 text-on-surface-variant">
              {emptyMessage}
            </li>
          ) : (
            filteredOptions.map((opt, idx) => {
              const isSelected = String(opt.value) === String(value);
              const isHighlighted = idx === highlightedIndex;
              return (
                <li
                  key={String(opt.value)}
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(opt);
                  }}
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  className={`cursor-pointer px-2.5 py-1.5 ${
                    isHighlighted
                      ? "bg-primary-container text-primary"
                      : isSelected
                        ? "bg-surface-container font-medium text-on-surface"
                        : "text-on-surface hover:bg-surface-container/60"
                  }`}
                >
                  <div className="break-words">{opt.label}</div>
                  {opt.sublabel && (
                    <div className="break-words text-xs text-on-surface-variant">
                      {opt.sublabel}
                    </div>
                  )}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
