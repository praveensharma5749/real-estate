# ADR-0007: Own design system on Tailwind CSS, self-hosted fonts, Lucide icons
Status: Accepted        Date: 2026-12-23
## Context      The user rejected the earlier generic look and wants a premium, consistent, responsive design (brief section 11). The app should also run offline (fonts must not load from Google at run time).
## Options
1. A component kit (e.g. MUI/Bootstrap). Con: the generic look the user rejected.
2. Tailwind CSS with our own design tokens and components; fonts from @fontsource (bundled); Lucide icons.
## Decision     Option 2. One token set (colours, type scale, radius, shadow, spacing) and our own components (buttons, inputs, selects, steppers, cards, tables, toasts, dialogs) used everywhere.
## Consequences Distinctive look we control; more components to build ourselves, kept small and reused.
## Affects      LND-*, DSH-*, LST-*, MNG-*, PRF-*
