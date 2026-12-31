import type clips from '@/constants/household-clips.json';
import type { HomeRoomId } from '@/constants/home-rooms';
import { worldClockReading, type WorldClock } from '@/utils/world-clock';

export type Resident = 'alex' | 'mia' | 'maple';
export type Person = Exclude<Resident, 'maple'>;
export type Activity =
  | Exclude<
      keyof typeof clips,
      'walk' | 'run' | 'carry' | 'lower' | 'hug' | 'turn' | 'turnCarry' | 'talkWave' | 'lie' | 'wake'
    >
  | 'put'
  | 'tidy'
  | 'fetch'
  | 'wait';
export type Stop = [HomeRoomId, Activity, number?, number?];
type Tasks = Record<Resident, Stop>;
type Chapter = 'morning' | 'office' | 'lunch' | 'afternoon' | 'dinner' | 'evening' | 'bedtime' | 'night';
export type Agenda = {
  day: number;
  chapter: Chapter;
  step: number;
  tasks: Tasks;
  history: Record<Resident, Activity[]>;
  coffee: Person[];
};

const living = 'livingRoom',
  dining = 'diningRoom',
  kids = 'kidsRoom';
const pair = (alex: Stop, mia: Stop, maple: Stop): Tasks => ({ alex, mia, maple });
const prepare = pair(['kitchen', 'cook', -1, -1], ['kitchen', 'cook', 0, 1.8], ['kitchen', 'sniff', 2.2, 2.4]);
const conversation = (room: HomeRoomId) =>
  pair([room, 'talk'], [room, 'talk'], room === 'kitchen' ? [dining, 'sniff', 0.6, 1.94] : [room, 'sniff']);
const work = pair(['office', 'work'], [living, 'throw'], [living, 'fetch']);
// Pair the two pickups, activities and returns. A separate three-part
// errand at each end left the reader holding a closed book for a minute.
const projects: Stop[] = [
  ['office', 'work'],
  [kids, 'sketch'],
  ['bedroom', 'read'],
  [dining, 'sweep'],
];
const library = (person: Person, project: number): Tasks[] => {
  const middle = projects[project % projects.length];
  const start: Stop = middle[1] === 'work' ? ['office', 'shelf'] : middle;
  const end: Stop = middle[1] === 'work' ? ['office', 'stretch'] : middle;
  const reading = (step: 'take' | 'book' | 'put', other: Stop, dog: Stop) => {
    const reader: Stop = [living, step];
    return person === 'alex' ? pair(reader, other, dog) : pair(other, reader, dog);
  };
  return [
    reading('take', start, [living, 'sniff', 1, 2.4]),
    reading('book', middle, [living, 'nap', 0.4, 2.5]),
    reading('put', end, [living, 'greet']),
  ];
};

// The start of each chapter has a story. A new game starts at 09:00, still
// early enough to see the whole breakfast, even after a late launch.
function story(chapter: Chapter, day: number): Tasks[] {
  const reader = day % 2 ? 'mia' : 'alex';
  switch (chapter) {
    case 'morning':
      return [
        prepare,
        conversation('kitchen'),
        work,
        pair(['office', 'coffee'], [living, 'water'], [living, 'bow', 2.2, 2.1]),
        ...library(reader, day - 1),
      ];
    case 'office':
      return [
        work,
        pair(['office', 'phone'], [kids, 'sweep'], [kids, 'sniff']),
        pair(['office', 'work'], [kids, 'sketch'], [kids, 'nap']),
      ];
    case 'lunch':
      return [prepare, conversation('kitchen'), pair([dining, 'read'], [dining, 'coffee'], [dining, 'greet'])];
    case 'afternoon':
      return [
        conversation(living),
        ...library(reader === 'mia' ? 'alex' : 'mia', day + 1),
        pair([living, 'photo'], [living, 'stretch'], [living, 'bow']),
        work,
      ];
    case 'dinner':
      return [prepare, conversation('kitchen'), pair([dining, 'sweep'], ['kitchen', 'shelf'], [living, 'greet'])];
    case 'evening':
      return [
        conversation(living),
        pair(['bedroom', 'water'], ['bathroom', 'bath'], ['bedroom', 'nap']),
        ...library(reader, day),
        pair(['bathroom', 'bath'], ['bedroom', 'sketch'], ['bedroom', 'greet']),
        pair([living, 'rest'], [living, 'rest'], [living, 'nap', 1.1, 2.4]),
      ];
    case 'bedtime':
      return [
        pair(['bedroom', 'read'], ['bedroom', 'phone'], ['bedroom', 'nap']),
        pair(['bedroom', 'stretch', 1.2, 2], ['bedroom', 'stretch', 2.4, 0.4], ['bedroom', 'nap']),
      ];
    case 'night':
      return [pair([living, 'rest'], [dining, 'rest'], [living, 'nap', 0.8, 2.5])];
  }
}

const quiet: Stop[] = [
  [living, 'read'],
  [dining, 'sketch'],
  ['bedroom', 'phone'],
  [living, 'stretch', 1, 2.4],
  ['bedroom', 'read'],
  [kids, 'sketch'],
  ['office', 'shelf'],
  [living, 'photo'],
  [dining, 'rest'],
];
const dayTasks: Stop[] = [
  ...quiet,
  ['office', 'stretch'],
  [kids, 'photo'],
  [kids, 'sweep'],
  ['office', 'sweep'],
  [living, 'sketch'],
  ['bedroom', 'sweep'],
  [living, 'water'],
  [kids, 'water'],
  ['office', 'water'],
  ['bedroom', 'water'],
  [dining, 'sweep', 2.2, 0.9],
  ['kitchen', 'sweep', 1.6, 2.3],
  [living, 'sweep', 1.5, 2.2],
  ['office', 'work'],
  [kids, 'shelf'],
  ['bedroom', 'shelf'],
  [dining, 'phone'],
  ['office', 'sketch'],
  [living, 'shelf'],
  ['bedroom', 'photo'],
  ['kitchen', 'photo'],
  [kids, 'stretch'],
  [living, 'jump', 1.6, 2.45],
];
// Connect everyday jobs in the same room when the next action is fresh.
const followUps: Partial<Record<Activity, Activity>> = {
  shelf: 'sweep',
  water: 'photo',
  photo: 'sketch',
  work: 'stretch',
  phone: 'work',
  sketch: 'shelf',
  sweep: 'water',
  stretch: 'jump',
};
const dogTasks: Stop[] = [
  [living, 'sniff', 1.8, 1.4],
  [living, 'greet'],
  [kids, 'sniff', 0.5, 1.8],
  [living, 'nap', 1.1, 2.4],
  [dining, 'sniff', 1.8, 1.9],
  ['office', 'nap', -0.7, 0.9],
  ['bedroom', 'sniff', 1.4, 2.3],
];

function chapterAt(hour: number): Chapter {
  if (hour < 6 || hour >= 23) return 'night';
  if (hour < 10) return 'morning';
  if (hour < 12) return 'office';
  if (hour < 14) return 'lunch';
  if (hour < 18) return 'afternoon';
  if (hour < 19) return 'dinner';
  if (hour < 21) return 'evening';
  return 'bedtime';
}

// The first minute in a new home, before the first chapter. Its step
// precedes breakfast, so the usual day starts from its beginning.
export function welcomeAgenda(): Agenda {
  return {
    day: 1,
    chapter: 'morning',
    step: -1,
    tasks: pair([living, 'book'], [living, 'throw'], [living, 'fetch']),
    history: { alex: ['book'], mia: ['throw'], maple: ['fetch'] },
    coffee: [],
  };
}

export function nextAgenda(clock?: WorldClock, previous?: Agenda, now = Date.now()): Agenda {
  const { minute, day } = clock ? worldClockReading(clock, now) : { minute: 540, day: 1 };
  let chapter = chapterAt(minute / 60);
  const sameDay = previous?.day === day;
  // Finish returning a book and keep the after-meal exchange across an hour change.
  // Breakfast also follows the welcome, unless the player kept everyone busy until lunch.
  const returning =
    previous &&
    (previous.step < 0
      ? sameDay && chapter === 'office'
      : Object.values(previous.tasks).some(
          ([, a]) => a === 'take' || a === 'book' || (sameDay && chapter !== 'night' && a === 'cook')
        ));
  if (returning) chapter = previous.chapter;
  let step = (sameDay || returning) && previous.chapter === chapter ? previous.step + 1 : 0;
  // At accelerated clock speeds breakfast and fetch can run past 10:00.
  if (chapter === 'office' && step === 0 && sameDay && previous.history.maple.includes('fetch')) step++;
  const history = previous?.history ?? { alex: [], mia: [], maple: [] };
  const coffee = sameDay ? [...previous.coffee] : [];
  const episodes = story(chapter, day);
  let tasks = episodes[step];
  if (!tasks) {
    // Reproducible per game day, independent of render rate and camera.
    // Avoid the last five actions, as well as both people doing the same job.
    let seed = (day * 7919 + step * 131 + chapter.charCodeAt(0) * 317) >>> 0;
    const pick = (id: Resident, choices: Stop[], except?: Stop) => {
      const options = choices.filter(
        ([room, action]) => !history[id].includes(action) && room !== except?.[0] && action !== except?.[1]
      );
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const last = previous?.tasks[id];
      if (last && id !== 'maple' && seed % 3 !== 0) {
        const action = followUps[last[1]];
        const follow = options.find(([room, act]) => room === last[0] && act === action);
        if (follow) return follow;
      }
      const pool = options.length ? options : choices.filter(([, a]) => !history[id].includes(a));
      return pool.length ? pool[seed % pool.length] : choices[seed % choices.length];
    };
    const pool = chapter === 'bedtime' || chapter === 'evening' ? quiet : dayTasks;
    const alex = pick('alex', pool);
    tasks = chapter === 'night' ? episodes[0] : pair(alex, pick('mia', pool, alex), pick('maple', dogTasks));
  }
  for (const id of ['alex', 'mia'] as const) {
    if (tasks[id][1] === 'coffee') {
      if (coffee.includes(id)) tasks = { ...tasks, [id]: [tasks[id][0], 'read'] };
      else coffee.push(id);
    }
  }
  const record = (id: Resident) => [tasks[id][1], ...history[id]].slice(0, id === 'maple' ? 2 : 5);
  return {
    chapter,
    step,
    day,
    tasks,
    coffee,
    history: { alex: record('alex'), mia: record('mia'), maple: record('maple') },
  };
}
