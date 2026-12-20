// Selector buscable reutilizable con virtualización, soporte asíncrono opcional,
// filtrado por texto, navegación por teclado y botón para limpiar.
import { useEffect, useMemo, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";

function VirtualOptionList({
  items,
  value,
  highlightedIndex,
  onSelect,
  onHighlight,
}) {
  "use no memo";

  const scrollRef = useRef(null);

  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 40,
    overscan: 6,
  });

  useEffect(() => {
    if (
      items.length > 0 &&
      highlightedIndex >= 0 &&
      highlightedIndex < items.length
    ) {
      virtualizer.scrollToIndex(highlightedIndex, { align: "auto" });
    }
  }, [highlightedIndex, items.length, virtualizer]);

  return (
    <div
      ref={scrollRef}
      role="listbox"
      className="absolute z-50 mt-1 max-h-64 w-full min-w-64 overflow-auto rounded-md border border-outline bg-surface py-1 text-sm shadow-lg"
    >
      <div
        style={{
          height: `${virtualizer.getTotalSize()}px`,
          width: "100%",
          position: "relative",
        }}
      >
        {virtualizer.getVirtualItems().map((virtualRow) => {
          const opt = items[virtualRow.index];
          const isSelected = String(opt.value) === String(value);
          const isHighlighted = virtualRow.index === highlightedIndex;
          return (
            <div
              key={String(opt.value)}
              data-index={virtualRow.index}
              ref={virtualizer.measureElement}
              role="option"
              aria-selected={isSelected}
              onMouseDown={(e) => {
                e.preventDefault();
                onSelect(opt);
              }}
              onMouseEnter={() => onHighlight(virtualRow.index)}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                transform: `translateY(${virtualRow.start}px)`,
              }}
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
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function SearchableSelect({
  value = "",
  onChange,
  options = [],
  placeholder = "Seleccionar...",
  disabled = false,
  required = false,
  className = "",
  emptyMessage = "Sin coincidencias",
  loadOptions,
  debounceMs = 300,
  minChars = 0,
  loadingMessage = "Buscando...",
  selectedOption: externalSelectedOption = null,
}) {
  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const isAsync = typeof loadOptions === "function";

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [asyncOptions, setAsyncOptions] = useState([]);
  const [asyncLoading, setAsyncLoading] = useState(false);
  const [selectedCache, setSelectedCache] = useState(null);

  const selectedOption = useMemo(() => {
    const strVal = value === null || value === undefined ? "" : String(value);
    if (!strVal) return null;

    const fromOptions = options.find((opt) => String(opt.value) === strVal);
    if (fromOptions) return fromOptions;

    if (isAsync) {
      const fromAsync = asyncOptions.find(
        (opt) => String(opt.value) === strVal,
      );
      if (fromAsync) return fromAsync;
    }

    if (selectedCache && String(selectedCache.value) === strVal) {
      return selectedCache;
    }

    if (
      externalSelectedOption &&
      String(externalSelectedOption.value) === strVal
    ) {
      return externalSelectedOption;
    }

    return null;
  }, [options, asyncOptions, value, isAsync, selectedCache, externalSelectedOption]);

  const trimmedQuery = query.trim();
  const isBelowMinChars = isAsync && trimmedQuery.length < minChars;

  useEffect(() => {
    if (!isAsync || !open || disabled || isBelowMinChars) {
      return undefined;
    }

    let controller = null;
    const timer = setTimeout(() => {
      controller = new AbortController();
      setAsyncLoading(true);

      Promise.resolve(loadOptions(trimmedQuery, { signal: controller.signal }))
        .then((result) => {
          if (controller.signal.aborted) return;
          setAsyncOptions(Array.isArray(result) ? result : []);
          setHighlightedIndex(0);
          setAsyncLoading(false);
        })
        .catch((err) => {
          if (err?.name === "AbortError" || controller.signal.aborted) return;
          setAsyncOptions([]);
          setAsyncLoading(false);
        });
    }, debounceMs);

    return () => {
      clearTimeout(timer);
      controller?.abort();
    };
  }, [isAsync, open, disabled, isBelowMinChars, trimmedQuery, loadOptions, debounceMs]);

  const filteredOptions = useMemo(() => {
    if (isAsync) {
      return isBelowMinChars ? [] : asyncOptions;
    }
    const q = trimmedQuery.toLowerCase();
    if (!q) return options;
    return options.filter((opt) => {
      const labelMatch = String(opt.label || "").toLowerCase().includes(q);
      const sublabelMatch = String(opt.sublabel || "").toLowerCase().includes(q);
      return labelMatch || sublabelMatch;
    });
  }, [isAsync, isBelowMinChars, asyncOptions, options, trimmedQuery]);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
        setQuery("");
        setAsyncLoading(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  function handleSelect(opt) {
    setSelectedCache(opt);
    onChange?.(String(opt.value), opt);
    setOpen(false);
    setQuery("");
    setAsyncLoading(false);
  }

  function handleClear(event) {
    event.stopPropagation();
    setSelectedCache(null);
    onChange?.("");
    setQuery("");
    setOpen(false);
    setAsyncLoading(false);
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
      setAsyncLoading(false);
    }
  }

  const displayValue = open ? query : selectedOption ? selectedOption.label : "";

  const statusMessage = useMemo(() => {
    if (isAsync) {
      if (isBelowMinChars) {
        return `Escribí al menos ${minChars} ${minChars === 1 ? "carácter" : "caracteres"}`;
      }
      if (asyncLoading) {
        return loadingMessage;
      }
    }
    if (filteredOptions.length === 0) {
      return emptyMessage;
    }
    return null;
  }, [
    isAsync,
    isBelowMinChars,
    minChars,
    asyncLoading,
    loadingMessage,
    filteredOptions.length,
    emptyMessage,
  ]);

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
        statusMessage ? (
          <div
            role="listbox"
            className="absolute z-50 mt-1 max-h-64 w-full min-w-64 overflow-auto rounded-md border border-outline bg-surface py-1 text-sm shadow-lg"
          >
            <div className="px-2.5 py-2 text-on-surface-variant">
              {statusMessage}
            </div>
          </div>
        ) : (
          <VirtualOptionList
            items={filteredOptions}
            value={value}
            highlightedIndex={highlightedIndex}
            onSelect={handleSelect}
            onHighlight={setHighlightedIndex}
          />
        )
      )}
    </div>
  );
}
