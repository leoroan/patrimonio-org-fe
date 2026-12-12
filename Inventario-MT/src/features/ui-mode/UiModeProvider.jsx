// Proveedor de Modo Fácil / Modo Clásico con persistencia local por usuario y personalización de módulos.
import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import {
  getPermittedModules,
  inferEffectiveProfile,
  PROFILES,
  resolveEffectiveProfile,
  resolveOrderedPermittedModules,
  resolveVisibleModules,
  UI_MODES,
} from "@/features/ui-mode/easyCatalog";
import { UiModeContext } from "@/features/ui-mode/uiModeContextObject";
import CustomizeEasyViewModal from "@/features/ui-mode/CustomizeEasyViewModal";

const STORAGE_KEY = "inventario_mt_ui_prefs_v1";

const DEFAULT_USER_PREFS = Object.freeze({
  mode: UI_MODES.EASY,
  profileOverride: null,
  hiddenModuleIds: [],
  moduleOrder: [],
});

function sanitizeUserPrefs(raw) {
  if (!raw || typeof raw !== "object") return DEFAULT_USER_PREFS;
  const mode =
    raw.mode === UI_MODES.LEGACY ? UI_MODES.LEGACY : UI_MODES.EASY;
  const profileOverride =
    typeof raw.profileOverride === "string" && PROFILES[raw.profileOverride]
      ? raw.profileOverride
      : null;
  const hiddenModuleIds = Array.isArray(raw.hiddenModuleIds)
    ? raw.hiddenModuleIds.filter((item) => typeof item === "string")
    : [];
  const moduleOrder = Array.isArray(raw.moduleOrder)
    ? raw.moduleOrder.filter((item) => typeof item === "string")
    : [];

  return {
    mode,
    profileOverride,
    hiddenModuleIds,
    moduleOrder,
  };
}

function readStoredPrefsByUser() {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const source =
      parsed.byUser && typeof parsed.byUser === "object"
        ? parsed.byUser
        : {};
    const normalized = {};
    for (const [key, val] of Object.entries(source)) {
      normalized[key] = sanitizeUserPrefs(val);
    }
    return normalized;
  } catch {
    return {};
  }
}

function persistPrefsByUser(byUser) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 1, byUser }),
    );
  } catch {
    // Ignorar si el almacenamiento del navegador está bloqueado o lleno.
  }
}

export default function UiModeProvider({ children }) {
  const { user, isAuthenticated, can } = useAuth();
  const userKey = String(
    user?.id ?? user?._id ?? user?.username ?? "anon",
  );

  const [prefsByUser, setPrefsByUser] = useState(() => readStoredPrefsByUser());
  const [isCustomizerOpen, setIsCustomizerOpen] = useState(false);

  const currentPrefs = prefsByUser[userKey] ?? DEFAULT_USER_PREFS;

  const updateCurrentPrefs = useCallback(
    (updater) => {
      setPrefsByUser((prev) => {
        const base = prev[userKey] ?? DEFAULT_USER_PREFS;
        const nextForUser = sanitizeUserPrefs(
          typeof updater === "function" ? updater(base) : updater,
        );
        const nextMap = {
          ...prev,
          [userKey]: nextForUser,
        };
        persistPrefsByUser(nextMap);
        return nextMap;
      });
    },
    [userKey],
  );

  const inferredProfile = inferEffectiveProfile(can);
  const effectiveProfile = resolveEffectiveProfile(
    can,
    currentPrefs.profileOverride,
  );

  const permittedModules = resolveOrderedPermittedModules({
    can,
    moduleOrder: currentPrefs.moduleOrder,
    profileOverride: currentPrefs.profileOverride,
  });

  const visibleModules = resolveVisibleModules({
    can,
    hiddenModuleIds: currentPrefs.hiddenModuleIds,
    moduleOrder: currentPrefs.moduleOrder,
    profileOverride: currentPrefs.profileOverride,
  });

  const setMode = useCallback(
    (nextMode) => {
      const normalized =
        nextMode === UI_MODES.LEGACY ? UI_MODES.LEGACY : UI_MODES.EASY;
      updateCurrentPrefs((prev) => ({
        ...prev,
        mode: normalized,
      }));
    },
    [updateCurrentPrefs],
  );

  const applyProfilePreset = useCallback(
    (nextProfileId) => {
      if (!nextProfileId || !PROFILES[nextProfileId]) {
        updateCurrentPrefs((prev) => ({
          ...prev,
          profileOverride: null,
          hiddenModuleIds: [],
          moduleOrder: [],
        }));
        return;
      }

      const targetProfile = PROFILES[nextProfileId];
      const allowed = getPermittedModules(can);
      const defaultSet = new Set(targetProfile.defaultModuleIds);
      const hiddenForPreset = allowed
        .filter((mod) => !mod.alwaysVisible && !defaultSet.has(mod.id))
        .map((mod) => mod.id);

      updateCurrentPrefs((prev) => ({
        ...prev,
        profileOverride: nextProfileId,
        moduleOrder: [...targetProfile.defaultModuleIds],
        hiddenModuleIds: hiddenForPreset,
      }));
    },
    [can, updateCurrentPrefs],
  );

  const toggleModuleVisibility = useCallback(
    (moduleId) => {
      if (!moduleId || moduleId === "buscar") return;
      updateCurrentPrefs((prev) => {
        const set = new Set(prev.hiddenModuleIds);
        if (set.has(moduleId)) {
          set.delete(moduleId);
        } else {
          set.add(moduleId);
        }
        return {
          ...prev,
          hiddenModuleIds: Array.from(set),
        };
      });
    },
    [updateCurrentPrefs],
  );

  const moveModule = useCallback(
    (moduleId, direction) => {
      if (!moduleId || moduleId === "buscar") return;
      updateCurrentPrefs((prev) => {
        const currentOrdered = resolveOrderedPermittedModules({
          can,
          moduleOrder: prev.moduleOrder,
          profileOverride: prev.profileOverride,
        }).map((m) => m.id);

        const idx = currentOrdered.indexOf(moduleId);
        if (idx <= 0) return prev;
        const delta = direction === "up" || direction === -1 ? -1 : 1;
        const targetIdx = idx + delta;

        // La posición 0 pertenece siempre a "buscar".
        if (targetIdx < 1 || targetIdx >= currentOrdered.length) {
          return prev;
        }

        const copy = [...currentOrdered];
        const [moved] = copy.splice(idx, 1);
        copy.splice(targetIdx, 0, moved);

        return {
          ...prev,
          moduleOrder: copy,
        };
      });
    },
    [can, updateCurrentPrefs],
  );

  const resetCustomization = useCallback(() => {
    updateCurrentPrefs((prev) => ({
      ...prev,
      profileOverride: null,
      hiddenModuleIds: [],
      moduleOrder: [],
    }));
  }, [updateCurrentPrefs]);

  const openCustomizer = useCallback(() => {
    setIsCustomizerOpen(true);
  }, []);

  const closeCustomizer = useCallback(() => {
    setIsCustomizerOpen(false);
  }, []);

  const contextValue = useMemo(
    () => ({
      mode: currentPrefs.mode,
      isEasyMode: currentPrefs.mode === UI_MODES.EASY,
      setMode,
      inferredProfile,
      effectiveProfile,
      profileOverride: currentPrefs.profileOverride,
      applyProfilePreset,
      permittedModules,
      visibleModules,
      hiddenModuleIds: currentPrefs.hiddenModuleIds,
      toggleModuleVisibility,
      moveModule,
      resetCustomization,
      isCustomizerOpen,
      openCustomizer,
      closeCustomizer,
    }),
    [
      currentPrefs.mode,
      currentPrefs.profileOverride,
      currentPrefs.hiddenModuleIds,
      setMode,
      inferredProfile,
      effectiveProfile,
      applyProfilePreset,
      permittedModules,
      visibleModules,
      toggleModuleVisibility,
      moveModule,
      resetCustomization,
      isCustomizerOpen,
      openCustomizer,
      closeCustomizer,
    ],
  );

  return (
    <UiModeContext.Provider value={contextValue}>
      {children}
      {isAuthenticated && isCustomizerOpen && (
        <CustomizeEasyViewModal
          open={isCustomizerOpen}
          onClose={closeCustomizer}
        />
      )}
    </UiModeContext.Provider>
  );
}
