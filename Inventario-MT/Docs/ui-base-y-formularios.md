# Componentes base (Virtual, Table) y estándar de formularios

Este documento registra la decisión arquitectónica, la implementación actual y la guía de uso de:
- `@tanstack/react-virtual` en `src/components/base/SearchableSelect.jsx`
- `@tanstack/react-table` en `src/components/base/DataTable.jsx`
- `react-hook-form` + `zod` + `@hookform/resolvers` para formularios nuevos o complejos

Complementa a [tanstack-query.md](./tanstack-query.md) como referencia técnica del frontend (`Inventario-MT`).

---

## 1. Decisión Arquitectónica (ADR)

### Contexto y problema
Se evaluó migrar todo el proyecto a TanStack Form, TanStack Table y TanStack Virtual. Dado que `Inventario-MT`:
- Está escrito en JavaScript puro (sin TypeScript) con React 19 + **React Compiler** (`babel-plugin-react-compiler`),
- No utiliza librería de componentes UI (todo se construye con Tailwind CSS 4 propio en `src/components/base/`),
- No cuenta con suite de tests automatizados,
- Ya centraliza casi todas las tablas en `DataTable.jsx` con paginación server-side (10–20 filas por página, máximo 100),

una migración "big bang" implicaba alto costo, alto riesgo de regresiones y bajo retorno real.

### Decisión
Adoptar un enfoque **quirúrgico e incremental**:
1. **Virtualizar y preparar modo async** en `SearchableSelect.jsx` (el cuello de botella real de DOM cuando hay listas grandes cargadas con `noPagination: true`).
2. **Evolucionar `DataTable.jsx`** con `@tanstack/react-table` manteniendo 100% de retrocompatibilidad y sumando funcionalidades **opt-in**.
3. **Instalar `react-hook-form` + `zod` + `@hookform/resolvers`** como estándar para formularios nuevos o cuando toque refactorizar formularios complejos (`ModalEntregaPatrimonial`, `EasyAltasBajasPage`, `OperarStockTab`, etc.), sin reescribir los CRUDs simples existentes.

### Compatibilidad con React Compiler (`"use no memo"`)
Tanto `@tanstack/react-virtual` (`useVirtualizer`) como `@tanstack/react-table` (`useLegacyTable`) dependen de mutabilidad interna en la instancia que devuelven. Con React Compiler activo, eso puede provocar UI congelada (filas que no se actualizan, sorting o visibilidad de columnas que no reaccionan).

Por ese motivo, los componentes que invocan dichos hooks llevan la directiva `"use no memo";` en la primera línea de su cuerpo para aislar la exclusión de memoización únicamente en ese componente.

---

## 2. `SearchableSelect` (`src/components/base/SearchableSelect.jsx`)

Usa `@tanstack/react-virtual` (`^3.15.3`) dentro del subcomponente interno `VirtualOptionList` (marcado con `"use no memo";`).

### Mejoras implementadas
- **Virtualización con medición dinámica**: `estimateSize: () => 40`, `overscan: 6`, `measureElement` + `data-index` para soportar opciones con `sublabel` o texto multilínea sin solapamientos.
- **Navegación por teclado sincronizada**: `ArrowDown` / `ArrowUp` ejecutan `virtualizer.scrollToIndex(highlightedIndex, { align: "auto" })`.
- **Modo asíncrono opcional** (se activa solo al pasar `loadOptions`):
  - Debounce configurable (`debounceMs`, default `300`).
  - Cancelación automática con `AbortController` ante nuevas teclas, cierre del desplegable o desmontaje.
  - Umbral mínimo de caracteres (`minChars`, default `0`).
  - Caché interno de la opción seleccionada (`selectedCache`) para mantener visible el `label` al cerrar el desplegable.
  - `onChange(String(opt.value), opt)` (100% retrocompatible con callers que solo leen el primer argumento).

### Props

| Prop | Default | Descripción |
| --- | --- | --- |
| `value` | `""` | Valor seleccionado actual. |
| `onChange` | — | Callback `(value, option) => void`. |
| `options` | `[]` | Lista local `{ value, label, sublabel? }` (modo sincrónico). |
| `placeholder` | `"Seleccionar..."` | Placeholder del input. |
| `disabled` | `false` | Deshabilita el selector. |
| `required` | `false` | Mantiene validación nativa HTML5 mediante input oculto. |
| `className` | `""` | Clases extra del contenedor. |
| `emptyMessage` | `"Sin coincidencias"` | Texto cuando no hay resultados. |
| `loadOptions` | — | `async (query, { signal }) => Array<{ value, label, sublabel? }>`. Activa modo async. |
| `debounceMs` | `300` | Retardo del debounce en modo async. |
| `minChars` | `0` | Mínimo de caracteres antes de invocar `loadOptions`. |
| `loadingMessage` | `"Buscando..."` | Texto mientras la consulta async está en curso. |
| `selectedOption` | `null` | Fallback opcional para mostrar el `label` inicial en modo async. |

### Ejemplo de uso async
```jsx
<SearchableSelect
  value={bienId}
  onChange={(val) => setBienId(val)}
  minChars={2}
  loadOptions={async (query, { signal }) => {
    const res = await buscarBienes(query, { signal });
    return res.map((b) => ({
      value: b.id,
      label: b.nombre,
      sublabel: b.codigo,
    }));
  }}
/>
```

---

## 3. `DataTable` (`src/components/base/DataTable.jsx`)

Usa `@tanstack/react-table` (`^9.3.1`, API compatible `useLegacyTable`, `getCoreRowModel`, `getSortedRowModel` desde `@tanstack/react-table/legacy` y `flexRender` desde `@tanstack/react-table`). El componente raíz incluye `"use no memo";`.

### Capacidades opt-in (100% retrocompatible)
Todas las tablas existentes siguen funcionando sin cambios con las props clásicas (`columns`, `rows`, `emptyMessage`, `renderActions`, `actionsWidthClass`, `loading`, `skeletonRows`).

| Feature | Props | Comportamiento |
| --- | --- | --- |
| **Ordenamiento en headers** | `enableSorting = false`, `column.sortable`, `manualSorting = false`, `sorting`, `onSortingChange` | Client-side automático o server-side controlado. Incluye `aria-sort` e indicadores `⇅` / `▲` / `▼`. |
| **Visibilidad de columnas** | `enableColumnVisibility = false`, `column.enableHiding`, `columnVisibility`, `onColumnVisibilityChange` | Renderiza el desplegable **"Columnas"** arriba a la derecha (se cierra con click afuera o `Escape`). |
| **Selección de filas** | `enableRowSelection = false`, `rowSelection`, `onRowSelectionChange` | Agrega checkboxes por fila y "Seleccionar todas" (con estado indeterminado). Usa `getEntityId(row)` como ID estable. |

### Ejemplo con features activadas
```jsx
<DataTable
  columns={columns}
  rows={rows}
  enableSorting
  enableColumnVisibility
  enableRowSelection
/>
```

---

## 4. Formularios (`react-hook-form` + `zod`)

Dependencias instaladas en `Inventario-MT/package.json`:
- `react-hook-form` `^7.94.0`
- `zod` `^4.6.7`
- `@hookform/resolvers` `^7.0.24`

### Criterio de uso
- **Formularios nuevos o complejos** (validación por campo, lógica condicional, filas dinámicas): usar `useForm` + `zodResolver` + `Controller` para componentes controlados como `SearchableSelect`.
- **CRUDs simples existentes**: no migrar sin una necesidad concreta.

### Patrón base
```jsx
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import SearchableSelect from "@/components/base/SearchableSelect";

const schema = z.object({
  nombre: z.string().trim().min(1, "El nombre es obligatorio"),
  ubicacionId: z.string().min(1, "Seleccioná una ubicación"),
});

export function EjemploForm({ ubicaciones, onSubmit }) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { nombre: "", ubicacionId: "" },
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
      <div>
        <input {...register("nombre")} className="h-9 w-full rounded border px-2 text-sm" />
        {errors.nombre && <p className="text-xs text-red-600">{errors.nombre.message}</p>}
      </div>

      <div>
        <Controller
          name="ubicacionId"
          control={control}
          render={({ field }) => (
            <SearchableSelect
              value={field.value}
              onChange={field.onChange}
              options={ubicaciones}
            />
          )}
        />
        {errors.ubicacionId && (
          <p className="text-xs text-red-600">{errors.ubicacionId.message}</p>
        )}
      </div>

      <button type="submit" disabled={isSubmitting}>
        Guardar
      </button>
    </form>
  );
}
```
