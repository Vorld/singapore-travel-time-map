# Contributing

Thanks for wanting to make this better. Bug reports from people who actually
ride the network are the most valuable thing you can give this project.

## Reporting problems

Open an issue — there are templates for [app bugs, wrong travel times, and
feature ideas](../../issues/new/choose). The one thing that makes any report
ten times more useful: **paste the map URL**. Every view is a shareable URL
that encodes your starting points and the time slider, so I can see exactly
what you saw.

If a travel time looks wrong, use the "Wrong travel time" template even if you
suspect the underlying transit data — I'll route it to
[singapore-gtfs](https://github.com/Vorld/singapore-gtfs) if that's where the
fix belongs.

## Contributing code

Dev setup information is in the [README](README.md#development). The technical design
is in [IMPLEMENTATION.md](IMPLEMENTATION.md). 

Before opening a PR:

- For anything non-trivial, open an issue first so we agree on the approach
  before you spend an evening on it.
- Run `git config core.hooksPath .githooks` once after cloning — commits
  follow [Conventional Commits](https://www.conventionalcommits.org/) and the
  hook enforces it.
- `npm run lint && npm run test` for web changes; `uv run ruff check . &&
  uv run pytest` in `traveltime-precomputation/` for pipeline changes.

Small fixes (typos, styling glitches, mobile quirks) — just send the PR and I'll have a look.
