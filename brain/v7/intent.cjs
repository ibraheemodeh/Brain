'use strict';
const words = (text) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u0640\u064b-\u065f]/gu, '')
    .replace(/[أإآ]/gu, 'ا')
    .replace(/ة/gu, 'ه')
    .match(/[\p{L}\p{N}]+/gu) || [];

function urgent(text) {
  const parts = words(text.replace(/^Offline workspace [^\n]+\n/, ''));
  return parts.some((word, i) => {
    if (!/^(?:urgent|critical|outage|emergency|عاجل[ه]?|طارئ[ه]?|توقف|مستعجل[ه]?|ضروري)$/.test(word))
      return false;
    const before = parts.slice(Math.max(i - 4, 0), i).join(' ');
    return !/(?:^| )(?:مش|مو|غير|ليس|ليست|ما في|بدون|لا يوجد|no|not|isn t|non|never|without)(?: (?:very|an|a|شي|امر|موضوع|في|حاله|بشكل|على|انه|really|currently)){0,2}$/.test(
      before,
    );
  });
}
function intent(task) {
  const t = words(task).join(' ');
  const readOnly =
    /بدون (?:اي )?(?:تعديل|تغيير|تنفيذ|كتابه)|(?:لا|ما) (?:تعدل|تغير|تلمس|تصيب|تنفذ|تكتب)|(?:دراسه|راجع|مراجعه|افحص|فحص|حلل|تحليل|ادرسهم|ادرس) (?:فقط|بس)|بس (?:تدرس|تراجع|تفحص)|read only|review only|no (?:edits?|changes?|writes?)|(?:do not|don t|never) (?:edit|change|modify|write|implement)/.test(
      t,
    );
  const release = /اصدار نهائي|انتاج|اطلاق|نشر|production|release|deploy|protected|اعتماد نهائي|محمي/.test(t);
  const affirmative = t.replace(
    /(?:do not|don t|never) (?:edit|change|modify|write|implement)|(?:لا|ما) (?:عدل|غير|اكتب|نفذ|طبق)/g,
    '',
  );
  const change =
    /(?:^| )(?:عدل|طور|طوره|نفذ|طبق|طبقو|ابني|انشئ|صلح|اصلح|اكتب|fix|build|implement|edit|change|write|patch)(?: |$)/.test(
      affirmative,
    );
  return {
    priority: urgent(task) ? 1 : 2,
    readOnly,
    release,
    needsClarification: readOnly && change,
    mode: readOnly ? 'study' : release ? 'release-review' : change ? 'proposal' : 'review',
    executionAuthority: false,
  };
}
module.exports = { urgent, intent };
