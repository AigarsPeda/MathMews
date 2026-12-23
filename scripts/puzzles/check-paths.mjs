import assert from 'node:assert/strict';
import fs from 'node:fs';

export function checkPaths({ load }) {
  const { getPuzzlesByDifficulty, PUZZLE_DIFFICULTIES } = load('@/constants/puzzles');
  const { TOPIC_ICON } = load('@/constants/topics');
  const topics = new Set(PUZZLE_DIFFICULTIES.flatMap(tier => getPuzzlesByDifficulty('en', tier).map(p => p.topic)));
  for (const locale of ['en', 'lv', 'ru']) {
    const { puzzlePathDesign: messages, topic: labels } = JSON.parse(fs.readFileSync(`locales/${locale}.json`, 'utf8'));
    for (const topic of topics) {
      assert.ok(labels[topic] && TOPIC_ICON[topic], `${locale}: missing stats label or icon for ${topic}`);
    }
    for (const [key, fields] of Object.entries({
      levelCount_other: ['count'], planCount_other: ['count'], topicStarted: [], topicDone: [],
      levelProgress: ['count', 'total'], planProgress: ['count', 'total'],
      resumeContext: ['topic', 'number'], resumeCount: ['count', 'total'],
    })) {
      assert.ok(messages[key] && fields.every(field => messages[key].includes(`{{${field}}}`)), `${locale}: ${key}`);
    }
  }
  const path = load('@/constants/puzzle-path');
  const legacy = load('@/constants/curriculum');
  const { createDefaultGameSave, parseGameSaveFromValue } = load('@/utils/game-storage');
  const { applyPuzzleAnswer } = load('@/utils/game-operations');
  const timer = load('@/utils/timed-challenge');
  const clone = value => JSON.parse(JSON.stringify(value));
  const now = Date.now();
  const allIds = [];
  const nextLessonLocked = (track, lesson) => track[track.indexOf(lesson) + 1];
  for (const difficulty of ['easy', 'medium', 'hard']) {
    for (const topic of legacy.getLearningTopics(difficulty)) {
      const fresh = createDefaultGameSave().progress;
      const track = path.getTopicPaths(difficulty, topic.id);
      const ids = track.flatMap(lesson => lesson.levels.flatMap(level => level.puzzleIds));
      const counts = progress => path.getTopicPathProgress(difficulty, topic.id, progress);
      const state = progress => clone(path.getTopicSelectionState(difficulty, topic.id, progress));
      assert.deepEqual(state(fresh), { state: 'new', levelCount: track.length });
      assert.deepEqual(state({ ...fresh, attemptedPuzzleIds: [ids[0]] }),
        { state: 'started', count: 0, total: track.length }, 'A first mistake still starts the topic');
      for (const solved of [1, 5, 9, 10, 11, 12, 20, ids.length - 1]) {
        assert.deepEqual(state({ ...fresh, completedPuzzleIds: ids.slice(0, solved) }),
          { state: 'started', count: Math.floor(solved / 10), total: track.length },
          'Moving to a new level keeps all completed levels in the topic count');
      }
      assert.deepEqual(state({ ...fresh, completedPuzzleIds: ids }), { state: 'completed' });
      assert.deepEqual(clone(counts(fresh)), { solved: 0, total: ids.length, complete: false }, 'Topic counts include all ten puzzles in every level');
      const elsewhere = path.PUZZLE_PATHS.filter(lesson => lesson.difficulty !== difficulty || lesson.topicId !== topic.id)
        .flatMap(lesson => lesson.levels.flatMap(level => level.puzzleIds));
      assert.equal(state({ ...fresh, completedPuzzleIds: elsewhere, attemptedPuzzleIds: elsewhere }).state, 'new');
      const partial = { ...fresh, completedPuzzleIds: [...ids.slice(0, 9), ids[0], ...elsewhere], attemptedPuzzleIds: [ids[9]] };
      assert.equal(counts(partial).solved, 9, 'Count challenges and reviews once; ignore other topics, difficulties, replays and incorrect attempts');
      assert.equal(counts(partial).total - counts(partial).solved, ids.length - 9);
      const inherited = { ...fresh, completedPathLessonIds: track.map(lesson => lesson.id), completedPuzzleIds: ids.slice(0, 7) };
      assert.equal(state(inherited).state, 'completed', 'Legacy badges agree with the trail without crediting new puzzles');
      const unlocked = { ...fresh, unlockedPathLessonIds: [track[2].id], completedPuzzleIds: [ids[0], ids[20]], attemptedPuzzleIds: [ids[0], ids[20]] };
      assert.deepEqual(state(unlocked), { state: 'started', count: 0, total: track.length },
        'An unlocked level is not a completed level');
      assert.deepEqual(state({ ...unlocked, completedPathLessonIds: [track[2].id], completedPuzzleIds: ids.slice(0, 10) }),
        { state: 'started', count: 2, total: track.length }, 'Count legacy and newly completed levels even with gaps');
      assert.equal(counts(inherited).solved, 7, 'Legacy level completion never invents solved answers for newly added puzzles');
      assert.deepEqual(clone(counts({ ...fresh, completedPuzzleIds: ids })), { solved: ids.length, total: ids.length, complete: true });
    }
  }
  {
    const fresh = createDefaultGameSave().progress;
    const first = path.getTopicPaths('easy', 'addition')[0];
    assert.equal(path.getPathResumeRecommendation('easy', fresh), undefined, 'New players see topics without a false resume card');
    const attempted = { ...fresh, attemptedPuzzleIds: [first.levels[0].puzzleIds[0]] };
    assert.equal(path.getPathResumeRecommendation('easy', attempted)?.lesson.id, first.id, 'An incorrect first answer still counts as started');
    const partial = { ...fresh, completedPuzzleIds: first.levels.slice(0, 6).flatMap(level => level.puzzleIds) };
    assert.equal(path.getPathResumeRecommendation('easy', partial)?.level.id, first.levels[6].id, 'Continue resumes the first unfinished puzzle');
    assert.equal(path.getPathResumeRecommendation('hard', partial), undefined, 'Continue follows the selected difficulty');
    const finished = { ...fresh, completedPuzzleIds: first.levels.flatMap(level => level.puzzleIds) };
    assert.equal(path.getPathResumeRecommendation('easy', finished)?.lesson.id, path.getTopicPaths('easy', 'addition')[1].id, 'After finishing a level, Continue offers the next level');
    const allFinished = { ...fresh, completedPuzzleIds: path.PUZZLE_PATHS.filter(lesson => lesson.difficulty === 'easy').flatMap(lesson => lesson.levels.flatMap(level => level.puzzleIds)) };
    assert.equal(path.getPathResumeRecommendation('easy', allFinished), undefined, 'A finished difficulty does not pretend to have unfinished work');
    assert.equal(path.getInvitationEntry(allFinished).lesson.difficulty, 'medium');
    assert.equal(path.getInvitationEntry(finished).lesson.id, path.getTopicPaths('easy', 'addition')[1].id);
    const hard = path.PUZZLE_PATHS.find(lesson => lesson.difficulty === 'hard');
    const recent = { ...partial, attemptedPuzzleIds: hard.levels[0].puzzleIds };
    assert.equal(path.getInvitationEntry(recent).level.id, hard.levels[0].id, 'Resume the latest difficulty after a wrong answer');
    recent.completedPuzzleIds.push(...hard.levels[0].puzzleIds);
    assert.equal(path.getInvitationEntry(recent).level.id, hard.levels[1].id, 'Skip solved puzzles in the same lesson');
    const run = timer.beginTimedChallenge({ ...recent, completedPuzzleIds: first.levels.slice(0, 7).flatMap(level => level.puzzleIds) },
      first.levels[7], 'invited', now);
    const active = { ...run, attemptedPuzzleIds: recent.attemptedPuzzleIds };
    assert.equal(path.getInvitationEntry(active).level.id, first.levels[7].id, 'An active challenge takes priority across difficulties');
    assert.equal(path.getLastPlayedLesson(active).id, first.id);
    assert.equal(path.getLastPlayedLesson(recent).difficulty, 'hard');
  }
  {
    const addition = path.getTopicPaths('easy', 'addition')[0];
    const subtraction = path.getTopicPaths('easy', 'subtraction')[0];
    const puzzle = lesson => getPuzzlesByDifficulty('en', 'easy').find(p => p.id === lesson.levels[0].puzzleIds[0]);
    let save = createDefaultGameSave();
    for (const [id, lesson, correct] of [['miss', addition, false], ['switch', subtraction, true], ['retry', addition, true]]) {
      save = applyPuzzleAnswer(save, puzzle(lesson), correct, id, now).save;
    }
    const verifyResume = progress => {
      assert.deepEqual(clone(progress.attemptedPuzzleIds), [puzzle(subtraction).id, puzzle(addition).id]);
      assert.equal(path.getPathResumeRecommendation('easy', progress).level.id, addition.levels[1].id);
      assert.equal(path.getInvitationEntry(progress).level.id, addition.levels[1].id);
    };
    verifyResume(save.progress);
    verifyResume(parseGameSaveFromValue(clone(save)).save.progress);
    // On replay, completion order and attempt order differ. Restoring must preserve both.
    save = applyPuzzleAnswer(save, puzzle(subtraction), false, 'wrong-replay', now).save;
    const restored = parseGameSaveFromValue(clone(save)).save.progress;
    assert.deepEqual(clone(restored.completedPuzzleIds), [puzzle(subtraction).id, puzzle(addition).id]);
    assert.equal(path.getPathResumeRecommendation('easy', restored).level.id, subtraction.levels[1].id);
    save = applyPuzzleAnswer(save, puzzle(addition), true, 'another-replay', now).save;
    verifyResume(parseGameSaveFromValue(clone(save)).save.progress);
  }
  {
    const { getTopicPractice } = load('@/utils/topic-practice');
    const { buildTopicStatsRows } = load('@/utils/topic-stats');
    const lesson = path.getTopicPaths('medium', 'addition')[0];
    const target = lesson.levels[4]; // expanded step, different puzzle and route IDs
    const puzzle = getPuzzlesByDifficulty('en', 'medium').find(p => p.id === target.puzzleIds[0]);
    let save = createDefaultGameSave();
    save.progress.completedPuzzleIds = lesson.levels.slice(0, 4).flatMap(level => level.puzzleIds);
    for (let attempt = 0; attempt < 3; attempt++) {
      save = applyPuzzleAnswer(save, puzzle, false, 'practice-' + attempt, now).save;
    }
    const rows = buildTopicStatsRows(save.progress.topicStats);
    const review = getTopicPractice(rows, save.progress);
    assert.equal(review.topic, puzzle.topic);
    const { difficulty, lesson: lessonId, level } = review.params;
    assert.equal(path.resolvePathSession(difficulty, lessonId, level, undefined, save.progress)?.level.id, target.id);
    assert.equal(getTopicPractice([], save.progress), undefined);
    const locked = { ...save.progress, completedPuzzleIds: [] };
    const fallback = getTopicPractice(rows, locked).params;
    assert.notEqual(fallback.level, target.id, 'Practice cannot jump over locked steps');
    assert.ok(path.resolvePathSession(fallback.difficulty, fallback.lesson, fallback.level, undefined, locked));
  }
  for (const lesson of path.PUZZLE_PATHS) {
    assert.equal(lesson.levels.length, 10);
    assert.equal(lesson.levels[7].kind, 'challenge');
    assert.equal(lesson.levels.filter(l => l.kind === 'challenge').length, 1);
    assert.ok(lesson.levels.every(l => l.kind !== 'boss' && !l.story && l.puzzleIds.length === 1));
    const track = path.getTopicPaths(lesson.difficulty, lesson.topicId);
    const previous = track.slice(0, track.findIndex(l => l.id === lesson.id)).flatMap(l => l.levels.flatMap(v => v.puzzleIds));
    let progress = { ...createDefaultGameSave().progress, completedPuzzleIds: previous };
    assert.ok(path.isPathAvailable(lesson, progress));
    assert.equal(path.getPathEntry(lesson, progress).level.id, lesson.levels[0].id);
    if (nextLessonLocked(track, lesson)) assert.equal(path.getPathEntry(nextLessonLocked(track, lesson), progress), undefined);
    for (const [index, level] of lesson.levels.entries()) {
      const puzzleId = level.puzzleIds[0]; allIds.push(puzzleId);
      assert.equal(path.getPathStepState(lesson, level, progress), 'current');
      assert.equal(path.resolvePathSession(lesson.difficulty, lesson.id, level.id, undefined, progress)?.level.id, level.id);
      for (const invalid of ['-1', '1', '1.1', 'NaN', 'Infinity', '99999999999999999999999']) {
        assert.equal(path.resolvePathSession(lesson.difficulty, lesson.id, level.id, invalid, progress), null);
      }
      const next = lesson.levels[index + 1];
      if (next) assert.equal(path.resolvePathSession(lesson.difficulty, lesson.id, next.id, undefined, progress), null);
      progress = { ...progress, completedPuzzleIds: [...progress.completedPuzzleIds, puzzleId] };
      assert.equal(path.getPathProgress(lesson, progress).solved, index + 1);
      if (next) assert.equal(path.getPathEntry(lesson, progress).level.id, next.id, 'Tapping a started level resumes the next puzzle directly');
      assert.equal(path.getPathProgress(lesson, progress).complete, index === 9);
      if (index < 9) assert.equal(path.getNextPathLevel(lesson, progress), undefined, 'Next level is offered only after finishing the level');
      assert.equal(path.getPathStepState(lesson, level, progress), 'completed');
      if (next) assert.equal(path.getNextPathStep(lesson, level, progress)?.level.id, next.id);
    }
    const nextLesson = track[track.indexOf(lesson) + 1];
    assert.equal(path.getNextPathStep(lesson, lesson.levels[9], progress), undefined, 'The tenth puzzle ends the current level');
    if (nextLesson) {
      assert.ok(path.isPathAvailable(nextLesson, progress));
      const nextEntry = path.getNextPathLevel(lesson, progress);
      assert.equal(nextEntry.lesson.id, nextLesson.id, 'Next level opens the adjacent number in the same topic and difficulty');
      assert.equal(nextEntry.level.id, nextLesson.levels[0].id);
      assert.equal(nextEntry.replay, false);
      const partialNext = { ...progress, completedPuzzleIds: [...progress.completedPuzzleIds, ...nextLesson.levels.slice(0,3).flatMap(level => level.puzzleIds)] };
      assert.equal(path.getNextPathLevel(lesson, partialNext).level.id, nextLesson.levels[3].id, 'Existing work in the next level resumes without restarting');
      const completedNext = { ...progress, completedPuzzleIds: [...progress.completedPuzzleIds, ...nextLesson.levels.flatMap(level => level.puzzleIds)] };
      assert.equal(path.getNextPathLevel(lesson, completedNext).replay, true, 'An already finished next level uses replay rewards');
    } else assert.equal(path.getNextPathLevel(lesson, progress), undefined, 'The final level returns to its path instead of jumping topics');
    const replay = path.getPathEntry(lesson, progress);
    assert.equal(replay.level.id, lesson.levels[0].id);
    assert.equal(replay.replay, true);
    for (let index = 0; index < 9; index++) assert.equal(path.getNextPathStep(lesson, lesson.levels[index], progress, true)?.level.id, lesson.levels[index+1].id, 'Replay keeps all ten puzzles in sequence');
    const original = legacy.LEARNING_CATALOG.lessons.find(l => l.id === lesson.id);
    const saved = createDefaultGameSave();
    delete saved.progress.pathVersion;
    saved.progress.completedPuzzleIds = legacy.getRequiredIds(original);
    saved.wallet.coins = 137;
    const restored = parseGameSaveFromValue(saved).save;
    assert.ok(path.getPathProgress(lesson, restored.progress).complete, 'Legacy completion is retained');
    assert.ok(restored.progress.completedPathLessonIds.includes(lesson.id));
    assert.deepEqual(clone(restored.progress.completedPuzzleIds), saved.progress.completedPuzzleIds, 'Migration creates no solved answers');
    assert.equal(restored.wallet.coins, 137, 'Migration creates no rewards');
    const before = path.PUZZLE_PATHS.filter(l => legacy.isLessonAvailable(legacy.LEARNING_CATALOG.lessons.find(v => v.id === l.id), saved.progress.completedPuzzleIds)).map(l => l.id);
    assert.ok(before.every(id => path.isPathAvailable(path.PUZZLE_PATHS.find(l => l.id === id), restored.progress)), 'Every previously unlocked level remains open');
    assert.deepEqual(clone(parseGameSaveFromValue(restored).save.progress.completedPathLessonIds), clone(restored.progress.completedPathLessonIds), 'Migration is stable after reopening');

    const challenge = lesson.levels[7];
    const puzzle = getPuzzlesByDifficulty('en', lesson.difficulty).find(p => p.id === challenge.puzzleIds[0]);
    const initial = createDefaultGameSave();
    initial.progress.completedPuzzleIds = lesson.levels.slice(0, 4).flatMap(l => l.puzzleIds);
    initial.progress.challengeAttempt = timer.beginTimedChallenge(initial.progress, challenge, 'legacy-active', now).challengeAttempt;
    assert.ok(path.resolvePathSession(lesson.difficulty, lesson.id, challenge.id, undefined, initial.progress), 'A running legacy challenge remains resumable at step eight');
    let untimed = createDefaultGameSave();
    untimed.progress = timer.beginTimedChallenge(untimed.progress, challenge, 'untimed', now, 'untimed');
    const muchLater = now + 86400000;
    assert.equal(timer.settleChallengeTimeout(untimed.progress, muchLater), untimed.progress, 'Untimed mode never expires');
    assert.ok(timer.isChallengeOpen(untimed.progress.challengeAttempt, puzzle.id, muchLater));
    const normalized = timer.normalizeChallengeAttempt(untimed.progress.challengeAttempt);
    assert.equal(normalized.mode, 'untimed');
    assert.equal(parseGameSaveFromValue(untimed).save.progress.challengeAttempt.mode, 'untimed');
    const result = applyPuzzleAnswer(untimed, puzzle, true, 'untimed-answer', muchLater);
    assert.equal(result.accepted, true);
    assert.equal(result.save.progress.challengeAttempt.status, 'completed');
    assert.equal(applyPuzzleAnswer(result.save, puzzle, true, 'untimed-answer', muchLater).accepted, false, 'Double taps never pay again');
    let timed = createDefaultGameSave();
    const checkpoint = lesson.levels.slice(0,7).flatMap(level => level.puzzleIds);
    timed.progress.completedPuzzleIds = checkpoint;
    timed.progress.unlockedPathLessonIds = [lesson.id];
    timed.progress = timer.beginTimedChallenge(timed.progress, challenge, 'timed', now);
    assert.equal(timer.beginTimedChallenge(timed.progress, challenge, 'switch', now + 1, 'untimed').challengeAttempt.id, 'timed', 'Mode selection cannot reset a running clock');
    let pending = applyPuzzleAnswer(timed, puzzle, true, 'timed-answer', now + 1);
    assert.equal(pending.coins,0,'Timed coins remain pending until all remaining puzzles finish');
    const resumed = parseGameSaveFromValue(pending.save).save;
    assert.equal(path.getPathResumeSteps(lesson, resumed.progress).filter(Boolean).length, 8);
    assert.deepEqual(clone(path.getTopicSelectionState(lesson.difficulty, lesson.topicId, resumed.progress)),
      { state: 'started', count: 0, total: track.length }, 'An active timer advances the puzzle bar but earns no level yet');
    assert.equal(path.getPathResumeSteps(lesson, { ...resumed.progress,
      completedPuzzleIds: lesson.levels.flatMap(level => level.puzzleIds) }).filter(Boolean).length, 8, 'Replay shows the active run');
    assert.equal(path.getPathEntry(lesson,resumed.progress).level.id,lesson.levels[8].id,'Reopening resumes the next puzzle on the same clock');
    assert.equal(resumed.progress.challengeAttempt.deadlineAt,timed.progress.challengeAttempt.deadlineAt);
    const expired = timer.settleChallengeTimeout(resumed.progress,resumed.progress.challengeAttempt.deadlineAt);
    assert.equal(path.getPathResumeSteps(lesson, expired).filter(Boolean).length, 7);
    assert.equal(timer.settleChallengeTimeout(expired, expired.challengeAttempt.deadlineAt, expired.challengeAttempt.id), expired,
      'The picker and play clock can settle the same timeout only once');
    assert.equal(timer.settleChallengeTimeout(resumed.progress, expired.challengeAttempt.deadlineAt, 'obsolete'), resumed.progress,
      'An earlier timer cannot expire a newer attempt');
    assert.deepEqual(clone(expired.completedPuzzleIds),clone(checkpoint),'Timeout preserves every puzzle completed before choosing the timer');
    assert.equal(path.resolvePathSession(lesson.difficulty,lesson.id,lesson.levels[8].id,undefined,expired).level.id,challenge.id,'An expired later task returns to the timer choice');
    assert.equal(path.getPathEntry(lesson,expired).level.id,challenge.id);
    assert.equal(timer.getTimedRunReward(expired),0);
    for(const [index,id] of timed.progress.challengeAttempt.puzzleIds.slice(1).entries()) {
      const nextPuzzle=getPuzzlesByDifficulty('en',lesson.difficulty).find(p=>p.id===id);
      pending=applyPuzzleAnswer(pending.save,nextPuzzle,true,`timed-following-${index}`,now+2+index);
      assert.equal(pending.accepted,true);
      if (index === 0) assert.equal(path.getPathResumeSteps(lesson, pending.save.progress).filter(Boolean).length, 9);
    }
    assert.equal(pending.coins, result.coins * 2 * timed.progress.challengeAttempt.puzzleIds.length,'Successful timed runs pay twice the ordinary reward for all remaining tasks');
    assert.equal(path.getPathProgress(lesson,pending.save.progress).complete,true);
    const extra = getPuzzlesByDifficulty('en', lesson.difficulty).find(p => p.id === lesson.levels[9].puzzleIds[0]);
    const evidence = applyPuzzleAnswer(createDefaultGameSave(), extra, true, 'extra-answer', now).save;
    assert.ok(parseGameSaveFromValue(evidence).save.progress.learningEvidence[lesson.skillId].independentPuzzleIds.includes(extra.id), 'Review evidence survives reload');
  }
  assert.equal(new Set(allIds).size, allIds.length, 'Every individual puzzle appears once');
  assert.equal(path.getInvitationEntry({ completedPuzzleIds: allIds }), undefined);
  const first = path.PUZZLE_PATHS[0], fresh = createDefaultGameSave().progress;
  for (const topic of legacy.getLearningTopics('easy')) {
    assert.equal(path.getPathRecommendation('easy', fresh, topic.id).lesson.topicId, topic.id, 'Play respects the selected topic');
  }
  const freshPartial = { ...fresh, completedPuzzleIds: first.levels.slice(0,4).flatMap(l => l.puzzleIds) };
  const second = path.getTopicPaths(first.difficulty, first.topicId)[1];
  const reloaded = parseGameSaveFromValue({ ...createDefaultGameSave(), progress: freshPartial }).save;
  assert.equal(path.isPathAvailable(second, reloaded.progress), false, 'New saves do not gain legacy four-puzzle unlocks');
  console.log(`Verified ${path.PUZZLE_PATHS.length} ten-puzzle paths: guards, saved timed/untimed modes, shared clocks, checkpoint recovery, doubled completion rewards and next-level progression.`);
}
