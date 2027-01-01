import { spawnSync } from 'node:child_process';

// Default CI protects saved data, money, learning and completion of user actions.
// Add a check here only if its failure demonstrates a broken user flow or data.
const core = [
  "check-world-clock",
  "check-crash-recovery",
  "check-developer-modes",
  "check-game-systems",
  "check-store-placement-flow",
  "check-starter-apartment",
  "check-room-editing",
  "check-room-furniture-drag",
  "check-furniture-colors",
  "check-room-packs",
  "check-apartment",
  "check-apartment-trail-routes",
  "check-saved-trails",
  "check-room-transition",
  "check-cat-task-chains",
  "check-cat-meals",
  "check-cat-collision-recovery",
  "check-cat-command-motion",
  "check-cat-clip-handoffs",
  "check-filament-shared-value",
  "check-cat-ground-motor",
  "check-filament-surface-lifetime",
  "check-curriculum",
  "check-puzzle-experience",
  "check-puzzle-replay",
  "check-topic-path-entry",
  "check-topic-path-layout",
  "check-puzzle-clarity",
  "check-puzzle-drag",
  "check-result-dismissal",
  "check-result-scenes",
  "check-answer-feedback",
  "check-locales",
  "check-help-examples",
  "puzzles/test-catalog"
];

// Keep Blender pose recorders separate from functional and release checks.
const extended = [
  "check-apartment-play",
  "check-apartment-trail",
  "check-apartment-trail-furniture",
  "check-apartment-trail-gaits",
  "check-apartment-trail-bed-turns",
  "check-apartment-trail-island",
  "check-household-counter",
  "check-household-cleanup",
  "check-trail-lamp",
  "check-apartment-trail-traffic",
  "check-apartment-trail-challenges",
  "check-cat-reader-yield",
  "check-trail-camera",
  "check-trail-pan-anchors",
  "check-camera-switch",
  "check-trail-knock",
  "check-drawn-trail",
  "check-trail-underpass",
  "check-trail-shelf-run",
  "check-trail-course-contacts",
  "check-trail-shuffle",
  "check-cat-agility",
  "check-trail-ink",
  "check-trail-jitter",
  "check-running-takeoff",
  "check-cat-passage",
  "check-trail-curves",
  "check-trail-zigzag",
  "check-trail-surfaces",
  "check-trail-screen",
  "check-household",
  "check-household-welcome",
  "check-resident-scale",
  "check-cat-room-scale",
  "check-household-poses",
  "check-household-drawing",
  "check-household-bedtime",
  "check-household-layouts",
  "check-room-camera",
  "check-native-room",
  "check-operation-path",
  "check-number-line",
  "check-video-lifecycle",
  "check-room-activities",
  "check-cat-bedtime",
  "check-room-depth",
  "check-room-decoration-motion",
  "check-room-decoration-controls",
  "check-dev-decoration",
  "check-room-controls-transition",
  "check-native-menus",
  "check-app-icons",
  "check-cat-play",
  "check-pet-speech-anchor",
  "check-pet-speech-lifecycle",
  "check-store-expansion",
  "check-store-categories",
  "check-placement-bounds",
  "check-room-item-placement",
  "check-room-drag-performance",
  "check-room-performance",
  "check-room-picking",
  "check-weather-control",
  "check-curtains",
  "check-pet-stat-animation",
  "check-native-shadows",
  "check-wall-spotlights",
  "check-fridges",
  "check-item-interactions",
  "check-simple-graphics-layout",
  "check-puzzle-progress",
  "check-puzzle-objects",
  "check-cat-locomotion",
  "check-cat-shortcuts",
  "check-cat-route-contacts",
  "check-cat-head-motion",
  "check-cat-biomechanics",
  "check-cat-anatomy",
  "check-cat-muscles",
  "check-cat-body",
  "check-cat-cord",
  "check-cat-takeoff",
  "check-cat-spine",
  "check-cat-stepping",
  "check-room-activity-notice",
  "check-cat-turning",
  "check-cat-gaits",
  "check-cat-jumps",
  "check-cat-landing-walk",
  "check-rocking-chair-navigation",
  "check-furniture-perches",
  "check-furniture-transfers",
  "check-catalog-furniture-jumps",
  "check-close-furniture-jumps",
  "check-cat-tail-contact",
  "check-cat-expression",
  "check-cat-paw-contact",
  "check-sofa-ball-play",
  "check-cat-seat-naps",
  "check-cat-fluid-motion",
  "check-cat-exploration",
  "check-fraction-animation"
];

const suites = { core, extended, all: [...core, ...extended] };
const args = process.argv.slice(2);
const suite = args.find(arg => arg.startsWith('--suite='))?.slice(8) ?? 'core';
if (!Object.hasOwn(suites, suite) || args.some(arg => arg !== '--list' && !arg.startsWith('--suite='))) {
  console.error('Usage: node scripts/check-game.mjs [--suite=core|extended|all] [--list]');
  process.exit(1);
}
const checks = suites[suite];
if (args.includes('--list')) {
  console.log(checks.join('\n'));
} else {
  console.log(`Running ${checks.length} ${suite} game checks.`);
  for (const check of checks) {
    const started = Date.now();
    console.log(`Checking ${check}...`);
    const result = spawnSync(process.execPath, [`scripts/${check}.mjs`], { stdio: 'inherit' });
    if (result.error) console.error(result.error.message);
    if (result.status !== 0) process.exit(result.status ?? 1);
    console.log(`Passed ${check} (${((Date.now() - started) / 1000).toFixed(1)}s).`);
  }
}
