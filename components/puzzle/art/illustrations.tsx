import { Circle, Group, LinearGradient, Path, RadialGradient, RoundedRect, vec } from '@shopify/react-native-skia';
import { Ink, PuzzleColors } from '@/constants/puzzle-theme';
import { objectMaterials } from '@/constants/puzzle-object-assets';
import type { DiagramIconTone } from './icons';

// One 64 × 64 drawing serves the gallery, counters, draggable pieces and solution.
// The second group keeps its violet hue when moving between trays.
type Piece = { tone: DiagramIconTone; index?: number };
const { teal, violet, amber, coral, sage, terracotta } = objectMaterials;
const white = PuzzleColors.card;
type Pigment = { light: string; fill: string; edge: string };
const ink = Ink.text;

function Paint({ h, x = 20, y = 12, r = 51 }: { h: Pigment; x?: number; y?: number; r?: number }) {
  return <RadialGradient c={vec(x, y)} r={r} colors={[h.light, h.fill, h.edge]} positions={[0, .66, 1]} />;
}

function Stripe({ h }: { h: Pigment }) {
  return <LinearGradient start={vec(6, 8)} end={vec(54, 59)} colors={[h.light, h.fill, h.edge]} positions={[0, .48, 1]} />;
}

export function Shell({ tone }: Piece) {
  const h = tone === 'secondary' ? violet : coral;
  return <Group>
    <Path path="M25 47 L20 55 Q32 60 44 55 L39 47Z" color={h.edge} />
    <Path path="M23 52 Q18 53 15 46 C3 43 0 25 10 23 Q10 13 20 14 Q23 6 32 9 Q41 6 44 14 Q54 13 54 23 C64 25 61 43 49 46 Q46 53 41 52 Q32 56 23 52Z">
      <LinearGradient start={vec(24, 8)} end={vec(31, 56)} colors={[h.light, h.fill, h.edge]} positions={[0, .6, 1]} />
    </Path>
    {[-2,-1,0,1,2].map(n => <Group key={n} origin={vec(32, 52)} transform={[{ rotate: .39 * n }]}>
      <Path path="M32 50 Q21 12 32 11 Q42 13 32 50Z">
        <LinearGradient start={vec(26, 22)} end={vec(38, 22)} colors={[h.fill, h.light, h.fill]} />
      </Path>
    </Group>)}
    <Path path="M24 51 Q32 55 40 51" color={h.light} style="stroke" strokeCap="round" strokeWidth={2} />
  </Group>;
}

export const starPath = 'M28 8 Q32 1 36 8 L42 21 L56 23 Q64 24 58 30 L48 40 L50 54 Q51 61 44 57 L32 51 L20 57 Q13 61 14 54 L16 40 L6 30 Q0 24 8 23 L22 21Z';

export function Star({ tone }: Piece) {
  const h = tone === 'secondary' ? violet : amber;
  return <Group>
    <Path path={starPath} transform={[{ translateY: 2 }]} color={h.edge} />
    <Path path={starPath}><Paint h={h} x={24} y={16} r={55} /></Path>
    <Path path="M11 27 L24 25 L31 12" color={white} opacity={.75} style="stroke" strokeWidth={3} strokeCap="round" strokeJoin="round" />
  </Group>;
}

export function Apple({ tone }: Piece) {
  const h = tone === 'secondary' ? violet : coral;
  return <Group>
    <Path path="M31 22 Q33 12 27 6" color={terracotta.edge} style="stroke" strokeWidth={4} strokeCap="round" />
    <Path path="M32 15 Q35 1 51 4 Q47 18 32 15Z"><Stripe h={sage} /></Path>
    <Path path="M32 20 C10 8 0 30 12 50 Q21 64 32 57 Q43 64 52 50 C64 30 54 8 32 20Z">
      <Paint h={h} x={21} y={24} r={39} />
    </Path>
    <Path path="M15 33 Q15 25 22 24" color={white} opacity={.7} style="stroke" strokeWidth={4} strokeCap="round" />
  </Group>;
}

export function Cupcake({ tone }: Piece) {
  const h = tone === 'secondary' ? violet : teal;
  return <Group>
    <Path path="M9 34 L55 34 L50 56 Q49 60 44 60 H20 Q15 60 14 56Z"><Stripe h={h} /></Path>
    <Path path="M20 40 L23 54 M32 41 V55 M44 40 L41 54" color={h.light} style="stroke" strokeWidth={3} strokeCap="round" />
    <Path path="M10 37 Q0 28 15 23 Q11 15 26 13 Q36 10 35 5 Q46 8 44 15 Q55 16 51 24 Q64 28 54 37 Q41 43 31 37 Q19 43 10 37Z">
      <LinearGradient start={vec(22, 9)} end={vec(33, 41)} colors={[white, coral.light, coral.fill]} />
    </Path>
    <Path path="M15 24 Q34 29 48 19" style="stroke" color={white} strokeWidth={3.5} strokeCap="round" opacity={.8} />
    <Circle cx={30} cy={10} r={6}><Paint h={coral} x={28} y={6} r={10}/></Circle>
  </Group>;
}

export function Balloon({ tone }: Piece) {
  const h = tone === 'secondary' ? violet : coral;
  return <Group>
    <Path path="M32 46 C21 51 43 54 31 61" color={ink} opacity={.68} style="stroke" strokeWidth={2.2} strokeCap="round" />
    <Path path="M32 39 L26 49 Q32 51 38 49Z" color={h.edge} />
    <Path path="M32 45 C18 45 4 21 18 9 C25 1 39 1 46 9 C60 21 46 45 32 45Z"><Paint h={h} x={22} y={11} r={36} /></Path>
    <Path path="M20 19 Q20 13 26 11" color={white} opacity={.8} style="stroke" strokeWidth={3.5} strokeCap="round" />
  </Group>;
}

export function Ribbon({ tone }: Piece) {
  const h = tone === 'secondary' ? violet : teal;
  return <Group>
    {[1, -1].map(side => <Group key={side} origin={vec(32, 32)} transform={[{ scaleX: side }]}>
      <Path path="M30 27 L11 53 L20 52 L25 59 L34 31Z"><Stripe h={h} /></Path>
      <Path path="M32 24 Q11 5 7 11 Q1 24 7 40 Q11 46 32 31Z"><Paint h={h} x={11} y={14} r={28} /></Path>
      <Path path="M27 29 Q7 27 11 38 Q15 41 27 29Z" color={h.onFill} />
    </Group>)}
    <RoundedRect x={24} y={19} width={16} height={18} r={6}><Paint h={h} x={29} y={22} r={15} /></RoundedRect>
  </Group>;
}

export function Leaf({ tone }: Piece) {
  const h = tone === 'secondary' ? violet : sage;
  return <Group>
    <Path path="M12 48 C1 16 28 7 57 6 C58 33 47 61 15 51Z"><Paint h={h} x={24} y={13} r={41} /></Path>
    <Path path="M14 49 Q29 30 57 6 Q56 59 14 49Z" color={h.edge} opacity={.3} />
    <Path path="M7 56 Q21 39 46 18 M21 41 L21 28 M21 41 L35 41 M33 29 L33 19 M33 29 L44 29"
      color={h.light} style="stroke" strokeWidth={2.7} strokeJoin="round" strokeCap="round" />
  </Group>;
}

export function Plant({ tone }: Piece) {
  const h = tone === 'secondary' ? violet : terracotta;
  return <Group>
    <Path path="M32 40 L32 18" style="stroke" strokeWidth={4} color={sage.edge} />
    <Path path="M32 35 Q12 38 8 21 Q28 20 32 35Z M33 34 Q36 18 56 20 Q51 37 33 34Z"><Paint h={sage} x={20} y={18} r={34}/></Path>
    {panels.map((turn, i) => <Group key={i} origin={vec(32, 16)} transform={turn}>
      <Circle cx={32} cy={9} r={6.6} color={coral.fill}/>
    </Group>)}
    <Circle cx={32} cy={16} r={6}><Paint h={amber} x={30} y={12} r={10}/></Circle>
    <Path path="M14 37 H50 L46 56 Q45 60 41 60 H23 Q19 60 18 56Z"><Stripe h={h}/></Path>
    <RoundedRect x={11} y={34} width={42} height={9} r={4}><LinearGradient start={vec(25,34)} end={vec(25,44)} colors={[h.light,h.fill,h.edge]} /></RoundedRect>
  </Group>;
}
const panels = Array.from({ length: 5 }, (_, i) => [{ rotate: i * Math.PI * .4 }]);

export function Book({ tone }: Piece) {
  const h = tone === 'secondary' ? violet : teal;
  return <Group origin={vec(32, 32)} transform={[{ rotate: -.17 }]}>
    <RoundedRect x={10} y={8} width={44} height={50} r={6} color={h.edge} />
    <RoundedRect x={14} y={40} width={39} height={15} r={4} color={amber.soft} />
    <Path path="M18 51 H51" color={amber.light} style="stroke" strokeWidth={2} />
    <RoundedRect x={10} y={6} width={44} height={41} r={5}><Paint h={h} /></RoundedRect>
    <Path path="M17 7 V46" style="stroke" strokeWidth={3} color={h.edge} opacity={.65} />
    <RoundedRect x={24} y={16} width={23} height={8} r={2} color={white} opacity={.9} />
    <Path path="M37 47 H45 V61 L41 58 L37 61Z" color={coral.fill} />
  </Group>;
}

export function Chair({ tone }: Piece) {
  const h = tone === 'secondary' ? violet : amber;
  return <Group>
    <Path path="M16 17 V35 M48 17 V35 M17 42 L13 58 M47 42 L51 58" color={terracotta.edge} style="stroke" strokeWidth={5} strokeCap="round" />
    <RoundedRect x={10} y={5} width={44} height={23} r={7}><Paint h={h} r={36}/></RoundedRect>
    <Path path="M12 32 Q13 30 18 30 H46 Q51 30 52 32 L58 42 Q59 48 53 48 H11 Q5 48 6 42Z" color={h.edge} />
    <Path path="M12 32 Q13 30 18 30 H46 Q51 30 52 32 L58 42 Q57 44 53 44 H11 Q7 44 6 42Z"><Paint h={h} x={23} y={31} r={33} /></Path>
  </Group>;
}

export function Parcel({ tone }: Piece) {
  const h = tone === 'secondary' ? violet : amber;
  return <Group>
    <Path path="M6 17 L32 6 L58 17 L32 29Z" color={h.light}/>
    <Path path="M6 17 L32 28 V60 L6 48Z"><Stripe h={h} /></Path>
    <Path path="M32 28 L58 17 V48 L32 60Z" color={h.edge} />
    <Path path="M16 13 L23 10 L49 21 V34 L42 37 V24Z" color={coral.light} />
    <Path path="M11 33 L22 38 V44 L11 39Z" color={white} />
  </Group>;
}

export function Guest({ tone }: Piece) {
  const h = tone === 'secondary' ? violet : teal;
  return <Group>
    <Path path="M10 55 Q10 33 32 33 Q54 33 54 55 Q54 59 49 59 H15 Q10 59 10 55Z"><Paint h={h} x={21} y={36} r={31} /></Path>
    <Circle cx={32} cy={22} r={16}><Paint h={terracotta} x={27} y={15} r={26} /></Circle>
    <Path path="M16 25 C7 3 35 -2 43 9 Q54 10 48 25 L42 16 Q32 22 22 17Z" color={terracotta.edge} />
    <Circle cx={26} cy={25} r={1.8} color={ink}/><Circle cx={38} cy={25} r={1.8} color={ink}/>
    <Path path="M29 31 Q32 34 35 31" style="stroke" color={terracotta.edge} strokeWidth={1.7} strokeCap="round"/>
  </Group>;
}

export function Token({ tone }: Piece) {
  const h = tone === 'secondary' ? violet : amber;
  return <Group>
    <Circle cx={32} cy={34} r={27} color={h.edge}/>
    <Circle cx={32} cy={30} r={27}><Paint h={h} r={53} /></Circle>
    <Circle cx={32} cy={30} r={21} color={h.edge} style="stroke" strokeWidth={2} opacity={.68}/>
    <Group origin={vec(32,32)} transform={[{ scale: .54 }]}><Star tone={tone} /></Group>
  </Group>;
}

export function Carriage({ tone }: Piece) {
  const h = tone === 'secondary' ? violet : teal;
  return <Group>
    <RoundedRect x={4} y={12} width={56} height={35} r={8}><Paint h={h} /></RoundedRect>
    <RoundedRect x={3} y={9} width={58} height={7} r={3.5} color={h.edge} />
    <RoundedRect x={5} y={36} width={54} height={4} r={2} color={amber.light} />
    {[11, 34].map(x => <Group key={x}>
      <RoundedRect x={x} y={19} width={19} height={13} r={3} color={white} />
      <Circle cx={x + 9} cy={48} r={8} color={ink} />
      <Circle cx={x + 9} cy={48} r={4} color={h.light} />
    </Group>)}
  </Group>;
}

export function Bear({ tone }: Piece) {
  const h = tone === 'secondary' ? violet : terracotta;
  return <Group>
    {[14, 50].map(x => <Group key={x}>
      <Circle cx={x} cy={16} r={11}><Paint h={h} x={x - 3} y={12} r={18} /></Circle>
      <Circle cx={x} cy={16} r={6} color={h.edge} />
    </Group>)}
    <RoundedRect x={7} y={11} width={50} height={47} r={21}><Paint h={h} /></RoundedRect>
    <RoundedRect x={17} y={34} width={30} height={20} r={10} color={amber.soft} />
    {[21, 43].map(x => <Circle key={x} cx={x} cy={29} r={3.4} color={ink} />)}
    <RoundedRect x={26} y={35} width={12} height={8} r={4} color={ink} />
    <Path path="M32 41 V45 Q28 50 25 46 M32 45 Q36 50 39 46" color={ink} style="stroke" strokeWidth={2} strokeCap="round" />
  </Group>;
}

export function Cup({ tone }: Piece) {
  const h = tone === 'secondary' ? violet : teal;
  return <Group>
    <RoundedRect x={34} y={21} width={24} height={21} r={10} style="stroke" strokeWidth={6} color={h.edge} />
    <Path path="M5 17 H48 L46 40 Q44 54 28 54 H24 Q9 54 7 39Z"><Stripe h={h} /></Path>
    <RoundedRect x={5} y={11} width={43} height={12} r={6} color={h.light} />
    <RoundedRect x={9} y={14} width={35} height={7} r={3.5} color={terracotta.edge} />
    <Path path="M12 27 L14 38 Q15 42 17 43" style="stroke" strokeCap="round" strokeWidth={3} opacity={.75} color={white} />
  </Group>;
}

export function WaterBottle({ tone }: Piece) {
  const h = tone === 'secondary' ? violet : teal;
  return <Group>
    <Path path="M24 10 H40 V17 Q49 23 49 31 V55 Q49 60 43 60 H21 Q15 60 15 55 V31 Q15 23 24 17Z"><Stripe h={h} /></Path>
    <RoundedRect x={22} y={4} width={20} height={9} r={3} color={h.edge} />
    <RoundedRect x={15} y={28} width={34} height={22} r={1} color={h.edge} />
    <Path path="M32 30 Q26 38 26 41 A6 6 0 0 0 38 41 Q38 38 32 30" color={white} />
  </Group>;
}

function Currency({ cents = false }: { cents?: boolean }) {
  const h = cents ? amber : teal;
  return <Group>
    <Circle cx={32} cy={34} r={28} color={h.edge} />
    <Circle cx={32} cy={30} r={28}><Paint h={h} /></Circle>
    <Circle cx={32} cy={30} r={22} color={h.light} />
    <Path path={cents ? 'M41 23 A11 11 0 1 0 41 38 M33 15 V46'
      : 'M42 19 C21 7 17 54 42 41 M19 26 H37 M19 34 H35'} color={h.edge} style="stroke" strokeWidth={4} strokeCap="round" />
  </Group>;
}
export function Euro() { return <Currency />; }
export function Cent() { return <Currency cents />; }
