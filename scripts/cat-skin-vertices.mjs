import assert from 'node:assert/strict';
import fs from 'node:fs';

// Apply each GLB inverse bind and its four joint weights to the final actor
// matrices. Include the ear tips, fur, nose and whiskers as well as the body.
export function skinVertices(coat) {
  const file=fs.readFileSync('assets/3d/native/cat-'+coat+'.glb'), length=file.readUInt32LE(12);
  const glb=JSON.parse(file.subarray(20,20+length));
  function read(index) {
    const a=glb.accessors[index], view=glb.bufferViews[a.bufferView];
    const Type={5121:Uint8Array,5123:Uint16Array,5126:Float32Array}[a.componentType];
    const width={VEC3:3,VEC4:4,MAT4:16}[a.type];
    assert.ok(!view.byteStride || view.byteStride===width*Type.BYTES_PER_ELEMENT,'Expected tightly packed GLB data');
    const start=file.byteOffset+28+length+(view.byteOffset??0)+(a.byteOffset??0);
    return new Type(file.buffer,start,width*a.count);
  }
  const skin=glb.skins[0], inverse=read(skin.inverseBindMatrices);
  const parts=glb.nodes.filter(n=>n.mesh!==undefined&&!n.name.includes('Game prop'))
    .flatMap(n=>glb.meshes[n.mesh].primitives.map(({attributes:a})=>({
      p:read(a.POSITION), joints:read(a.JOINTS_0), weights:read(a.WEIGHTS_0), name:n.name,
    })));
  return (pose,visit)=>{
    const matrices=skin.joints.map((id,i)=>{
      const m=pose[glb.nodes[id].name],out=new Float64Array(16);
      for(let c=0;c<16;c+=4)for(let r=0;r<3;r++)for(let k=0;k<4;k++)
        out[c+r]+=m[k*4+r]*inverse[i*16+c+k];
      return out;
    });
    for(const {p,joints,weights,name} of parts)for(let i=0,v=0;i<p.length;i+=3,v+=4) {
      let x=0,y=0,z=0;
      for(let k=v;k<v+4;k++)if(weights[k]) {
        const m=matrices[joints[k]];
        x+=weights[k]*(m[0]*p[i]+m[4]*p[i+1]+m[8]*p[i+2]+m[12]);
        y+=weights[k]*(m[1]*p[i]+m[5]*p[i+1]+m[9]*p[i+2]+m[13]);
        z+=weights[k]*(m[2]*p[i]+m[6]*p[i+1]+m[10]*p[i+2]+m[14]);
      }
      visit(x,y,z,name);
    }
  };
}
