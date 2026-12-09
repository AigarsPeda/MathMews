import { curriculum, puzzles, localized, reportDir, writeReport } from './report-data.mjs';

const byId = new Map(puzzles.map(p => [p.id, p]));
const flags = ['Number drop', 'Fewer steps', 'Symbols to objects', 'Easier challenge', 'Hard opening', 'Lesson jump', 'No review', 'Hint/equation'];
const tracks = Map.groupBy(curriculum.lessons, l => l.difficulty + '-' + l.topicId);
const cell = value => String(value ?? '—').replaceAll('|', '\\|').replaceAll('\n', ' ');
const row = values => '| ' + values.map(cell).join(' | ') + ' |';
const table = headings => [row(headings), row(headings.map(() => '---'))];
const rank = rep => rep === 'symbols' ? 2 : rep === 'objects' ? 0 : 1;
function profile(p) {
  const question = localized(p.question, 'en');
  const values = question.match(/[-−]?\d+(?:\.\d+)?/g)?.map(v => Number(v.replace('−', '-')));
  const largest = values ? Math.max(...values) : null;
  // A doubling in question magnitude contributes one point, as does one model transition.
  const score = 2 * p.learning.reasoningSteps + rank(p.learning.representation) + Math.log2(1 + Math.max(0, largest ?? 0));
  return { p, largest, score };
}
const summary = ['# Learning ramp by topic and difficulty', '',
  'Counts are transitions or lessons. Number drops need two explicit quantities. Opening and challenge comparisons use the same score: twice the reasoning steps, plus representation (objects 0, models 1, symbols 2), plus log₂(1 + the largest nonnegative question number). Questions without numbers contribute zero to the number component. A between-lesson jump exceeds two score points. Equal challenge and practice scores pass.', '',
  'Review requires an earlier skill ID or a review-role puzzle naming a lesson prerequisite. Lessons without prerequisites are exempt. Hint/equation is informational and counts lessons with one shared English hint and eight equation-only explanations.', '',
  ...table(['Track', ...flags, 'Ramp total'])];
for (const [track, lessons] of tracks) {
  const counts = flags.map(() => 0);
  const pages = ['# ' + track];
  let previous;
  for (const lesson of lessons) {
    const entries = lesson.levels.flatMap(level => level.puzzleIds.map(id => ({ kind: level.kind, ...profile(byId.get(id)) })));
    if (entries.length !== 8) throw new Error(lesson.id + ' has ' + entries.length + ' puzzles');
    const notes = [];
    function mark(index, detail) { counts[index]++; notes.push(flags[index] + ' (' + detail + ')'); }
    const sorted = entries.map(e => e.score).sort((a, b) => a - b);
    if (entries[0].score > (sorted[3] + sorted[4]) / 2) mark(4, 'row 1');
    if (previous && entries[0].score - previous.score > 2) mark(5, previous.p.id + ' → row 1');
    if (lesson.prerequisiteSkillIds.length && !entries.some(({ p: { learning } }) => lesson.prerequisiteSkillIds.includes(learning.skillId)
      || (learning.role === 'review' && learning.prerequisiteSkillIds.some(id => lesson.prerequisiteSkillIds.includes(id))))) mark(6, 'lesson');
    const en = (entry, key) => localized(entry.p[key], 'en');
    if (new Set(entries.map(e => en(e, 'hint'))).size === 1 && entries.every(e => /^[\d\s.,+×÷=−/%()<>≤≥-]+$/.test(en(e, 'explanation')) && en(e, 'explanation').includes('='))) mark(7, 'lesson');
    pages.push('', '## ' + lesson.id, '');
    for (const lang of ['en','lv','ru']) pages.push('- **' + lang + '** ' + lesson.title[lang] + ' · ' + lesson.description[lang]);
    pages.push('', ...table(['Row','Level kind','Type','Representation','Steps','Largest','Question EN','Hint EN','Explanation EN','Question RU']));
    let practice;
    for (const [i, e] of entries.entries()) {
      const prev = entries[i - 1];
      const transition = 'rows ' + i + '–' + (i + 1);
      if (prev) {
        if (prev.largest > 0 && e.largest !== null && e.largest < prev.largest / 2) mark(0, transition);
        if (e.p.learning.reasoningSteps < prev.p.learning.reasoningSteps) mark(1, transition);
        if (prev.p.learning.representation === 'symbols' && e.p.learning.representation === 'objects') mark(2, transition);
      }
      if (e.kind === 'challenge' && practice && e.score < practice.score) mark(3, 'row ' + (i + 1));
      if (e.kind === 'practice') practice = e;
      pages.push(row([i + 1, e.kind, e.p.type, e.p.learning.representation, e.p.learning.reasoningSteps, e.largest,
        en(e,'question'), en(e,'hint'), en(e,'explanation'), localized(e.p.question, 'ru')]));
    }
    if (notes.length) pages.push('', notes.join(' · '));
    previous = entries.at(-1);
  }
  writeReport(track + '.md', pages.join('\n'));
  summary.push(row([track, ...counts, counts.slice(0, -1).reduce((a,b) => a + b, 0)]));
}
writeReport('summary.md', summary.join('\n'));
console.log(tracks.size + ' tracks, ' + curriculum.lessons.length + ' lessons in ' + reportDir);
