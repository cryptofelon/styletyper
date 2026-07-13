# Contributing

## Setup

This is a [pnpm](https://pnpm.io) workspace — `packages/*`, `examples/*`, and
`bench` (see `packageManager` in `package.json` for the pinned version;
Node >= 20).

```sh
pnpm install
pnpm build          # build all workspace packages + typecheck/build the examples
pnpm test           # run all tests (build first — the contract test uses the built styletyper)
```

## Checks

```sh
pnpm lint           # oxlint
pnpm format         # oxfmt (write)
pnpm format:check   # oxfmt (verify)
pnpm typecheck      # tsc --noEmit in every package
pnpm check          # everything: build + lint + format + typecheck + test
```

CI runs the same steps on Node 22/24, plus `publint` and
`@arethetypeswrong/cli` on the publishable packages, plus a Node 20 smoke job
that installs the packed styletyper tarball with plain npm and runs the
CLI + `tsc`.

## Releasing

Releases are versioned with [changesets](https://github.com/changesets/changesets):

```sh
pnpm changeset            # describe your change (pick bump level)
# …merge to main; the release workflow opens a "Version Packages" PR…
pnpm version-packages     # or run locally
pnpm release              # build + publish (maintainers only)
```

Please include a changeset with any user-facing change.
