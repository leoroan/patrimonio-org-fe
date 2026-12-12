// Hook de consumo del modo de interfaz (Modo Fácil vs. Modo Clásico) y preferencias de módulos.
import { useContext } from "react";
import { UiModeContext } from "@/features/ui-mode/uiModeContextObject";

export function useUiMode() {
  const context = useContext(UiModeContext);
  if (!context) {
    throw new Error("useUiMode debe utilizarse dentro de un UiModeProvider.");
  }
  return context;
}
