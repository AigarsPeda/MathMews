export type SupportMoment = 'encouragement' | 'outOfLives';

export type SceneResult = {
  correct: boolean;
  levelComplete: boolean;
  challengeComplete?: boolean;
  support?: SupportMoment;
  /** Present only on the answer that advanced the local calendar day. */
  streakDays?: number;
  submissionId?: string;
  retries: number;
  position: number;
  lessonId: string;
};

export type Moment = 'solved' | 'recovered' | 'milestone' | 'retry' | 'level' | 'challenge' | 'streak' | SupportMoment;
export type Scene = {
  id: string;
  moment: Moment;
  streakDay?: number;
  /** For artwork that visibly spells out a particular day count. */
  exactDayOnly?: boolean;
  poster: number;
  animation: () => number;
  frames: number;
  /** Opt into decoded frame timing on iOS. Android always uses it. */
  framePlayback?: boolean;
  speaker: 'solo' | 'center' | 'left' | 'right' | 'exchange' | 'silent';
  aspectRatio?: number;
  fullBody?: boolean;
  everyday?: boolean;
  /** Local frame for a line that depends on a visible event in the scene. */
  speechFrame?: number;
  /** A brief sound can need a quicker entrance than a spoken sentence. */
  speechFadeMs?: number;
  /** Local frame for the left actor's reply in an exchange. Defaults to frame 40. */
  replyFrame?: number;
  /** The same speaker replaces the cue with a shorter reaction on this frame. */
  followUpFrame?: number;
};

// This list drives both the gallery and the in-game selection. Only open the chosen clip.
export const scenes: readonly Scene[] = [
  { id: 'kakis', moment: 'solved', speaker: 'solo', frames: 64, fullBody: true,
    poster: require('./media/kakis-still.webp'), animation: () => require('./media/kakis.webp') },
  { id: 'mija-kakis', moment: 'solved', speaker: 'right', frames: 105, speechFrame: 25,
    poster: require('./media/mija-kakis-still.webp'), animation: () => require('./media/mija-kakis.webp') },
  { id: 'mija-maple', moment: 'recovered', speaker: 'right', frames: 95,
    poster: require('./media/mija-maple-still.webp'), animation: () => require('./media/mija-maple.webp') },
  { id: 'alekss-mija', moment: 'milestone', speaker: 'exchange', frames: 92,
    poster: require('./media/alekss-mija-still.webp'), animation: () => require('./media/alekss-mija.webp') },
  { id: 'maple', moment: 'retry', speaker: 'solo', frames: 80,
    poster: require('./media/maple-still.webp'), animation: () => require('./media/maple.webp') },
  { id: 'alekss-kakis', moment: 'level', speaker: 'left', frames: 96,
    poster: require('./media/alekss-kakis-still.webp'), animation: () => require('./media/alekss-kakis.webp') },
  { id: 'alekss-maple', moment: 'level', speaker: 'left', frames: 99, speechFrame: 44,
    poster: require('./media/alekss-maple-still.webp'), animation: () => require('./media/alekss-maple.webp') },
  { id: 'bumba', framePlayback: true, moment: 'solved', speaker: 'exchange', frames: 102, fullBody: true, aspectRatio: 8 / 5,
    poster: require('./media/bumba-still.webp'), animation: () => require('./media/bumba.webp') },
  { id: 'dod-pieci', moment: 'milestone', speaker: 'exchange', frames: 102, fullBody: true, aspectRatio: 1,
    poster: require('./media/dod-pieci-still.webp'), animation: () => require('./media/dod-pieci.webp') },
  { id: 'majiens', moment: 'recovered', speaker: 'right', frames: 108, fullBody: true, aspectRatio: 1, speechFrame: 35,
    poster: require('./media/majiens-still.webp'), animation: () => require('./media/majiens.webp') },
  { id: 'kepa', moment: 'recovered', speaker: 'left', frames: 118, everyday: true, aspectRatio: 4 / 3, followUpFrame: 65,
    poster: require('./media/kepa-still.webp'), animation: () => require('./media/kepa.webp') },
  { id: 'vaze', moment: 'retry', speaker: 'right', frames: 112, everyday: true, fullBody: true,
    aspectRatio: 8 / 5, speechFrame: 57,
    poster: require('./media/vaze-still.webp'), animation: () => require('./media/vaze.webp') },
  { id: 'glasts', moment: 'level', speaker: 'right', frames: 118, everyday: true, aspectRatio: 4 / 3, speechFrame: 47,
    poster: require('./media/glasts-still.webp'), animation: () => require('./media/glasts.webp') },
  { id: 'kaste', moment: 'solved', speaker: 'exchange', frames: 115, everyday: true, speechFrame: 10, replyFrame: 58,
    poster: require('./media/kaste-still.webp'), animation: () => require('./media/kaste.webp') },
  { id: 'kopbilde', moment: 'level', speaker: 'exchange', frames: 120, everyday: true, speechFrame: 6, replyFrame: 78,
    poster: require('./media/kopbilde-still.webp'), animation: () => require('./media/kopbilde.webp') },
  { id: 'brokastis', moment: 'milestone', speaker: 'exchange', frames: 120, everyday: true, speechFrame: 65, replyFrame: 94,
    poster: require('./media/brokastis-still.webp'), animation: () => require('./media/brokastis.webp') },
  { id: 'pavada', moment: 'milestone', speaker: 'right', frames: 128, everyday: true, speechFrame: 9, followUpFrame: 81,
    poster: require('./media/pavada-still.webp'), animation: () => require('./media/pavada.webp') },
  { id: 'modinatajs', moment: 'solved', speaker: 'exchange', frames: 124, everyday: true, speechFrame: 24, replyFrame: 80,
    poster: require('./media/modinatajs-still.webp'), animation: () => require('./media/modinatajs.webp') },
  { id: 'robots', framePlayback: true, moment: 'level', speaker: 'exchange', frames: 128, everyday: true, fullBody: true, speechFrame: 25, replyFrame: 85,
    poster: require('./media/robots-still.webp'), animation: () => require('./media/robots.webp') },
  { id: 'teniss', framePlayback: true, moment: 'level', speaker: 'silent', frames: 138, aspectRatio: 4 / 3, everyday: true, fullBody: true,
    poster: require('./media/teniss-still.webp'), animation: () => require('./media/teniss.webp') },
  { id: 'cepure', moment: 'milestone', speaker: 'silent', frames: 134, everyday: true,
    poster: require('./media/cepure-still.webp'), animation: () => require('./media/cepure.webp') },
  { id: 'usas', moment: 'solved', speaker: 'silent', frames: 136, everyday: true,
    poster: require('./media/usas-still.webp'), animation: () => require('./media/usas.webp') },
  { id: 'treneris', moment: 'challenge', speaker: 'exchange', frames: 114, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 15, replyFrame: 80,
    poster: require('./media/treneris-still.webp'), animation: () => require('./media/treneris.webp') },
  { id: 'aukla', moment: 'challenge', speaker: 'right', frames: 108, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 72,
    poster: require('./media/aukla-still.webp'), animation: () => require('./media/aukla.webp') },
  { id: 'taksometrs', moment: 'level', speaker: 'right', frames: 116, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 67,
    poster: require('./media/taksometrs-still.webp'), animation: () => require('./media/taksometrs.webp') },
  { id: 'kauss', moment: 'challenge', speaker: 'exchange', frames: 108, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 9, replyFrame: 58,
    poster: require('./media/kauss-still.webp'), animation: () => require('./media/kauss.webp') },
  { id: 'grozs', moment: 'challenge', speaker: 'left', frames: 106, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 74,
    poster: require('./media/grozs-still.webp'), animation: () => require('./media/grozs.webp') },
  { id: 'snauda', moment: 'level', speaker: 'right', frames: 122, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 97,
    poster: require('./media/snauda-still.webp'), animation: () => require('./media/snauda.webp') },
  { id: 'cepums', moment: 'solved', speaker: 'center', frames: 94, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 63,
    poster: require('./media/cepums-still.webp'), animation: () => require('./media/cepums.webp') },
  { id: 'portrets', moment: 'milestone', speaker: 'right', frames: 102, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 69,
    poster: require('./media/portrets-still.webp'), animation: () => require('./media/portrets.webp') },
  { id: 'dvini', moment: 'solved', speaker: 'exchange', frames: 104, aspectRatio: 4 / 3, everyday: true, speechFrame: 42, replyFrame: 77,
    poster: require('./media/dvini-still.webp'), animation: () => require('./media/dvini.webp') },
  { id: 'marite', framePlayback: true, moment: 'solved', speaker: 'center', frames: 102, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 68, speechFadeMs: 85,
    poster: require('./media/marite-still.webp'), animation: () => require('./media/marite.webp') },
  { id: 'pele', moment: 'solved', speaker: 'left', frames: 106, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 80,
    poster: require('./media/pele-still.webp'), animation: () => require('./media/pele.webp') },
  { id: 'soma', moment: 'solved', speaker: 'center', frames: 112, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 55,
    poster: require('./media/soma-still.webp'), animation: () => require('./media/soma.webp') },
  { id: 'futbols', moment: 'solved', speaker: 'left', frames: 114, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 86,
    poster: require('./media/futbols-still.webp'), animation: () => require('./media/futbols.webp') },
  { id: 'deja', moment: 'level', speaker: 'exchange', frames: 118, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 6, replyFrame: 92,
    poster: require('./media/deja-still.webp'), animation: () => require('./media/deja.webp') },
  { id: 'zonglieris', moment: 'milestone', speaker: 'left', frames: 122, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 20, followUpFrame: 104,
    poster: require('./media/zonglieris-still.webp'), animation: () => require('./media/zonglieris.webp') },
  { id: 'burbuli', moment: 'recovered', speaker: 'right', frames: 120, aspectRatio: 4 / 3, everyday: true, speechFrame: 99,
    poster: require('./media/burbuli-still.webp'), animation: () => require('./media/burbuli.webp') },
  { id: 'pukis', moment: 'challenge', speaker: 'right', frames: 118, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 86,
    poster: require('./media/pukis-still.webp'), animation: () => require('./media/pukis.webp') },
  { id: 'salto', moment: 'retry', speaker: 'left', frames: 120, aspectRatio: 4 / 3, everyday: true, speechFrame: 103,
    poster: require('./media/salto-still.webp'), animation: () => require('./media/salto.webp') },
  { id: 'lietus', moment: 'outOfLives', speaker: 'center', frames: 118, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 70,
    poster: require('./media/lietus-still.webp'), animation: () => require('./media/lietus.webp') },
  { id: 'tornis', moment: 'encouragement', speaker: 'left', frames: 98, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 24,
    poster: require('./media/tornis-still.webp'), animation: () => require('./media/tornis.webp') },
  { id: 'keglis', moment: 'encouragement', speaker: 'left', frames: 102, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 32,
    poster: require('./media/keglis-still.webp'), animation: () => require('./media/keglis.webp') },
  { id: 'glezna', moment: 'encouragement', speaker: 'left', frames: 99, aspectRatio: 4 / 3, everyday: true, speechFrame: 25,
    poster: require('./media/glezna-still.webp'), animation: () => require('./media/glezna.webp') },
  { id: 'vilciens', moment: 'encouragement', speaker: 'center', frames: 112, aspectRatio: 4 / 3, everyday: true, speechFrame: 48,
    poster: require('./media/vilciens-still.webp'), animation: () => require('./media/vilciens.webp') },
  { id: 'supoles', moment: 'outOfLives', speaker: 'center', frames: 109, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 14,
    poster: require('./media/supoles-still.webp'), animation: () => require('./media/supoles.webp') },
  { id: 'draugs', moment: 'outOfLives', speaker: 'right', frames: 110, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 45,
    poster: require('./media/draugs-still.webp'), animation: () => require('./media/draugs.webp') },
  { id: 'gramata', moment: 'outOfLives', speaker: 'left', frames: 112, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 64,
    poster: require('./media/gramata-still.webp'), animation: () => require('./media/gramata.webp') },
  { id: 'kakao', moment: 'outOfLives', speaker: 'left', frames: 106, aspectRatio: 4 / 3, everyday: true, speechFrame: 46,
    poster: require('./media/kakao-still.webp'), animation: () => require('./media/kakao.webp') },
  { id: 'salle', moment: 'solved', speaker: 'right', frames: 118, aspectRatio: 4 / 3, everyday: true, speechFrame: 92,
    poster: require('./media/salle-still.webp'), animation: () => require('./media/salle.webp') },
  { id: 'lidmasina', moment: 'solved', speaker: 'right', frames: 118, aspectRatio: 4 / 3, everyday: true, speechFrame: 104,
    poster: require('./media/lidmasina-still.webp'), animation: () => require('./media/lidmasina.webp') },
  { id: 'pienene', moment: 'solved', speaker: 'right', frames: 118, aspectRatio: 4 / 3, everyday: true, speechFrame: 96,
    poster: require('./media/pienene-still.webp'), animation: () => require('./media/pienene.webp') },
  { id: 'zakitis', moment: 'solved', speaker: 'left', frames: 118, aspectRatio: 4 / 3, everyday: true, speechFrame: 104,
    poster: require('./media/zakitis-still.webp'), animation: () => require('./media/zakitis.webp') },
  { id: 'sniegavirs', moment: 'solved', speaker: 'exchange', frames: 126, aspectRatio: 4 / 3, everyday: true, speechFrame: 90, replyFrame: 108,
    poster: require('./media/sniegavirs-still.webp'), animation: () => require('./media/sniegavirs.webp') },
  { id: 'namins', moment: 'recovered', speaker: 'left', frames: 118, aspectRatio: 4 / 3, everyday: true, speechFrame: 94,
    poster: require('./media/namins-still.webp'), animation: () => require('./media/namins.webp') },
  { id: 'cibas', moment: 'solved', speaker: 'left', frames: 124, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 78,
    poster: require('./media/cibas-still.webp'), animation: () => require('./media/cibas.webp') },
  { id: 'kalns', moment: 'challenge', speaker: 'left', frames: 118, aspectRatio: 4 / 3, everyday: true, fullBody: true, speechFrame: 78,
    poster: require('./media/kalns-still.webp'), animation: () => require('./media/kalns.webp') },
  { id: 'orkestris', moment: 'challenge', speaker: 'right', frames: 124, aspectRatio: 4 / 3, everyday: true, speechFrame: 103,
    poster: require('./media/orkestris-still.webp'), animation: () => require('./media/orkestris.webp') },
  { id: 'gabalins', moment: 'recovered', speaker: 'right', frames: 118, aspectRatio: 4 / 3, everyday: true, speechFrame: 78,
    poster: require('./media/gabalins-still.webp'), animation: () => require('./media/gabalins.webp') },
  { id: 'spogulis', moment: 'streak', streakDay: 2, speaker: 'right', frames: 118, everyday: true,
    aspectRatio: 4 / 3, speechFrame: 66, exactDayOnly: true,
    poster: require('./media/spogulis-still.webp'), animation: () => require('./media/spogulis.webp') },
  { id: 'kamoli', moment: 'streak', streakDay: 3, speaker: 'left', frames: 109, everyday: true,
    aspectRatio: 4 / 3, speechFrame: 76, fullBody: true,
    poster: require('./media/kamoli-still.webp'), animation: () => require('./media/kamoli.webp') },
  { id: 'pankukas', moment: 'streak', streakDay: 5, speaker: 'left', frames: 112, everyday: true,
    aspectRatio: 4 / 3, speechFrame: 73,
    poster: require('./media/pankukas-still.webp'), animation: () => require('./media/pankukas.webp') },
  { id: 'margrietinas', moment: 'streak', streakDay: 7, speaker: 'left', frames: 119, everyday: true,
    aspectRatio: 4 / 3, speechFrame: 72,
    poster: require('./media/margrietinas-still.webp'), animation: () => require('./media/margrietinas.webp') },
  { id: 'cipari', moment: 'streak', streakDay: 10, speaker: 'exchange', frames: 112, everyday: true,
    aspectRatio: 4 / 3, speechFrame: 40, exactDayOnly: true, replyFrame: 76,
    poster: require('./media/cipari-still.webp'), animation: () => require('./media/cipari.webp') },
  { id: 'lidzsvars', moment: 'streak', streakDay: 14, speaker: 'exchange', frames: 116, everyday: true,
    aspectRatio: 4 / 3, speechFrame: 17, fullBody: true, replyFrame: 79,
    poster: require('./media/lidzsvars-still.webp'), animation: () => require('./media/lidzsvars.webp') },
  { id: 'domino', moment: 'streak', streakDay: 20, speaker: 'exchange', frames: 130, everyday: true,
    aspectRatio: 4 / 3, speechFrame: 72, replyFrame: 103, exactDayOnly: true,
    poster: require('./media/domino-still.webp'), animation: () => require('./media/domino.webp') },
  { id: 'lidojums', moment: 'streak', streakDay: 21, speaker: 'exchange', frames: 117, everyday: true,
    aspectRatio: 4 / 3, speechFrame: 14, replyFrame: 65,
    poster: require('./media/lidojums-still.webp'), animation: () => require('./media/lidojums.webp') },
  { id: 'mozaika', moment: 'streak', streakDay: 25, speaker: 'exchange', frames: 126, everyday: true,
    aspectRatio: 4 / 3, speechFrame: 28, replyFrame: 86, exactDayOnly: true,
    poster: require('./media/mozaika-still.webp'), animation: () => require('./media/mozaika.webp') },
  { id: 'torte', moment: 'streak', streakDay: 30, speaker: 'exchange', frames: 132, everyday: true,
    aspectRatio: 4 / 3, speechFrame: 14, replyFrame: 82,
    poster: require('./media/torte-still.webp'), animation: () => require('./media/torte.webp') },
  { id: 'lade', moment: 'streak', streakDay: 40, speaker: 'exchange', frames: 118, everyday: true,
    aspectRatio: 4 / 3, speechFrame: 40, replyFrame: 92,
    poster: require('./media/lade-still.webp'), animation: () => require('./media/lade.webp') },
  { id: 'sacikstes', framePlayback: true, moment: 'streak', streakDay: 50, exactDayOnly: true, speaker: 'left', frames: 144,
    aspectRatio: 4 / 3, everyday: true, speechFrame: 60, followUpFrame: 110,
    poster: require('./media/sacikstes-still.webp'), animation: () => require('./media/sacikstes.webp') },
  { id: 'simts', framePlayback: true, moment: 'streak', streakDay: 100, exactDayOnly: true, speaker: 'exchange', frames: 165,
    aspectRatio: 4 / 3, speechFrame: 85, replyFrame: 136,
    poster: require('./media/simts-still.webp'), animation: () => require('./media/simts.webp') },
];

export type SceneGroup = SupportMoment | 'streak' | 'puzzle' | 'level' | 'challenge' | 'fullBody' | 'everyday';

export function scenesIn(group: SceneGroup) {
  if (group === 'everyday' || group === 'fullBody') return scenes.filter(scene => scene[group]);
  if (group === 'puzzle') return scenes.filter(scene => ['solved', 'recovered', 'milestone', 'retry'].includes(scene.moment));
  return scenes.filter(scene => scene.moment === group);
}

// Wrong answers stay on the puzzle. An expired timer can also return the player
// directly to the checkpoint without ever opening the result sheet.
export function practiceResult(input: {
  lessonId: string; position: number; attempt: string; retries: number;
  hasLives: boolean; canEncourage: boolean; timeoutId?: string;
}): SceneResult | null {
  const { lessonId, position, attempt, retries, hasLives, canEncourage, timeoutId } = input;
  const encourage = canEncourage && retries >= 2 && retries % 2 === 0;
  if (hasLives && !timeoutId && !encourage) return null;
  const support = !hasLives ? 'outOfLives' : timeoutId ? undefined : 'encouragement';
  return {
    lessonId, position, retries, correct: false, levelComplete: false, support,
    submissionId: timeoutId ?? `${attempt}-${support}-${retries}`,
  };
}

function momentFor(result: SceneResult): Moment {
  if (!result.correct) return result.support ?? 'retry';
  if (result.challengeComplete) return 'challenge';
  if (result.levelComplete) return 'level';
  if (result.retries > 0) return 'recovered';
  return result.position % 3 === 0 ? 'milestone' : 'solved';
}

const streakScenes = scenesIn('streak');
const repeatable = streakScenes.filter(scene => !scene.exactDayOnly);

function streakScene(days: number) {
  const match = streakScenes.find(scene => scene.streakDay === days);
  if (match || days <= 30 || days % 10 !== 0) return match;
  // A dedicated milestone pauses the rotation. Count only the earlier ordinary slots.
  const reserved = streakScenes.filter(({ streakDay: day }) =>
    day != null && day >= 40 && day < days && day % 10 === 0);
  const position = (days - 40) / 10 - reserved.length;
  return repeatable[position % repeatable.length];
}

// History is oldest first. Prefer unseen clips, then reuse the least recently shown one.
export function selectScene(result: SceneResult, history: readonly Scene[] = []): Scene {
  if (result.correct && result.streakDays) {
    const celebration = streakScene(result.streakDays);
    if (celebration) return celebration;
  }
  const moment = momentFor(result);
  const variants = scenes.filter(scene => scene.moment === moment);
  let offset = 0;
  for (const char of result.lessonId) offset = (offset * 31 + char.charCodeAt(0)) >>> 0;
  const step = result.position - 1;
  const index = moment === 'milestone' ? Math.floor(step / 3) : step - Math.floor(step / 3);
  const start = (offset + index) % variants.length;
  for (let i = 0; i < variants.length; i++) {
    const scene = variants[(start + i) % variants.length];
    if (!history.includes(scene)) return scene;
  }
  return history.find(scene => scene.moment === moment)!;
}

// Bounded by the catalog. Only a mounted game result advances rotation.
// `save` receives the shown IDs, oldest first, so that the next launch can restore them.
export function createSceneRotation(save?: (ids: string[]) => void) {
  let history: Scene[] = [];
  let previousId: string | undefined;
  return {
    choose(result: SceneResult) {
      if (result.submissionId && result.submissionId === previousId) return history[history.length - 1];
      return selectScene(result, history);
    },
    shown(scene: Scene, submissionId?: string) {
      history = [...history.filter(item => item !== scene), scene];
      previousId = submissionId;
      save?.(history.map(item => item.id));
    },
    // Scenes shown while the stored list was loading are newer than the list.
    // IDs of clips that a later version removed are dropped.
    restore(ids: unknown) {
      if (!Array.isArray(ids)) return;
      const earlier = new Set(ids.map(id => scenes.find(scene => scene.id === id)));
      history = [...[...earlier].filter(scene => scene !== undefined && !history.includes(scene)) as Scene[], ...history];
    },
  };
}
