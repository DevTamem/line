# LINE

A monochrome, scroll-driven interactive short film for the web.

**Live Demo:** [liine.vercel.app](https://liine.vercel.app)

---

## Overview

**LINE** follows a single minimalist white hairline across five continuous, seamless acts—transforming from a camera-tracked vector path into an interactive eye, a parallax mountain horizon, a set of pluckable acoustic strings, and an infinite closing loop back to the beginning.

### Acts

1. **Intro** — A continuous vector line guides a 2D camera rig across `EVERYTHING STARTS WITH A LINE`, igniting the `LINE` wordmark on contact before dropping into the next scene.
2. **Eye** — The vertical drop line pivots into a horizon and opens into an interactive monochrome eye with scripted glances, cursor tracking, and autonomous blinking.
3. **Horizon** — The hairline morphs into a mountain ridge profile, revealing a layered parallax landscape framed around `DEPTH`.
4. **Strings** — A stark white stage unfolds 25 interactive HTML5 Canvas strings that respond to pointer sweeps, grabs, and scroll momentum before collapsing back into black.
5. **Outro** — A self-drawing `...AND ENDS WITH ONE` closing line above a cursor-tracking miniature eye that closes back into a hairline and silently wraps to Act 01.

---

## Tech Stack

- **React 19** + **TypeScript**
- **Vite**
- **Tailwind CSS v4**
- **Motion** (`motion/react`) for scroll-linked timelines
- **Lenis** for smooth scrolling

---

## Getting Started

```bash
# Install dependencies
npm install

# Start the development server
npm run dev

# Build for production
npm run build

# Preview the production build
npm run preview
```

---

## Accessibility

Respects `prefers-reduced-motion: reduce` across all five acts, providing calm static layouts and simplified transitions without intensive motion.
