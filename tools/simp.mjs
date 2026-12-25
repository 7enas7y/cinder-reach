import {MeshoptSimplifier as M} from 'meshoptimizer';import fs from 'fs';await M.ready;
const [,,f,t]=process.argv;const h=JSON.parse(fs.readFileSync(f+'.json'));const b=fs.readFileSync(f+'.raw');const ab=b.buffer.slice(b.byteOffset,b.byteOffset+b.length);
const P=new Float32Array(ab,0,h.v*3),A=new Float32Array(ab,h.v*12,h.v*5),I=new Uint32Array(ab,h.v*32,h.i);
const [r,e]=M.simplifyWithAttributes(I,P,3,A,5,[.4,.4,.4,1.5,1.5],null,Math.min(+t*3,h.i),.05,[]);fs.writeFileSync(f+'.out',Buffer.from(r.buffer,r.byteOffset,r.byteLength));console.log(f,h.i/3,'->',r.length/3,'err',e.toFixed(4));
