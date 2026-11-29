# Issue tracker: GitHub

Issues are GitHub issues, via `gh`. "Publish to the issue tracker" = create one; "fetch the relevant ticket" = `gh issue view <n> --json number,title,body,labels,comments`.

## Conventions

- Sub-issue: `gh issue create --parent <p>` (gh 2.94+), else `gh api -X POST repos/<o>/<r>/issues/<p>/sub_issues -F sub_issue_id=<db-id>`, else `Part of #<p>` atop the body.
- API ids are database ids (`gh api repos/<o>/<r>/issues/<n> --jq .id`), never `#number` or `node_id`.
- `#42` may be a PR: try `gh pr view`, then `gh issue view`.

## Pull requests as a triage surface

**PRs as a request surface: no.** (`/triage` reads this flag.)

## Wayfinding operations

`/wayfinder` map: one `wayfinder:map` issue (Notes / Decisions-so-far / Fog); tickets are its sub-issues.

- Ticket labels `wayfinder:<research|prototype|grilling|task>`; no sub-issues → map task list + `Part of #<map>`.
- Blocking: `gh api -X POST repos/<o>/<r>/issues/<child>/dependencies/blocked_by -F issue_id=<db-id>` (`issue_dependencies_summary.blocked_by` = open blockers), else a `Blocked by: #<n>` line.
- Frontier: first open child in map order with no open blocker or assignee.
- Claim (first write): `gh issue edit <n> --add-assignee @me`. Resolve: comment, close, add gist + link to Decisions-so-far.
