# Standalone offline fixture workspace protocol

The independent review entry point is `npm run workspace -- <scope|plan|draft|review> --sandbox /absolute/local/fixture-directory` (stdin JSON). It reads only; it does not create a project, execute providers, approve, patch, schedule or release. Only deliberately synthetic fixture projects and completed V3 fixture jobs are supported, not production or real game workspaces. Existing legacy entrypoints must not be used for standalone operation. Legacy live command/adapter execution is now blocked for normal standalone use; historical test-only fixtures remain. This is not a technical OS sandbox.

An operator must explicitly create an isolated local directory with `projects/fixture-example/`, `jobs/work.sqlite` (existing closed V3 offline fixture database), and an exact `.brain-offline-sandbox.json`:

```json
{
  "schema": "brain-offline-sandbox-v1",
  "purpose": "synthetic-local-review-only",
  "identity": {
    "repository": "ibraheemodeh/Brain",
    "branch": "main",
    "activeImport": "dc6b1df9b561ce6ef808ab02834c0ddac0926ddc",
    "observedArchiveHead": "2597ab18dcff69fa5b99489597fabdc557a59095"
  },
  "projects": [
    {"id": "fixture-example", "relativePath": "projects/fixture-example", "kind": "synthetic-unlocked"}
  ]
}
```

For protected-game tests, register `synthetic-locked-game`; this cannot be overridden by creative input. No actual game or historical approval is changed. The registry is a manual declaration, not authenticated authority. Never point this at live workspaces, sensitive databases, or a directory concurrently writable by untrusted processes. Path/link checks and before/after file digests are defensive checks, not a race-proof OS isolation boundary. SQLite is opened read-only, with an already closed ordinary database; active journals are rejected. Project source files are not opened; no project snapshot or evidence authenticity is claimed.

Call scope with `{"identity":{... the four keys above, "targetProjectId":"fixture-example"}}`. Its taskPrefix must be included verbatim at the beginning of a newly created offline V3 fixture job's task. Do not relabel an old job. V3's original scope remains `brain` and source remains the immutable active import, not the archive-only head. The test suite demonstrates fixture creation with an injected responder and no model/network activity. Outside the historical test harness, V3 open/enqueue/work accept only a canonical registry-admitted synthetic jobs directory, exact bound task prefix and built-in deterministic fixture provider; arbitrary callbacks, nonfixture jobs, default home and old direct team CLI are refused.

Use the same identity plus `jobId` on plan; add `creative` on draft, then add `reviews` on review. See PRECODE-CREATIVE-GATE.md for the eight roles, alternatives, exact seven combined reviews and Brian reconciliation. The exact task prefix binds the declared sandbox registry, canonical path and target ID into the existing task/plan/draft/review digest. Any registry, task, plan or creative change invalidates the old binding or reviews. An independent workspace decision digest binds the combined review to the admitted project. Even a complete fixture stays FIXTURE_ONLY; no owner action is accepted locally, all authority flags remain false. Real approval, checkout/target snapshot authentication, factual evidence and real project registration require separate reviewed migration. Neither the immutable import nor the later archive-only head is asserted as a live verified checkout by this command.

## Reviewed lesson advice (read-only)
An admitted `plan` result now includes `reviewAdvice`. It selects generic process lessons from the eight review drafts according to the task description after removing the exact workspace binding prefix, and lists relevant IDs by role. Brian sees the matched set for coordination. These are lexical suggestions, not verified evidence, another decision authority, or part of the approved tree digest. Draft/review and job identities, the historical lesson catalog, providers, source and owner gates remain unchanged.

For a synthetic task before planning:
```sh
printf '%s\n' '{"purpose":"synthetic-review-only","task":"Synthetic Windows path collision review"}' | npm run --silent advice
```
The command accepts only a bounded text input; it neither reads project files nor runs a model. No private task text is echoed. Unknown or unmatched work gives an empty list. Manual reviewers must verify relevance and evidence. The fixed bilingual regression corpus compares no suggestions, all eight, and the retrieval output; it measures only retrieval relevance against authored expectations, not general accuracy or model quality.
