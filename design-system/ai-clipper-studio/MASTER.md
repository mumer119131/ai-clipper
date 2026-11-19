# AI Clipper Studio design system

A focused creator workspace for turning long videos into finished short-form content. Developed with UI/UX Pro Max guidance, tailored to the existing application rather than a marketing landing page.

## Identity

The bracket-and-play mark combines a cut boundary with forward motion. Use `public/logo-mark.svg` for the standalone symbol and `public/logo.svg` on dark surfaces. The React Brand component shares the same geometry. Do not distort the mark or recolor it independently of the theme.

## Color and typography

| Token | Color | Purpose |
| --- | --- | --- |
| Background | #111514 | Main workspace |
| Surface | #191e1c | Cards and panels |
| Sidebar | #141917 | Persistent navigation |
| Primary | #99e8c7 | Main actions, active controls |
| On primary | #10271f | Text on mint |
| Text | #edf2f0 | Main copy |
| Muted text | #a2ada7 | Supporting copy |
| Border | #303a34 | Surface boundaries |
| Input border | #64756b | Identifiable form controls |
| Warning | #efd095 | Review attention |
| Error | #ffa6ad | Failed operations |

Use semantic CSS variables in globals.css. Plus Jakarta Sans is the interface font; Geist Mono is reserved for durations and technical values. Video caption and title fonts remain independent export settings.

## Layout

Desktop: 256px fixed sidebar, 64px workspace bar, centered content up to 1440px. Tablet and mobile: 64px brand/channel header, five-item bottom navigation with a More dialog exposing Presets and Settings. Respect safe-area insets.

PageHeader provides one main heading, an optional action area, and contextual supporting copy. Use 20–24px card padding, 16–24px grid gaps, 32–48px between sections. Project thumbnails use 16:9, rendered previews 9:16. Keep destructive actions outside navigation links.

## Interaction and accessibility

- Primary controls are at least 44px tall. Compact controls expand on coarse pointers.
- Keep text labels, accessible names for icon-only controls, visible keyboard focus, and current navigation states.
- Communicate status with words and icons as well as color.
- Use native channel selection and existing accessible Base UI dialogs and selects.
- Keep transitions limited to colors/opacity; honor reduced motion. Avoid hover-induced layout shifts.
- Empty states explain the next action. Metrics use actual data; unavailable analytics show an em dash.
- Tables scroll inside their containers. Page content must not overflow horizontally at mobile widths.
- Preserve all processing, publishing, and confirmation behavior. Never trigger uploads from visual previews.

## Verification

Check production build and TypeScript, desktop and mobile routes, navigation, filters, dialog cancellation, preset persistence, and keyboard focus. Preview against an isolated database while the current Kali deployment remains available for user testing.
