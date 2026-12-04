# Frontend guidance

Follow [repository guidance](../AGENTS.md); the feature/component index and
design-system architecture are in [ARCHITECTURE.md](../ARCHITECTURE.md).
Start at the affected page, then inspect its direct components, hooks, API
client and matching tests only. Shared code must not import feature code.

- Use CSS Modules beside components and existing shared tokens and components.
  Preserve responsive behavior, visible keyboard focus, reduced motion and
  contrast; target at least 44px for touch controls in both dimensions.
  Do not add `!important`, `body:has()`, external fonts or a CSS framework.
- Use backend-supplied financial values and exact formatting; do not introduce
  authoritative client-side calculations. Authentication and API caches must
  be cleared on sign-out or identity change so one user's financial data can
  never appear in another user's session.
- Group the relevant frontend tests, TypeScript, ESLint and build as needed.
  [README.md](../README.md#checks) documents the existing Node executable
  fallback and Docker alternative. Check runtime compatibility and report it;
  do not repeatedly search for Node or use a fixed VS Code Server identifier.
- Do not run Docker or open a browser without authorization. Do not install
  dependencies unless the task explicitly requires it.
