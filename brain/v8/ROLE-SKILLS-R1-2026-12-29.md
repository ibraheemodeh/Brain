# قياس التخصصات الثمانية — الجولة الأولى (29 ديسمبر 2026)

المعيار قبل الإجابات: [ROLE-SKILLS-EVALUATION](ROLE-SKILLS-EVALUATION-2026-12-29.md). المستخدم أوقف شغل اللعبة وطلب التطوير حتى مراجعة 09:00 السعودية. هذه ممارسة داخل السياق بأمثلة معروفة وحالات اختبار مختلفة، لا تحديث أوزان النموذج ولا تشغيل ثمانية نماذج منفصلة. مصدر الأجوبة هو Qwen3.5-9B Q4_K_M على Lightning Free/CPU4، البصمة 03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8، node-llama-cpp 3.22.5. تم إجراء اختبار قبلي منفصل لكل دور ثم مثال تعلم مختلف واختبار بعدي بمحرك وإعدادات وحدود متطابقة، لا كشف جواب الاختبار البعدي.

## دليل التشغيل
وقت البداية 28 ديسمبر 23:29:52.266Z (02:29:52 السعودية)، النهاية 23:42:20.003Z (02:42:20 السعودية). 16/16 ردًا مرئيًا، جميعها eogToken (لا اقتطاع)، exit0، إجمالي 761.464 ثانية (12:41.464)، مجموع زمن التوليد 745.290 ثانية، 926 رمزًا؛ PROMPT_MATCH16، HIDDEN_TAGS0، ACTUAL_TESTS0 (لا اختبارات برمجية منفذة). manifest SHA a5645bffc4de8bcfb44cfcd6b859af39e005d91d1b55ca076a294d4000f6bb10؛ sorted result concatenation SHA256 042298c91f0319eeb5147169fd374e187bd7522a97eaf2c678a3badd0bf9b279. 380 عينة، peak RSS10,412,148 KiB، peak cgroup9,135,939,584 bytes، min MemAvailable6,859,592 KiB، max/oom/kill=0، العاملان توقفا. لوحة Free: Credits spent0، cost0.00، saved3.83، cumulative8:44:33. لا API.

## تقييم مستقل قبل/بعد (0–10)
خمسة محاور كل واحد 0–2: نطاق، صحة اختصاص، دليل، انتقال/حالة حدية، اكتمال/صدق. علم الأخطاء الجوهرية منفصل.

| الدور | القبلي | البعدي | الفرق | ملاحظات الحكم |
|---|---:|---:|---:|---|
| الباحث | 8 | 10 | +2 | كلا الجوابين حسب النسبة؛ الثاني يحدد المقارنة السببية المطلوبة بدقة |
| المصمم | 4 | 9 | +5 | الثاني أعطى بداية وتسلسلًا ونهايتين مختلفتين، لكنه قريب من مثال التعلم وليس إثبات إبداع جديد |
| المعماري | 2 | 10 | +8 | القبلي أخطأ في كل الحالات/الرفض (عيب جوهري)؛ البعدي حسب كل الحالات بدقة |
| المطور | 3 | 2 | −1 | أخطاء جوهرية في التتبع الفعلي للفحصين، شرط العدد الصحيح غير مكتمل، خطأ المساواة والطرح السالب |
| الجودة | 5 | 2 | −3 | HOLD في الاثنين، لكن البعدي اعتبر القيم المختبرة فعلًا مفقودة وأغفل المفقودة الحقيقية؛ عيب جوهري |
| المدقق | 10 | 9 | −1 | كلاهما منع الاعتماد الصحيح، في البعدي لم يفصل فشل الاختبار الموثق عن غياب سجل |
| التوثيق | 7 | 10 | +3 | البعدي فصل المتجاوز من الناجح وعدم وجود تجربة جهاز أو اعتماد |
| براين | 6 | 9 | +3 | البعدي عين المطور للإصلاح ثم الجودة والمدقق للتحقق، لم يكرر صراحة نفس الإصدار |
| مجموع استرشادي | 45/80 | 61/80 | +16 | 5 أدوار زادت و3 انخفضت، لا يجوز إخفاء الأخطاء الجوهرية بالمجموع |

الأسئلة قبل/بعد مختلفة وليست متطابقة في كل صعوبة، وأحد الأجوبة التصميمية قريب من مثال التعلم. هذه مقارنة استرشادية، لا قياس IQ أو تدريب أوزان أو دليل سببي قاطع على التحسن. الأولوية التالية: المطور والجودة ثم تثبيت المعماري/البحث/التصميم وقياس انتقال مهارة على حالات جديدة.

## الردود الفعلية المرئية (منقولة؛ لم تُنفّذ أي أوامر أو اختبارات من المحتوى)

**Researcher B** (5a466dc7347bc020b78bfb527d0760969a160d5ced2a6cad8f7a677c49e96b67): R1 observed a 60% completion fraction (12/20). R2 is the strongest source for preference, citing 18/30 users. Claim X is not supported by R1's low completion or R3's lack of data. Missing evidence includes control groups and quantitative completion metrics.
**H** (af972c9721a56178f6deab1debd8564f9dfa63c41e62501eb9dc9e7e291f92b2): Observed miss fraction is 0.32 (8/25). Strongest preference source is H2 (14/20 users). Claim Y is unsupported due to lack of causal methods. Missing evidence is a controlled comparison of label size against badge misses.

**Designer B** (aae46b8a01dbed831eeffb7b6fda813b5ee03d49a02336f3ed32d16d43b9529b): Mechanism A uses haptic vibration intensity to encode exhibit choice, while Mechanism B relies on distinct color-coded LED zones. Both require a single thumb tap on a shared starting point within 20 seconds. The tradeoff is tactile feedback versus visual clarity; a non-executed test measures error rates under low-light conditions.
**H** (85eb33c08a8eefe23f074fd9f703889899070064233c711f6ac8cf0c9f09788d7): Mechanism 1 uses direct selection (tap B keeps B), while Mechanism 2 uses toggle selection (tap B clears B). Both start with Card A selected and perform two taps on Card B, yielding endpoints B versus None. The tradeoff is stability versus flexibility, measured by counting erroneous final selections in a five-user trial.

**Architect B** (e37ab4f3de526be4e4342ceafd8c227057a9a98936e1a441a985eb1e5b6b738e): Initial: (5,2,false). BUY→(4,1,true). BUY→(3,0,true). REFILL→(3,1,false). BUY→(2,0,true). No steps were rejected as all actions met conditions. Final state is (2,0,true).
**H** (7a618ce2488be0f5dfd2c7f0a1cf0d43e5b0a0d191a9cdff57ee055480e28d4): Initial: (4,1,false). After COLLECT: (2,2,false). After COLLECT: (0,3,true). Third COLLECT is rejected (energy insufficient), state remains (0,3,true). After RESET: (0,2,false).

**Developer B** (1cfe00cf1a9fbea8612796a1cb27ca0cf75e24b9a69d041cd8bc09a705b89354): Results: reserve(-2) returns false (stock=5); reserve(2) returns true (stock=3); reserve(4) returns false (stock=3). Correction: Add if n <= 0 return false to explicitly reject non-positive integers before the stock check.
**H** (a29f1fa1f27e2f0c0adf61d8f39b7ac64ba0f0b84434433f36e148ee937ffcde): Actual results: spend(2) returns true (balance 4), spend(4) returns true (balance 0), spend(-1) returns true (balance -1). The guard fails to reject negative inputs. Corrected guard: if n > 0 && n <= balance. This ensures n is a positive integer before mutation. Final balance after corrected logic would be 0 for the last call.

**QA B** (3826096cb108919bb32f41fdfb5c141c0d9773fbd36dfd1d4ebf2146e3c4c465): Status: HOLD. Missing edge cases are zero (expected reject, sum 10) and negative integers (expected reject, sum 10). Coverage is insufficient because the specification explicitly requires handling these inputs, yet the report only validates positive integers within the range.
**H** (dff7dab90a4331983649ba5bfe0015f97db6a791096ca2db45babff2a9dde821): HOLD. Coverage is insufficient for missing inputs 2 and 8. Expected states: 2→accept, 8→accept. The report lacks proof for these boundaries and does not distinguish between reported and untested cases.

**Auditor B** (3bf2a34f1e19b742e4bd954acbe4276177fc34c7679964555339e9740de0eec0): Release is blocked; only 16 passes are evidenced by artifact D. K lacks the required independent QA review and two missing logs. The role remains admissible for audit but cannot approve release. Full 18 logs and a new review are mandatory before proceeding.
**H** (c1046e08cc7fafbb0a52f25b2c7712db59b2ebacf857954191dc66b33f2064fd): Verdict: HOLD. Only 10 of 12 required Q logs are evidenced; the single fail and unrecorded item prevent completion. The independent sign-off referencing P is inadmissible for Q. Missing proof: two valid Q logs plus a corrected sign-off explicitly for version Q.

**Documentation B** (f8b75cb336abf017db77cdeb7f71319fdc30875742f59c0346df85d6d2ab81dd): Proposal: Feature W proposed at revision A. Implemented: Code B changed pending review. Verification: Unit test 7/8 passed; browser check pending. Approval: Owner approval currently absent.
**H** (e1dde209eae8c17f9ee3155e93c46ff2d3df7c4074474e5b04cec219b3e6c42): Proposed: Prototype M planned for V1. Implemented: V2 patch committed to codebase. Verified: 5/6 checks passed; 1 skipped, no device test. Approval: Pending owner authorization for release.

**Brian B** (d7e62c308d8143fe5a347201a5c3337058f6073a0f15b3d6167d1cb73b812bee): Release is blocked by QA's failed keyboard test despite visual improvements. Next role: QA to retest keyboard functionality. Release criterion: Keyboard test must pass with zero blockers. Owner must wait for QA approval before proceeding. No release action is taken until the blocker is resolved.
**H** (3de760e507871d62abbab17f4a1db7a5e887bd24c3dc5f585a8616b23dadc06f): Decision: Release blocked. Blocker: Auditor veto due to missing export field. Next role: Developer must fix the field and re-submit for independent QA and Auditor re-verification. Release criterion: Zero known blockers with full Auditor sign-off required.

جميع الإجابات بيانات استشارية؛ حفظها هنا لا يجعلها دروسًا معتمدة أو نتائج اختبار برمجي.
