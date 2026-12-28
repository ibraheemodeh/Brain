# Brain — independent offline review workspace

## Brian v8 | Team operations

Run `npm run --silent v8 -- demo` on Node 22.13+ or 24 for a no-write review. [دليل الإدارة ولوحة المتابعة](brain/v8/README.md) · [نتائج الاختبارات والمقارنة](brain/v8/QA.md)

## Brian v7 | Local team review

Run `npm run --silent v7 -- check < brain/v7/demo.json` with Node 22.13+ or 24. See [دليل الفريق والاختبارات](brain/v7/README.md) for the separate optional local inference, rendering, memory and batch routes. The historical commands below retain their original restrictions.

The independent repository began with an exact standalone import of the owner-authored Brain program (136 published files under brain/); later reviewed improvements are preserved in append-only Git history. Source: Ibraheem Odeh, https://github.com/ibraheemodeh/fattet-l3bet/tree/d870aa2aba713651fd867a33c1e11db6e3816472/brain; branch brain/independent-lab; commit d870aa2aba713651fd867a33c1e11db6e3816472.

## Independent offline workspace entry point (review candidate)

Use `npm run workspace -- scope --sandbox <absolute admitted synthetic directory>` with a JSON identity packet on stdin. The scope command gives the exact task prefix for an isolated V3 fixture job. Then use `plan`, `draft`, and `review` with the same sandbox. See [the workspace protocol](brain/policy/OFFLINE-WORKSPACE.md) for the manually admitted fixture layout, exact inputs and limitations. This is the primary independent review path; it never runs a model, writes a project, authenticates an owner, or authorizes implementation.

The observed archive-only main head is separate from the immutable active import; historical Fattet approvals remain untouched. Existing legacy commands are retained for historical offline tests only and are **not supported/authorized as standalone operational entry points**. Normal legacy live CLI, model/network adapters, agent, scheduler, candidate application and Docker execution routes now refuse. See [standalone safety boundaries](brain/policy/STANDALONE-SAFETY.md). Historical mock tests remain test-only; they do not authorize any live operation.

## Privately registered local project evidence (read-only)

`npm run snapshot -- verify --workspace <absolute authorized local workspace> --registration <private relative JSON> --registration-sha256 <exact pin>` performs only source hash verification of an explicitly pinned, privately registered local snapshot. See [local project evidence protocol](brain/policy/PROJECT-SNAPSHOT.md) for exact identity and plan/review modes. No private source is copied or returned; this is not a live Git HEAD attestation, owner approval, team review, or target execution.

## Historical offline verification entry points

Use Node.js 22 (the original GitHub CI runtime; Node 24 also passed local verification). No npm dependencies or game source are required.

    npm test
    npm run check
    node brain/bin/brain.cjs status
    node brain/bin/tasks.cjs check

See brain/README.md for the original project documentation and archived source provenance. See ORIGIN.json for the import identity and limitations. The old game main and approval references remain unchanged. The old dedicated Brain and legacy-memory branch tips were cleaned after verified archival; original Git history remains preserved.

## Verification and release boundary

The offline review paths, guard and local evidence checks passed [402 distinct test cases](https://github.com/ibraheemodeh/Brain/actions/runs/52158419633) on Node.js 22 and Node.js 24, in separate offline runs. This is a review-only source version, not an autonomous AI runtime or a trained model. Private project registrations and actual pending review evidence are not included in this public source. The historical memory and archive remain intact.

[توزيع المهام وفحوص الفريق والذاكرة مع نتائج 100 حالة](brain/policy/COORDINATION-AR.md)

Run `node brain/bin/coordination-demo.cjs` to reproduce a missed regression and its correction in a temporary synthetic workspace. The fixture uses a bounded decision table and supplied expectations. It performs no model calls or project edits.

[تقييم الفريق وخطة التطوير بالعربية](brain/policy/TEAM-REVIEW-AR.md)

## Scope and safeguards

This review candidate extends the exact published Brain baseline; it is not a new model or a live independent autonomous worker. The source retains legacy Fattet L3bet repository and branch pins for historical evidence and old program validators. Do not reinterpret those pins as approval or substitute the new repository in historical evidence. A distinct owner-reviewed identity migration is required before using live GitHub scouting, model/agent/patch execution, automatic schedules or any write-capable configuration. No token or server is supplied. No scheduled/automatic CI trigger is enabled; the manual fixture workflow must only be run within approved free usage. Preserve original historical source evidence and approved games.

No new license is asserted: no Brain-area license file or repository-root LICENSE existed in the exact source tree. Existing authorship and attribution remain unchanged.
