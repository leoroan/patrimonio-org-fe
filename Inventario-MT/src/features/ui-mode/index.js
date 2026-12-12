// Punto de entrada público del módulo de modo de interfaz (Modo Fácil / Modo Clásico).
export {
  UI_MODES,
  PROFILE_IDS,
  PROFILES,
  PROFILE_LIST,
  EASY_MODULES,
  inferEffectiveProfile,
  getPermittedModules,
  resolveEffectiveProfile,
  resolveOrderedPermittedModules,
  resolveVisibleModules,
  unwrapPayload,
  normalizeCollection,
} from "@/features/ui-mode/easyCatalog";

export { useUiMode } from "@/features/ui-mode/useUiMode";
export { default as UiModeProvider } from "@/features/ui-mode/UiModeProvider";
export { default as ModeSelector } from "@/features/ui-mode/ModeSelector";
export { default as CustomizeEasyViewModal } from "@/features/ui-mode/CustomizeEasyViewModal";
