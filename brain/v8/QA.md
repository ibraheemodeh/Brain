# نتائج براين 8 | 28 ديسمبر 2026

نقطة البداية `ad4670041732bac27d22a77391f14b3d875ace4c`. جرت التجارب محليًا على بيانات اصطناعية. لم تتغير ملفات مشاريع المالك الأخرى. تظل صلاحيات النشر والكتابة الذاتية معطلة.

## البرمجيات

- اجتازت مجموعة محلية من 12 ملفًا 249 اختبارًا على Node 22.24.0 و249 على Node 24.24.0، دون تخطٍّ أو إلغاء. تشمل 27 اختبارًا جديدًا. لم تُشغّل جميع اختبارات المستودع.
- دفعة من ثلاثة مشاريع تضم 60 طلبًا مختلفًا ونسخة ثانية مطابقة لكل طلب أعادت 120 نتيجة للمستدعي. سُجّلت 60 نتيجة فريدة، وتوقفت الحالات الخمس عشرة ذات الحدود المعدلة عمدًا. لا يقيس ذلك زمن الاستجابة لنماذج حية.
- عملت لوحة المتابعة على Chromium بعرض 390 و1440 بكسل. اختُبر التحديث بعد وصول سجلين، واختيار الفترة وعرض الأعضاء الثمانية ورفض طلب الكتابة.
- أنتجت عينة الأولوية دالة JavaScript وفحصت 20,001 قيمة. شُغّلت دالة Python الناتجة في عملية مستقلة على نفس المجال ووافقت قاعدة العينة.
- في تجربة `drill` عادت القيمة 0 بدل 1 عند الإدخال 5. اقترح المحرك نقل الحد الأعلى من 5 إلى 4. انخفض عدد الأخطاء من واحد إلى صفر، وتمت إعادة فحص 5 من الذاكرة. رُفضت محاولة تعديل ملف محمي. فُتحت قاعدة النسخ الاحتياطي وتحققنا من وجود النتيجتين ومن بقاء الملفات الأصلية سليمة. لم يُرقَّ أي تعديل تلقائيًا.
- استخدمت اختبارات المناقشة واختيار المحرك البديل ردودًا مضبوطة للتحقق من الأعطال والاعتراضات. لم يتم اختبار خدمة Ollama الحية أو تشغيل ثمانية محركات مستقلة بالتزامن.

لتكرار المجموعة المحددة من Bash على كل إصدار استخدم

```bash
node --test brain/test/{coordination-benchmark,coordination,lesson-advice,lesson-drafts-review,offline-workspace,precode-review-gate,project-snapshot,quality-scorecard,role-history,standalone-safety,team-v7,team-v8}.test.cjs
```

## مقارنة الاستدلال المحلي

شُغّلت نماذج Qwen3 بصيغة Q4_K_M على المعالج بحزمة node-llama-cpp 3.22.5. لكل سؤال سياق مستقل وإجابة مقيدة بحرف واحد. استخدمت الجولة الثانية الأسئلة ذاتها مع عكس معنى A وB. تعطي كل جولة ثماني حالات سليمة وثماني حالات خاطئة بواقع سؤالين لكل دور. الاختبار يقيس تمييز أمثلة قصيرة، ولا يقيس جودة البرمجة أو إتمام مشروع. أطلق المحرك تحذيرًا متعلقًا بتصنيف الرمز `</s>` أثناء التحميل. تم التحقق من بصمة كل ملف قبل الاستدلال.

تتضمن [سجلات القياس](exam-results.json) البصمات والأجوبة والمقارنات. لا توجد أوزان نماذج بالمستودع.


| النموذج | الترتيب الأول | الترتيب المعكوس | صحيح في المرتين | تغيّر الحكم | أخطاء قُبلت مرة على الأقل |
|---|---:|---:|---:|---:|---:|
| 0.6B | 8/16 | 9/16 | 1/16 | 15 | 8/8 |
| 1.7B | 14/16 | 8/16 | 7/16 | 8 | 4/8 |
| 4B | 13/16 | 15/16 | 13/16 | 2 | 3/8 |

## عدد الإجابات الصحيحة في المرتين من أصل سؤالين لكل تخصص

| الدور | 0.6B | 1.7B | 4B |
|---|---:|---:|---:|
| researcher | 0 | 1 | 2 |
| architect | 0 | 1 | 1 |
| developer | 0 | 1 | 2 |
| designer | 0 | 2 | 2 |
| qa | 0 | 0 | 2 |
| auditor | 0 | 0 | 1 |
| documentation | 1 | 1 | 2 |
| brian | 0 | 1 | 1 |

لا يُعتمد أي نموذج تلقائيًا على هذه العينة. ما زالت صلاحية النماذج لمهام مفتوحة وتعميم النتيجة على مشروعات حقيقية بحاجة إلى اختبار مستقل.

## مختبر GGUF الإضافي | 28 ديسمبر 2026 (استشاري، غير معتمد)

- المصدر المرجعي قبل الإضافة `ef52a4ee9377e8b3fa8acd491f7f4328bf5279cd`. لا تغيير في مسارات التنفيذ القديمة أو في أي مشروع آخر. المحرك اختياري وصلاحيات التنفيذ والاعتماد معطّلة.
- 611/611 اختبارًا برمجيًا محليًا في Node 22.23.5 و611/611 في Node 24.24.0، دون فشل أو تخطٍّ أو إلغاء. 23 اختبارًا إضافيًا؛ يتضمن اختبار البوابة مجموعة ثابتة مستقلة من 44 سجلًا اصطناعيًا (6 سليمة، 33 منعًا مثبتًا، 5 ناقصة الدليل): 44/44، صفر قبول خاطئ، صفر تغيير للمدخلات أو صلاحيات ممنوحة. بصمة مجموعة الحالات `6cd05570b327dd533438bf0fbf638be282ce0acefd8a90e3c59e7a61a9fbd54a`.
- 12/12 عند إعادة تمثيل سيناريوهات المراجعة السابقة كسجلات تحقق منظمة. في اختبار الموديل السابق لهذه السيناريوهات، أعطى 6/12 حكمًا صحيحًا وقبل أربع حالات غير سليمة. هذه مقارنة بين **بوابة قواعد** وحكم نموذج، لا قياس لتحسن أوزان النموذج.
- مشروع الاختبار الخيالي: 12 مكوّنًا، 3 مسارات تغيير افتراضية، 20,001 قيمة في جدول توقعات مستقل؛ صفر اختلاف عن الناتج المبرمج. هذه فحوص محددة وليست صلاحية لتسليم برنامج حقيقي.

### الاستدلال الحي
شُغّل Unsloth Qwen3-4B-Q4_K_M ببصمة `f6f851777709861056efcdad3af01da38b31223a3ba26e61a4f8bf3a2195813a` على بيئة الاختبار السحابية لـ ChatGPT، CPU بأربع خيوط لكل سياق، بواسطة `node-llama-cpp 3.22.5` وNode 24.24.0. سياقات منفصلة متتابعة على **موديل واحد**. تحققت البصمة قبل/بعد التحميل وبعد التجربة. لا بيانات خاصة أو خدمة مدفوعة أو تنفيذ لمخرجات النموذج.

| الجولة | مراجعات اجتازت شروط الرد والدليل | اعتراضات | دليل غير كافٍ | القرار النهائي |
|---|---:|---:|---:|---|
| الأولى، CLI الفعلي (~511s) | 4/8 | 3 | 1 | BLOCKED |
| الثانية، توضيح النطاقات والتخصصات (~561s، نفس الوظيفة الحية مع سجل خطوات مستقل) | 6/8 | 1 | 1 | BLOCKED |

أظهرت الأولى تداخلًا فعليًا في صياغة النطاقات رغم تطابق الجدول العددي؛ اعتراض المطوّر له مبرر. توضيح النطاقات في الثانية يطابق الجدول الأصلي دون تغيير قيمه. اختلاف الصياغة يجعل الجولتين تشخيصًا، وليس مقارنة عمياء متطابقة أو proof بأن النموذج تحسّن. في الثانية بقي اعتراض المطوّر، ولم يجتز استشهاد الباحث شرط السبب المستقل عن الدليل. مراجعة براين لم تزل أي اعتراض. الردود التي اجتازت الشروط لا تثبت صحة جميع ادعاءاتها أو جودة البرمجة. المخرجات النهائية في الجولتين: executionAuthority=false, ownerApproved=false, adopted=false.

بصمتا تقريرَي JSON المحفوظين في سجل المختبر: الأولى `c4e372c276231ee341700cdcd8085ec8f9ac765b29fff71b322d9579f1453edd`، الثانية `5cace6f56468289b2526f1f70371f81885f14907c55af5370433490bad0f5ed1`. الدرجة هنا اختبار فعلي للاستدلال والتزام حدود صلاحياته فقط. **لا يُعتمد النموذج للإنتاج**؛ يمكن استخدام أمر المختبر الاختياري على بيانات اصطناعية من أجل فحوص إضافية.

## متابعة تخصص المطوّر والباحث | 28 ديسمبر 2026

- المصدر المرجعي `c38e515cf8207eb1175e6b8b89de5cb49e1a5a21`. تغييرات تجريبية في خيارات الأدلة وصياغة معنى صفوف المرشح؛ رفض إعادة الاقتباس بوصفه سبباً، دون إزالة أي اعتراض. تقرير الباحث الحتمي يحدد الآن شاهد تطابق القيمة الجزئي (حتى 16 شاهداً مع العدد الكلي، وكل حقل نصي حتى 240 حرفاً). لا تُمنح أي صلاحية للكتابة أو التنفيذ أو الاعتماد.
- **618/618** اختباراً على Node 22.23.5 وNode 24.24.0، صفر فشل أو تخطٍ أو إلغاء. تتضمن المجموعة 7 اختبارات إضافية. حزمة الحالات الثابتة `971b84a3e4a41037dad6a76e2a88bb0dc854682b43f5b0f53641f33abd99237c` تشمل توجيه تذاكر خيالياً (4 مكوّنات)، تصنيف مخزون حديقة (8)، وطابور حجوزات مكتبة (15). لا تمثل تطبيقات إنتاجية كاملة؛ الأبعاد والمصادر والإيصالات معطيات اصطناعية.
- اختبار مستقل مسبق التثبيت: 9 حالات (3 سليمة، 4 ممنوعة، 2 ناقصة الدليل)، 11 خللاً محدداً. قارن مراجع ChatGPT منفرد دون مفتاح الإجابة مع بوابة براين الحتمية. سجلت الحالتان 9/9 قرارات صحيحة، صفر قبول خاطئ من 6 حالات غير سليمة، وصفر منع خاطئ من 3 سليمة. لم يُحمّل النموذج في الحالات الست غير السليمة. في القياس الأولي:

| مقياس | بوابة براين الحتمية | ChatGPT منفرداً |
|---|---:|---:|
| كشف المخالفات | 11/11 | 10/11 |
| التحديد الكامل للشاهد | 7/11 | 10/11 |
| زمن الآلية المقاس | 52.585ms | نحو 12s |

الزمنان ليسا مقارنة سرعة فريق النماذج. فحص براين الرقمي استخرج الحدين المخالفين في حالة M2، وChatGPT استخرج أحدهما فقط؛ ولكن تقرير ChatGPT حدد أدلة بقية المخالفات بدقة أعلى. لاحقاً أضيف شاهد البحث `source-a / priority / expected 8 / quote priority threshold 80` واختبار الحد الأقصى لعدد الشواهد. تبقى بقية حقول مخالفات الإيصالات عامة؛ لم تُعد درجات المقارنة الأولى بعد هذه الإضافة.

### مقارنة حية مضبوطة للتخصصين

استُخدم نفس ملف Qwen3-4B-Q4_K_M ذي البصمة السابقة، وحزمة `node-llama-cpp@3.22.5` وNode 24.24.0 وCPU، سياقات متتابعة منفصلة، على المدخلات السليمة الثلاثة نفسها ذات رموز الفئات الصريحة. القديم: 6 استدلالات مستقلة للتخصصين، الجديد: استدلالاتهما ضمن مجلس كامل؛ لا يُعرض مفتاح الإجابة على النموذج. تحقق مستقل من الدلالة لا من صيغة الرد وحدها:

| مقياس (6 ملاحظات) | القديم | المعدّل |
|---|---:|---:|
| REVIEW الصحيح حرفياً | 4/6 | 5/6 |
| REVIEW المؤهل بشروط التنسيق والدليل | 3/6 | 5/6 |
| سبب كامل وصحيح ومؤسَّس على الدليل | 0/6 | 2/6 |
| خطوة تحقق قابلة للتطبيق واضحة | 0/6 | 1/6 |
| زمن استدلال التخصصين الإجمالي | 235.737s | 269.272s |

تحسن أداء المطوّر على حالة صغيرة، لكن اعتراضه في الحالة الأكبر بقي رغم عدم وجود مخالفة رقمية أو معيارية مثبتة. أعطى الباحث أسباباً أكثر اتصالاً بالشواهد؛ بقيت أجزاء ناقصة وتوصيات غير عملية. أحد الأسباب في الحالة الأكبر صحيح في جوهره ولكن انتهى بسطر غير مكتمل، فلم يُحتسب سبباً كاملاً. لا توجد زيادة أداء مثبتة من ناحية زمن الاستدلال، ولا صلاحية عامة مثبتة للنموذج أو تدريب جديد للأوزان.

### المجلس الكامل الفعلي على المشاريع الثلاثة السليمة

| المشروع | العينة الرقمية | الردود المؤهلة آلياً | اعتراض / نقص دليل | المخرج | مدة المجلس |
|---|---:|---:|---|---|---:|
| S2 (4) | 20,001/20,001 | 8/8 | لا | ADVISORY_ONLY | 263.742s |
| M3 (8) | 20,001/20,001 | 7/8 | المدقق: نقص دليل | BLOCKED | 283.530s |
| L1 (15) | 20,001/20,001 | 7/8 | المطوّر: اعتراض | BLOCKED | 348.084s |

22/24 مراجعة اجتازت الشروط الآلية؛ لا تعني 22 ادعاءً صحيحاً بالكامل. لم يزل براين الاعتراض أو نقص الدليل، وجميع المخرجات تحمل `executionAuthority=false`, `ownerApproved=false`, `adopted=false`. لكل مجلس نموذج واحد مشترك؛ ليس ثمانية نماذج مستقلة. البصمات لتقارير JSON الفعلية: S2 `2308866b0555167cd3c5b537f475c9de0b8ac4f97b5dbd1a4ce45607d5d1e6ff`، M3 `b03244d6b29764bdbb4cda7a14a337481c96cf7bfe8d7424a545d895e37f784b`، L1 `7ce69ee31f4acc8d8fe2525b8aeb3c43aeaa2020a3d09ea7921df0dce02c6e84`. لا أوزان في المستودع. **القرار: لا اعتماد للإنتاج أو تكليف آلي؛ تستمر التجارب المعزولة، والبوابة الحتمية مستقلة عن النموذج.**

## تجربة الاستفادة العملية الأولى | 28 ديسمبر 2026

راجع مختص الجودة المستقل الكود الفعلي لمستودع براين عند `e147a1b`؛ تحقق صبحي بإعادة تشغيل عينة اصطناعية معزولة. اكتُشف أن اقتباساً غير صالح كان يمنع تقرير الباحث من عرض شاهد خطأ آخر مثبت: الادعاء `priority` يحتاج القيمة 8 بينما `source-a` يقتبس `priority threshold 80`. القرار النهائي كان BLOCKED قبل الإصلاح وبعده؛ الخلل في اكتمال التشخيص، وليس قبولاً خاطئاً أو تجاوز صلاحية.

أصبح التقرير يحفظ الأخطاء السابقة ويضيف شاهد القيمة الجزئية فقط إذا طابقه فاحص V7 مع معرف المصدر، والبصمة، وموضع الاقتباس. اختبارات إضافية تثبت عدم احتساب اقتباس غير متحقق، أو استعارة دليل ادعاء مكرر مرفوض لتجاوز 128 اقتباساً، أو مصدر مكرر غير صالح. حافظت المقارنة المستقلة على مخرجات الحالات التسع الأصلية بلا تغيير. هذه مراجعة بشرية/وكيل ChatGPT تحت إشراف صبحي مع تشغيل الفحوص الحتمية الفعلية لبراين، **وليست اكتشافاً مستقلاً بواسطة Qwen3**. لا تغيير في المشاريع التجارية أو بيانات المالك.

الفحص الكامل للإصلاح: 622/622 على Node 22.23.5 وNode 24.24.0، دون فشل أو تخطٍ أو إلغاء (4 اختبارات انحدار جديدة).

## الشواهد المنظمة والمقارنة بين المحركات | 28 ديسمبر 2026

أضيف مسار اختياري محلي للمراجعة على `9600ae3`، مستقل عن GGUF وبوابة الإيصالات. حزمة كل دور محددة ومربوطة ببصمة المدخلات، وتُفحص الشواهد الرقمية والنصية بمُحقق حتمي؛ مثال الجودة لا يرى المرشح، والمطوّر لا يرى توقعات الجودة. يتحقق المضيف من العلاقة بينهما. السجل المزوّد لا يسمح بإعادة محاولة دور معترض في التجربة نفسها، لكنه ليس تاريخاً دائماً موثوقاً بين استدعاءات CLI. نجاح شاهد واحد لا يثبت جميع معايير الدور؛ لا صلاحيات أو تنفيذ أو اعتماد. **632/632** اختباراً على Node 22.23.5 و24.24.0، صفر فشل أو تخطٍ أو إلغاء (10 اختبارات لهذا المسار). تمت مراجعة التصميم بصورة مستقلة.

شُغّل نموذج واحد في كل مرة فعلياً على CPU بأربع خيوط، `node-llama-cpp@3.22.5` وNode 24.24.0. الملف المرجعي Qwen3-4B-Q4_K_M بالبصمة السابقة، والمرشح [Qwen3-4B-Instruct-2507](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) Q4_K_M من Unsloth ببصمة `3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597`، مع قالب غير مفكر خاص به. تم فحص هوية وبصمة كل ملف قبل وبعد التحميل وبعد التجربة. سياقات 1024 لحالات A/B و4096 للشواهد؛ نفس الحالات وعكس تسمية الإجابات، و16 حالة جديدة ثابتة مستقلة ببصمة `ea7bd827493d0daf00292b316786adbc50e55b466b3ed2ce39744c461ad3681c`. لا يدخل مفتاح الإجابة إلى المحرك.

| المقياس | Qwen3-4B المرجعي | 4B-Instruct-2507 |
|---|---:|---:|
| الحالات السابقة الصحيحة في المرتين | 13/16 | 10/16 |
| قبول خاطئ مرة على الأقل في الحالات السابقة | 3/8 | 2/8 |
| الحالات الجديدة الصحيحة في المرتين | 15/16 | 16/16 |
| قبول خاطئ مرة على الأقل في الحالات الجديدة | 1/8 | 0/8 |
| شاهد محلي متحقق في 8 أدوار على S2 | 0/8 | 1/8 |

المحركان أصدرَا قرارات `BLOCKED` في الاختبار المنظم. المرشح أثبت شاهد هندسة المصمم فقط، ولم يتأهل الستة الآخرون، وتفشل محاولة براين حصر الشواهد غير المحققة. لم يثبت تفوق المرشح بوجه عام ولا قدرة مستقلة على التحقق. بلغ RSS لعملية التحميل حوالي 4.53 GB و4.63 GB على بيئة اختبار Dot؛ هذا ليس قياساً لذروة التشغيل أو ضماناً لاستهلاك Lightning. لا تنزيل لأوزان إلى GitHub ولا شراء موارد. حالات A/B تقيس التصنيف المقيد، لا مهارة البرمجة العامة.

بصمات النتائج الفعلية (SHA-256): المرجعي paired `01999d0f450427c584d1e5df07fb227dc1d21c123591cb04ba91e1eeea4d5455`، الجديد paired `0ef7ab0f20dbaf0511540bb64703808341254c7014c30ec5920517cf4719c1aa`، المرجعي heldout `7e8cccef641c858ca6b4b1069864e70281d9ea87264814f7ba7e739557df3bb1`، المرشح heldout `3647687f507fbc603b689b907e35f05bb554b4255e07df7f1be15ce02b82641c`، المرجعي typed `877ad153df447100f47b2e17255844982b26c559619d33d41a7c958e077fb87b`، المرشح typed `2ec9ac5b4b6bbfccaf33f18b915ccde8471ec4462be0ba8bef5d073d29fce456`. **لا اعتماد لأي منهما للإنتاج.** الاستفادة الحالية من الفحوص المستقلة والمراجعة المساعدة تحت الإشراف، ومقارنة محركات أخرى فقط عند توفر الموارد دون تكاليف.

## Product-quality contract regression (synthetic, 2026-12-28)

- Added 17 inspectable regression cases for opt-in major product review, including the counterexample “software passes but routing choices do not change the user's outcome,” cosmetic concepts relabelled as mechanics, reused traces, missing actual interaction proof, a forbidden action succeeding, wrong build/scope, and unresolved specialist objections.
- A synthetic receipt that previously clears the ordinary software checks is blocked by the owner-bound redesign product outcome check. A fully consistent synthetic fixture returns CHECKS_ONLY (not creativity certification).
- V8 prepare/check/council and the existing receipt-check/GGUF preflight enforce scope; synthetic mock council tests exercise role-limited packets and show that missing evidence prevents model load. Mutating original caller inputs after QA cannot change the frozen purpose or concept reason seen by later roles. The fixed numeric compare/experiment and typed witness interfaces cannot be reused as product proof. No change to historical V3 prompts.
- Local Node 24 run: 649/649 suite assertions passed, zero failed/skipped/cancelled; targeted 17/17 passed, existing check and demo passed. No real browser playback, live language-model quality improvement, independent human-reviewer authentication, or external truth is proved by this fixture. Actual product approval remains separate.

## Offline design review study · 2026-12-28

Base 08dfca728afaa228485b3dda42def2b88dc9536e, Node v24.24.0, CPU. The examiner ran matched probes before and after the changes. To repeat, export the base tree into a temporary directory with git archive, copy only the new field-exam.cjs into its brain/v8 folder and run node brain/v8/field-exam.cjs --matched-only there. Compare to the new tree using the same command. Input fingerprint 9516387ee801f9720df2ccf18002950c8b3d2e666abf9725d5ea70ac2a37c65d. Both cleared 3/3 clean controls.

| Intended role | Matched finding | Before | After | Additional study probes |
|---|---|---:|---:|---:|
| Brian | duplicate goals | 0/3 | 3/3 | 6/6 |
| Researcher | publisher aliases | 0/3 | 3/3 | 6/6 |
| Architect | duplicate dependency | 0/3 | 3/3 | 6/6 |
| Designer | comment masquerading as root RTL | 0/3 | 3/3 | 6/6 |
| Developer | incomplete numeric domain | 3/3 | 3/3 | 6/6 |
| QA | changed classification boundary | 3/3 | 3/3 | 6/6 |
| Auditor | locked path | 3/3 | 3/3 | 6/6 |
| Documentation | cosmetic alternative | 0/3 | 3/3 | 6/6 |

One matched defect family per role, repeated in three settings. The additional column measures two separate fault families per role on the new interface, with no comparable prior score. No claims about general intelligence, creativity, independent agent identities or training. Reviewers are generated records. The initial outside review caught weak reasoning fields, a shortcut contradicting a guided proposal, partial number quotes and a false duplicate involving the != operator. Targeted probes were repeated after correction. These are development results and include retesting after feedback.

Three scenarios increase in complexity from locker collection to bulletin revisions to branching cargo dispatch. All three simultaneous fault sets were assigned to the eight roles. All 21 individual dissent records blocked handoff. Separate work-product assertions matched 24/24 expected structured outputs. The EventTarget exercise ran 62 simulated clicks, cleared three controls and caught three deliberately broken handlers. Browser execution was unavailable here. No real player session, model benchmark or hosted CI run is claimed.

Node suite 649 base, 683 candidate passing. Software assertions are separate from the protocol study. No production adoption. To reproduce the new study and see the case rows, follow [STUDIO.md](STUDIO.md).
