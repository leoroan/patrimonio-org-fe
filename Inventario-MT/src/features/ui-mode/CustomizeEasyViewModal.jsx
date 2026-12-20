// Diálogo para elegir foco inicial de trabajo y secciones visibles en el Modo Fácil.
import ModalBase from "@/features/comprobantes/components/ModalBase";
import { useUiMode } from "@/features/ui-mode/useUiMode";

export default function CustomizeEasyViewModal({ open, onClose }) {
  const {
    availableWorkspaces,
    defaultFocus,
    setDefaultFocus,
    activeWorkspace,
    showFocusSwitcher,
    permittedModules,
    hiddenModuleIds,
    toggleModuleVisibility,
    resetCustomization,
  } = useUiMode();

  const hiddenSet = new Set(hiddenModuleIds);

  return (
    <ModalBase
      open={open}
      onClose={onClose}
      title="Personalizar vista de Modo Fácil"
      subtitle="Ajustá qué secciones aparecen en tu menú lateral para trabajar más cómodo."
      maxWidthClass="max-w-2xl"
      footer={
        <>
          <button
            type="button"
            onClick={resetCustomization}
            className="h-9 rounded border border-outline bg-surface px-3.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
          >
            Restaurar vista sugerida
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover focus-ring"
          >
            Listo
          </button>
        </>
      }
    >
      <div className="space-y-5">
        {showFocusSwitcher ? (
          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-on-surface">
                1. Foco inicial al iniciar sesión
              </h3>
              <span className="inline-flex items-center gap-1 rounded border border-primary/30 bg-primary-container px-2 py-0.5 text-[11px] font-medium text-primary">
                <i
                  className={`bi ${activeWorkspace.icon}`}
                  aria-hidden="true"
                />
                <span>Foco actual: {activeWorkspace.shortLabel}</span>
              </span>
            </div>
            <p className="text-xs text-on-surface-variant">
              Elegí con qué área preferís abrir el sistema. Siempre podés
              cambiar de foco en un clic desde el menú lateral.
            </p>

            <div className="grid gap-2 sm:grid-cols-2">
              {availableWorkspaces.map((ws) => {
                const isSelected = defaultFocus === ws.id;
                return (
                  <button
                    key={ws.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setDefaultFocus(ws.id)}
                    className={`flex items-start gap-2.5 rounded border p-3 text-left transition-colors focus-ring ${
                      isSelected
                        ? "border-primary bg-primary-container/60 text-on-surface"
                        : "border-outline bg-surface hover:bg-surface-container-low"
                    }`}
                  >
                    <i
                      className={`bi ${ws.icon} mt-0.5 text-sm text-primary`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-on-surface">
                        {ws.label}
                      </p>
                      <p className="mt-0.5 text-[11px] text-on-surface-variant">
                        {ws.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        ) : (
          <div className="flex items-start gap-2.5 rounded border border-primary/25 bg-primary-container/50 p-3.5 text-xs text-on-surface">
            <i
              className={`bi ${activeWorkspace.icon} mt-0.5 shrink-0 text-sm text-primary`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="font-semibold text-on-surface">
                Vista adaptada a {activeWorkspace.label}
              </p>
              <p className="mt-0.5 text-[11px] text-on-surface-variant">
                Tu menú se organiza automáticamente según las secciones
                habilitadas para tu área de trabajo.
              </p>
            </div>
          </div>
        )}

        <section
          className={`space-y-2.5 ${
            showFocusSwitcher ? "border-t border-outline-variant pt-4" : ""
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-on-surface">
              {showFocusSwitcher
                ? "2. Secciones visibles en el menú"
                : "Secciones visibles en el menú"}
            </h3>
            <span className="text-[11px] text-on-surface-variant">
              Orden automático según tu área
            </span>
          </div>
          <p className="text-xs text-on-surface-variant">
            Activá o desactivá secciones para mantener limpia tu pantalla.
          </p>

          <ul className="divide-y divide-outline-variant rounded border border-outline bg-surface">
            {permittedModules.map((mod) => {
              const isPinned = Boolean(mod.alwaysVisible);
              const isVisible = isPinned || !hiddenSet.has(mod.id);

              return (
                <li key={mod.id} className="px-3.5 py-2.5">
                  <label className="flex min-w-0 cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={isVisible}
                      disabled={isPinned}
                      onChange={() => toggleModuleVisibility(mod.id)}
                      className="mt-0.5 h-4 w-4 rounded border-outline text-primary accent-primary disabled:opacity-60"
                    />
                    <span
                      aria-hidden="true"
                      className={`bi ${mod.icon} mt-0.5 text-sm text-primary`}
                    />
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-on-surface">
                        <span>{mod.label}</span>
                        {isPinned && (
                          <span className="rounded border border-outline bg-surface-container px-1.5 py-0.5 text-[10px] font-medium text-on-surface-variant">
                            Fijo
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-on-surface-variant">
                        {mod.description}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </ModalBase>
  );
}
