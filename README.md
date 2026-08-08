# AI-Agent SaaS Platform — Web

The web app for a multi-tenant platform where a business trains its own AI agent on its own
documents through a no-code studio, then deploys that agent through a website widget, WhatsApp,
email, a voice line, or a REST API and SDKs.

React 18 + Vite + Tailwind v4. Deploys independently of the API, which lives in its own repository.

---

## Quick start

```bash
npm install
npm run dev                   # http://localhost:5173
```

The API needs to be running on `http://localhost:4000` for anything past the marketing site to work.
Point somewhere else with `VITE_API_PROXY_TARGET` — see `.env.example`.

---

## Four surfaces, one app

| Route     | Surface                     | Who signs in          |
| --------- | --------------------------- | --------------------- |
| `/`       | Marketing site              | nobody                |
| `/status` | Live API health (real data) | nobody                |
| `/admin`  | Admin Console               | platform staff        |
| `/app`    | Tenant Dashboard            | customers             |
| `/docs`   | Developer documentation     | customers' developers |

They are one Vite app behind separate route trees, each lazily loaded, so a visitor to the marketing
site never downloads the Admin Console. Four separate builds would have meant four deploy pipelines
and four copies of the design system for surfaces that share one API and one auth model.

---

## How it talks to the API

**Relative paths, always.** `src/lib/api-client.js` calls `/v1/...` and nothing else. In development
Vite proxies that to the API; in production the edge routes it.

This is why there is no API host in the bundle, no build-time environment per deploy target, and no
CORS preflight in production.

> ⚠ Vite **inlines every `VITE_*` variable into the built bundle**, where anyone who loads the site
> can read it. Never put a secret, an API key or a token in `.env` here. Those belong to the API,
> which keeps them server-side and never sends them to a browser.

---

## Everyday commands

| Command           | What it does                    |
| ----------------- | ------------------------------- |
| `npm run dev`     | Dev server with HMR             |
| `npm run build`   | Production bundle into `dist/`  |
| `npm run preview` | Serve the built bundle locally  |
| `npm test`        | Component + unit tests (Vitest) |
| `npm run lint`    | ESLint                          |
| `npm run format`  | Prettier                        |

---

## Deploying

A static build. `npm ci && npm run build` produces `dist/`; serve it from any static host or CDN.

Two things the host must do:

1. **SPA fallback** — rewrite unknown paths to `/index.html`, or a refresh on `/admin/leads`
   returns 404.
2. **Route `/v1/*` to the API.** The app has no other way to reach it, by design.

---

## Conventions

`docs/coding-standards.md` — naming, layering, error handling, commit conventions. Shared with the
API repo, which carries its own copy so each repo stands alone.

Worth knowing before writing a screen:

- **No mock data in a shipped screen.** A screen is either wired to a real endpoint or it renders an
  honest placeholder naming the phase that will build it. A convincing fake is worse than an obvious
  gap — it gets demoed, then shipped.
- **Frontend validation is a convenience, never the security boundary.** Every rule enforced here is
  also enforced by the API.
- **Money arrives as an integer in minor units** plus a currency code. Format at the edge; never do
  arithmetic on the formatted value.
- **JSDoc over prop-types.** Types carry the contract; prop-types would be a second, unenforced
  source of truth.

---

## Where the rest of the documentation lives

The product specification, the 33-phase module checklist, the decision log and the per-phase write-
ups live in the **API repository** under `docs/` and `docs/project/`. They cover both sides of the
system; duplicating them here would mean two copies drifting apart.

Test count: **10**.
