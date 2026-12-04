// Menú global de accesibilidad: tamaño de fuente y tipografía persistidos en localStorage.
import { useEffect, useRef, useState } from "react";

const STORAGE_KEY = "inventario_mt_a11y_prefs";
const DEFAULT_SIZE = 14;
const FONT_SIZES = [12, 14, 16, 18];

const FONT_OPTIONS = [
  {
    id: "inter",
    label: "Inter (Estándar)",
    family: '"Inter", Arial, sans-serif',
  },
  {
    id: "readable",
    label: "Alta legibilidad (Verdana)",
    family: "Verdana, Tahoma, sans-serif",
  },
  {
    id: "serif",
    label: "Serif (Georgia)",
    family: 'Georgia, "Times New Roman", serif',
  },
  {
    id: "mono",
    label: "Monoespaciada",
    family: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  },
];

function loadPrefs() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { fontSize: DEFAULT_SIZE, fontId: "inter" };
    const parsed = JSON.parse(raw);
    const fontSize = FONT_SIZES.includes(Number(parsed?.fontSize))
      ? Number(parsed.fontSize)
      : DEFAULT_SIZE;
    const fontId = FONT_OPTIONS.some((f) => f.id === parsed?.fontId)
      ? parsed.fontId
      : "inter";
    return { fontSize, fontId };
  } catch {
    return { fontSize: DEFAULT_SIZE, fontId: "inter" };
  }
}

function applyPrefs({ fontSize, fontId }) {
  const root = document.documentElement;
  root.style.fontSize = `${fontSize}px`;
  const font =
    FONT_OPTIONS.find((f) => f.id === fontId) || FONT_OPTIONS[0];
  root.style.setProperty("--font-sans", font.family);
  root.style.fontFamily = font.family;
}

function savePrefs(prefs) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignorar errores de almacenamiento.
  }
}

export default function AccessibilityMenu() {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState(() => loadPrefs());
  const containerRef = useRef(null);

  useEffect(() => {
    applyPrefs(prefs);
    savePrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    if (!open) return;
    function handleOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    function handleKeyDown(event) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const sizeIndex = FONT_SIZES.indexOf(prefs.fontSize);
  const scalePercent = Math.round((prefs.fontSize / DEFAULT_SIZE) * 100);
  const isDefault = prefs.fontSize === DEFAULT_SIZE && prefs.fontId === "inter";

  function decreaseSize() {
    if (sizeIndex > 0) {
      setPrefs((prev) => ({ ...prev, fontSize: FONT_SIZES[sizeIndex - 1] }));
    }
  }

  function increaseSize() {
    if (sizeIndex < FONT_SIZES.length - 1) {
      setPrefs((prev) => ({ ...prev, fontSize: FONT_SIZES[sizeIndex + 1] }));
    }
  }

  function resetPrefs() {
    setPrefs({ fontSize: DEFAULT_SIZE, fontId: "inter" });
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label="Opciones de accesibilidad y fuente"
        title="Accesibilidad (tamaño y tipografía)"
        className={`flex h-10 items-center gap-1.5 rounded border px-3 text-xs font-medium focus-ring focus-visible:ring-2 focus-visible:ring-focus-ring ${
          open || !isDefault
            ? "border-primary bg-primary-container text-primary"
            : "border-outline bg-surface text-on-surface hover:bg-surface-container"
        }`}
      >
        <i className="bi bi-universal-access text-sm" aria-hidden="true" />
        <span className="hidden sm:inline">Aa</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Configuración de texto y accesibilidad"
          className="absolute right-0 z-30 mt-2 w-64 space-y-3 rounded border border-outline bg-surface p-3.5 shadow-lg"
        >
          <div className="flex items-center justify-between border-b border-outline-variant pb-2">
            <span className="text-xs font-semibold text-on-surface">
              Accesibilidad
            </span>
            {!isDefault && (
              <button
                type="button"
                onClick={resetPrefs}
                className="text-[11px] font-medium text-primary hover:underline"
              >
                Restablecer
              </button>
            )}
          </div>

          {/* Control de tamaño de fuente */}
          <div className="space-y-1.5">
            <span className="block text-[11px] font-medium text-on-surface-variant">
              Tamaño de texto
            </span>
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={decreaseSize}
                disabled={sizeIndex <= 0}
                aria-label="Disminuir tamaño de texto"
                className="flex h-8 flex-1 items-center justify-center rounded border border-outline bg-surface text-xs font-semibold text-on-surface hover:bg-surface-container disabled:opacity-40"
              >
                A-
              </button>
              <span className="w-12 text-center text-xs font-semibold tabular-nums text-on-surface">
                {scalePercent}%
              </span>
              <button
                type="button"
                onClick={increaseSize}
                disabled={sizeIndex >= FONT_SIZES.length - 1}
                aria-label="Aumentar tamaño de texto"
                className="flex h-8 flex-1 items-center justify-center rounded border border-outline bg-surface text-xs font-semibold text-on-surface hover:bg-surface-container disabled:opacity-40"
              >
                A+
              </button>
            </div>
          </div>

          {/* Selector de tipografía */}
          <div className="space-y-1.5">
            <label
              htmlFor="a11y-font-select"
              className="block text-[11px] font-medium text-on-surface-variant"
            >
              Tipografía
            </label>
            <select
              id="a11y-font-select"
              value={prefs.fontId}
              onChange={(e) =>
                setPrefs((prev) => ({ ...prev, fontId: e.target.value }))
              }
              className="h-9 w-full rounded border border-outline bg-surface px-2 text-xs text-on-surface"
            >
              {FONT_OPTIONS.map((font) => (
                <option key={font.id} value={font.id}>
                  {font.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
    </div>
  );
}
