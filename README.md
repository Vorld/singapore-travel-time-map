# Singapore Travel Time Map

See where you can travel in Singapore within a chosen amount of time, by public transport and walking.

- **What we're building:** [PRD.md](PRD.md)
- **How it's built:** [IMPLEMENTATION.md](IMPLEMENTATION.md)

## Layout

- `web/` — static frontend (Vite + React + TypeScript), deployed to Vercel
- `pipeline/` — offline travel-time precomputation (Python + r5py), runs locally, uploads to R2
- `scripts/` — shared dev tooling

## One-time setup after cloning

```sh
git config core.hooksPath .githooks   # enforce conventional commits locally
```

## Web app

```sh
cd web
npm install
npm run dev     # local dev server
npm run lint
npm run build
```

## Pipeline

Requires [uv](https://docs.astral.sh/uv/) (Python) and, from M1 onward, Java 21 for r5.

```sh
cd pipeline
uv sync
uv run ruff check .
```
