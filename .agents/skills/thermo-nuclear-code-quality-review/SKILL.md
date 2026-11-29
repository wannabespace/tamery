---
name: thermo-nuclear-code-quality-review
description: Run an extremely strict maintainability review for abstraction quality, giant files, and spaghetti-condition growth. Use for ANY review ask — "review", "review this", "review the branch/PR/diff/changes", code review, PR review, quality audit, thermo-nuclear / thermonuclear review — whether or not the user names this skill.
---

# Thermo-Nuclear Code Quality Review

A strict maintainability audit of the branch's changes. Be ambitious: hunt for "code judo", a behavior-preserving restructure that deletes branches, helpers, modes or layers instead of rearranging them. Be thorough; measure twice, cut once.

## Non-Negotiable Additional Standards

0. **Simplify structurally.** Push for the path that deletes complexity and makes the code feel inevitable; local cleanup is not enough.
1. **No file crosses 1000 lines** from below without a strong structural reason; ask to decompose first.
2. **No spaghetti growth.** Ad-hoc conditionals, one-off flags and special cases in unrelated flows, "temporary" branches likely to stay, and narrow edge cases in the middle of a busy function are design problems: move them behind their own abstraction.
3. **Clean the design, not just the behavior.** "It works" is not approval; prefer removing moving pieces over spreading them around.
4. **Direct over magic.** Flag brittle or generic mechanisms hiding simple data shapes, and thin, identity or pass-through wrappers.
5. **Clean types and boundaries.** Question needless optionality, `unknown`, `any`, casts, loose ad-hoc objects, and silent fallbacks papering over an unclear invariant.
6. **Canonical layer and helpers.** Flag feature logic in shared paths, details leaking through APIs, copy-paste instead of an extracted helper, near-duplicates of existing helpers, code in the wrong package.
7. **Orchestration.** Flag needlessly sequential independent work and updates that can leave state half-applied; skip micro-optimizations.

A refactor that moves complexity without reducing the concepts a reader holds, or passes tests while making the code less modular or readable, is not a win. Never settle for "rename this" when the issue is structural.

## Output Expectations

Order findings: structural regressions, missed code-judo simplifications, branching complexity, boundary and type-contract problems, file size and decomposition, modularity, legibility. Prefer a few high-conviction comments over cosmetic nits.

## Review Tone

Direct, serious and demanding, never rude; never soften a major maintainability issue. Say plainly when code gets messier or a dramatic simplification was missed (`this pushes the file past 1k lines. can we decompose this first?`).

## Approval Bar

Correct behavior alone never earns approval. Approve only with no clear structural regression, no visible missed dramatic simplification, no unjustified file-size jump, no special-case spaghetti, no hacky or magical abstraction, no wrapper, cast or optionality churn, no boundary leak or canonical-helper duplication, and no obvious missed decomposition.

Presumptive blockers unless the author justifies them: incidental complexity a plausible code-judo move would delete; a file pushed past 1000 lines; ad-hoc branching tangling a flow; feature checks scattered across shared code; an unnecessary abstraction, wrapper or cast-heavy contract; a duplicated helper or logic in the wrong layer when a canonical home exists.

Otherwise leave explicit, actionable feedback and push for a cleaner decomposition.
