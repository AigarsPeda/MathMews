import { Canvas, Path } from '@shopify/react-native-skia';
import { StyleSheet } from 'react-native';
import { GameColors } from '@/constants/game';
import { project, type Frame } from './camera';
import { bounds, MAX, MIN, type Item } from './furniture';

function gridPath(f: Frame) {
  let path = '';
  for (let i = 0; i <= 10; i++) {
    const value = MIN + i * (MAX - MIN) / 10;
    const a = project(f, value, MIN), b = project(f, value, MAX);
    const c = project(f, MIN, value), d = project(f, MAX, value);
    path += `M${a.x} ${a.y}L${b.x} ${b.y}M${c.x} ${c.y}L${d.x} ${d.y}`;
  }
  return path;
}

function outline(f: Frame, item: Item) {
  const { dx, dz } = bounds(item);
  const at = (x: number, z: number) => {
    const p = project(f, item.x + x, item.z + z);
    return `${p.x} ${p.y}`;
  };
  const angle = item.turn * Math.PI / 2, sin = Math.sin(angle), cos = Math.cos(angle);
  const front = (item.turn % 2 ? dx : dz) + .09;
  const tip = (side: number, distance: number) => at(cos * side + sin * distance, -sin * side + cos * distance);
  return `M${at(-dx, -dz)}L${at(dx, -dz)}L${at(dx, dz)}L${at(-dx, dz)}Z`
    + `M${tip(-.13, front)}L${tip(0, front + .15)}L${tip(.13, front)}`;
}

export function Guides({ frame, grid, item, blocked }: { frame: Frame; grid: boolean; item?: Item; blocked?: boolean }) {
  const path = item && outline(frame, item);
  if (!path && !grid) return null;
  return <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
    {grid && <Path path={gridPath(frame)} style="stroke" color="#62463555" strokeWidth={1}/>}
    {path && <>
      <Path path={path} style="stroke" strokeWidth={5} strokeJoin="round" color="white"/>
      <Path path={path} style="stroke" strokeWidth={3} strokeJoin="round" color={blocked ? GameColors.primary : GameColors.secondaryDark}/>
    </>}
  </Canvas>;
}
