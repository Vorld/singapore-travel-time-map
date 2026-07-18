# Contributing

Hey there, fellow traveller! Thanks for wanting to make this better.

## Reporting problems

Open an issue. There are templates for [app bugs, wrong travel times, and
feature ideas](../../issues/new/choose). Please **paste the map URL**.
This preserves the settings on your page, and will let us see exactly what you saw.

If a travel time looks wrong, use the "Wrong travel time" template. It may be an
issue with the underlying data, and I'll route it to
[singapore-gtfs](https://github.com/Vorld/singapore-gtfs) if that's where the fix
belongs.

## Contributing code

Dev setup information is in the [README](README.md#development). The technical design
is in [IMPLEMENTATION.md](IMPLEMENTATION.md). Code contributions are submitted under
the project's [AGPL-3.0-only license](LICENSE).

### Branch and release flow

All feature and fix PRs target the long-lived `beta` branch. Once merged, the
change is available on the public staging site at
[beta.traveltime.sg](https://beta.traveltime.sg) for production-data testing.
Production releases are separate PRs from `beta` to `main`; a required status
check blocks every other source branch from merging into `main`.

Create new work from the latest beta branch:

```sh
git switch beta
git pull --ff-only
git switch -c feat/short-description
```

Maintainers promote a tested beta release to `main` with a merge commit. Urgent
fixes follow the same feature → `beta` → `main` path so the two environments do
not drift.

Before opening a PR:

- For anything non-trivial, open an issue first so we can agree on the approach
  before you spend any time on it.
- Run `git config core.hooksPath .githooks` once after cloning — commits
  follow [Conventional Commits](https://www.conventionalcommits.org/) and the
  hook enforces it.
- Run `npm run lint`, `npm run test`, and `npm run build` from `web/` for web
  changes. Run `uv run ruff check .` and `uv run pytest` from
  `traveltime-precomputation/` for pipeline changes.

For small fixes (typos, styling glitches, mobile quirks), just send the PR and I'll have a look.
