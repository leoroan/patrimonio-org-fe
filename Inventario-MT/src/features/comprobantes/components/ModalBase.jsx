// Contenedor de diálogo modal institucional accesible: portal al documento, bloqueo de scroll y cierre con Escape.
import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";

export default function ModalBase({
  open = false,
  onClose,
  title,
  subtitle,
  badge,
  footer,
  busy = false,
  maxWidthClass = "max-w-3xl",
  children,
}) {
  const titleId = useId();
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    const previousFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    // Focaliza el diálogo si el foco actual quedó fuera del contenedor modal.
    const focusTimer = window.setTimeout(() => {
      if (
        dialogRef.current &&
        !dialogRef.current.contains(document.activeElement)
      ) {
        dialogRef.current.focus();
      }
    }, 10);

    function handleKeyDown(event) {
      if (event.key === "Escape" && !busy) {
        event.stopPropagation();
        onClose?.();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocused && typeof previousFocused.focus === "function") {
        try {
          previousFocused.focus();
        } catch {
          // Ignorar si el elemento disparador ya no está montado.
        }
      }
    };
  }, [open, busy, onClose]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-on-background/45 p-3 sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onClose?.();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`flex max-h-[calc(100vh-2rem)] w-full ${maxWidthClass} flex-col rounded border border-outline bg-surface text-on-surface shadow-lg outline-none`}
      >
        <header className="flex items-start justify-between gap-3 border-b border-outline-variant bg-surface-container-low px-5 py-3.5">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id={titleId}
                className="text-base font-semibold text-on-surface"
              >
                {title}
              </h2>
              {badge}
            </div>
            {subtitle && (
              <p className="text-xs text-on-surface-variant">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => onClose?.()}
            aria-label="Cerrar ventana"
            title="Cerrar"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded border border-outline bg-surface text-xs text-on-surface hover:bg-surface-container focus-ring disabled:opacity-50"
          >
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-outline-variant bg-surface-container-low px-5 py-3">
            {footer}
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}
