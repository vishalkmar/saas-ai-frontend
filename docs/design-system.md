# Design system

How a screen in this app is built. These rules arrived in Phase 34. The live reference, with
every token and component rendered by the real code, is at **Admin → Platform → Design System**
(`/admin/design-system`).

## Rules for every screen

1. **Colours are tokens, never raw palette classes.** Use `bg-surface-raised`, `text-ink-muted`,
   `border-line`, `text-link`, and `bg-danger-soft` with `text-danger`. Never use `bg-white`,
   `text-slate-500` or `dark:…`. Tokens carry the dark theme, so a screen written with them works
   in both themes without extra work. Raw classes were the reason 19 screens broke in dark mode
   before Phase 34.
2. **One `PageHeader` per screen.** The title is the sidebar label word for word (Phase 35). Give it the title (the page's only `<h1>`), one sentence on
   what the page is for, and the primary actions. Detail pages pass `back`.
3. **Every list is a `DataTable`.** It provides loading, empty and error states, sorting with
   `aria-sort`, and horizontal scrolling on a phone. Give the empty state a next step.
4. **Never use `window.confirm`.** Call `const ok = await useConfirm()({ title, description,
confirmLabel, destructive: true })`, and say in the description what will be lost.
5. **Say when something worked.** Call `useToast().success('Saved')` after a save, and
   `toast.error(message, { description: 'Reference: <requestId>' })` when a failure has no other
   place to show.
6. **Every control has a visible label.** Use `Field` and `Select`, and `HelpTip` for a setting
   that needs a sentence of explanation. A placeholder is not a label.
7. **Tabs are `Tabs`.** Arrow keys, Home and End are built in.
8. **Modals are `Dialog`.** It handles focus moving in and back, Tab trapping, Escape and scroll
   lock.

## Tokens

| Group    | Tokens                                                                     | Use for                                                                  |
| -------- | -------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Surfaces | `surface`, `surface-raised`, `surface-sunken`, `surface-inverse`           | Page, cards, wells and code, tooltips                                    |
| Text     | `ink`, `ink-muted`, `ink-subtle`, `ink-inverse`, `link`, `link-hover`      | Body, secondary, hints, on inverse, links                                |
| Lines    | `line`, `line-strong`                                                      | Dividers; input and card borders                                         |
| Brand    | `brand-50` … `brand-900`                                                   | Fills and tints. **Not for text**; use `link`                            |
| Status   | `success`, `warning`, `danger`, `info`, each with `-soft`; `danger-strong` | Status text, badges, alerts; `danger-strong` fills that carry white text |

`link` and `danger-strong` exist because one value cannot be both a fill that carries white text
and text that is readable on a dark surface.

### Contrast is tested

`tests/contrast.test.js` computes the WCAG contrast of 21 token pairs in both themes from
`src/styles/index.css`: 4.5:1 for text, including badges, and 3:1 for icons and bars. Changing a
token so that a pair drops below its minimum fails the build.

## Themes

Light, dark or system, chosen with `ThemeToggle`, which is in every header and in the phone
drawer. `public/theme-init.js` applies the choice before first paint, so there is no white flash,
and `src/lib/theme.js` keeps it live afterwards. `dark:` variants are bound to the toggle, not to
the OS setting, but screens should not need them.

## Accessibility is tested

- `tests/a11y.js` runs axe-core's WCAG 2.1 A/AA rules on anything a test renders. jsdom cannot
  measure contrast, which is why the contrast test exists.
- `tests/a11y-sweep.test.jsx` renders **every** page component, found automatically, while
  loading and after a failure. Each must render without throwing and with no axe violations. A
  new page is included without anyone having to remember.
- The page tests that render with realistic data also run axe.
- `tests/ui-components.test.jsx` checks the keyboard behaviour of each component, and checks that
  axe really does catch a missing label, so a clean result means something.
- `tests/internal-links.test.js` checks every literal `/app`, `/admin` and `/docs` link against
  the routes in `App.jsx`. Four buttons once pointed at a route that never existed.
