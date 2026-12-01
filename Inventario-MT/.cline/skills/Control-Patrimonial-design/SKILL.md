---
name: "control-patrimonial-sistema-de-diseño"
description: "Sistema de diseño institucional, sobrio y funcional para aplicaciones web de registro, consulta y control de bienes patrimoniales."
---

## Overview

El sistema de diseño para el **Sistema de control patrimonial** está concebido para personal administrativo, responsables de activos y supervisores que necesitan encontrar información rápido, evitar errores operativos y tener siempre claro qué acción sigue.

La dirección visual es **institucional, sobria, funcional y contemporánea**. Prioriza la claridad antes que la decoración: información densa pero ordenada y fácil de escanear, acciones importantes visibles con etiquetas explícitas, y separación estructural mediante bordes discretos, alineación rigurosa y espacios consistentes en lugar de sombras fuertes, degradados o animaciones innecesarias.

### Principios y restricciones obligatorias (Do's and Don'ts)

- **Hacer:** Usar esquinas rectas o ligeramente redondeadas (2–4 px), bordes visibles de bajo contraste, contraste WCAG AA/AAA, foco de teclado visible (`#2F80ED`), y acompañar siempre el color con texto o iconos para comunicar estados.
- **No hacer:** Evitar tarjetas tipo píldora, botones ovalados o circulares, sombras pesadas, degradados, ilustraciones decorativas, animaciones innecesarias, colores fluorescentes y tablas con texto menor a 12 px.

## Colors

La paleta parte de un azul institucional profundo (`#174A6E`) para acciones principales, sobre un fondo neutro gris claro (`#F4F6F8`) y superficies blancas (`#FFFFFF`) delimitadas por bordes sutiles (`#D6DDE4`). Los estados semánticos (éxito, advertencia y error) se reservan exclusivamente para comunicar estado operativo y nunca se usan de forma decorativa.

```yaml
colors:
  background: "#F4F6F8"
  on-background: "#17212B"
  surface: "#FFFFFF"
  on-surface: "#17212B"
  on-surface-variant: "#526170"
  surface-container-low: "#F8FAFC"
  surface-container: "#EFF3F6"
  outline: "#D6DDE4"
  outline-variant: "#E6EBF0"
  primary: "#174A6E"
  on-primary: "#FFFFFF"
  primary-hover: "#103A57"
  primary-container: "#E7F2FF"
  on-primary-container: "#001D32"
  success: "#26734D"
  on-success: "#FFFFFF"
  success-container: "#EBF5EF"
  on-success-container: "#184D33"
  warning: "#946200"
  on-warning: "#FFFFFF"
  warning-container: "#FDF6E7"
  on-warning-container: "#614000"
  error: "#B42318"
  on-error: "#FFFFFF"
  error-container: "#FEF2F2"
  on-error-container: "#7A1710"
  focus-ring: "#2F80ED"
```

## Typography

Se utiliza exclusivamente **Inter** (con respaldo `Arial, sans-serif`) para garantizar máxima legibilidad en tablas, formularios y metadatos. Se restringe la variedad de pesos (400, 500 y 600) y tamaños (entre 12 px y 26 px) para mantener una jerarquía clara sin ruido visual. Las cifras, códigos patrimoniales y fechas en tablas utilizan `tabular-nums`.

```yaml
typography:
  page-title:
    fontFamily: "Inter"
    fontSize: 26px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.25px
  section-title:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  card-title:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Inter"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  caption:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

La aplicación web utiliza una estructura persistente con menú lateral izquierdo fijo en escritorio (colapsable en móvil), barra superior con el nombre de la organización, búsqueda global y perfil, y un área principal fluida con título de página, descripción breve y acción principal.

Toda la geometría sigue una escala estricta de múltiplos de **4 px** (`4, 8, 12, 16, 24, 32, 48 px`), con separaciones específicas:

- Etiqueta a campo de formulario: `6–8 px`
- Campos relacionados: `16 px`
- Secciones: `24–32 px`
- Padding interior de paneles: `20–24 px`
- Altura estándar de controles (botones, inputs, selects): `40 px`

```yaml
spacing:
  xs: 4px
  label-gap: 6px
  sm: 8px
  md: 12px
  lg: 16px
  panel: 20px
  xl: 24px
  2xl: 32px
  3xl: 48px
  control-h: 40px
```

## Elevation & Depth

El sistema prescinde de sombras pronunciadas o efectos de profundidad artificiales. La jerarquía entre el fondo principal (`#F4F6F8`), los paneles (`#FFFFFF`) y las cabeceras secundarias (`#F8FAFC`) se resuelve mediante contraste tonal sutil y bordes continuos de `1px` en `#D6DDE4`. Solo los elementos flotantes críticos (como diálogos de confirmación o menús desplegables) pueden emplear una sombra mínima para despegarse del plano de trabajo.

## Shapes

Todas las formas son rectangulares con esquinas rectas o ligeramente redondeadas de **2 px a 4 px**. Quedan estrictamente prohibidos los botones tipo píldora, etiquetas ovaladas o tarjetas con radios amplios.

```yaml
rounded:
  none: 0px
  sm: 2px
  DEFAULT: 4px
  md: 4px
  lg: 4px
```

## Motion & Micro-interaction

Las transiciones son sobrias, inmediatas y estrictamente funcionales (cambio de color en hover o foco de teclado). No existen animaciones decorativas ni bucles continuos, y se respeta `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tono:** Claro, directo, institucional y en español neutro. Evitar tecnicismos innecesarios o expresiones promocionales.
- **Mayúsculas:** Tipo oración (_Sentence case_) en títulos, botones, pestañas y etiquetas de formulario (ej. `Registrar bien`, `Estado del activo`, `Sin resultados`).
- **Etiquetas de acción:** Verbos explícitos que describen el resultado (`Registrar bien`, `Guardar cambios`, `Confirmar baja`, `Limpiar filtros`), nunca textos genéricos como `Aceptar` o `Enviar`. Los iconos acompañan a las etiquetas en acciones principales, nunca las sustituyen.
- **Estados:**
  - _Carga:_ Indicar claramente qué datos se están cargando.
  - _Sin resultados:_ Explicar cómo quitar filtros o cómo registrar el primer bien.
  - _Error:_ Indicar qué falló y ofrecer reintentar.
  - _Confirmación:_ Solicitar confirmación explícita antes de dar de baja o eliminar un registro.
- **Formatos:** Identificadores en formato alfanumérico tabular (`PAT-2026-00412`), fechas en formato `DD/MM/AAAA` y montos con separadores de miles claros.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Alert** → `@components/alert.html` — `alert-info`
- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
