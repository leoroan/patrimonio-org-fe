// Selector accesible de pestañas para alternar paneles relacionales sin sobrecargar la vista.
export default function TabBar({
  tabs = [],
  activeTab,
  onSelect,
  ariaLabel = "Secciones del recurso",
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex flex-wrap gap-2 border-b border-outline pb-2"
    >
      {tabs.map((tab) => {
        const isSelected = tab.key === activeTab;
        return (
          <button
            key={tab.key}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => onSelect(tab.key)}
            className={`rounded border px-3 py-1.5 text-xs font-medium ${
              isSelected
                ? "border-primary bg-primary-container text-primary"
                : "border-outline bg-surface text-on-surface-variant hover:bg-surface-container"
            }`}
          >
            {tab.label}
            {tab.count !== undefined ? ` (${tab.count})` : ""}
          </button>
        );
      })}
    </div>
  );
}

