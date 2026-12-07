# Seprator Brand Identity, Palette & Asset Guide

> **Brand:** Seprator
> **Author:** UNTILGAMER (UG88)
> **Initial Version:** `1.0.0`
> **Asset Directory:** `G:\Seprator\assets\`

---

## 1. Brand Concept & Visual Language

**Seprator** is built around **isolation, separation of concerns, and high-performance multi-node server orchestration**.
The brand mark features two precision-angled geometric blades separated by a clean diagonal channel inside a dark rounded-square housing—symbolizing isolated container workloads, clean resource boundaries, and fast data flow.

---

## 2. SVG Asset Suite (`G:\Seprator\assets\`)

| File | Dimensions / ViewBox | Intended Usage |
|---|---|---|
| [`seprator-mark.svg`](file:///G:/Seprator/assets/seprator-mark.svg) | `128x128` (`0 0 128 128`) | Standalone emblem for sidebar headers, login cards, splash screens, and PWA icons |
| [`seprator-logo.svg`](file:///G:/Seprator/assets/seprator-logo.svg) | `420x96` (`0 0 420 96`) | Primary horizontal lockup (mark + `SEPRATOR` wordmark + subtitle) for navbars and docs |
| [`seprator-favicon.svg`](file:///G:/Seprator/assets/seprator-favicon.svg) | `64x64` (`0 0 64 64`) | Crisp browser favicon and compact app icon (simplified strokes for small sizes) |
| [`seprator-banner.svg`](file:///G:/Seprator/assets/seprator-banner.svg) | `1200x360` (`0 0 1200 360`) | GitHub README header, OpenGraph social preview, and release banner (`v1.0.0`, `UNTILGAMER (UG88)`) |

---

## 3. Color Palette & CSS Design Tokens (`--seprator-*`)

The default Seprator theme is **dark-first** with high-contrast slate surfaces and an Electric Indigo → Cyan accent gradient.

### 3.1 Brand & Accent Colors
| Token | Hex | Usage |
|---|---|---|
| `--seprator-primary` | `#6366F1` | Primary CTAs, active nav states, focus rings |
| `--seprator-primary-hover` | `#818CF8` | Primary hover states, highlights |
| `--seprator-primary-deep` | `#4F46E5` | Pressed states, gradient anchor |
| `--seprator-accent-cyan` | `#22D3EE` | Technical highlights, telemetry badges, gradient endpoint |

### 3.2 Surfaces & Borders
| Token | Hex | Usage |
|---|---|---|
| `--seprator-background` | `#09090B` | Root page canvas |
| `--seprator-sidebar` | `#111115` | Navigation sidebar & brand mark container |
| `--seprator-card` | `#111115CC` | Translucent glass cards (80% opacity) |
| `--seprator-surface` | `#18181B` | Elevated panels, inputs, dropdowns |
| `--seprator-border-default` | `#27272A` | Standard 1px card/input borders |
| `--seprator-border-strong` | `#6366F1` | Active/focused borders |

### 3.3 Typography & Semantic Colors
| Token | Hex | Usage |
|---|---|---|
| `--seprator-text-primary` | `#FAFAFA` | Headings, primary labels |
| `--seprator-text-muted` | `#A1A1AA` | Secondary descriptions, subtitles |
| `--seprator-text-subtle` | `#71717A` | Placeholders, timestamps |
| `--seprator-success` | `#10B981` | Server online, healthy node, saved state |
| `--seprator-warning` | `#F59E0B` | Installing, starting, resource threshold |
| `--seprator-destructive` | `#F43F5E` | Offline/error, kill/delete actions |

---

## 4. Typography

- **Display & UI Sans:** `Poppins` (weights `500`, `600`, `700`, `800`) with `Inter` and `system-ui` fallbacks.
- **Wordmark Styling:** `SEPRATOR` in `Poppins ExtraBold (800)`, uppercase, wide tracking (`letter-spacing: 3px`–`5px`).
- **Monospace (Console, Editor, Badges, Versions):** `JetBrains Mono` (weights `400`, `500`, `600`, `700`) with `ui-monospace` fallback.

---

## 5. Version & Attribution Metadata

- **Product Name:** Seprator
- **Author:** UNTILGAMER (UG88)
- **Version:** `1.0.0`
- **Copyright Notice (UI Footer):** `© 2026 Seprator by UNTILGAMER (UG88). All rights reserved.`
- **Usage Rules:**
  - Keep clear space around `seprator-mark.svg` equal to at least 20% of the mark's width.
  - Do not alter the diagonal separation angle or recolor the mark outside the `--seprator-*` palette.
  - Always use `seprator-favicon.svg` (or PNG exports derived from it) for browser tabs and PWA manifests.
