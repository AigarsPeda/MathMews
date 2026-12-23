import assert from 'node:assert/strict';

const same = list => list.every(n => Math.abs(n - list[0]) < 1e-9);
const jumps = row => row.slice(1).map((n, i) => n - row[i]);
const oneRule = row => same(jumps(row)) || same(row.slice(1).map((n, i) => n / row[i])) || same(jumps(jumps(row)));
/** The single choice that satisfies `fits`; anything else leaves the review without an answer. */
const only = (choices, fits) => { const found = choices.filter(fits); assert.equal(found.length, 1, `exactly one of ${choices} fits`); return found[0]; };
function solvePatternReview(p, choices) {
  let m;
  const list = text => text.split(', ').map(Number);
  if ((m = p.match(/^((?:Red|Blue|Green|Yellow)(?:, (?:red|blue|green|yellow))+)\. What comes next\?$/))) {
    const row = m[1].toLowerCase().split(', '), size = [2, 3].find(n => row.every((c, i) => i < n || c === row[i - n]));
    const next = row[row.length - size];
    return next[0].toUpperCase() + next.slice(1);
  }
  if ((m = p.match(/^What comes next\? ([\d, ]+), \?\.$/))) return only(choices, c => oneRule([...list(m[1]), +c]));
  if ((m = p.match(/^Which number is missing\? ([\d?, ]+)\.$/))) return only(choices, c => oneRule(list(m[1].replace('?', c))));
  if ((m = p.match(/^The ([+−])(\d+) machine gets (\d+)\. What comes out\?$/))) return +m[3] + (m[1] === '+' ? 1 : -1) * +m[2];
  if ((m = p.match(/^Which rule fits\? ([\d, ]+)\.$/))) return only(choices, c => jumps(list(m[1])).every(d => d === Number(c.replace('−', '-'))));
  // One changed number: without it, the other four sit on one rule at their own places. Equal steps are tried first,
  // then steps that change evenly.
  if ((m = p.match(/^(?:Find the wrong number|One number is wrong): ([\d, ]+)\. Which one\?$/))) {
    const row = list(m[1]);
    const slopes = points => points.slice(1).map(([i, n], k) => (n - points[k][1]) / (i - points[k][0]));
    const curve = points => { const first = slopes(points); return first.slice(1).map((d, k) => (d - first[k]) / (points[k + 2][0] - points[k][0])); };
    const rest = c => row.map((n, i) => [i, n]).filter(([i]) => i !== row.indexOf(+c));
    const straight = choices.some(c => row.includes(+c) && same(slopes(rest(c))));
    return only(choices, c => row.includes(+c) && same((straight ? slopes : curve)(rest(c))));
  }
  if ((m = p.match(/^A machine multiplies (\d+) by (\d+) and adds (\d+)\. What comes out\?$/))) return +m[1] * +m[2] + +m[3];
  if ((m = p.match(/^A machine: (\d+) → (\d+), (\d+) → (\d+), (\d+) → (\d+)\. What does (\d+) become\?$/))) {
    const [a, b, c, d, e, f, x] = m.slice(1).map(Number), slope = (d - b) / (c - a);
    assert.equal(b + slope * (e - a), f, p);
    return b + slope * (x - a);
  }
  if ((m = p.match(/^Add all whole numbers from 1 to (\d+)\. What is the total\?$/))) return Array.from({ length: +m[1] }, (_, i) => i + 1).reduce((a, b) => a + b, 0);
  if ((m = p.match(/^What is the (\d+)(?:st|nd|rd|th) square number\?$/))) return Number(m[1]) ** 2;
  if ((m = p.match(/^A pattern starts ([\d, ]+)\. What is number (\d+)\?$/))) {
    const row = list(m[1]);
    assert.ok(same(jumps(row)), p);
    return row[0] + (+m[2] - 1) * (row[1] - row[0]);
  }
  return undefined;
}

/** Easy numbers and medium division path reviews (wave 11). */
function solveNumberDivisionReview(p, choices) {
  let m;
  if ((m = p.match(/^Which is the (smallest|biggest): (\d+), (\d+) or (\d+)\?$/))) return (m[1] === 'smallest' ? Math.min : Math.max)(+m[2], +m[3], +m[4]);
  if ((m = p.match(/^Anna has (\d+) stars and Max has (\d+)\. How many more does Anna have\?$/))) return +m[1] - +m[2];
  if ((m = p.match(/^Anna has (\d+) stars and Max has (\d+)\. (\d+) friends share them all\. How many each\?$/))) return (+m[1] + +m[2]) / +m[3];
  if ((m = p.match(/^Which number is one (more|less) than (\d+)\?$/))) return +m[2] + (m[1] === 'more' ? 1 : -1);
  if ((m = p.match(/^10 and (\d+) make which number\?$/))) return 10 + +m[1];
  if ((m = p.match(/^(\d+) is 10 and how many more\?$/))) return +m[1] - 10;
  if ((m = p.match(/^Start at (\d+)\. Hop (\d+) steps? (forward|back)\. Where do you land\?$/))) return +m[1] + (m[3] === 'back' ? -1 : 1) * +m[2];
  if ((m = p.match(/^Share (\d+) cat treats equally among (\d+) cats\. How many (does each cat get|are left over)\?$/))) return m[3] === 'are left over' ? +m[1] % +m[2] : +m[1] / +m[2];
  if ((m = p.match(/^Put (\d+) toy mice into baskets, (\d+) in each\. How many baskets\?$/))) return +m[1] / +m[2];
  if ((m = p.match(/^(\d+) × (\d+) = (\d+)\. What is \3 ÷ \1\?$/))) return +m[2];
  if ((m = p.match(/^What is (\d+) ÷ (\d+)\?$/))) return +m[1] / +m[2];
  if ((m = p.match(/^(\d+) children ride in cars with (\d+) seats\. How many cars are needed\?$/))) return Math.ceil(+m[1] / +m[2]);
  if ((m = p.match(/^(\d+) ÷ \? = (\d+)\. Which number is hidden\?$/))) return +m[1] / +m[2];
  return undefined;
}

// Solve the displayed questions, independently of the generator's answer/explanation.
export function solveAlignedReview(q) {
  const p = q.prompt.en, ns = p.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  let m;
  if ((m = p.match(/^What is (\d+) × (\d+)\?$/))) return +m[1] * +m[2];
  if ((m = p.match(/^Find the missing factor\. (\d+) × \? = (\d+)$/))) return only(q.choices, c => +m[1] * +c === +m[2]);
  // Pattern reviews (wave 11): rows, machines and square numbers.
  const patterns = solvePatternReview(p, q.choices);
  if (patterns !== undefined) return patterns;
  const counted = solveNumberDivisionReview(p, q.choices);
  if (counted !== undefined) return counted;
  // Hard measurement reviews (wave 7).
  if (/^The cat’s mat has|^A garden bed is/.test(p)) return ns[0]*ns[1];
  if (p.startsWith('A cat pen is')) return 2*(ns[0]+ns[1]);
  if (p.startsWith('A rug covers')) return ns[0]/ns[1];
  if (p.startsWith('A pen uses')) return ns[0]/2-ns[1];
  if (p.startsWith('Pen A is')) { const a=2*(ns[0]+ns[1]), b=2*(ns[2]+ns[3]); return a>b?'A':a<b?'B':'A = B'; }
  if (p.startsWith('A room is')) return ns[0]*ns[1]-ns[2]*ns[3];
  if (p.startsWith('An L-shaped floor')) return ns[0]*ns[1]+ns[2]*ns[3];
  if (p.startsWith('Anna measures')) { const to = p.match(/How many (\w+) is that/)[1]; return ns[0]*{cm:100,mm:10,g:1000,ml:1000}[to]; }
  if (p.startsWith('The cat walks')) {
    const points = [...p.replaceAll('−','-').matchAll(/\((-?\d+), (-?\d+)\)/g)].map(m => [+m[1], +m[2]]);
    return points.slice(1).reduce((sum,[x,y],i) => sum+Math.abs(x-points[i][0])+Math.abs(y-points[i][1]), 0);
  }
  if (/^A garden is .*gap for a gate/.test(p)) return 2*(ns[0]+ns[1])-ns[2];
  // Fraction reviews (wave 3).
  const parts = s => s.split('/').map(Number), value = ([n,d]) => n/d;
  const listed = () => p.match(/\d+\/\d+/g);
  if (p === 'How many of the equal parts are colored?') return q.diagram.colored;
  if (p.startsWith('A bar has') && p.includes('equal squares')) return ns[0]*ns[1]/ns[2];
  if (p === 'Which fraction of this whole is colored?') return `${q.diagram.colored}/${q.diagram.parts}`;
  if (p === 'Which fraction shows the same colored amount?') return q.choices.find(c => parts(c)[0]*q.diagram.parts === parts(c)[1]*q.diagram.colored);
  if (p.startsWith('The strip shows') && p.includes('bigger than that')) { const bigger = q.choices.filter(c => value(parts(c)) > q.diagram.colored / q.diagram.parts); assert.equal(bigger.length, 1, p); return bigger[0]; }
  if (p.startsWith('Which is the biggest:')) return listed().sort((a,b) => value(parts(b)) - value(parts(a)))[0];
  if (p.startsWith('Which of these is more than one half')) { const over = listed().filter(f => value(parts(f)) > 0.5); assert.equal(over.length, 1, p); return over[0]; }
  if ((m = p.match(/^What is (\d+)\/(\d+) of (\d+)/))) return +m[1]*+m[3]/+m[2];
  if ((m = p.match(/^Which fraction equals (\d+)\/(\d+)/))) { const equals = q.choices.filter(c => parts(c)[0]*+m[2] === parts(c)[1]*+m[1]); assert.equal(equals.length, 1, p); return equals[0]; }
  if ((m = p.match(/^Work out (\d+) × (\d+)\/(\d+)/))) return `${+m[1]*+m[2]}/${m[3]}`;
  if ((m = p.match(/^Work out (\d+)\/(\d+) \+ (\d+)\/(\d+)/))) {
    const [a,b,c,d] = m.slice(1).map(Number); let common = Math.max(b,d); while (common % b || common % d) common++;
    return `${a*common/b + c*common/d}/${common}`;
  }
  if ((m = p.match(/^Which mixed number equals (\d+)\/(\d+)/))) return `${Math.floor(+m[1] / +m[2])} ${+m[1] % +m[2]}/${m[2]}`;
  if ((m = p.match(/^Which decimal equals (\d+)\/(\d+)/))) return Math.round(+m[1]/+m[2]*100)/100;
  if (p.startsWith('A team plays')) return ns[0] - ns[0]*ns[1]/ns[2] - ns[0]*ns[3]/ns[4];
  if ((m = p.match(/area (\d+) square units and width (\d+)/))) return +m[1] / +m[2];
  if ((m = p.match(/perimeter (\d+) units and width (\d+)/))) return +m[1] / 2 - +m[2];
  if (p.startsWith('Equal-sized strips')) {
    const [,a,b]=ns;return a>b?'A':a<b?'B':'A = B';
  }
  if (p.startsWith('Rectangle A is')) {
    const [a,b,c,d] = ns, first = a+b, second = c+d;
    return first > second ? 'A' : first < second ? 'B' : 'A = B';
  }
  if (p.startsWith('A rectangle has') && p.includes('rows')) return ns[0]*ns[1];
  if (p.startsWith('A rectangle is')) return 2*(ns[0]+ns[1]);
  if (p.startsWith('Build ')) return ns[0]-10*ns[1];
  if (p.includes('Exchange one ten for ones')) return ns[1]+10;
  if (p.includes('Exchange ten ones for a ten')) return ns[0]+1;
  if (p.startsWith('Exchange tens')) return p.includes('−') ? ns[0]-ns[1] : ns[0]+ns[1];
  if (p.includes('Exchange one tenth for hundredths')) return ns[1]+10;
  if (p.includes('Exchange ten hundredths for a tenth')) return ns[0]+1;
  if (p.includes('which digit is in the tenths')) return Math.floor(Math.round(ns[0]*100)/10)%10;
  if (p.startsWith('How many hundredths make')) return Math.round(ns[0]*100);
  if (p.startsWith('A whole grid')) return Math.round(ns[0]*ns[1]);
  if ((m = p.match(/has (\d+) equal intervals.*reach (\d+)\/(\d+)/))) return +m[1]*+m[2]/+m[3];
  if (p.startsWith('Use the same rule')) {
    const seq=p.match(/in (.*)\?$/)[1].split(', ').map(n=>n==='?'?null:+n),i=seq.indexOf(null);
    const known=seq.slice(0,2), step=known[1]-known[0], factor=known[1]/known[0];
    const additive=seq.every((n,j)=>n===null||n===known[0]+step*j);
    const geometric=seq.every((n,j)=>n===null||Math.abs(n-known[0]*factor**j)<1e-9);
    assert.ok(additive||geometric,`Displayed sequence follows one consistent rule: ${p}`);
    return additive ? known[0]+step*i : Math.round(known[0]*factor**i);
  }
  if (p.includes('equal bags hold')) return ns[1]/ns[0]*ns[2];
  if (p.startsWith('Add ') && p.includes('round the total')) return Math.round((ns[0]+ns[1])/10)*10;
  if (p.includes('arranged in rows')) return ns[0]/ns[1];
  if (p.startsWith('What is') && p.includes('%')) return ns[0]*ns[1]/100;
  if (p.includes('before a') && p.includes('discount')) return ns[0]*(100-ns[1])/100;
  if (p.startsWith('Which even number')) return Array.from({length:ns[1]-ns[0]-1},(_,i)=>ns[0]+i+1).find(n=>n%2===0);
  if (p.startsWith('The code is')) return Array.from({length:ns[1]-ns[0]-1},(_,i)=>ns[0]+i+1).find(n=>n%ns[2]===0);
  if (p.startsWith('Someone claims')) {
    const matches=q.choices.map(Number).filter(n=>n%ns[0]===0&&n%2===1);
    assert.equal(matches.length,1,'Exactly one counterexample');return matches[0];
  }
  if (p.startsWith('A box holds')) return ns[0];
  if (p.startsWith('Which number comes just before')) return ns[0]-1;
  if (p.startsWith('Which number lies between')) return (ns[0]+ns[1])/2;
  if (p.startsWith('Which number comes just after')) return ns[0]+1;
  if (p.startsWith('Share ') && p.includes('whole cookies')) return p.includes('remain') ? ns[0]%ns[1] : Math.floor(ns[0]/ns[1]);
  if (p.includes('rows with') && p.includes('seeds')) return ns[0]*ns[1];
  if (/groups? holds?/.test(p)) return ns[1]/ns[0]*ns[2];
  if (p.startsWith('Start at') && p.includes('step')) return ns[0]+(p.includes('left')?-ns[1]:ns[1]);
  if ((m=p.match(/(?:Find x: |^)(\d*)[x□](?: ([+−]) (\d+))? = (-?\d+)/))) return (+m[4]-(m[2]==='−'?-1:1)*+(m[3]??0))/+(m[1]||1);
  if (p.includes('grid units separate')) return Math.abs(ns[2]-ns[0])+Math.abs(ns[3]-ns[1]);
  if (p.startsWith('Which ordered pair')) return `(${ns[0]}, ${ns[1]})`;
  if (p.startsWith('Start at (')) return `(${ns[0]+ns[2]}, ${ns[1]+ns[3]})`;
  // Operations reviews (wave 4).
  if ((m = p.match(/^A machine (adds|takes away|multiplies by) (\d+)(?:, then adds (\d+))?\. (\d+) goes in/))) {
    const [,verb,n,extra,input] = m, first = verb === 'adds' ? +input + +n : verb === 'takes away' ? +input - +n : +input * +n;
    return first + +(extra ?? 0);
  }
  if ((m = p.match(/^A machine (added|multiplied by) (\d+) and (\d+) came out/))) return m[1] === 'added' ? +m[3] - +m[2] : +m[3] / +m[2];
  if ((m = p.match(/^Start at (\d+)\. Add (\d+), then multiply by (\d+)/))) return (+m[1] + +m[2]) * +m[3];
  if ((m = p.match(/^Start at (\d+)\. Multiply by (\d+), then subtract (\d+)/))) return +m[1] * +m[2] - +m[3];
  if (p.startsWith('How much bigger is')) return ns[0]*ns[1]-ns[2]-ns[3];
  if ((m = p.match(/^Which number is missing: (\d+) × □ \+ (\d+) = (\d+)/))) return (+m[3] - +m[2]) / +m[1];
  if (p.startsWith('Anna has') && p.includes('stickers')) return ns[0]-ns[1]*ns[2];
  if (p.startsWith('A school orders')) return ns[0]*ns[1]-ns[2];
  if (p.startsWith('A number is multiplied by')) return (ns[2]-ns[1])/ns[0];
  if (p.startsWith('Max wrote')) return ns[0]+ns[1]*ns[2];
  if (p.startsWith('What is the value of')) {
    // Restricted arithmetic grammar, evaluated independently with ordinary precedence.
    const expr=p.slice('What is the value of '.length,-1).replaceAll('×','*').replaceAll('÷','/').replaceAll('−','-').replaceAll('²','**2');
    assert.match(expr,/^[\d\s+*/().-]+$/);
    return Function(`return (${expr})`)();
  }
  return undefined;
}

export function checkReviewAlignment({load}) {
  const {LEARNING_CATALOG}=load('@/constants/curriculum');
  const {getLearningReview}=load('@/constants/learning-review');
  const {getModelReview}=load('@/constants/model-review');
  const {getTopicReview}=load('@/constants/topic-review');
  const {getBridgeReview}=load('@/constants/bridge-review');
  const {getMeasurementReview}=load('@/constants/measurement-review');
  const {numericReview}=load('@/utils/review-question');
  const clone=x=>JSON.parse(JSON.stringify(x));
  let solved=0;
  for(const l of LEARNING_CATALOG.lessons){
    const stage=LEARNING_CATALOG.lessons.filter(x=>x.difficulty===l.difficulty&&x.topicId===l.topicId).indexOf(l);
    const seen=new Set(),positions=new Set();
    for(let day=20760;day<20850;day++){
      const before=clone(l),q=getLearningReview(l,day);
      assert.deepEqual(clone(getLearningReview(l,day)),clone(q),'Reopening keeps the exact question and choices');
      assert.deepEqual(clone(l),before,'Generation does not change the saved catalog');
      assert.equal(q.choices.length,3,l.id);assert.equal(new Set(q.choices).size,3,l.id);
      assert.ok(Number.isInteger(q.correctIndex)&&q.correctIndex>=0&&q.correctIndex<3);
      for(const lang of ['en','lv','ru']){
        assert.ok(q.prompt[lang]?.trim()&&q.explanation[lang]?.trim(),`${l.id}/${lang}`);
        assert.doesNotMatch(q.prompt[lang]+q.explanation[lang],/undefined|NaN|Infinity/);
        // All languages describe the same mathematical givens, including decimal commas.
        const numbers=s=>(s.replace(/(\d),(\d)/g,'$1.$2').match(/-?\d+(?:\.\d+)?/g)??[]).map(Number).sort((a,b)=>a-b);
        assert.deepEqual(numbers(q.prompt[lang]),numbers(q.prompt.en),`${l.id}/${lang}: prompt quantities`);
      }
      const aligned=getMeasurementReview(l,day)??getBridgeReview(l,day)??getModelReview(l,day)??getTopicReview(l,day,stage);
      if(aligned){
        const expected=solveAlignedReview(q);
        assert.notEqual(expected,undefined,`${l.id}: independent solver covers ${q.prompt.en}`);
        assert.equal(q.choices[q.correctIndex],String(expected),`${l.id}: ${q.prompt.en}`);
        assert.equal(q.choices.filter(c=>c===String(expected)).length,1);
        solved++;
      }
      seen.add(q.models ? JSON.stringify(q.models.en) : q.prompt.en);positions.add(q.correctIndex);
    }
    assert.equal(positions.size,3,`${l.id}: answer position varies`);
    if(l.topicId!=='fractions'||['medium-fractions-explore-7','medium-fractions-explore-8','medium-fractions-explore-9'].includes(l.id))
      assert.ok(seen.size>=(l.format === 'path' ? 3 : l.id==='easy-multiplication-rows'?5:8),`${l.id}: fresh givens, not just shuffled choices (${seen.size})`);
  }
  for(const id of ['hard-measurement-area','hard-measurement-explore-3','hard-measurement-explore-6','medium-fractions-explore-9','hard-measurement-explore-9']){
    const l=LEARNING_CATALOG.lessons.find(l=>l.id===id),prompts=Array.from({length:90},(_,i)=>getLearningReview(l,20760+i).prompt.en).join('\n');
    const required=id.endsWith('area')?['rows of']:id.endsWith('explore-3')?['area','fence']:id.endsWith('explore-6')?['cupboard','L-shaped']:id.startsWith('medium-fractions')?['Exchange one tenth','Exchange ten hundredths','How many hundredths']:['grid steps','then up to'];
    required.forEach(word=>assert.ok(prompts.includes(word),`${id}: review ${word}`));
  }
  // Bounds, deduplication and rank variation at zero and near an upper bound.
  for(const answer of [0,1,5,9,10])for(let i=0;i<50;i++){
    const q=numericReview({en:'',lv:'',ru:''},answer,'',`bounds/${i}`,[answer,answer,-1,100],0,10);
    assert.equal(new Set(q.choices).size,3);assert.ok(q.choices.every(s=>+s>=0&&+s<=10));
  }
  for(const id of ['hard-measurement-rates','hard-measurement-area','medium-addition-explore-8']){
    const l=LEARNING_CATALOG.lessons.find(l=>l.id===id),ranks=new Set();
    for(let day=20760;day<20850;day++){const q=getLearningReview(l,day),a=+q.choices[q.correctIndex];ranks.add(q.choices.filter(s=>+s<a).length);}
    assert.equal(ranks.size,3,`${id}: always choosing smallest/largest fails`);
  }
  console.log(`Verified 90 days × ${LEARNING_CATALOG.lessons.length} lessons in EN/LV/RU: ${solved} independently solved aligned questions, unique choices, varied givens and answer ranks, deterministic reopening and language parity.`);
}
