import type { Entity, FilamentAsset, NameComponentManager, Scene } from 'react-native-filament';

// Match the prop families in scripts/3d/game_cat.py. Its visibility keys
// collapse unused bones, but Filament still draws their skinned meshes.
const families = [
  { clips: ['eating'], names: /^(Bowl |Food |Spilled kibble )/ },
  { clips: ['box1', 'box2', 'box3', 'peekBox'], names: /^Box / },
  { clips: ['chaseBug'], names: /^Butterfly / },
  { clips: ['ballToss'], names: /^(Ball cream stripe|Coral play ball)/ },
  { clips: ['yarnRoll'], names: /^(Mint yarn ball|Loose yarn|Wound yarn)/ },
  { clips: ['featherChase'], names: /^(Chase feather|Feather ribbon)/ },
];

export function catPropGroups(asset: FilamentAsset, names: NameComponentManager, clips: Record<string, { index: number }>) {
  const groups = families.map(() => [] as Entity[]);
  for (const entity of asset.getRenderableEntities()) {
    const name = names.getEntityName(entity);
    if (!name?.endsWith(' Game prop')) continue;
    const index = families.findIndex(group => group.names.test(name));
    if (index >= 0) groups[index].push(entity);
  }
  const byClip = new Array<number>(Object.keys(clips).length).fill(0);
  families.forEach(({ clips: actions }, i) => {
    for (const name of actions) {
      if (clips[name]) byClip[clips[name].index] = 1 << i;
    }
  });
  return { groups, byClip, meal: byClip[clips.eating?.index] ?? 0 };
}

export function drawCatProps(scene: Scene, props: ReturnType<typeof catPropGroups>, previous: number, next: number) {
  'worklet';
  const changed = previous ^ next;
  for (let i = 0; i < props.groups.length; i++) {
    const bit = 1 << i;
    if (!(changed & bit)) continue;
    const entities = props.groups[i];
    if (!entities.length) continue;
    if (next & bit) scene.addEntities([...entities]);
    else scene.removeEntities([...entities]);
  }
}
