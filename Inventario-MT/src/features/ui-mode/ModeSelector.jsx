// Conmutador superior entre Modo Fácil y Modo Clásico con acceso directo a la personalización de vista.
import { useLocation, useNavigate } from "react-router";
import { useAuth } from "@/hooks/useAuth";
import { UI_MODES } from "@/features/ui-mode/easyCatalog";
import { useUiMode } from "@/features/ui-mode/useUiMode";

export default function ModeSelector() {
  const { isAuthenticated } = useAuth();
  const { isEasyMode, setMode, openCustomizer } = useUiMode();
  const location = useLocation();
  const navigate = useNavigate();

  if (!isAuthenticated) return null;

  function handleSelectEasy() {
    setMode(UI_MODES.EASY);
    if (!location.pathname.startsWith("/facil")) {
      navigate("/facil");
    }
  }

  function handleSelectLegacy() {
    setMode(UI_MODES.LEGACY);
    if (
      location.pathname === "/" ||
      location.pathname.startsWith("/facil")
    ) {
      navigate("/panel");
    }
  }

  return (
    <div className="flex items-center gap-1.5">
      <div
        role="group"
        aria-label="Modo de visualización"
        className="inline-flex h-10 items-center rounded border border-outline bg-surface-container-low p-0.5"
      >
        <button
          type="button"
          onClick={handleSelectEasy}
          aria-pressed={isEasyMode}
          className={`inline-flex h-full items-center gap-1.5 rounded px-2.5 text-xs font-semibold transition-colors focus-ring ${
            isEasyMode
              ? "bg-primary text-on-primary"
              : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
          }`}
        >
          <span aria-hidden="true" className="bi bi-lightning-charge" />
          <span>Modo Fácil</span>
        </button>

        <button
          type="button"
          onClick={handleSelectLegacy}
          aria-pressed={!isEasyMode}
          className={`inline-flex h-full items-center gap-1.5 rounded px-2.5 text-xs font-semibold transition-colors focus-ring ${
            !isEasyMode
              ? "bg-primary text-on-primary"
              : "text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
          }`}
        >
          <span aria-hidden="true" className="bi bi-grid" />
          <span>Clásico</span>
        </button>
      </div>

      {isEasyMode && (
        <button
          type="button"
          onClick={openCustomizer}
          title="Personalizar vista fácil"
          aria-label="Personalizar vista fácil"
          className="inline-flex h-10 w-10 items-center justify-center rounded border border-outline bg-surface text-xs text-on-surface hover:bg-surface-container focus-ring"
        >
          <span aria-hidden="true" className="bi bi-sliders text-sm" />
        </button>
      )}
    </div>
  );
}
