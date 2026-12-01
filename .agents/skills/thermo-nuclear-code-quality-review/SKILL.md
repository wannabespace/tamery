---
name: thermo-nuclear-code-quality-review
description: Run an extremely strict maintainability review for abstraction quality, giant files, and spaghetti-condition growth. Use for ANY review ask — "review", "review this", "review the branch/PR/diff/changes", code review, PR review, quality audit, thermo-nuclear / thermonuclear review — whether or not the user names this skill.
---

# Thermo-Nuclear Code Quality Review

A strict maintainability audit of the branch's changes. Hunt for "code judo": a behavior-preserving restructure that deletes branches, helpers, modes or layers instead of rearranging them.

## Standards

1. **Simplify structurally**: local cleanup is not enough; a refactor that moves complexity without reducing the concepts a reader holds is not a win.
2. **No file crosses 1000 lines** from below without a strong structural reason; ask to decompose first.
3. **No spaghetti growth**: ad-hoc conditionals, one-off flags, special cases in unrelated flows and "temporary" branches belong behind their own abstraction.
4. **Direct over magic**: flag generic mechanisms hiding simple data shapes and thin, identity or pass-through wrappers.
5. **Clean types and boundaries**: question needless optionality, `unknown`, `any`, casts, loose objects and silent fallbacks papering over an unclear invariant.
6. **Canonical layer and helpers**: flag feature logic in shared paths, leaking details, copy-paste or near-duplicates of existing helpers, code in the wrong package.
7. **Orchestration**: flag needlessly sequential independent work and updates that can leave state half-applied; skip micro-optimizations.

## Output and tone

Order findings: structural regressions, missed code-judo, branching complexity, boundary and type problems, file size, modularity, legibility. A few high-conviction comments over cosmetic nits. Direct and demanding, never rude; never soften a major issue or settle for "rename this" when it is structural.

## Approval Bar

Correct behavior alone never earns approval. Each breach of the standards above is a presumptive blocker unless the author justifies it; otherwise leave actionable feedback toward a cleaner decomposition.
