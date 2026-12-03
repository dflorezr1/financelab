# Feature guidance

Follow [frontend guidance](../../AGENTS.md). Pages orchestrate feature UI;
keep API calls in `*Api.ts`, presentation transformations in their helpers,
and shared cross-feature code in `src/shared/`. Trace only the affected
feature and direct consumers; preserve backend authority and existing flows.
