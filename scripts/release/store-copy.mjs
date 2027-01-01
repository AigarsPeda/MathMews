import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import process from 'node:process';
import { readPuzzles } from '../puzzles/catalog.mjs';

const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const records = read('release/ios/metadata.json');
const appName = read('app.json').expo.name;
const { lessons } = read('data/puzzle-curriculum.json');
const extras = read('data/puzzle-path-extras.json');
const site = 'https://aigarspeda.github.io/MathMews/';
const products = ['100','500','1200'];
const productIds = fs.readFileSync('constants/iap-products.ts','utf8');
const length = text => Array.from(text).length;
const paths = lessons.map(l => [...l.levels.flatMap(s=>s.puzzleIds), ...extras[l.id]]);
assert.equal(lessons.length,359);
assert.ok(paths.every(ids=>ids.length===10));
const expected = new Set(paths.flat());
assert.equal(expected.size,3590);
for (const lang of ['en','lv','ru']) {
  const puzzles = ['easy','medium','hard'].flatMap(tier => readPuzzles(lang,tier));
  assert.deepEqual(new Set(puzzles.map(p=>p.id)),expected,lang);
}
assert.deepEqual(Object.keys(records).sort(), ['en-GB', 'en-US', 'lv', 'ru']);
const listing = ['# ' + appName + ' · App Store',
  'Latvijas veikala pamatvaloda ir angļu (Lielbritānija). Sadaļa en-GB paredzēta Latvijai, en-US ir lietotnes pašreizējā pamatvaloda. Krievu valodas teksts ir atsevišķa lokalizācija. Latviskā versija paredzēta mājaslapai un citiem vietējiem kanāliem.',
  'Pirmajai versijai lauks “What’s New” nav vajadzīgs. Attēlu virsraksti ir ieteikumi ekrānuzņēmumiem. Veikala aprakstā kopē tikai sadaļas “Description” tekstu.'];
for (const [locale, local] of Object.entries(records)) {
  const us = locale==='en-US';
  const data = us ? {...records['en-GB'],...local} : local;
  const {name,subtitle,keywords,captions,packName,packDescription}=data;
  assert.equal(name,appName,locale+' store name must match the installed app');
  const description=[data.intro,...data.features.map(pair=>pair.join('\n')),data.account,data.billing].join('\n\n');
  const adapt=text=>us?text.replaceAll('Maths','Math').replaceAll('maths','math').replaceAll('Practise','Practice').replaceAll('practise','practice').replaceAll('favourite','favorite'):text;
  const fields={Name:name,Subtitle:subtitle,Keywords:keywords,'Promotional Text':adapt(data.promotionalText),Description:adapt(description)};
  for(const [field,limit] of Object.entries({Name:30,Subtitle:30,Keywords:100,'Promotional Text':170,Description:4000})){
    const value=fields[field];
    const size=field==='Keywords'?Buffer.byteLength(value):length(value);
    assert.ok(size>0 && size<=limit && value.trim()===value,locale+' '+field+' '+size+'/'+limit);
    assert.doesNotMatch(value,/TODO|REPLACE|<[^>]+>|https?:|€|\b(?:free|kids|children)\b/i);
  }
  const terms=keywords.toLowerCase().split(',');
  const used=(name+' '+subtitle+' Games Education Puzzle Family').toLowerCase().split(/[^\p{L}]+/u);
  assert.equal(terms.length,new Set(terms).size);
  for(const term of terms)assert.ok(term===term.trim() && length(term)>2 && !used.includes(term),locale+' keyword '+term);
  const dir=locale.startsWith('en')?'':locale+'/';
  const urls={'Marketing URL':site+(locale==='en-GB'?'lv/':dir),'Support URL':site+dir+'support.html','Privacy Policy URL':site+dir+'privacy.html'};
  const heading={'en-GB':'Latvija · English (UK)','en-US':'English (US)',ru:'Русский',lv:'Latviski · mājaslapai un reklāmai'}[locale];
  listing.push('## '+heading+' ('+locale+')');
  for(const [field,content] of Object.entries({...fields,...urls})) {
    listing.push('### '+field+(field==='Keywords'?' ('+Buffer.byteLength(content)+'/100 B)':''));
    listing.push('~~~text\n'+content+'\n~~~');
  }
  listing.push('### Monētu pakas');
  assert.ok(length(packDescription)>=2 && length(packDescription)<=45);
  assert.ok(packName.includes('{count}'));
  assert.equal(captions.length,5);
  const rows=products.map(count=>{
    const id='mathmews_coins_'+count;
    assert.ok(productIds.includes(id+':'));
    const title=packName.replace('{count}',count);
    assert.ok(length(title)>=2 && length(title)<=30);
    return '| '+id+' | '+title+' | '+packDescription+' |';
  });
  listing.push(['| Product ID | Display Name | Description |','| --- | --- | --- |',...rows].join('\n'));
  listing.push('### Ekrānuzņēmumu virsraksti',captions.map((title,i)=>(i+1)+'. '+adapt(title)).join('\n'));
  console.log(locale, 'name',length(name),'subtitle',length(subtitle),'keywords (bytes)',Buffer.byteLength(keywords),'description',length(fields.Description));
}
const compiled=listing.join('\n\n')+'\n';
const file='release/ios/App-Store.md';
if(process.argv.includes('--check')) assert.ok(fs.readFileSync(file,'utf8')===compiled,'Regenerate App-Store.md with npm run release:ios:prepare');
else fs.writeFileSync(file,compiled);
