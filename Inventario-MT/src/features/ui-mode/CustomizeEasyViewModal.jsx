// Diálogo para elegir perfil sugerido y personalizar visibilidad y orden de módulos del Modo Fácil.
import ModalBase from "@/features/comprobantes/components/ModalBase";
import { PROFILE_LIST } from "@/features/ui-mode/easyCatalog";
import { useUiMode } from "@/features/ui-mode/useUiMode";

export default function CustomizeEasyViewModal({ open, onClose }) {
  const {
    inferredProfile,
    effectiveProfile,
    profileOverride,
    applyProfilePreset,
    permittedModules,
    hiddenModuleIds,
    toggleModuleVisibility,
    moveModule,
    resetCustomization,
  } = useUiMode();

  const hiddenSet = new Set(hiddenModuleIds);

  return (
    <ModalBase
      open={open}
      onClose={onClose}
      title="Personalizar vista de Modo Fácil"
      subtitle="Elegí una plantilla de trabajo o ajustá qué secciones aparecen y en qué orden."
      maxWidthClass="max-w-2xl"
      footer={
        <>
          <button
            type="button"
            onClick={resetCustomization}
            className="h-9 rounded border border-outline bg-surface px-3.5 text-xs font-medium text-on-surface hover:bg-surface-container focus-ring"
          >
            Restaurar valores sugeridos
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
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-on-surface">
              1. Plantilla rápida según tu rol
            </h3>
            <span className="inline-flex items-center gap-1 rounded border border-primary/30 bg-primary-container px-2 py-0.5 text-[11px] font-medium text-primary">
              <i className="bi bi-person-check" aria-hidden="true" />
              <span>Detectado por permisos: {inferredProfile.shortLabel}</span>
            </span>
          </div>
          <p className="text-xs text-on-surface-variant">
            Podés usar el perfil detectado automáticamente o aplicar una plantilla
            enfocada en tu tarea actual.
          </p>

          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => applyProfilePreset(null)}
              className={`flex items-start gap-2.5 rounded border p-3 text-left transition-colors focus-ring ${
                profileOverride === null
                  ? "border-primary bg-primary-container/60 text-on-surface"
                  : "border-outline bg-surface hover:bg-surface-container-low"
              }`}
            >
              <i
                className="bi bi-magic mt-0.5 text-sm text-primary"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-on-surface">
                  Automático ({inferredProfile.shortLabel})
                </p>
                <p className="mt-0.5 text-[11px] text-on-surface-variant">
                  Muestra todos los módulos habilitados para tu cuenta ordenados por
                  frecuencia operativa.
                </p>
              </div>
            </button>

            {PROFILE_LIST.map((preset) => {
              const isSelected = profileOverride === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyProfilePreset(preset.id)}
                  className={`flex items-start gap-2.5 rounded border p-3 text-left transition-colors focus-ring ${
                    isSelected
                      ? "border-primary bg-primary-container/60 text-on-surface"
                      : "border-outline bg-surface hover:bg-surface-container-low"
                  }`}
                >
                  <i
                    className={`bi ${preset.icon} mt-0.5 text-sm text-primary`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-on-surface">
                      {preset.shortLabel}
                    </p>
                    <p className="mt-0.5 text-[11px] text-on-surface-variant">
                      {preset.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <section className="space-y-2.5 border-t border-outline-variant pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-on-surface">
              2. Módulos visibles y orden del menú
            </h3>
            <span className="text-[11px] text-on-surface-variant">
              Perfil activo: <strong className="text-on-surface">{effectiveProfile.shortLabel}</strong>
            </span>
          </div>
          <p className="text-xs text-on-surface-variant">
            Activá o desactivá secciones para mantener limpia tu pantalla y usá las
            flechas para ordenar tus accesos.
          </p>

          <ul className="divide-y divide-outline-variant rounded border border-outline bg-surface">
            {permittedModules.map((mod, index) => {
              const isPinned = Boolean(mod.alwaysVisible);
              const isVisible = isPinned || !hiddenSet.has(mod.id);
              const canMoveUp = !isPinned && index > 1;
              const canMoveDown =
                !isPinned && index < permittedModules.length - 1;

              return (
                <li
                  key={mod.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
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

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      disabled={!canMoveUp}
                      onClick={() => moveModule(mod.id, "up")}
                      title="Subir posición"
                      aria-label={`Subir ${mod.shortLabel}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded border border-outline bg-surface text-xs text-on-surface hover:bg-surface-container focus-ring disabled:opacity-35"
                    >
                      <i className="bi bi-arrow-up" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={!canMoveDown}
                      onClick={() => moveModule(mod.id, "down")}
                      title="Bajar posición"
                      aria-label={`Bajar ${mod.shortLabel}`}
                      className="inline-flex h-7 w-7 items-center justify-center rounded border border-outline bg-surface text-xs text-on-surface hover:bg-surface-container focus-ring disabled:opacity-35"
                    >
                      <i className="bi bi-arrow-down" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </ModalBase>
  );
}
