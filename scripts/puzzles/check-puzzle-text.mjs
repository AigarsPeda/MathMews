import { curriculum, puzzles, localized, readJson, writeReport } from './report-data.mjs';

const rules = ['ai-phrasing', 'interface', 'ru-vy', 'ru-plural', 'lv-count', 'hint-answer', 'english', 'double-space', 'punctuation', 'shared-description', 'easy-length'];
const hits = new Map(rules.map(rule => [rule, { count: 0, examples: [] }]));
function flag(rule, where, value) {
  const hit = hits.get(rule);
  hit.count++;
  if (hit.examples.length < 3) hit.examples.push(where + ' · ' + value);
}
const ai = /(?<!\p{L})(?:let['’]s|let us|great job|awesome|well done|remember|note that|keep in mind|simply|just|easily|carefully|basically|consider|think about|explore|in this puzzle|davai|davaj|atceries|ņem vērā|vienkārši|rūpīgi|viegli|padomā|apsver|izpēti|lieliski|šajā uzdevumā|давай(?:те)?|молодец|отлично|помни|запомни|обрати внимание|просто|легко|внимательно|по сути|подумай|рассмотри|изучи|в этой задаче)(?!\p{L})/iu;
const ui = /the (?:shown|marked|given|offered)|(?<!\p{L})(?:parādīt|atzīmēt|piedāvāt|dot(?:aj|o|ā|ie)|показанн|отмеченн|данн|предложенн|указанн)\p{L}*/iu;
const polite = /(?<!\p{L})(?:вы|вас|вам[и]?|ваш(?:а|е|и|его|ему|их|ей|у|им|ими)?|можете|хотите|будете|должны ли вы|[а-яё]+(?:йте|ите|ьте|йтесь|итесь|ьтесь|ётесь|етесь))(?!\p{L})/iu;
const pluralLooking = /^(?:(?:papīra|rotaļu|kvadrātveida) )?(?:centi|grami|lauciņiem|ceturtdaļpagriezieniem|lentes|rindas|soļus|zvaigznes|peles|stādvietas|sarkanas|zilas|minūtes|bumbiņas|priekšmetus|gliemežvākus|cepumus|cepumi|viesi|grāmatām|lapas|grāmatas|daļas|vietas|kastes|maisiņus|paciņas|vienības)(?!\p{L})/iu;
const enWords = /(?<!\p{L})(?:the|with|from|find|choose|puzzle|answer|which|number|tiles|coins|square|shown|what|how|count|items|minutes|whole)(?!\p{L})/iu;
const sharedWords = new Set('anna max minka min ml cm mm km kg cents grams plus to'.split(' '));
function leftoverEnglish(text, lang, source) {
  if (enWords.test(text)) return true;
  const original = new Set(source.toLowerCase().match(/[a-z]+/g));
  return (text.match(/(?<!\p{L})[A-Za-z]{2,}(?!\p{L})/gu) ?? []).some(word => {
    const lower = word.toLowerCase();
    if (sharedWords.has(lower) || /^[A-Z][a-z]+$/.test(word) && !source.startsWith(word)) return false;
    return lang === 'ru' || original.has(lower);
  });
}
function inspect(text, lang, where, field, difficulty, answers, source) {
  // «X — это Y» is grammatical Russian, not a stylistic dash.
  const easyPunctuation = difficulty === 'easy' && /[—;]/.test(text.replace(/ — это /g, ' это '));
  if (ai.test(text) || easyPunctuation || (field === 'question' && text.includes('!'))) flag('ai-phrasing', where, text);
  if (ui.test(text)) flag('interface', where, text);
  if (lang === 'ru' && polite.test(text)) flag('ru-vy', where, text);
  if (lang === 'lv') for (const m of text.matchAll(/(?<![\d/,.:])\b(\d+)(?![.,]\d)\s+/g)) {
    if (+m[1] % 10 === 1 && +m[1] % 100 !== 11 && pluralLooking.test(text.slice(m.index + m[0].length))) flag('lv-count', where, text);
  }
  if (lang !== 'en' && leftoverEnglish(text, lang, source)) flag('english', where, text);
  if (/ {2}/.test(text)) flag('double-space', where, text);
  if (['question','hint','description','explanation'].includes(field) && /\p{L}/u.test(text) && !/[.!?…][»”"]?$/.test(text)) flag('punctuation', where, text);
  if (field === 'question' && difficulty === 'easy' && text.trim().split(/\s+/).length > 12) flag('easy-length', where, text);
  if (field === 'hint' && answers.some(a => a && new RegExp('(?<![\\p{L}\\d])' + String(a).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\d])', 'iu').test(text))) flag('hint-answer', where, text);
}
function answerTexts(p, lang) {
  const d = p.payload ?? {};
  const response = p.response;
  if (response?.kind === 'write') return [String(localized(response.answer, lang)).replace('.', lang === 'en' ? '.' : ',')];
  if (response?.kind === 'choose') return [String(localized(response.options[response.correctIndex], lang))];
  if (response?.kind === 'judge' || p.type === 'true_false') {
    const truth = response?.isCorrect ?? p.isTrue;
    return [{ en:['false','true'], lv:['aplami','patiesi'], ru:['неверно','верно'] }[lang][Number(truth)]];
  }
  const opts = p.choices ?? d.choices ?? [d.optionA, d.optionB];
  const value = localized(opts[p.correctIndex], lang) ?? d.correctValue ?? (d.numerator != null ? d.numerator + '/' + d.denominator : undefined);
  if (value != null) return [String(value)];
  if (d.correctOrder || d.solution) return [(d.correctOrder ?? d.solution).join(', ')];
  if (p.type === 'signed_line') return [String(d.mode === 'place' ? d.start : d.start + d.delta)];
  if (p.type === 'place_value') return [String(d.start + (d.mode === 'add' ? d.operand : d.mode === 'subtract' ? -d.operand : 0))];
  if (p.type === 'geometry_measure') {
    if (d.mode === 'compare') return [];
    const result = d.mode === 'area' ? d.width * d.height : d.mode === 'perimeter' ? 2 * (d.width + d.height) : d.height;
    return [String(result)];
  }
  if (p.type === 'pair_sum') return [d.correctIndices.map(i => d.numbers[i]).join(' + ')];
  if (p.type === 'ratio_table') return [String(d.targetA * d.b / d.a)];
  if (p.type === 'equation_board') return [String((d.c - d.b) / d.a)];
  if (p.type === 'coordinate_map') {
    if (d.mode === 'distance') return [String(Math.abs(d.end.x - d.start.x) + Math.abs(d.end.y - d.start.y))];
    const x = d.end.x + (d.mode === 'translate' ? d.start.x : 0);
    const y = d.end.y + (d.mode === 'translate' ? d.start.y : 0);
    return ['(' + x + ', ' + y + ')'];
  }
  if (p.type === 'decimal_grid' || p.type === 'decimal_place_value') return [String(d.hundredths / 100).replace('.', lang === 'en' ? '.' : ',')];
  return [];
}
function visit(value, id, difficulty, field, puzzle) {
  if (value && typeof value === 'object' && typeof value.en !== 'string') {
    for (const [key, child] of Object.entries(value)) visit(child, id, difficulty, Array.isArray(value) ? field : key, puzzle);
  } else if (typeof value?.en === 'string' || (typeof value === 'string' && ['question','hint','explanation','description','label','statement','choices'].includes(field))) {
    for (const lang of ['en','lv','ru']) inspect(localized(value, lang), lang, id + '/' + field + '/' + lang, field, difficulty, puzzle ? answerTexts(puzzle, lang) : [], localized(value, 'en'));
  }
}
for (const p of puzzles) visit(p, p.id, p.difficulty, '', p);
for (const entry of [...curriculum.topics, ...curriculum.lessons]) visit(entry, entry.id, entry.difficulty, '');
for (const lang of ['en','lv','ru']) {
  const groups = new Map();
  for (const lesson of curriculum.lessons) {
    const desc = lesson.description[lang];
    groups.set(desc, (groups.get(desc) ?? 0) + 1);
  }
  for (const [desc, n] of groups) if (n >= 3) flag('shared-description', lang + ' × ' + n, desc);
}
// Prepositions, predicates, invariant units and fractional complements do not agree with the slot.
const invariant = new Set('в и к по на с из до или не после больше вперед вперёд входит готовы днём есть использует ли наверх ниже нужно означает покрывают присоединяются ровно синим содержится составляют спасателям упакованы четное четный чётное чётный является мл см мин л м мм км кг г ч евро целого'.split(' '));
for (const [key, value] of Object.entries(readJson('locales/puzzle-text/ru.json'))) {
  // Дельте is the dative of a character name.
  if (polite.test(value.replaceAll('Дельте', ''))) flag('ru-vy', key + '/template', value);
  for (const m of value.matchAll(/__N\d+__\s+([а-яё]+)/giu)) {
    if (!invariant.has(m[1].toLowerCase()) && !/\/\s*$/.test(value.slice(0, m.index))) flag('ru-plural', key, m[0]);
  }
}
const lines = [...hits].map(([rule, hit]) => '## ' + rule + ' (' + hit.count + ')\n\n' + hit.examples.map(s => '- ' + s).join('\n'));
console.log(lines.join('\n'));
writeReport('text-baseline.md', '# Puzzle text checks\n\n' + lines.join('\n\n'));
const strict = process.argv.find(arg => arg.startsWith('--strict='))?.slice(9).split(',') ?? [];
for (const rule of strict) {
  if (!hits.has(rule)) throw new Error('Unknown rule ' + rule);
  if (hits.get(rule).count) process.exitCode = 1;
}
