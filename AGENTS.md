# Repository guidance

FinanceLab is a private, single-user, mobile-first application for a home
server. Preserve the modular monolith and the existing API and data contracts.
[ARCHITECTURE.md](ARCHITECTURE.md) owns boundaries and the feature index;
[README.md](README.md) owns setup and commands; [ROADMAP.md](ROADMAP.md)
contains pending work, not implemented promises.

## Working efficiently

- Read this file and the nearest applicable `AGENTS.md`; inspect only the
  affected feature, direct consumers and tests. Locate symbols before reading
  ranges in large files. Do not explore the whole repository by default.
- Do not consult previous sessions or repeat inventories. Group related
  searches and validations; keep reports concise.
- Do not run Docker or open a browser without authorization. Do not install
  dependencies or introduce infrastructure without an explicit requirement.
- Use the smallest relevant checks and report limitations. For Node, use the
  procedure in [README.md](README.md), not a version-specific server path.

## Invariants

- Keep financial domain rules framework- and provider-independent. Use
  `Decimal` for monetary and calculation-sensitive values; specify currency,
  precision, rounding and dates. Capture inputs and methodology/version for
  reproducible results.
- Keep external systems behind adapters and network calls outside domain
  logic. AI is advisory, never authoritative or autonomous for transactions.
- Protect financial and identity data: minimize logs and collection, never
  commit secrets or send user data to third parties without reviewed consent.
- Preserve module boundaries, permissions, session security and API contracts.
  Add focused deterministic tests for changed behavior and update relevant
  documentation when setup or architectural decisions change.
