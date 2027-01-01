// Keep each cloud on the paw's side of nearby walls. Compute tangent
// planes once per kick, including separate faces at an inside corner.
export function dustWalls(x: number, z: number, walls: readonly number[]) {
  'worklet';
  const planes: number[] = [];
  for (let i=0; i<walls.length; i+=5) {
    const dx = x - Math.max(walls[i], Math.min(x,walls[i+2]));
    const dz = z - Math.max(walls[i+1], Math.min(z,walls[i+3]));
    const distance = Math.hypot(dx,dz);
    if (distance > 1.3) continue;
    if (distance < .001) return [0,0,0];
    planes.push(dx/distance,dz/distance,distance);
  }
  return planes;
}

export function containDust(planes: readonly number[], hit: {x:number; z:number},
  pose: {x:number; z:number; radius:number}, stretch: number) {
  'worklet';
  // Divert expansion along the wall. Only the small component normal
  // to it is lost. Never let a wake emerge through the far side.
  const extent = pose.radius * stretch;
  for (let i=0; i<planes.length; i+=3) {
    const nx = planes[i], nz = planes[i+1], distance = planes[i+2];
    const travel = (pose.x-hit.x)*nx + (pose.z-hit.z)*nz;
    const push = Math.max(0, Math.min(.09,extent-distance) - travel);
    pose.x += nx*push;
    pose.z += nz*push;
  }
  for (let i=0; i<planes.length; i+=3) {
    const gap = planes[i+2] + (pose.x-hit.x)*planes[i] + (pose.z-hit.z)*planes[i+1];
    pose.radius = Math.min(pose.radius, Math.max(.001,gap/stretch));
  }
}
