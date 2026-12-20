// Proveedor de Modo Fácil / Modo Clásico con persistencia local por usuario y focos de trabajo por sub-rol.
import { useCallback, useMemo, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import {
  EASY_WORKSPACES,
  isReadOnlyEasyUser,
  resolveAvailableWorkspaces,
  resolveOrderedPermittedModules,
  resolveVisibleModules,
  UI_MODES,
  WORKSPACE_IDS,
} from "@/features/ui-mode/easyCatalog";
import { UiModeContext } from "@/features/ui-mode/uiModeContextObject";
import CustomizeEasyViewModal from "@/features/ui-mode/CustomizeEasyViewModal";

const STORAGE_KEY_V2 = "inventario_mt_ui_prefs_v2";
const LEGACY_STORAGE_KEY_V1 = "inventario_mt_ui_prefs_v1";

const DEFAULT_USER_PREFS = Object.freeze({
  mode: UI_MODES.EASY,
  defaultFocus: WORKSPACE_IDS.ALL,
  hiddenModuleIds: [],
  moduleOrder: [],
});

function migrateLegacyFocus(raw) {
  if (typeof raw?.defaultFocus === "string" && EASY_WORKSPACES[raw.defaultFocus]) {
    return raw.defaultFocus;
  }
  if (typeof raw?.profileOverride === "string") {
    if (EASY_WORKSPACES[raw.profileOverride]) {
      return raw.profileOverride;
    }
    if (
      raw.profileOverride === "operativo" ||
      raw.profileOverride === "mantenimiento"
    ) {
      return WORKSPACE_IDS.PATRIMONIO;
    }
  }
  return WORKSPACE_IDS.ALL;
}

function sanitizeUserPrefs(raw) {
  if (!raw || typeof raw !== "object") return DEFAULT_USER_PREFS;
  const mode =
    raw.mode === UI_MODES.LEGACY ? UI_MODES.LEGACY : UI_MODES.EASY;
  const defaultFocus = migrateLegacyFocus(raw);
  const hiddenModuleIds = Array.isArray(raw.hiddenModuleIds)
    ? raw.hiddenModuleIds.filter((item) => typeof item === "string")
    : [];
  const moduleOrder = Array.isArray(raw.moduleOrder)
    ? raw.moduleOrder.filter((item) => typeof item === "string")
    : [];

  return {
    mode,
    defaultFocus,
    hiddenModuleIds,
    moduleOrder,
  };
}

function parsePrefsPayload(rawText) {
  if (!rawText) return null;
  const parsed = JSON.parse(rawText);
  if (!parsed || typeof parsed !== "object") return null;
  const source =
    parsed.byUser && typeof parsed.byUser === "object" ? parsed.byUser : {};
  const normalized = {};
  for (const [key, val] of Object.entries(source)) {
    normalized[key] = sanitizeUserPrefs(val);
  }
  return normalized;
}

function readStoredPrefsByUser() {
  if (typeof window === "undefined") return {};
  try {
    const rawV2 = window.localStorage.getItem(STORAGE_KEY_V2);
    if (rawV2) {
      return parsePrefsPayload(rawV2) ?? {};
    }
    const rawV1 = window.localStorage.getItem(LEGACY_STORAGE_KEY_V1);
    if (rawV1) {
      return parsePrefsPayload(rawV1) ?? {};
    }
    return {};
  } catch {
    return {};
  }
}

function persistPrefsByUser(byUser) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY_V2,
      JSON.stringify({ version: 2, byUser }),
    );
  } catch {
    // Ignorar si el almacenamiento del navegador está bloqueado o lleno.
  }
}

export default function UiModeProvider({ children }) {
  const { user, isAuthenticated, can, roles, isAdmin } = useAuth();
  const userKey = String(
    user?.id ?? user?._id ?? user?.username ?? "anon",
  );

  const [prefsByUser, setPrefsByUser] = useState(() => readStoredPrefsByUser());
  const [sessionFocusState, setSessionFocusState] = useState({
    userKey: null,
    focusId: null,
  });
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

  const availableWorkspaces = useMemo(
    () => resolveAvailableWorkspaces({ roles, can, isAdmin }),
    [roles, can, isAdmin],
  );

  const availableWorkspaceIds = useMemo(
    () => new Set(availableWorkspaces.map((ws) => ws.id)),
    [availableWorkspaces],
  );

  const showFocusSwitcher = availableWorkspaces.length > 1;
  const isReadOnlyEasy = useMemo(() => isReadOnlyEasyUser(can), [can]);

  const rawSessionFocus =
    sessionFocusState.userKey === userKey ? sessionFocusState.focusId : null;

  const activeFocus =
    rawSessionFocus && availableWorkspaceIds.has(rawSessionFocus)
      ? rawSessionFocus
      : availableWorkspaceIds.has(currentPrefs.defaultFocus)
        ? currentPrefs.defaultFocus
        : (availableWorkspaces[0]?.id ?? WORKSPACE_IDS.ALL);

  const activeWorkspace =
    EASY_WORKSPACES[activeFocus] ??
    availableWorkspaces[0] ??
    EASY_WORKSPACES[WORKSPACE_IDS.ALL];

  const inferredProfile = availableWorkspaces[0] ?? activeWorkspace;
  const effectiveProfile = activeWorkspace;

  const permittedModules = useMemo(
    () =>
      resolveOrderedPermittedModules({
        can,
        roles,
        moduleOrder: currentPrefs.moduleOrder,
        activeFocus,
      }),
    [can, roles, currentPrefs.moduleOrder, activeFocus],
  );

  const visibleModules = useMemo(
    () =>
      resolveVisibleModules({
        can,
        roles,
        hiddenModuleIds: currentPrefs.hiddenModuleIds,
        moduleOrder: currentPrefs.moduleOrder,
        activeFocus,
        restrictToFocus: showFocusSwitcher,
      }),
    [
      can,
      roles,
      currentPrefs.hiddenModuleIds,
      currentPrefs.moduleOrder,
      activeFocus,
      showFocusSwitcher,
    ],
  );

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

  const setActiveFocus = useCallback(
    (focusId) => {
      if (!focusId || !availableWorkspaceIds.has(focusId)) return;
      setSessionFocusState({ userKey, focusId });
    },
    [availableWorkspaceIds, userKey],
  );

  const setDefaultFocus = useCallback(
    (focusId) => {
      const normalized =
        typeof focusId === "string" && EASY_WORKSPACES[focusId]
          ? focusId
          : WORKSPACE_IDS.ALL;
      updateCurrentPrefs((prev) => ({
        ...prev,
        defaultFocus: normalized,
      }));
      if (availableWorkspaceIds.has(normalized)) {
        setSessionFocusState({ userKey, focusId: normalized });
      }
    },
    [availableWorkspaceIds, updateCurrentPrefs, userKey],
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
          roles,
          moduleOrder: prev.moduleOrder,
          activeFocus,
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
    [can, roles, activeFocus, updateCurrentPrefs],
  );

  const resetCustomization = useCallback(() => {
    const fallbackFocus = availableWorkspaces[0]?.id ?? WORKSPACE_IDS.ALL;
    updateCurrentPrefs((prev) => ({
      ...prev,
      defaultFocus: fallbackFocus,
      hiddenModuleIds: [],
      moduleOrder: [],
    }));
    setSessionFocusState({ userKey, focusId: fallbackFocus });
  }, [availableWorkspaces, updateCurrentPrefs, userKey]);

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
      availableWorkspaces,
      activeFocus,
      setActiveFocus,
      defaultFocus: currentPrefs.defaultFocus,
      setDefaultFocus,
      activeWorkspace,
      showFocusSwitcher,
      isReadOnlyEasy,
      // Alias compatibles con consumidores previos
      inferredProfile,
      effectiveProfile,
      profileOverride:
        currentPrefs.defaultFocus === WORKSPACE_IDS.ALL
          ? null
          : currentPrefs.defaultFocus,
      applyProfilePreset: setDefaultFocus,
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
      currentPrefs.defaultFocus,
      currentPrefs.hiddenModuleIds,
      setMode,
      availableWorkspaces,
      activeFocus,
      setActiveFocus,
      setDefaultFocus,
      activeWorkspace,
      showFocusSwitcher,
      isReadOnlyEasy,
      inferredProfile,
      effectiveProfile,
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
