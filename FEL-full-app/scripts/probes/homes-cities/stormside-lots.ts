// homes-cities: what stands on each Stormside piece (buildings, props, walk-up rings), to find a free lot for the first plot, and the
// triangles of six rooms already in the city. Run: npx tsx scripts/probes/homes-cities/stormside-lots.ts
import { pieceContent } from '../../../lib/adventure/city/cityBlocks';
import { cityDarkArches } from '../../../lib/adventure/city/cityArches';
import { pieceRect } from '../../../lib/adventure/city/cityLayout';
import { cityStormDoors } from '../../../lib/adventure/city/cityStormside';
import { roomTris } from '../../../lib/adventure/city/interior/roomKit';
import { HOUSE_ROOMS } from '../../../lib/adventure/city/cityHouseRooms';
const on:any={hoops:true,story:true,dark:true,drained:false,services:true,cards:true,nexus:true,promos:true,arts:true,sports:true,edges:true,stormside:true,life:true};
for(let r=10;r<=13;r++)for(let k=5;k<=9;k++){const c=pieceContent(k,r,on);const q=pieceRect(k,r);
 const ar=[...cityDarkArches({hoops:true,story:true,dark:true,drained:false} as any).map(a=>[a.id,...a.ring] as any),...cityStormDoors(on).map(d=>[d.id,...d.ring] as any)].filter((a:any)=>a[1]>=q.minX&&a[1]<=q.maxX&&a[2]>=q.minZ&&a[2]<=q.maxZ);
 console.log(k,r,JSON.stringify([q.minX,q.minZ]),c.buildings.length,'b',c.props.length,'p',JSON.stringify(ar));}
for(const s of Object.values(HOUSE_ROOMS)) console.log(s.id, roomTris(s));
