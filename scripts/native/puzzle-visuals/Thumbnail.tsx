import { finishes } from '@/components/puzzle/art/finishes';
import { Canvas, Circle, Group, LinearGradient, vec, Path, RoundedRect } from '@shopify/react-native-skia';
import { StyleSheet, View } from 'react-native';
import { TappableFractionPie } from '@/components/puzzle/fraction/TappableFractionPie';
import { FullnessPicture } from '@/components/puzzle/everyday/FullnessPicture';
import { PuzzleArtContext, type PuzzleArt } from '@/components/puzzle/kit/PuzzleArt';
import { Ink, Quantity } from '@/constants/puzzle-theme';
import { BottleRow } from '@/components/puzzle/bridge/Bottle';
import { PuzzleText } from '@/components/puzzle/PuzzleText';
import { UnitRun } from '@/components/puzzle/kit/UnitRun';
import { Cup, Apple, Balloon, Book, Chair, Cupcake, Guest, Leaf, Plant, Ribbon, Shell, Star } from '@/components/puzzle/art/illustrations';
import { ClockFace, Coin, Glass, Handle } from '@/components/puzzle/art/details';
import { Machine, Note } from '@/components/puzzle/art/instruments';
import type { examples } from './examples';
import { Ball, Cookie, Mouse, Plate, plateCookies } from '@/components/puzzle/art/objects';

const pair = plateCookies(102, 0, 2);

export function Thumbnail({ name, art }: { name: typeof examples[number]['key']; art: PuzzleArt }) {
  switch (name) {
    case 'bowl':
    case 'milk': return <FullnessPicture model={{ vessel: name === 'bowl' ? 'bowl' : 'glass', liquid: 'milk', levels: [name === 'bowl' ? 0 : 1], label: '' }} />;
    case 'note': return <View style={styles.pair}><Note label="5 €" /><Coin size={38} value={2} /></View>;
    case 'claim': return <View style={styles.pair}>
      <Canvas style={styles.icon}><Book tone="primary" /></Canvas>
      <Canvas style={styles.icon}><Book tone="secondary" /></Canvas>
    </View>;
    case 'sale': return <View style={styles.pair}>
      <Canvas style={styles.icon}><Book tone="primary" /></Canvas>
      <PuzzleText style={styles.tagText}>−50%</PuzzleText>
    </View>;
    case 'portions': return <Canvas style={styles.objects}>
      <Cup tone="primary" />
      <Group transform={[{ translateX: 60 }]}><Cup tone="secondary" /></Group>
    </Canvas>;
    case 'slice': return <PuzzleArtContext.Provider value={art}>
      <TappableFractionPie size={90} denominator={2} shaded={1} />
    </PuzzleArtContext.Provider>;
    case 'plot': return <UnitRun count={9} columns={3} filled={1} width={90} height={90} />;
    case 'tape': return <View style={styles.frame} />;
    case 'route':
    case 'pairs':
    case 'sign': return <View style={styles.pair}>
      {({ route: ['4', '+6', '×2'], pairs: ['7', '+', '3'], sign: ['5', '?', '4'] }[name]).map(n =>
        <View key={n} style={[styles.digit, n === '?' && styles.tag]}>
          <PuzzleText adjustsFontSizeToFit numberOfLines={1} style={styles.number}>{n}</PuzzleText>
        </View>)}
    </View>;
    case 'percent': return <View style={styles.pair}>
      <View style={styles.percent} />
      <View style={[styles.percent, { backgroundColor: Quantity.teal.soft }]}><PuzzleText style={styles.tagText}>50%</PuzzleText></View>
    </View>;
    case 'tally': return <Canvas style={styles.objects}>
      <Path path="M29 17 V55 M51 17 V55 M73 17 V55 M95 17 V55 M18 51 L106 21" style="stroke" strokeWidth={7} strokeCap="round" color={Quantity.teal.edge} />
    </Canvas>;
    case 'split': return <View style={styles.pair}>
      <View style={[styles.ten, finishes.rod]} />
      <PuzzleText style={styles.tagText}>→</PuzzleText>
      <UnitRun width={66} height={34} count={10} columns={5} hue="violet" />
    </View>;
    case 'half': return <View style={styles.line}>
      <View style={styles.half} />
      <View style={styles.thumb} />
    </View>;
    case 'pizza': return <PuzzleArtContext.Provider value={art}>
      <TappableFractionPie size={90} denominator={4} shaded={2} />
    </PuzzleArtContext.Provider>;
    case 'jump': return <Canvas style={styles.objects}>
      <RoundedRect x={5} y={47} width={114} height={8} r={4} color={Quantity.teal.fill} />
      {[7, 62, 117].map(x => <Circle key={x} cx={x} cy={51} r={6} color={Quantity.teal.fill} />)}
      <Path path="M7 51 Q34 -13 62 51 Q90 -13 117 51" style="stroke" strokeWidth={6} strokeCap="round" color={Quantity.violet.fill} />
      <Circle cx={62} cy={53} r={13} color={Quantity.teal.edge} />
      <Circle cx={62} cy={50} r={13} color={Quantity.teal.fill} />
    </Canvas>;
    case 'coins': return <View style={styles.pair}><Coin value={2} size={55} /><Coin value={5} size={55} /></View>;
    case 'jug': return <View style={styles.pitcher}>
      <Handle left={44} top={15} height={48} />
      <View style={styles.jar}><View style={styles.water} /><Glass width={65} /></View>
      <View style={styles.rim} />
    </View>;
    case 'clock': return <Canvas style={styles.clock}><Group transform={[{ scale: .4 }]}>
      <ClockFace />
      <RoundedRect x={114} y={71} width={12} height={54} r={6} color={Ink.text} origin={{ x: 120, y: 120 }} transform={[{ rotate: -1.05 }]} />
      <RoundedRect x={115} y={43} width={10} height={80} r={5} color={Quantity.teal.edge} origin={{ x: 120, y: 120 }} transform={[{ rotate: 1.05 }]} />
      <Circle cx={120} cy={120} r={10} color={Ink.text} />
    </Group></Canvas>;
    case 'plates': return <Canvas style={{ width: 102, height: 102 }}>
      <Plate width={102} color={Ink.tray} />
      {pair.cells.map(({ x, y }, i) => <Group key={x} transform={[{ translateX: x }, { translateY: y }, { scale: pair.size / 64 }]}><Cookie index={i} /></Group>)}
    </Canvas>;
    case 'balls':
    case 'mice': {
      const ObjectArt = name === 'balls' ? Ball : Mouse;
      return <Canvas style={styles.objects}>
        <Group transform={[{ translateY: 11 }, { scale: .88 }]}><ObjectArt tone="primary" /></Group>
        <Group transform={[{ translateX: 52 }, { scale: 1.1 }]}><ObjectArt tone={name === 'balls' ? 'secondary' : 'primary'} /></Group>
      </Canvas>;
    }
    case 'cake': return <PuzzleArtContext.Provider value={art}>
      <TappableFractionPie size={90} denominator={4} shaded={2} />
    </PuzzleArtContext.Provider>;
    case 'bottles': return <BottleRow count={2} size={86} />;
    case 'chocolate': return <View style={styles.pair}>{[true, false].map(filled =>
      <View key={String(filled)} style={[styles.square, filled ? finishes.chocolate : finishes.chocolateGuide]}>
        <View style={finishes.inlay} />
      </View>)}</View>;
    case 'machine': return <View style={styles.objects}><Machine /></View>;
    case 'area': return <UnitRun count={6} columns={3} filled={4} width={110} height={72} />;
    case 'order': return <View style={styles.pair}>{[2, 1, 3].map(n =>
      <View key={n} style={styles.digit}><PuzzleText style={styles.number}>{n}</PuzzleText></View>)}</View>;
    case 'balance': return <Canvas style={styles.objects}>
      <Path path="M48 66 L62 39 L76 66Z M6 20 Q12 48 52 20Z M72 20 Q112 48 118 20Z" color={Quantity.teal.fill} />
      <Path path="M6 20 H52 M72 20 H118 M29 29 V43 H95 V29 M43 66 H81" style="stroke" strokeWidth={6} strokeCap="round" color={Quantity.teal.edge} />
      <Circle cx={62} cy={43} r={10} color={Quantity.violet.fill} />
    </Canvas>;
    case 'polygon': return <Canvas style={styles.objects}>
      <Path path="M62 2 L98 28 L84 70 H40 L26 28Z">
        <LinearGradient start={vec(48, 0)} end={vec(78, 70)} colors={[Quantity.teal.light, Quantity.teal.fill, Quantity.teal.edge]} />
      </Path>
    </Canvas>;
    case 'layers': return <Canvas style={styles.objects}>
      <Path path="M25 15 L87 29 V70 L25 55Z" color={Quantity.teal.light} />
      <Path path="M25 15 L43 1 L105 15 L87 29Z" color={Quantity.teal.soft} />
      <Path path="M87 29 L105 15 V56 L87 70Z" color={Quantity.violet.light} />
      <Path path="M25 35 L87 49 L105 35 M56 63 V22 L74 8 M25 15 L87 29 L105 15 M87 29 V70" color={Quantity.teal.edge} style="stroke" strokeWidth={1.5} />
    </Canvas>;
    case 'decimal': return <View style={styles.rods}>{Array.from({ length: 10 }, (_, i) =>
      <View key={i} style={[styles.rod, { backgroundColor: i < 4 ? Quantity.teal.fill : Quantity.teal.soft }]} />)}</View>;
    case 'blocks': return <View style={styles.pair}>
      <View style={[styles.ten, finishes.rod]} />
      <UnitRun width={80} height={32} count={10} columns={5} hue="amber" />
    </View>;
    case 'sharing': return <Canvas style={styles.objects}>{[0, 1, 2].map(n =>
      <Group key={n} transform={[{ translateX: n * 41 }, { translateY: n === 1 ? 2 : 29 }, { scale: .65 }]}><Shell tone="primary" /></Group>)}</Canvas>;
    case 'budget': return <View style={styles.pair}><Canvas style={styles.icon}><Chair tone="primary" /></Canvas><Coin value={50} size={48} /></View>;
    case 'bakery':
    case 'patterns':
    case 'fruit': {
      const First = name === 'patterns' ? Star : name === 'bakery' ? Cupcake : Apple;
      const Second = name === 'patterns' ? Shell : Apple;
      return <Canvas style={styles.objects}>
        <Group transform={[{ translateY: 3 }]}><First tone="primary" /></Group>
        <Group transform={[{ translateX: 60 }, { translateY: 9 }, { scale: .94 }]}><Second tone={name === 'fruit' ? 'secondary' : 'primary'} /></Group>
      </Canvas>;
    }
    default: {
      const Icon = { shells: Shell, flowers: Plant, bows: Ribbon, books: Book, leaves: Leaf, chairs: Chair, balloons: Balloon, children: Guest }[name];
      return <Canvas style={styles.large}><Group transform={[{ scale: 1.375 }]}><Icon tone="primary" /></Group></Canvas>;
    }
  }
}

const styles = StyleSheet.create({
  tag: { paddingHorizontal: 5, paddingVertical: 6, backgroundColor: Quantity.amber.light, borderRadius: 9 },
  tagText: { color: Ink.text, fontSize: 18, fontWeight: '900' },
  frame: { width: 106, height: 58, borderRadius: 8, backgroundColor: Quantity.teal.light, borderWidth: 5, borderColor: Quantity.teal.edge },
  percent: { width: 58, height: 38, backgroundColor: Quantity.teal.fill, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  line: { width: 118, height: 12, borderRadius: 6, backgroundColor: Quantity.teal.light, justifyContent: 'center', alignItems: 'center' },
  half: { position: 'absolute', left: 0, width: 60, height: 12, borderRadius: 6, backgroundColor: Quantity.teal.fill },
  thumb: { height: 26, width: 26, borderRadius: 13, backgroundColor: Quantity.violet.fill },
  rods: { flexDirection: 'row', gap: 2 },
  rod: { width: 10, height: 68, borderRadius: 3 },
  ten: { width: 18, height: 72, borderRadius: 4, backgroundColor: Quantity.teal.fill },
  icon: { width: 64, height: 64 },
  large: { width: 88, height: 88 },
  number: { color: Ink.text, fontSize: 24, fontWeight: '800', textAlign: 'center', lineHeight: 44 },
  digit: { width: 34, backgroundColor: Quantity.teal.fill, borderRadius: 8, overflow: 'hidden' },
  square: { width: 54, height: 56, borderRadius: 8 },
  clock: { width: 96, height: 96 },
  objects: { width: 124, height: 72 },
  pair: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  pitcher: { width: 90, height: 82 },
  jar: { width: 65, height: 82, borderRadius: 9, backgroundColor: Quantity.teal.soft, overflow: 'hidden', justifyContent: 'flex-end' },
  water: { height: 50, backgroundColor: Quantity.teal.fill },
  rim: { position: 'absolute', width: 73, left: -4, height: 5, borderRadius: 3, backgroundColor: Quantity.teal.edge },
});
