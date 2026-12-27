# Brain explicit independent pre-code review gate (offline only)

This additive candidate is based on the exact 149-file identity/creativity
review checkpoint, which itself preserves all 141 public import files.
No historical approval/lock, game rule, original program-tree-v3 schema,
provider, stored job, queue, dashboard, model prompt or live executor changed.
The independent scope remains review-only, tied to the immutable observed Brain
import HEAD dc6b1df9b561ce6ef808ab02834c0ddac0926ddc on main, not today's current
main. The later archive-only main HEAD 2597ab18dcff69fa5b99489597fabdc557a59095
was reported by the parent as preserving the former 141 files and adding
18 historical artifacts; it is outside this exact149 source scope and is
intentionally refused rather than silently treated as an operational pin.
No checkout authentication, rights to other projects, or new commit approval
is granted. Future independent runtime identity/project registry remain open.

## Actual offline pre-code workflow

The gate uses existing program-tree-v3 candidatePacket and reviewPacket
functions on a supplied completed team job. A team job must be for the exact
Brain scoped source and scope brain, eight actual role outputs, seven
successful exact-version final plan reviews, no stale cached plan or approval
flags. Solo, unfinished, blocked or stale jobs cannot pass. The tests create
an actual SQLite V3 job using an injected offline fixture responder, not a
real model or provider connection.

CLI accepts local JSON via stdin only (max 512 KiB). No arbitrary path,
shell command, remote operation, approve, implement or publish mode exists.

1. node brain/bin/precode-review.cjs --plan with JSON {context, job}.
   The gate recomputes actual plan version, exact task and scoped digest.
   It returns binding (scopeVersion/taskDigest/planVersion) and tree content.
2. Prepare the creative evidence packet: {binding, applicability, submission,
   materialAxes, technicalAlternatives, roleAlternatives, reconciliation}.
   Call --draft with {context, job, creative}. This yields canonical combined
   proposal version, exact program-tree content, old plan reviews, role
   proposals/alternatives and Brian's reconciliation.
3. Each of seven specialists reviews that combined exact version, returning
   {decision: "OK"|"BLOCK", reviewVersion, summary, evidenceRefs, limitations}.
   They are separate from the existing seven tree-only reviews. Call --review
   with {context, job, creative, reviews} where reviews is keyed by role.
   Missing, BLOCK, stale, duplicated/unknown ref or malformed review blocks.
4. If structurally complete, the gate returns an owner-decision packet and
   ownerDecisionVersion (SHA-256 over proposal version, exact content and all
   seven combined reviews). The authenticated owner must approve that exact
   owner-decision version through a separate genuine conversation.
   Changes to task, scope, source, plan, old reviews, creative evidence,
   alternatives, lock disposition, or Brian reconciliation invalidate the
   combined version and all combined reviews. Changes to combined review
   metadata change the owner-decision version. Fixture packets remain
   FIXTURE_ONLY; nonfixture supplied reviews are unauthenticated and need
   human verification. No model or JSON can grant owner approval.
   ownerReviewReady, ownerApproved, implementationAuthorized,
   releaseAuthorized, operationalExecutionEnabled remain false.

## Role-specific creative evidence

Every one of eight contributors supplies a distinct idea, rationale, tradeoff,
testable acceptance criterion and known evidence refs (submission.roleIdeas).
Each additionally records a distinct alternative, why it was not selected, and
evidence refs (roleAlternatives keyed by role). Only where alternatives are
explicitly inapplicable may a role give null and a substantive explanation
instead of fabricating options. Brian reconciles all eight
role dispositions (adopted, deferred, rejected) with distinct role-specific reasons and refs; Brian's
selected synthesized idea must be adopted. reconciliation.chosenAlternativeId
must match selected approach with reason. Unresolved objections require BLOCK.

applicability must explicitly declare:
- mode: design-change, non-design, or locked-unchanged
- reason, lockStatus: unlocked or locked-unchanged
- lockStatement: exact plan.tree.exclusionsAndLocks text
- protectedEvidenceRefs, protectedBaselineVersion, preservationPlan
- changesProtectedFlow: false; alternativesApplicable: true|false

Design-change applies only when declared unlocked. Existing creativity V1
packet requires two comparator products, distinct source refs, concrete
strength/gap/original opportunity, and two designer alternatives, each with
concept, user benefit, tradeoff, accessibility plan, usability test and
difference from references (no copied assets). Add materialAxes for each
alternative: {id, layoutStructure, interactionSequence, materialDifference,
visualOnly:false, evidenceRefs}. At least two alternatives must have distinct
layout structure AND interaction sequence, not a color-only restyle.
Technical alternatives empty in this mode; selection points to designer
alternative. A string validator cannot certify material difference,
authentic evidence, originality, IP, accessibility or usability; actual
human reviewer must verify these and block unsupported claims.

For non-design or locked-unchanged work, submission.competitors,
designerAlternatives and materialAxes are empty; no invented comparator
citations and no forced restyling. submission.evidence may be empty, and
role/ref evidence may reference the actual recomputed local plan using plan.
If technical alternatives are applicable, technicalAlternatives contains at
least two distinct options {id, approach, benefit, tradeoff, acceptance,
evidenceRefs} and selected submission.chosenAlternativeId. If genuinely not
applicable, alternatives empty, chosen ID null and substantive reason.
Role-specific preservation alternatives are valid. Locked-unchanged mode
requires a nonplaceholder pinned baseline ID, provided evidence refs and a
preservation plan; any visual design change on declared locked scope is
refused. A declaration does not independently authenticate a lock or prove
preservation: authentic owner and reviewer must verify it, and no other
project or protected game source can be an operational target here.

## Integration boundary

Usable explicit manual offline pre-code gate around actual V3 output, not
a callback inside old V3 provider prompts or a production executor. Existing
brain/bin/team.cjs and brain/v3/engine.cjs do not automatically invoke this
new gate. Old V3 ownerReview is tree-only, not the combined creative gate;
do not treat it as authorizing implementation. Later separate review must
wire the combined gate into real project-specific runtime and guard all
execution paths, preserving protected historical approvals.
No live model, remote write, paid API, schedule, CI trigger or repository
push has been enabled or performed.
