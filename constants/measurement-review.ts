import type { ReviewQuestion } from '@/constants/learning-review';
import type { LearningLesson } from '@/types/curriculum';
import { numericReview, reviewChoiceOrder, reviewHash } from '@/utils/review-question';

/** Daily checks for the hard measurement path. Each lesson asks about its own idea with fresh quantities. */
export function getMeasurementReview(lesson: LearningLesson, day: number): ReviewQuestion | null {
  if (lesson.difficulty !== 'hard' || lesson.topicId !== 'measurement') return null;
  const step = lesson.id === 'hard-measurement-area' ? 1 : lesson.id === 'hard-measurement-rates' ? 2 : Number(lesson.id.split('-').at(-1));
  const key = `${lesson.id}/${day}`, v = reviewHash(`${key}/values`), mode = (day + reviewHash(lesson.id)) % 3;
  // Length is always the longer side, so no two sides repeat by chance.
  const w = 3 + v % 7, l = w + 1 + Math.floor(v / 7) % 8;
  const ask = (prompt: ReviewQuestion['prompt'], answer: number, detail: string | ReviewQuestion['explanation'], wrong: number[]) =>
    numericReview(prompt, answer, detail, key, wrong, 0);
  const area = () => ask({
    en: `The cat’s mat has ${w} rows of ${l} squares. How many squares does it cover?`,
    lv: `Kaķa paklājiņā rindu skaits ir ${w}, katrā rindā rūtiņu skaits ir ${l}. Cik rūtiņu tas aizņem?`,
    ru: `В коврике кота рядов ${w}, в каждом ряду клеток ${l}. Сколько клеток он занимает?`,
  }, w * l, `${w} × ${l} = ${w * l}.`, [2 * (w + l), w + l]);
  const metres = () => ask({
    en: `A garden bed is ${l} m long and ${w} m wide. What is its area in m²?`,
    lv: `Dobes garums ir ${l} m, platums ${w} m. Kāds ir tās laukums m²?`,
    ru: `Длина грядки ${l} м, ширина ${w} м. Чему равна её площадь в м²?`,
  }, l * w, `${l} × ${w} = ${l * w}.`, [2 * (w + l), w + l]);
  const fence = () => ask({
    en: `A cat pen is ${l} m long and ${w} m wide. How many metres of fence go all around it?`,
    lv: `Kaķa aploka garums ir ${l} m, platums ${w} m. Cik metru žoga iet tam apkārt?`,
    ru: `Длина загона кота ${l} м, ширина ${w} м. Сколько метров забора идёт вокруг?`,
  }, 2 * (l + w), `2 × (${l} + ${w}) = ${2 * (l + w)}.`, [l * w, l + w]);
  const sideFromArea = () => ask({
    en: `A rug covers ${l * w} m² and is ${w} m wide. How many metres long is it?`,
    lv: `Paklājs aizņem ${l * w} m², un tā platums ir ${w} m. Cik metru garš tas ir?`,
    ru: `Ковёр занимает ${l * w} м², его ширина ${w} м. Какова его длина в метрах?`,
  }, l, `${l * w} ÷ ${w} = ${l}.`, [l * w - w, l + 1]);
  const sideFromFence = () => ask({
    en: `A pen uses ${2 * (l + w)} m of fence and is ${w} m wide. How many metres long is it?`,
    lv: `Aplokam izlieto ${2 * (l + w)} m žoga, un tā platums ir ${w} m. Cik metru garš tas ir?`,
    ru: `На загон ушло ${2 * (l + w)} м забора, его ширина ${w} м. Какова его длина в метрах?`,
  }, l, `${2 * (l + w)} ÷ 2 − ${w} = ${l}.`, [2 * (l + w) - w, l + w]);
  if (step === 1) return area();
  if (step === 2) return mode === 0 ? area() : metres();
  if (step === 3) return mode === 0 ? metres() : fence();
  if (step === 4) {
    // Two pens with the same floor: a long thin one and a squarer one, in either order.
    const side = 2 + v % 4, thin = [1, 4 * side * side], square = [2 * side, 2 * side], swap = v % 2 === 0, turned = v % 5 === 0;
    const a = swap ? square : thin, b = turned ? [a[1], a[0]] : swap ? thin : square;
    const pa = 2 * (a[0] + a[1]), pb = 2 * (b[0] + b[1]);
    const answer = pa > pb ? 'A' : pa < pb ? 'B' : 'A = B', choices = reviewChoiceOrder(['A', 'B', 'A = B'], key);
    return { prompt: {
      en: `Pen A is ${a[0]} by ${a[1]} m and pen B is ${b[0]} by ${b[1]} m. Which needs more fence? Choose A = B if equal.`,
      lv: `Aploks A ir ${a[0]} reiz ${a[1]} m, aploks B ir ${b[0]} reiz ${b[1]} m. Kuram vajag garāku žogu? Ja vienādi, izvēlies A = B.`,
      ru: `Загон A: ${a[0]} на ${a[1]} м, загон B: ${b[0]} на ${b[1]} м. Какому нужен забор длиннее? Если поровну, выбери A = B.`,
    }, choices, correctIndex: choices.indexOf(answer), explanation: { en: `A: ${pa} m; B: ${pb} m.`, lv: `A: ${pa} m; B: ${pb} m.`, ru: `A: ${pa} м; B: ${pb} м.` } };
  }
  if (step === 5) return mode === 0 ? sideFromFence() : sideFromArea();
  if (step === 6) {
    const c = 2 + v % 3, d = 2 + Math.floor(v / 3) % 3;
    if (mode === 0) return ask({
      en: `A room is ${l} m by ${w} m with a cupboard ${c} m by ${d} m in one corner. How many m² of floor are free?`,
      lv: `Istaba ir ${l} m reiz ${w} m, vienā stūrī ir skapis ${c} m reiz ${d} m. Cik m² grīdas ir brīvi?`,
      ru: `Комната ${l} м на ${w} м, в одном углу шкаф ${c} м на ${d} м. Сколько м² пола свободно?`,
    }, l * w - c * d, `${l} × ${w} − ${c} × ${d} = ${l * w - c * d}.`, [l * w + c * d, l * w]);
    return ask({
      en: `An L-shaped floor splits into parts ${l} m by ${w} m and ${c} m by ${d} m. What is its area in m²?`,
      lv: `L veida grīdu var sadalīt daļās ${l} m reiz ${w} m un ${c} m reiz ${d} m. Kāds ir tās laukums m²?`,
      ru: `Пол в форме L делится на части ${l} м на ${w} м и ${c} м на ${d} м. Чему равна его площадь в м²?`,
    }, l * w + c * d, `${l} × ${w} + ${c} × ${d} = ${l * w + c * d}.`, [l * w, (l + c) * (w + d)]);
  }
  if (step === 7) {
    const units = [
      { from: 'm', to: 'cm', factor: 100 }, { from: 'cm', to: 'mm', factor: 10 },
      { from: 'kg', to: 'g', factor: 1000 }, { from: 'l', to: 'ml', factor: 1000 },
    ][Math.floor(v / 11) % 4];
    const ru: Record<string, string> = { m: 'м', cm: 'см', mm: 'мм', kg: 'кг', g: 'г', l: 'л', ml: 'мл' };
    const n = 2 + v % 18, answer = n * units.factor;
    return ask({
      en: `Anna measures ${n} ${units.from}. How many ${units.to} is that?`,
      lv: `Anna nomēra ${n} ${units.from}. Cik ${units.to} tas ir?`,
      ru: `Анна отмерила ${n} ${ru[units.from]}. Сколько это в ${ru[units.to]}?`,
    }, answer, { en: `${n} × ${units.factor} = ${answer} ${units.to}.`, lv: `${n} × ${units.factor} = ${answer} ${units.to}.`, ru: `${n} × ${units.factor} = ${answer} ${ru[units.to]}.` }, [answer / 10, answer * 10]);
  }
  if (step === 8) {
    const bags = 2 + v % 4, each = 12 + Math.floor(v / 4) % 25, wanted = bags + 1 + Math.floor(v / 100) % 5;
    return ask({
      en: `${bags} equal bags hold ${bags * each} g of clay. How many grams do ${wanted} such bags hold?`,
      lv: `${bags} vienādos maisiņos ir ${bags * each} g māla. Cik gramu ir ${wanted} tādos maisiņos?`,
      ru: `Одинаковых пакетов ${bags}, в них ${bags * each} г глины. Сколько граммов в ${wanted} таких пакетах?`,
    }, wanted * each, `${bags * each} ÷ ${bags} × ${wanted} = ${wanted * each}.`, [bags * each + wanted - bags, each]);
  }
  if (step === 9) {
    const x = -(1 + v % 6), y = -4 + Math.floor(v / 6) % 9, x2 = 1 + Math.floor(v / 54) % 6, y2 = y + 2 + Math.floor(v / 324) % 5;
    const sign = (n: number) => String(n).replace('-', '−');
    const across = x2 - x, up = y2 - y, tail = mode === 0 ? 0 : up;
    return ask(mode === 0 ? {
      en: `The cat walks along the grid from (${sign(x)}, ${sign(y)}) to (${x2}, ${sign(y)}). How many grid steps is that?`,
      lv: `Kaķis iet pa režģi no (${sign(x)}, ${sign(y)}) līdz (${x2}, ${sign(y)}). Cik rūtiņu soļu tas ir?`,
      ru: `Кот идёт по сетке от (${sign(x)}, ${sign(y)}) до (${x2}, ${sign(y)}). Сколько это шагов сетки?`,
    } : {
      en: `The cat walks the grid from (${sign(x)}, ${sign(y)}) to (${x2}, ${sign(y)}), then up to (${x2}, ${sign(y2)}). How many grid steps?`,
      lv: `Kaķis iet pa režģi no (${sign(x)}, ${sign(y)}) līdz (${x2}, ${sign(y)}), tad augšup līdz (${x2}, ${sign(y2)}). Cik rūtiņu soļu?`,
      ru: `Кот идёт по сетке от (${sign(x)}, ${sign(y)}) до (${x2}, ${sign(y)}), затем вверх до (${x2}, ${sign(y2)}). Сколько шагов сетки?`,
    }, across + tail, mode === 0 ? `${-x} + ${x2} = ${across}.` : `${across} + ${up} = ${across + up}.`, [x2 + x, across + up + 1]);
  }
  // The last lesson mixes the garden plan: floor, fence and a gate.
  if (mode === 0) return metres();
  if (mode === 1) return fence();
  const gate = 1 + v % 3;
  return ask({
    en: `A garden is ${l} m by ${w} m. Its fence leaves a ${gate} m gap for a gate. How many metres of fence are needed?`,
    lv: `Dārzs ir ${l} m reiz ${w} m. Žogā atstāj ${gate} m atveri vārtiņiem. Cik metru žoga vajag?`,
    ru: `Сад ${l} м на ${w} м. В заборе оставляют проём ${gate} м для калитки. Сколько метров забора нужно?`,
  }, 2 * (l + w) - gate, `2 × (${l} + ${w}) − ${gate} = ${2 * (l + w) - gate}.`, [2 * (l + w), l * w]);
}
