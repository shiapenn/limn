# Changesets for Design System Packages

Every PR that modifies `@limn/design-tokens`, `@limn/ui-core`,
`@limn/ui-admin`, or `@limn/ui-public` must include a changeset
markdown file in `.changeset/<slug>.md` with YAML front matter:

```markdown
---
"@limn/design-tokens": minor
"@limn/ui-public": minor
---

Short summary of the change and any migration notes.
```

Run `pnpm ds:changelog` to regenerate per-package `CHANGELOG.md` files from `.changeset/*.md`.
Verified in CI via `node scripts/verify-changeset`.
