import { Circle, Group, LinearGradient, Oval, Path, RadialGradient, vec, type SkPath } from '@shopify/react-native-skia';
import { Ink, PuzzleColors, Quantity, Shape } from '@/constants/puzzle-theme';
import { objectMaterials } from '@/constants/puzzle-object-assets';
import type { DiagramIconTone } from './icons';

const { amber, teal, violet, sage, terracotta, coral } = objectMaterials;
const white = PuzzleColors.card;

// Draw on the same 64-unit artboard as other icons. The counting tray
// supplies the colour role and moves the object through the solution.
// The five seams meet the vertices of the football's centre panel.
const centre = vec(32, 32);
const panels = Array.from({ length: 5 }, (_, i) => [{ rotate: i * 2 * Math.PI / 5 }]);

export function Ball({ tone }: { tone: DiagramIconTone }) {
  const h = tone === 'secondary' ? violet : teal;
  return <Group origin={centre} transform={[{ rotate: -.22 }]}>
    <Circle cx={32} cy={32} r={29}>
      <RadialGradient c={vec(22, 16)} r={46} colors={[white, white, h.soft, h.light, h.grid]} positions={[0, .35, .71, .91, 1]} />
    </Circle>
    {panels.map((turn, i) => <Group key={i} origin={centre} transform={turn}>
      <Path path="M32 22 L32 11 M41 7 L49 8.5 M23 7 L15 8.5" color={h.edge} opacity={.65} style="stroke" strokeWidth={1.3} />
      <Path path="M32 12 L23 7 L25 4 Q32 1.8 39 4 L41 7 Z" color={h.edge} />
    </Group>)}
    <Path path="M32 21 L42.46 28.6 L38.47 40.9 H25.53 L21.54 28.6 Z">
      <LinearGradient start={vec(30, 21)} end={vec(36, 41)} colors={[h.grid, h.edge, h.onFill]} />
    </Path>
    <Circle cx={32} cy={32} r={29}>
      <RadialGradient c={vec(23, 16)} r={46} colors={[white + '40', white + '00', h.onFill + '00', h.onFill + '63']} positions={[0, .47, .67, 1]} />
    </Circle>
    <Circle cx={32} cy={32} r={28.7} style="stroke" strokeWidth={.85} color={h.edge} opacity={.64} />
  </Group>;
}

export function Mouse({ tone }: { tone: DiagramIconTone }) {
  const fur = tone === 'secondary' ? teal : violet;
  return <Group>
    <Path path="M19 40 C13 51 3 47 5 38 C6 33 12 30 7 25"
      color={coral.fill} style="stroke" strokeWidth={2.6} strokeCap="round" />
    <Oval x={14} y={48} width={39} height={5} color={Ink.text} opacity={.09} />
    <Oval x={19} y={44} width={11} height={7} color={coral.fill} />
    <Oval x={38} y={44} width={10} height={7} color={coral.fill} />
    <Circle cx={44} cy={21} r={8.6} color={fur.edge} />
    <Circle cx={44} cy={21} r={6.2} color={coral.fill} />
    <Path path="M12 39 C12 27 22 21 34 21 C47 20 49 32 57 35 Q59 37 56 40 C51 46 41 47 32 47 C22 47 12 46 12 39 Z">
      <RadialGradient c={vec(27, 24)} r={28} colors={[fur.soft, fur.light, fur.grid, fur.edge]} positions={[0, .4, .87, 1]} />
    </Path>
    <Path path="M55 35 Q60 36 56 40 C51 46 39 49 25 46 C40 46 39 40 47 37 Q51 35 55 35 Z" color={fur.soft} />
    <Circle cx={31.5} cy={21.5} r={10.8}>
      <LinearGradient start={vec(26, 10)} end={vec(37, 32)} colors={[fur.light, fur.fill, fur.edge]} />
    </Circle>
    <Circle cx={31.5} cy={21} r={7.8}>
      <RadialGradient c={vec(33, 24)} r={10} colors={[coral.light, coral.fill]} />
    </Circle>
    <Oval x={40.1} y={28} width={6.2} height={7.5} color={Ink.text} />
    <Circle cx={42.2} cy={30.15} r={1.1} color={white} />
    <Path path="M51 39 Q55 39 60 41 M49 40.5 Q53 42 56 46" color={Ink.text} opacity={.66} style="stroke" strokeWidth={1.05} strokeCap="round" />
    <Oval x={54} y={33} width={6} height={5.5} color={coral.fill} />
  </Group>;
}

export function Purse() {
  return <Group>
    <Path path="M25 19 Q20 17 16 6 Q23 2 32 6 Q42 1 49 6 Q46 14 39 19 C54 31 63 50 51 56 C43 61 19 61 12 55 C3 46 11 31 25 19Z">
      <RadialGradient c={vec(25, 30)} r={33} colors={[coral.light, terracotta.fill, amber.edge]} />
    </Path>
    <Path path="M20 17 Q32 20 44 17 Q48 20 43 23 Q35 26 21 23 Q18 21 20 17Z" color={terracotta.edge} />
    <Circle cx={32} cy={40} r={12} color={amber.fill} />
    <Circle cx={32} cy={40} r={8} color={amber.light} />
  </Group>;
}

const biscuit = 'M31 4 Q40 3 45 8 Q54 12 57 22 Q61 29 59 36 Q58 46 49 52 Q44 58 34 58 Q23 60 15 53 Q5 47 5 35 Q3 25 10 17 Q14 9 23 6 Z';
const chips = [[23, 16, 3.8], [41, 19, 3], [31, 31, 4.1], [16, 36, 3], [45, 37, 3.8], [28, 48, 2.8]];

export function Cookie({ index = 0 }: { index?: number }) {
  return <Group>
    <Circle cx={33} cy={34} r={30}>
      <RadialGradient c={vec(33, 34)} r={30} colors={[terracotta.edge + '88', terracotta.edge + '00']} positions={[.77, 1]} />
    </Circle>
    <Path path={biscuit} color={amber.edge} transform={[{ translateY: 2 }]} />
    <Path path={biscuit}>
      <RadialGradient c={vec(29, 27)} r={33} colors={[amber.light, amber.fill, terracotta.fill, amber.edge]} positions={[0, .66, .89, 1]} />
    </Path>
    <Group origin={centre} transform={[{ rotate: index * 2.4 }]}>
      {chips.map(([x, y, r]) => <Group key={y}>
        <Circle cx={x} cy={y + 1} r={r + .7} color={amber.soft} opacity={.55} />
        <Circle cx={x} cy={y} r={r} color={terracotta.edge} />
      </Group>)}
    </Group>
    <Path path="M11 27 Q14 15 24 11 M36 10 L38 11 M18 46 L20 47" color={amber.soft}
      opacity={.78} style="stroke" strokeWidth={2} strokeCap="round" />
  </Group>;
}

// Keep the centres on a ring so each cookie stays inside the rim.
export function plateCookies(diameter: number, plate: number, count: number) {
  const size = diameter * (count === 2 ? .42 : count === 3 ? .36 : count === 4 ? .32 : .28);
  const radius = diameter * (count === 2 ? .208 : count === 3 ? .23 : .253);
  const start = [.68, 1.08, .83][plate % 3];
  const cells = Array.from({ length: count }, (_, i) => ({
    x: (diameter - size) / 2 + radius * Math.cos(start + i * 2 * Math.PI / count),
    y: (diameter - size) / 2 - radius * Math.sin(start + i * 2 * Math.PI / count),
  }));
  return { size, cells };
}

export function Plate({ width, color }: { width: number; color: string }) {
  const selected = color !== Ink.tray;
  const rim = color === violet.light ? violet : teal;
  return <Group transform={[{ scale: width / 100 }]}>
    <Circle cx={50} cy={51} r={49}>
      <RadialGradient c={vec(50, 51)} r={49} colors={[Ink.text + '38', Ink.text + '00']} positions={[.9, 1]} />
    </Circle>
    <Circle cx={50} cy={50} r={47.5} color={selected ? rim.edge : teal.grid} />
    <Circle cx={50} cy={49} r={46.7}>
      <LinearGradient start={vec(27, 4)} end={vec(69, 92)}
        colors={selected ? [rim.light, rim.fill, rim.edge] : [teal.soft, white, teal.light]} />
    </Circle>
    <Circle cx={50} cy={49} r={43.7} style="stroke" strokeWidth={1.7} color={selected ? white : teal.grid} />
    <Circle cx={50} cy={49} r={39.8}>
      <LinearGradient start={vec(38, 11)} end={vec(63, 85)} colors={[rim.light, rim.soft, white, white]} positions={[0, .18, .46, 1]} />
    </Circle>
  </Group>;
}

// Clip every ingredient to the original wedge. Its hit area, seam and
// selection lift stay identical to the ones used by the fraction proof.
type SliceProps = { path: SkPath; size: number; filled: boolean; index: number; parts: number };
function Tomato() {
  return <>
    <Circle cx={100} cy={41} r={19} color={coral.edge} />
    <Circle cx={100} cy={41} r={17} color={coral.fill} />
    {panels.map((turn, i) => <Oval key={i} x={98} y={28} width={4} height={9} color={amber.soft} origin={vec(100, 41)} transform={turn} />)}
  </>;
}

function Basil() {
  return <>
    <Path path="M100 58 Q77 55 84 36 Q105 37 100 58Z" color={sage.edge} />
    <Path path="M100 58 Q99 36 118 36 Q120 55 100 58Z" color={sage.fill} />
  </>;
}

export function RemainingPizzaSlice(props: SliceProps) {
  return <PizzaSlice {...props} topping="mixed" />;
}

export function PizzaSlice({ path, size, index, parts, filled, topping }: SliceProps & { topping?: 'olive' | 'tomato' | 'mixed' }) {
  const theta = (index + .5) * 2 * Math.PI / parts;
  const toppingsPerSlice = Math.max(1, Math.round(8 / parts));
  return <Group clip={path}>
    <Group transform={[{ scale: size / 200 }]}>
      <Circle cx={100} cy={100} r={100}>
        <RadialGradient c={vec(100, 100)} r={100} colors={[terracotta.edge, amber.light, amber.fill, terracotta.fill]}
          positions={[.78, .87, .96, 1]} />
      </Circle>
      <Circle cx={100} cy={100} r={83}>
        <LinearGradient start={vec(40, 12)} end={vec(130, 180)} colors={[coral.light, coral.fill, terracotta.fill]} />
      </Circle>
      <Group origin={vec(100, 100)} transform={[{ rotate: theta }]}>
        <Oval x={84} y={5} width={19} height={4.5} color={amber.soft} opacity={.82} />
        <Oval x={124} y={11} width={7} height={4} color={amber.edge} opacity={.4} />
        <Circle cx={60} cy={19} r={2.8} color={amber.edge} opacity={.48} />
        {filled ? <>
          <Circle cx={100} cy={100} r={77}>
            <LinearGradient start={vec(87, 22)} end={vec(86, 104)} colors={[amber.fill, PuzzleColors.rewardSurface]} />
          </Circle>
          <Path path="M74 39 C80 24 83 21 91 23 S105 22 107 30 Q111 37 74 39Z" color={amber.fill} />
          <Circle cx={74} cy={48} r={6} color={amber.soft} />
          <Circle cx={118} cy={73} r={5} color={amber.light} />
          <Circle cx={134} cy={53} r={8} color={amber.soft} />
          <Circle cx={89} cy={74} r={3.5} color={amber.light} />
        </> : <>
          <Oval x={59} y={44} width={16} height={9} color={coral.light} opacity={.44} />
          <Circle cx={125} cy={62} r={5} color={coral.light} opacity={.45} />
          <Circle cx={81} cy={75} r={3} color={coral.light} opacity={.4} />
        </>}
        {filled && topping === 'olive' && <>
          <Circle cx={101} cy={40} r={11} color={Ink.text} />
          <Circle cx={101} cy={40} r={4.5} color={amber.light} />
          <Circle cx={90} cy={64} r={7} color={Ink.text} />
          <Circle cx={90} cy={64} r={3} color={amber.soft} />
        </>}
        {filled && topping === 'tomato' && <Tomato />}
        {!topping && <Basil />}
      </Group>
      {/* Keep the toppings at the same scale on halves and eighths. Only the white cuts divide slices. */}
      {topping === 'mixed' && Array.from({ length: toppingsPerSlice }, (_, offset) => {
        const i = index * toppingsPerSlice + offset;
        const angle = (i + .5) * 2 * Math.PI / (toppingsPerSlice * parts);
        return <Group key={i} origin={vec(100, 100)} transform={[{ rotate: angle }]}>
          {i % 2 ? <Basil /> : <Tomato />}
        </Group>;
      })}
    </Group>
  </Group>;
}

export function CakeSlice({ path, size, index, parts, filled }: SliceProps) {
  return <Group clip={path}>
    <Group transform={[{ scale: size / 200 }]}>
      <Circle cx={100} cy={100} r={100}>
        <RadialGradient c={vec(100, 100)} r={100} colors={filled
          ? [white, coral.light, coral.fill, coral.edge]
          : [amber.soft, amber.light, amber.fill, amber.edge]} positions={[0, .8, .93, 1]} />
      </Circle>
      <Group origin={vec(100, 100)} transform={[{ rotate: index * 2 * Math.PI / parts }]}>
        {Array.from({ length: 8 }, (_, i) => {
          const angle = (i + .5) * 2 * Math.PI / (8 * parts);
          return <Circle key={i} cx={100 + 86 * Math.sin(angle)} cy={100 - 86 * Math.cos(angle)} r={5} color={white} opacity={.88} />;
        })}
      </Group>
      {filled && <Group origin={vec(100, 100)} transform={[{ rotate: (index + .5) * 2 * Math.PI / parts }]}>
        <Circle cx={100} cy={38} r={20} color={white}/>
        <Path path="M104 35 Q109 15 124 17 Q124 34 104 35Z" color={sage.fill}/>
        <Circle cx={98} cy={39} r={14}>
          <RadialGradient c={vec(93, 33)} r={22} colors={[coral.light, coral.fill, coral.edge]} />
        </Circle>
        <Circle cx={93} cy={34} r={3} color={white} />
      </Group>}
    </Group>
  </Group>;
}

export function PlainSlice({ path, filled }: SliceProps) {
  return <Path path={path} color={filled ? Quantity.teal.fill : Shape.empty} />;
}

export function OliveSlice(props: SliceProps) {
  return <PizzaSlice {...props} topping="olive" />;
}

export function TomatoSlice(props: SliceProps) {
  return <PizzaSlice {...props} topping="tomato" />;
}

export function CookieSlice({ size, path, filled }: SliceProps) {
  return <Group clip={path}>
    <Group transform={[{ scale: size / 64 }]}>
      <Circle cx={32} cy={32} r={32}>
        <RadialGradient c={vec(32, 32)} r={32} colors={[amber.light, amber.fill, terracotta.edge]} positions={[0, .87, 1]} />
      </Circle>
      {chips.map(([x, y, r]) => <Circle key={y} cx={x} cy={y} r={r} color={terracotta.edge} />)}
      {!filled && <Circle cx={32} cy={32} r={32} color={white} opacity={.69} />}
    </Group>
  </Group>;
}

export function GardenSlice({ path, size, index, parts, filled }: SliceProps) {
  return <Group clip={path}>
    <Group transform={[{ scale: size / 200 }]}>
      <Circle cx={100} cy={100} r={100} color={terracotta.light}>
        {filled && <RadialGradient c={vec(100, 100)} r={100} colors={[sage.light, sage.fill, sage.edge]} positions={[0, .85, 1]} />}
      </Circle>
      {filled && <Group origin={vec(100, 100)} transform={[{ rotate: (index + .5) * 2 * Math.PI / parts }]}>
        <Path path="M100 78 Q86 76 86 61 Q98 61 100 72 Q102 61 114 61 Q114 76 100 78Z" color={sage.edge} />
        {panels.map((turn, i) => <Oval key={i} x={94} y={20} width={12} height={21}
          color={white} origin={vec(100, 39)} transform={turn} />)}
        <Circle cx={100} cy={39} r={8} color={amber.fill} />
      </Group>}
    </Group>
  </Group>;
}

export function CocoaSlice({ path, size, filled }: SliceProps) {
  return <Path path={path} color={terracotta.light}>
    {filled && <RadialGradient c={vec(size / 2, size / 2)} r={size / 2} positions={[0, .86, 1]} colors={[terracotta.fill, '#965337', terracotta.edge]} />}
  </Path>;
}
