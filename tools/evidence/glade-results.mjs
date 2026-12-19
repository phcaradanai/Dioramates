import fs from 'node:fs';
import path from 'node:path';

const root = 'reports/production/living-glade';
const read = file => JSON.parse(fs.readFileSync(path.join(root,file+'.json')));
const round = x => +x.toFixed(2);
const rows=[];
const motion=[];
for(const size of ['mini','standard','max']){
  for(const build of ['A','D']){
    const {info,frames,processes,errors} = read(build+'/'+size);
    if(errors.length || !frames.length) throw Error(JSON.stringify(errors));
    const q = (i,p) => {
      const data=frames.map(f=>f[i]).filter(Number.isFinite).sort((a,b)=>a-b);
      return round(data[Math.ceil(data.length*p)-1]);
    };
    rows.push({size,quality:info.quality,build,n:frames.length,
      fps:round(1000*frames.length/frames.reduce((s,f)=>s+f[0],0)),
      frame50:q(0,.5),frame95:q(0,.95),frame99:q(0,.99),
      cpuMs50:q(1,.5),gpuMs50:q(2,.5),gpuMs95:q(2,.95),
      cpuPct:round(processes.reduce((s,p)=>s+p[0],0)),
      workingSetMiB:Math.round(processes.reduce((s,p)=>s+p[1],0)/1024),calls50:q(3,.5)});
  }
  const {samples,errors,route}=read('reel/'+size);
  const span=i=>round(Math.max(...samples.map(s=>s[i]))-Math.min(...samples.map(s=>s[i])));
  motion.push({size,errors:errors.length,route:route.ok,checks:samples.length,
    overlaps:samples.filter(s=>s[5]).length,travelZ:span(2),yaw:span(3),speed:span(4),
    zoomHeight:span(6),panX:span(7),gust:span(9),footTravel:span(12),
    nearestPair:round(Math.min(...samples.map(s=>Math.hypot(s[1]-s[10],s[2]-s[11]))))});
}
console.table(rows);
console.table(motion);
fs.writeFileSync(path.join(root,'results.json'), JSON.stringify({rows,motion},null,2)+'\n');
