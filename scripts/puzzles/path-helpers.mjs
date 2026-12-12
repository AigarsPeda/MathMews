import assert from 'node:assert/strict';

export const LANGS = ['en', 'lv', 'ru'];
export const digits = value => String(value).match(/\d+/g)?.sort().join(' ') ?? '';

export function sameNumbers(texts, where) {
  assert.equal(digits(texts.lv), digits(texts.en), `${where}: Latvian numbers differ: ${texts.en} / ${texts.lv}`);
  assert.equal(digits(texts.ru), digits(texts.en), `${where}: Russian numbers differ: ${texts.en} / ${texts.ru}`);
}

export function arrange(list, target) {
  const [answer, ...choices] = list;
  choices.splice(target, 0, answer);
  return choices;
}

export function checkEasyLength(question, id, problems) {
  for (const lang of LANGS) {
    const count = question[lang].trim().split(/\s+/).length;
    if (count > 12) problems.push(`${id}/${lang}: ${count} words in "${question[lang]}"`);
  }
}

export function checkHint(hint, answer, id, problems) {
  for (const lang of LANGS) {
    const found = hint[lang].match(/\d+(?:[.,]\d+)?/g)?.map(n => Number(n.replace(',', '.'))) ?? [];
    const target = answer[lang].match(/\d+(?:[.,]\d+)?/g) ?? [];
    if (target.length === 1 && found.includes(Number(target[0].replace(',', '.')))) problems.push(`${id}/${lang}: hint shows the answer ${answer[lang]}`);
  }
}
