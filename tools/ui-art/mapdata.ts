// The places of the world, as the map picture needs them: npx esbuild tools/ui-art/mapdata.ts --bundle --platform=node --outfile=/tmp/mapdata.cjs && node /tmp/mapdata.cjs > map.json
import * as L from '../../src/trip/layout';
import * as P from '../../src/mandalay/places';
import * as E from '../../src/mandalay/east';
import * as S from '../../src/mandalay/riverside';
import { EAST_TOWERS } from '../../src/open/towers';
import * as T from '../../src/open/thazin';
import { SHAPES } from '../../src/open/homefield';
const r=(h:any,p:any,t=0)=>({x:p.x,z:p.z,r:h.r,kind:h.kind,w:(SHAPES as any)[h.kind].w,d:(SHAPES as any)[h.kind].d});
console.log(JSON.stringify({river:L.RIVER,farm:L.FARM_RECT,mount:L.MOUNTAINS,bridge:L.BRIDGE,bus:L.BUS_ROUTE,paddies:L.PADDIES,streets:L.STREETS,cart:[L.CART_TO_BUS,L.CART_TO_GHAT,L.VILLAGE_LANE],spot:L.SPOT,
 villages:L.VILLAGES.map(v=>({x:v.x,z:v.z,r:v.r,en:v.en,lanes:v.lanes,pagoda:v.pagoda,homes:v.homes.map(h=>r(h,h))})),
 homes:T.THAZIN_HOMES.map(h=>r(h,L.F(h.x,h.z))),lanes:T.THAZIN_LANES.map(l=>l.map(p=>L.F(p.x,p.z))),pagoda:L.F(T.PAGODA.x,T.PAGODA.z),paddy:[L.F(T.PADDY.x1,T.PADDY.z1),L.F(6,T.PADDY.z0)],
 path:[[3,46],[0,12],[-3,2],[-1.5,-15],[0,-34],[-3,-46],[-6,-66]].map(([a,b])=>L.F(a,b)),
 hill:P.HILL,stair:P.STAIR,summit:P.SUMMIT,hillroad:P.HILL_ROAD,temples:P.TEMPLES,shrines:P.SHRINES,lake:P.LAKE,ubein:P.UBEIN,roads:P.NEW_ROADS.map((q:any)=>({w:q.w,line:q.line})),avenue:P.AVENUE,
 ponds:E.PONDS,blocks:E.EAST_BLOCKS,markets:E.MARKETS,clock:E.TOWN_CLOCK,tpagoda:E.TOWN_PAGODA,yankin:E.YANKIN,ystair:E.YANKIN_STAIR,ysummit:E.YANKIN_SUMMIT,sunset:S.SUNSET,sunsetAt:S.SUNSET_AT,half:S.HALFWAY,towers:EAST_TOWERS}));
