# personal-site

Personal Site for Zain — built with React 19, TypeScript, and Vite.

## Getting started

```bash
npm install
npm run dev
```

The dev server prints a local URL (default `http://localhost:5173`).

## Scripts

| Command           | Description                               |
| ----------------- | ----------------------------------------- |
| `npm run dev`     | Start the Vite dev server with hot reload |
| `npm run build`   | Type-check (`tsc -b`) and build to `dist/` |
| `npm run preview` | Serve the production build locally        |
| `npm run lint`    | Lint with oxlint                          |

## Layout

```
index.html          entry HTML
public/             static assets served as-is
src/main.tsx        React entry point
src/App.tsx         root component
src/index.css       global styles / theme variables
src/App.css         component styles
vite.config.ts      Vite config
tsconfig*.json      TypeScript project references
```
