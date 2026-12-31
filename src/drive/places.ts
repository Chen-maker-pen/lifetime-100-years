import { CITY_PLACES } from '../mandalay/east';
import { HILL_FOOT, HILL_TOP } from '../mandalay/places';
import type { P2 } from '../trip/layout';

// Where passengers wait and ask to be taken. Plain data: a new place needs
// only a row here, at the kerb (within a dozen metres of the middle of a road
// that buildRoads knows). The way there is found on the road net.

export interface TaxiPlace { at: P2; name: [string, string]; }

export const TAXI_PLACES: TaxiPlace[] = [
  { at: { x: 74, z: 11 }, name: ['ဆိပ်ကမ်း', 'the ghat'] },
  { at: { x: 140, z: 57 }, name: ['မြို့ကားဂိတ်', 'the bus station'] },
  { at: { x: 230.8, z: -88 }, name: ['နန်းတော်တံခါး', 'the palace gate'] },
  { at: { x: 277, z: -102 }, name: ['ကားပြခန်း', 'the car showroom'] },
  { at: { x: 128, z: 10 }, name: ['လက်ဖက်ရည်ဆိုင်', 'the tea shop'] },
  { at: { x: 155, z: -52 }, name: ['ရွှေဆိုင်းတန်း', 'the gold beaters’ street'] },
  { at: { x: 296, z: 60.6 }, name: ['အရှေ့ဘက် ရုံးတန်း', 'the offices in the east'] },
  { at: { x: 245, z: 88 }, name: ['တောင်ဘက် တိုက်တန်း', 'the towers in the south'] },
  { at: { x: 200, z: 11 }, name: ['ကုန်သည်လမ်း', 'Merchant Street'] },
  { at: { x: 266, z: -53 }, name: ['မြောက်ဘက် ရပ်ကွက်', 'the north quarter'] },
  { at: { x: HILL_FOOT.x + 8, z: HILL_FOOT.z - 7 }, name: ['မန္တလေးတောင်ခြေ', 'the foot of Mandalay Hill'] },
  { at: { x: HILL_TOP.x, z: HILL_TOP.z + 6 }, name: ['မန္တလေးတောင်ပေါ်', 'the top of Mandalay Hill'] },
  { at: { x: 265, z: -368 }, name: ['တောင်တက်စောင်းတန်း', 'the hill stairway'] },
  { at: { x: 345, z: -367 }, name: ['စန္ဒာမုနိဘုရား', 'Sandamuni Pagoda'] },
  { at: { x: 198, z: 178 }, name: ['ဦးပိန်တံတား', 'U Bein Bridge'] },
  // the markets, the hotels and condominiums, Pathein Gyi and Yankin Hill
  ...CITY_PLACES,
];
