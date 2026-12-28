---
name: shared-components
description: Styles and components of this repo. Use whenever you write or change a screen, a component or a stylesheet. Sizes and colours come from CSS variables, and what appears on more than one page is a shared component of packages/ui-kit.
---

1. **Look first.** Before you write a button, a field, a message, a dialog, a menu or a layout, look in
   `packages/ui-kit/src`:

   | File | Components |
   |---|---|
   | `controls.tsx` | `Button` (`kind`: primary, secondary, danger, quiet), `ButtonLink`, `IconButton`, `Stack`, `Row`, `Columns`, `StatusDot`, `Chip`, `Notice`, `EmptyState`, `ProgressBar`, `DataTable` |
   | `fields.tsx` | `TextField`, `SelectField`, `Checkbox`, `Field` (a label over anything else) |
   | `overlays.tsx` | `Dialog`, `DialogRow`, `DialogButtons`, `Menu`, `MenuItem` |
   | `panels.tsx` | `Panel`, `PageHeader`, `Segmented`, `Switch`, `ErrorBanner`, `Loading`, `Skeleton` |

2. **Missing something?** Add an option to the component that is nearly right. Make a new component there only when the
   thing is needed on two pages or more; until then it stays in the folder of its feature.
3. **Variables, not values.** `font-size: var(--font-small)`, `border-radius: var(--radius-medium)`,
   `gap: var(--gap-medium)`, `color: var(--muted)`. All of them are in `theme.css`. A new colour has a light and a dark
   value there (`light-dark()`).
4. **The style of a shared component** is in `components.css`, once. A page changes it through a variable, not with a
   second copy: `.dialog { --control-height: var(--field-height); }` makes the buttons inside higher.
5. **`style={{...}}`** only for what is calculated while the page runs (the place of a line, the width of a bar).
6. **Shared components know nothing of trading.** They get words and numbers as props and never fetch.
7. **Tests:** a new component or option gets a test in `packages/ui-kit/src/components.test.tsx`.
   `apps/web/src/test/cssVariables.test.ts` finds own sizes, own colours and copies of shared components.
