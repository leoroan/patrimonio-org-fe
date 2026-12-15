// Filtro reutilizable en cascada: Categoría General → Subcategoría.
import { useMemo } from "react";
import { getEntityId } from "@/lib/formatters";
import { splitCategoriasByNaturaleza } from "@/components/base/categoriaFilterUtils";

export default function CategoriaSubcategoriaFilter({
  categorias = [],
  naturalezas = null,
  categoriaId = "",
  subcategoriaId = "",
  onChange,
  disabled = false,
  compact = false,
  className = "",
}) {
  const { categoriasGenerales, subcategorias } = useMemo(
    () => splitCategoriasByNaturaleza(categorias, naturalezas, categoriaId),
    [categorias, naturalezas, categoriaId],
  );

  const heightClass = compact ? "h-8" : "h-9";
  const selectClass = `${heightClass} rounded border border-outline bg-surface px-2 text-xs text-on-surface focus-ring disabled:cursor-not-allowed disabled:opacity-60`;

  const subDisabled =
    disabled || !categoriaId || subcategorias.length === 0;

  function handleCategoriaChange(event) {
    const nextCategoriaId = event.target.value;
    onChange?.({
      categoriaId: nextCategoriaId,
      subcategoriaId: "",
    });
  }

  function handleSubcategoriaChange(event) {
    onChange?.({
      categoriaId,
      subcategoriaId: event.target.value,
    });
  }

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      <select
        aria-label="Filtrar por categoría general"
        value={categoriaId}
        onChange={handleCategoriaChange}
        disabled={disabled || categoriasGenerales.length === 0}
        className={`${selectClass} max-w-48`}
      >
        <option value="">Todas las categorías</option>
        {categoriasGenerales.map((cat) => {
          const id = String(getEntityId(cat));
          return (
            <option key={id} value={id}>
              {cat.nombre || `Categoría #${id}`}
            </option>
          );
        })}
      </select>

      <select
        aria-label="Filtrar por subcategoría"
        value={subcategoriaId}
        onChange={handleSubcategoriaChange}
        disabled={subDisabled}
        className={`${selectClass} max-w-48`}
      >
        <option value="">
          {!categoriaId
            ? "Subcategoría..."
            : subcategorias.length === 0
              ? "Sin subcategorías"
              : "Todas las subcategorías"}
        </option>
        {subcategorias.map((sub) => {
          const id = String(getEntityId(sub));
          return (
            <option key={id} value={id}>
              {sub.nombre || `Subcategoría #${id}`}
            </option>
          );
        })}
      </select>
    </div>
  );
}
