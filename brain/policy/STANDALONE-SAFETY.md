# Standalone safety: offline-only, normal legacy execution disabled

There is no runtime enable flag, token, owner approval, or provider registration in this review candidate. Earlier Fattet repository/branch strings are historical evidence, not operational identity. The existing private-project read-only snapshot registration remains generic and private-config-only; it grants no code execution or owner authority.

## Route inventory and status

| Route family | Normal standalone behavior |
|---|---|
| scout, operations monitor, proposals, watch | Refuse before remote transport or scheduling; local overview/quality/search/lesson remain. |
| owner-reference-audit (live), owner-preflight, owner-revision3-gate, owner-revision4-gate, approved-ui-audit, game-evidence-audit | Refuse live paths; pure local validation and --pin-only remain. |
| github-live.auditGithub, owner-github-reader.reader | Historical transport mock only, normal callback/default fetch refused. |
| free-ai-check, local-registry.registry, ollama-local.createLocalModel, v3/provider.connect (nonfixture) | Normal model probes and inference refused, including loopback (cloud side effects not independently established). Built-in V3 fixture is deterministic. |
| agent, brain-cycle, local-brain, team direct CLI | Refuse normal launch before git checkout, external report write, provider or worker/scheduler. Historical parser functions remain pure. |
| agent.runIteration, agent.checkoutSnapshot, agent-runner, decision-cycle, local-brain.generateLocalCandidate, agent-history.saveOutcome | Normal old agent/model callbacks and outcome writes denied. |
| repair-lab, sandbox-evaluate direct CLI, repair-pipeline, sandbox-evaluate.evaluate, experiment-gate.applyCandidate, docker-candidate.evaluateInDocker/snapshotBrain | Normal candidate execution, patch application and Docker launch denied. Pure candidate/schema validators remain. Historical mocks cannot be interpreted as operational tests. |
| monitor-loop.createMonitor / start | Normal monitoring callback/timer disabled, test timer fakes only. |
| serve-dashboard | Explicit local loopback static/read-only review remains. Old model/GitHub/owner endpoints fail closed; worker endpoint no longer reads historic default home DB. Local overview/team historical summaries remain. |
| v3/engine | Normal open requires already admitted synthetic workspace jobs directory, no default home; exact fixture source/task/target binding required. Normal arbitrary callback/nonfixture work refused before worker lock. Built-in deterministic fixture only; no model. Existing SQLite journal checks are defensive, not process isolation. |
| workspace, snapshot, precode-review, standalone-review, local memory checks and lesson candidate review | Remain offline review paths; no target code execution or owner approval. Private registration stays out of public source. |
| Local team/verify-run Git evidence reader | Read-only local Git object lookup, no remote. Historical score/evidence, not actual operator authorization. |
| Manual .github/workflows/brain-independent-ci.yml | Offline tests, read-only permission, no schedule or push trigger; do not run paid workloads without owner authorization. |

## Historical test-only boundary

The old mocked transport, candidate and worker contracts remain for regression coverage under the repository's named Node test files (including a dedicated deterministic fixture child). Normal direct commands cannot be enabled by a fake environment variable. Default real fetch, Docker process, real timer and untrusted candidate execution are not enabled even by those tests. The test harness selection is a developer-convenience boundary, not authenticated identity or an OS security sandbox; arbitrary JavaScript execution, modified code/tests or a hostile process can bypass any in-process policy and is not admitted by this candidate. No claim of protecting against intentionally modified JS or a hostile concurrent filesystem writer.

This remains an offline review candidate. Independent real model/provider isolation, real project execution authorization, authenticated owner decisions and a new operational pipeline all require a distinct reviewed implementation. Do not activate old standalone commands to approximate those features.
