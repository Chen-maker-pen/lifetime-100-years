import type { ShopKind } from '../city/atlas';
import type { Stall } from '../mandalay/places';

// Everything the shops of Mandalay sell and do. Plain data, no three.js: add
// a line here and it is on the shelf. Prices are in kyat, on the same scale as
// the farm's.

export type T2 = [string, string];
export type Slot = 'shirt' | 'longyi' | 'hat' | 'feet' | 'watch' | 'glasses' | 'neck' | 'bag';

export interface Good {
  my: string; en: string; price: number;
  /** Food and drink: how long it keeps you going, in game hours. */
  eat?: number; drink?: number;
  /** Clothes, by where they go; the colour is what is seen. */
  wear?: Slot; color?: string;
  /** Worth giving to someone: how much goodwill it earns. */
  gift?: number;
  /** For a monastery. */
  offer?: number;
  /** Holds its value: a gold shop buys it back. */
  gold?: true;
  /** Picked up and used: what comes of it. */
  look?: T2[];
  /** Plays the player's own radio. */
  radio?: true;
  /** One ride on the country bus. */
  ticket?: true;
  /** Done on the spot, nothing to carry away: what is said afterwards. */
  service?: T2;
  /** A service that needs a motorbike of your own. */
  bike?: true;
  /** A service that colours the hair; empty gives back its own black. */
  hair?: string;
}

export const GOODS = {
  // ----- Rice, noodles, tea
  mohinga: { my: 'မုန့်ဟင်းခါး', en: 'Mohinga, fish and rice-noodle soup', price: 1500, eat: 5 },
  mohingaEgg: { my: 'မုန့်ဟင်းခါး ဘဲဥထည့်', en: 'Mohinga with a duck egg', price: 2000, eat: 6 },
  gourd: { my: 'ဘူးသီးကြော်', en: 'Gourd fritters', price: 500, eat: 2 },
  meeshay: { my: 'မြီးရှည်', en: 'Meeshay, rice noodles with pork', price: 2000, eat: 5 },
  montti: { my: 'မန္တလေးမုန့်တီ', en: 'Mandalay mont ti with chicken', price: 2200, eat: 5 },
  tofuNoodle: { my: 'တို့ဟူးနွေး', en: 'Warm tofu noodles', price: 1800, eat: 4 },
  shan: { my: 'ရှမ်းခေါက်ဆွဲ (အရည်)', en: 'Shan noodles in broth', price: 2000, eat: 5 },
  shanDry: { my: 'ရှမ်းခေါက်ဆွဲ (အသုပ်)', en: 'Shan noodles, dry with peanuts', price: 2000, eat: 5 },
  shanTofu: { my: 'တို့ဟူးကြော်', en: 'Fried Shan tofu', price: 1000, eat: 2 },
  curryChicken: { my: 'ကြက်သားဟင်းနဲ့ ထမင်း', en: 'Rice with chicken curry', price: 3500, eat: 8 },
  curryPork: { my: 'ဝက်သားနီချက်နဲ့ ထမင်း', en: 'Rice with sweet red pork curry', price: 3500, eat: 8 },
  curryFish: { my: 'ငါးဟင်းနဲ့ ထမင်း', en: 'Rice with fish curry', price: 3000, eat: 7 },
  curryBean: { my: 'ပဲဟင်း၊ တို့စရာနဲ့ ထမင်း', en: 'Rice with lentils, greens and dip', price: 1800, eat: 6 },
  tea: { my: 'လက်ဖက်ရည် (ပုံမှန်)', en: 'Milk tea', price: 500, drink: 1.5 },
  teaStrong: { my: 'လက်ဖက်ရည် (ကျစိမ့်)', en: 'Milk tea, strong and creamy', price: 700, drink: 2 },
  coffee: { my: 'ကော်ဖီ', en: 'Coffee', price: 700, drink: 2 },
  paratha: { my: 'ပလာတာ', en: 'Paratha with sugar', price: 1000, eat: 3 },
  samosa: { my: 'စမူဆာ', en: 'Samosas', price: 600, eat: 2 },
  ikyakway: { my: 'အီကြာကွေး', en: 'Fried dough stick', price: 400, eat: 2 },
  nanbya: { my: 'နံပြားနဲ့ ပဲပြုတ်', en: 'Naan with boiled peas', price: 1000, eat: 4 },
  // ----- Sweets and snacks
  bread: { my: 'ပေါင်မုန့်', en: 'Loaf of bread', price: 1200, eat: 3 },
  cake: { my: 'ကိတ်မုန့် တစ်ဖဲ့', en: 'Slice of cake', price: 1500, eat: 2 },
  creamBun: { my: 'ခရင်မ်ပေါင်မုန့်', en: 'Cream bun', price: 800, eat: 2 },
  cakeBox: { my: 'ကိတ်မုန့် တစ်ဘူး', en: 'A whole cake in a box', price: 12000, eat: 4, gift: 3 },
  cookies: { my: 'ထောပတ်ကွတ်ကီး', en: 'Tin of butter cookies', price: 6000, eat: 2, gift: 2 },
  semolina: { my: 'ဆနွင်းမကင်း', en: 'Semolina and coconut cake', price: 700, eat: 2 },
  linmayar: { my: 'မုန့်လင်မယား', en: 'Mont lin mayar, little rice cakes', price: 1000, eat: 2 },
  lonyaybaw: { my: 'မုန့်လုံးရေပေါ်', en: 'Mont lone yay baw, sticky rice balls', price: 1000, eat: 2 },
  paungdin: { my: 'ကောက်ညှင်းကျည်တောက်', en: 'Sticky rice in bamboo', price: 1200, eat: 3 },
  fishFried: { my: 'ငါးကြော်', en: 'Fried lake fish', price: 1500, eat: 3 },
  prawnFried: { my: 'ပုစွန်ကြော်', en: 'Prawn fritters', price: 1500, eat: 3 },
  corn: { my: 'ပြောင်းဖူးဖုတ်', en: 'Grilled corn', price: 700, eat: 2 },
  skewers: { my: 'ဝက်သားတုတ်ထိုး', en: 'Pork skewers', price: 1500, eat: 3 },
  friedMix: { my: 'အကြော်စုံ', en: 'Mixed fritters', price: 1000, eat: 2 },
  teaSalad: { my: 'လက်ဖက်သုပ်', en: 'Pickled tea salad', price: 1200, eat: 2 },
  teaBox: { my: 'လက်ဖက်ဘူး (အကြော်စုံ)', en: 'Lacquer box of pickled tea and beans', price: 8000, eat: 2, gift: 3 },
  beans: { my: 'ပဲကြော်၊ နှမ်းလှော်', en: 'Fried beans and sesame', price: 1500, eat: 1.5, gift: 1 },
  jaggery: { my: 'ထန်းလျက်', en: 'Palm sugar', price: 1000, eat: 1, gift: 1 },
  biscuits: { my: 'ဘီစကွတ်', en: 'Biscuits', price: 800, eat: 1.5, gift: 1 },
  candy: { my: 'သကြားလုံး', en: 'Sweets', price: 300, eat: 0.5, gift: 1 },
  sunflower: { my: 'နေကြာစေ့', en: 'Sunflower seeds', price: 500, eat: 0.5 },
  // ----- Drinks
  sugarcane: { my: 'ကြံရည်', en: 'Sugar-cane juice', price: 800, drink: 2 },
  lime: { my: 'သံပရာရည်', en: 'Lime juice', price: 800, drink: 2 },
  avocado: { my: 'ထောပတ်သီးဖျော်ရည်', en: 'Avocado shake', price: 1500, drink: 3 },
  falooda: { my: 'ဖာလူဒါ', en: 'Falooda with ice cream', price: 2000, drink: 3 },
  icecream: { my: 'ရေခဲမုန့်', en: 'Ice cream', price: 1000, eat: 1 },
  coconut: { my: 'အုန်းရည်', en: 'Fresh coconut', price: 1500, drink: 3 },
  water: { my: 'ရေသန့်ဘူး', en: 'Bottle of water', price: 300, drink: 1 },
  betel: { my: 'ကွမ်းယာ (အချို)', en: 'Sweet betel quid', price: 200, eat: 0.5 },
  // ----- The household
  soap: { my: 'ဆပ်ပြာမွှေး', en: 'Soap', price: 1000, gift: 1 },
  thanaka: { my: 'သနပ်ခါးတုံး', en: 'Thanaka log', price: 5000, gift: 2 },
  candles: { my: 'ဖယောင်းတိုင်', en: 'Candles', price: 1000, offer: 1 },
  peanutOil: { my: 'မြေပဲဆီ', en: 'Peanut oil', price: 9000, gift: 2, offer: 2 },
  pawsan: { my: 'ပေါ်ဆန်းမွှေး တစ်ထုပ်', en: 'Bag of Paw San fragrant rice', price: 14000, gift: 3, offer: 3 },
  chickpeas: { my: 'ကုလားပဲ', en: 'Split chickpeas', price: 3000, gift: 1, offer: 1 },
  salt: { my: 'ဆားထုပ်', en: 'Salt', price: 500, gift: 1 },
  // ----- Clothes
  shirtWhite: { my: 'ရှပ်အင်္ကျီ အဖြူ', en: 'White shirt', price: 9000, wear: 'shirt', color: '#f4f2ea' },
  shirtBlue: { my: 'ရှပ်အင်္ကျီ အပြာ', en: 'Blue shirt', price: 9000, wear: 'shirt', color: '#5f86b4' },
  shirtRed: { my: 'ရှပ်အင်္ကျီ အနီ', en: 'Red shirt', price: 9500, wear: 'shirt', color: '#a8322c' },
  shirtGreen: { my: 'ရှပ်အင်္ကျီ အစိမ်း', en: 'Green shirt', price: 9500, wear: 'shirt', color: '#5e8a62' },
  shirtBlack: { my: 'ရှပ်အင်္ကျီ အနက်', en: 'Black shirt', price: 10000, wear: 'shirt', color: '#26282c' },
  pinni: { my: 'ပင်နီအင်္ကျီ', en: 'Pinni shirt, brown homespun', price: 15000, wear: 'shirt', color: '#a9713f' },
  hatBamboo: { my: 'ခမောက်', en: 'Bamboo hat', price: 3000, wear: 'hat' },
  bagShan: { my: 'ရှမ်းလွယ်အိတ်', en: 'Shan shoulder bag', price: 8000, wear: 'bag', color: '#a23530' },
  longyiBlue: { my: 'ချည်လုံချည် အပြာကွက်', en: 'Cotton longyi, blue check', price: 8000, wear: 'longyi', color: '#2f4a78' },
  longyiBrown: { my: 'ချည်လုံချည် အညို', en: 'Cotton longyi, brown', price: 8000, wear: 'longyi', color: '#6a4630' },
  longyiBlack: { my: 'ချည်လုံချည် အနက်', en: 'Cotton longyi, black', price: 9000, wear: 'longyi', color: '#26262c' },
  silkRed: { my: 'အချိတ်ပိုးလုံချည် အနီ', en: 'Acheik silk longyi, wine red', price: 48000, wear: 'longyi', color: '#8a2338' },
  silkGold: { my: 'အချိတ်ပိုးလုံချည် ရွှေရောင်', en: 'Acheik silk longyi, gold', price: 52000, wear: 'longyi', color: '#c2933a' },
  silkViolet: { my: 'ပိုးလုံချည် ခရမ်း', en: 'Silk longyi, violet', price: 42000, wear: 'longyi', color: '#5f3a78' },
  shawl: { my: 'ပိုးပဝါ', en: 'Silk shawl', price: 12000, gift: 3 },
  cloth: { my: 'အင်္ကျီစ', en: 'Length of cotton cloth', price: 6000, gift: 2 },
  sandals: { my: 'ညှပ်ဖိနပ်', en: 'Rubber sandals', price: 4000, wear: 'feet', color: '#2c3038' },
  velvet: { my: 'မန္တလေး ကတ္တီပါဖိနပ်', en: 'Mandalay velvet slippers', price: 14000, wear: 'feet', color: '#7a1828' },
  leather: { my: 'သားရေဖိနပ်', en: 'Leather sandals', price: 18000, wear: 'feet', color: '#6b4226' },
  kidShoes: { my: 'ကလေးဖိနပ်', en: 'Children’s shoes', price: 6000, gift: 2 },
  kidShirt: { my: 'ကလေးအင်္ကျီ', en: 'Child’s shirt', price: 5000, gift: 2 },
  kidDress: { my: 'ကလေးဂါဝန်', en: 'Child’s dress', price: 7000, gift: 2 },
  toy: { my: 'စက္ကူရုပ် ပစ်တိုင်းထောင်', en: 'Pyit taing htaung, a doll that always rises', price: 2500, gift: 2 },
  // ----- Watches, glasses, phones, machines
  watch: { my: 'လက်ပတ်နာရီ', en: 'Wristwatch', price: 35000, wear: 'watch', color: '#d8dade' },
  watchGold: { my: 'ရွှေရောင် လက်ပတ်နာရီ', en: 'Gold-coloured watch', price: 60000, wear: 'watch', color: '#e0b040' },
  glasses: { my: 'မျက်မှန်', en: 'Glasses', price: 20000, wear: 'glasses', color: '#1c1c20' },
  sunglasses: { my: 'နေကာမျက်မှန်', en: 'Sunglasses', price: 12000, wear: 'glasses', color: '#0c0c0e' },
  wallClock: { my: 'တိုင်ကပ်နာရီ', en: 'Wall clock', price: 15000, gift: 3 },
  phone: { my: 'ဖုန်း', en: 'Mobile phone', price: 160000, look: [
    ['အမေ့ဆီ ဖုန်းဆက်လိုက်တယ်။ “ထမင်းစားပြီးပြီလား။”', 'You ring home. “Have you eaten yet?”'],
    ['မန္တလေးတောင် ဓာတ်ပုံတစ်ပုံ ရိုက်လိုက်တယ်။', 'You take a picture of the street and Mandalay Hill beyond.'],
    ['လိုင်းမကောင်းဘူး။ နောက်မှ ပြန်ခေါ်မယ်။', 'No signal just now. You will try again later.']] },
  earphones: { my: 'နားကြပ်', en: 'Earphones', price: 8000, gift: 2 },
  phoneCase: { my: 'ဖုန်းကာဗာ', en: 'Phone case', price: 3000, gift: 1 },
  topup: { my: 'ဖုန်းဘေလ် ဖြည့်', en: 'Phone top-up', price: 3000, service: ['ဘေလ် ဝင်သွားပြီ။ မက်ဆေ့ ဝင်လာလိမ့်မယ်။', 'It has gone through. You’ll get a message.'] },
  radio: { my: 'လက်ကိုင်ရေဒီယို', en: 'Pocket radio', price: 25000, radio: true },
  torch: { my: 'လက်နှိပ်ဓာတ်မီး', en: 'Torch', price: 5000, gift: 2 },
  fan: { my: 'ပန်ကာ', en: 'Electric fan', price: 38000, gift: 5 },
  ricecooker: { my: 'ထမင်းပေါင်းအိုး', en: 'Rice cooker', price: 45000, gift: 6 },
  bulb: { my: 'မီးသီး', en: 'Light bulb', price: 1500, gift: 1, offer: 1 },
  laptop: { my: 'လက်တော့ပ်', en: 'Laptop', price: 480000, look: [
    ['စာရင်းဇယားလေး လုပ်ကြည့်တယ်။ ဆန်ရောင်းရငွေ တဖြည်းဖြည်း များလာပြီ။', 'You keep the farm’s accounts in it. The rice money is adding up.'],
    ['ဘက်ထရီ ကုန်ခါနီးပြီ။', 'The battery is nearly flat.']] },
  // ----- Medicine
  balm: { my: 'ပရုတ်ဆီဘူး', en: 'Tin of balm', price: 1500, gift: 2 },
  vitamins: { my: 'အားဆေး', en: 'Vitamin tonic', price: 5000, drink: 6, gift: 2 },
  orsalt: { my: 'ဓာတ်ဆားထုပ်', en: 'Rehydration salts', price: 500, drink: 3 },
  firstAid: { my: 'ရှေးဦးသူနာပြုဆေးအိတ်', en: 'First-aid kit', price: 12000, gift: 3, offer: 3 },
  checkup: { my: 'ဆရာဝန်နဲ့ ပြ', en: 'See the doctor', price: 5000, service: ['သွေးပေါင်ချိန် ကောင်းတယ်။ ရေများများသောက်၊ အနားယူ။', 'Your blood pressure is fine. Drink water and get some rest.'] },
  // ----- Gold and stones
  goldRing: { my: 'ရွှေလက်စွပ်', en: 'Gold ring', price: 180000, gold: true, gift: 12 },
  goldChain: { my: 'ရွှေဆွဲကြိုး', en: 'Gold chain', price: 420000, gold: true, wear: 'neck', color: '#e8b430' },
  goldLeaf: { my: 'ရွှေဆိုင်း တစ်ထုပ်', en: 'Packet of gold leaf', price: 6000, offer: 3 },
  jadePendant: { my: 'ကျောက်စိမ်း ဆွဲသီး', en: 'Jade pendant', price: 95000, gold: true, wear: 'neck', color: '#3f9a64' },
  jadeBangle: { my: 'ကျောက်စိမ်း လက်ကောက်', en: 'Jade bangle', price: 120000, gold: true, gift: 9 },
  ruby: { my: 'မိုးကုတ်ပတ္တမြား လက်စွပ်', en: 'Mogok ruby ring', price: 260000, gold: true, gift: 15 },
  // ----- Hair and face
  haircut: { my: 'ဆံပင်ညှပ်', en: 'Haircut', price: 2500, service: ['ပြီးပြီ။ မှန်ထဲ ကြည့်လိုက်ဦး။', 'Done. Have a look in the mirror.'] },
  hairBlack: { my: 'ဆံပင် အနက်ဆိုး', en: 'Dye hair black', price: 6000, hair: '', service: ['နက်မှောင်နေတာပဲ။', 'Black as a crow’s wing.'] },
  hairBrown: { my: 'ဆံပင် အညိုဆိုး', en: 'Dye hair brown', price: 8000, hair: '#8a4a22', service: ['အခုခေတ်လူငယ်တွေ ကြိုက်တဲ့အရောင်။', 'All the young people ask for this one.'] },
  hairGold: { my: 'ဆံပင် ရွှေရောင်ဆိုး', en: 'Dye hair blond', price: 12000, hair: '#e0a040', service: ['အမေတွေ့ရင် ဘာပြောမလဲ မသိဘူးနော်။', 'I wonder what your mother will say.'] },
  shave: { my: 'မုတ်ဆိတ်ရိတ်', en: 'Shave', price: 1000, service: ['မျက်နှာလေး ပြောင်သွားတာပဲ။', 'Smooth as an egg.'] },
  facial: { my: 'သနပ်ခါးလိမ်း၊ မျက်နှာသန့်စင်', en: 'Thanaka and facial', price: 5000, service: ['လန်းသွားပြီ။ နေပူထဲ မသွားနဲ့ဦး။', 'Fresh as morning. Stay out of the sun a while.'] },
  shampoo: { my: 'ခေါင်းလျှော်၊ နှိပ်နယ်', en: 'Hair wash and head massage', price: 3000, service: ['အိပ်ပျော်သွားတာလား။ ပြီးပြီနော်။', 'Did you fall asleep? All done.'] },
  // ----- Paper
  novel: { my: 'ဝတ္ထုစာအုပ်', en: 'A novel', price: 4000, gift: 2, look: [
    ['တစ်ခန်းဖတ်ပြီး နောက်တစ်ခန်း ဆက်ဖတ်ချင်လာတယ်။', 'One chapter, and then you want the next.'],
    ['ဇာတ်လိုက်က ရထားပေါ် တက်သွားပြီ။', 'The hero has got on the train.']] },
  proverbs: { my: 'စကားပုံစာအုပ်', en: 'Book of proverbs', price: 2500, gift: 2, look: [
    ['“ဆရာမပြ နည်းမကျ။”', '“Without a teacher, the method goes wrong.”'],
    ['“ကြိုးစားလျှင် ဘုရားတောင် ဖြစ်နိုင်သည်။”', '“With effort one can even become a Buddha.”'],
    ['“ရေတိမ်မှာ မနစ်စေနဲ့။”', '“Do not drown in shallow water.”']] },
  notebook: { my: 'ဗလာစာအုပ်နဲ့ ဘောပင်', en: 'Exercise book and pen', price: 1200, gift: 1, offer: 1 },
  cityMap: { my: 'မန္တလေးမြေပုံ', en: 'Map of Mandalay', price: 1500, look: [['မြောက်ဘက်မှာ နန်းတော်နဲ့ မန္တလေးတောင်။ M နှိပ်ရင် မြေပုံကြီး ပေါ်မယ်။', 'The palace and Mandalay Hill are to the north. Press M for the large map.']] },
  newspaper: { my: 'သတင်းစာ', en: 'Newspaper', price: 500, look: [['စပါးဈေး တက်နေတယ်တဲ့။', 'The price of paddy is up, it says.'], ['ဒီည မိုးရွာနိုင်တယ်တဲ့။', 'Rain is possible tonight, it says.']] },
  copies: { my: 'မိတ္တူကူး', en: 'Photocopies', price: 200, service: ['မိတ္တူတွေ ပူပူနွေးနွေးလေး။', 'Your copies, still warm.'] },
  photo: { my: 'ဓာတ်ပုံဘောင်', en: 'Framed print of the palace', price: 7000, gift: 3 },
  ticket: { my: 'ကားလက်မှတ်', en: 'Country bus ticket, one ride anywhere', price: 900, ticket: true },
  // ----- Tools and repairs
  hammerSet: { my: 'တူနဲ့ သံ', en: 'Hammer and nails', price: 8000, gift: 3 },
  machete: { my: 'ဓားမ', en: 'Dah, a village knife', price: 9000, gift: 3 },
  rope: { my: 'ကြိုးခွေ', en: 'Coil of rope', price: 3000, gift: 2 },
  hoe: { my: 'ပေါက်တူး', en: 'Hoe', price: 7000, gift: 3 },
  paint: { my: 'ဆေးပုံး', en: 'Tin of whitewash', price: 8000, gift: 2, offer: 3 },
  cement: { my: 'ဘိလပ်မြေအိတ်', en: 'Bag of cement', price: 12000, offer: 4 },
  tiles: { my: 'ကြွေပြား', en: 'Glazed tiles', price: 15000, offer: 4 },
  bikeService: { my: 'ဆိုင်ကယ် အင်ဂျင်ဝိုင်လဲ', en: 'Oil change for your motorbike', price: 7000, bike: true, service: ['အသံလေး ငြိမ်သွားပြီ။ နားထောင်ကြည့်။', 'Listen to that. Quiet as a cat.'] },
  bikeWash: { my: 'ဆိုင်ကယ်ဆေး', en: 'Wash your motorbike', price: 1500, bike: true, service: ['အသစ်အတိုင်းပဲ။', 'Good as new.'] },
  tyre: { my: 'ဆိုင်ကယ် တာယာလဲ', en: 'New tyres for your motorbike', price: 28000, bike: true, service: ['မိုးရွာရင်တောင် မချော်တော့ဘူး။', 'It won’t slip now, not even in the rain.'] },
  pump: { my: 'လေထိုးတံ', en: 'Hand pump', price: 6000, gift: 2 },
  battery: { my: 'ဘက်ထရီအိုး', en: 'Car battery', price: 55000, gift: 5 },
  bell: { my: 'စက်ဘီးခေါင်းလောင်း', en: 'Bicycle bell', price: 2000, gift: 1 },
  basket: { my: 'စက်ဘီးခြင်း', en: 'Bicycle basket', price: 5000, gift: 2 },
  // ----- For the monastery
  robe: { my: 'သင်္ကန်း တစ်စုံ', en: 'Set of robes', price: 35000, offer: 8 },
  bowl: { my: 'သပိတ်', en: 'Alms bowl', price: 18000, offer: 5 },
  fanMonk: { my: 'ယပ်တောင်', en: 'Palm-leaf fan', price: 4000, offer: 2 },
  incense: { my: 'အမွှေးတိုင်', en: 'Incense', price: 800, offer: 1 },
  bundle: { my: 'ပရိက္ခရာ ရှစ်ပါးထုပ်', en: 'The eight requisites, wrapped', price: 60000, offer: 14 },
  // ----- The market
  jasmine: { my: 'စံပယ်ပန်းကုံး', en: 'Jasmine garland', price: 500, gift: 1, offer: 1 },
  roses: { my: 'နှင်းဆီပန်း', en: 'Roses', price: 1500, gift: 2, offer: 1 },
  lotus: { my: 'ကြာပန်း', en: 'Lotus flowers', price: 1000, offer: 2 },
  bananas: { my: 'ငှက်ပျောသီး တစ်ဖီး', en: 'Hand of bananas', price: 1500, eat: 3, gift: 1, offer: 1 },
  oranges: { my: 'လိမ္မော်သီး', en: 'Oranges', price: 2000, eat: 2, gift: 1, offer: 1 },
  melon: { my: 'ဖရဲသီး', en: 'Watermelon', price: 2500, eat: 3, gift: 2 },
  tomatoes: { my: 'ခရမ်းချဉ်သီး', en: 'Tomatoes', price: 1000, gift: 1 },
  greens: { my: 'ဟင်းသီးဟင်းရွက်', en: 'Bundle of greens', price: 500, gift: 1 },
  fishDry: { my: 'ငါးခြောက်', en: 'Dried fish', price: 5000, gift: 2 },
  ngapi: { my: 'ငါးပိ', en: 'Fish paste', price: 3000, gift: 2 },
  prawns: { my: 'ပုစွန်ခြောက်', en: 'Dried prawns', price: 7000, gift: 3 },
  puppet: { my: 'မြန်မာရုပ်သေး', en: 'Marionette', price: 16000, gift: 4 },
  marble: { my: 'စကျင်ကျောက်ဆင်ရုပ်', en: 'Little marble elephant', price: 9000, gift: 3 },
} satisfies Record<string, Good>;

export type GoodId = keyof typeof GOODS;
export const good = (id: string): Good | undefined => (GOODS as Record<string, Good>)[id];

/** What an ordinary shop of each trade keeps. */
const STOCK: Record<ShopKind, GoodId[]> = {
  grocery: ['biscuits', 'candy', 'water', 'beans', 'soap', 'thanaka', 'candles', 'salt', 'torch'],
  clothing: ['shirtWhite', 'shirtBlue', 'shirtRed', 'shirtGreen', 'shirtBlack', 'longyiBlue', 'longyiBrown', 'hatBamboo', 'bagShan'],
  phone: ['phone', 'earphones', 'phoneCase', 'topup'],
  gold: ['goldRing', 'goldChain', 'goldLeaf'],
  pharmacy: ['balm', 'vitamins', 'orsalt', 'firstAid'],
  food: ['curryChicken', 'curryPork', 'curryFish', 'curryBean', 'water'],
  tea: ['tea', 'teaStrong', 'coffee', 'paratha', 'samosa', 'ikyakway', 'nanbya'],
  repair: ['bikeService', 'bikeWash', 'tyre', 'pump'],
  hardware: ['hammerSet', 'machete', 'rope', 'hoe', 'torch'],
  books: ['novel', 'proverbs', 'notebook', 'cityMap', 'newspaper'],
  electronics: ['radio', 'fan', 'ricecooker', 'torch', 'bulb'],
  shoes: ['sandals', 'velvet', 'leather', 'kidShoes'],
  fabric: ['pinni', 'longyiBlue', 'longyiBrown', 'longyiBlack', 'silkRed', 'silkGold', 'silkViolet', 'shawl', 'cloth'],
  salon: ['shampoo', 'facial', 'hairBlack', 'hairBrown', 'hairGold'],
  bakery: ['bread', 'creamBun', 'cake', 'semolina', 'cookies', 'cakeBox'],
  monk: ['robe', 'bowl', 'fanMonk', 'incense', 'candles', 'bundle'],
};
/** Shops whose board promises something of their own, by the English on it. */
const SPECIAL: Record<string, GoodId[]> = {
  'Mandalay Meeshay Noodles': ['meeshay', 'montti', 'tofuNoodle', 'gourd', 'water'],
  Mohinga: ['mohinga', 'mohingaEgg', 'gourd', 'water'],
  'Shan Noodles': ['shan', 'shanDry', 'shanTofu', 'lime', 'water'],
  'Ko Tun Barber': ['haircut', 'shave', 'shampoo', 'hairBlack', 'hairBrown'],
  'Tyres & Batteries': ['tyre', 'battery', 'bikeService', 'pump'],
  'Bicycle Sales & Repair': ['bell', 'basket', 'pump', 'bikeWash'],
  'Building Materials': ['cement', 'paint', 'tiles', 'hammerSet', 'rope'],
  'Jade & Gems': ['jadePendant', 'jadeBangle', 'ruby', 'goldRing'],
  'Copy & Print': ['copies', 'photo', 'notebook', 'newspaper'],
  'Juice & Ice Cream': ['sugarcane', 'lime', 'avocado', 'falooda', 'coconut', 'icecream'],
  'Myitta Clinic': ['checkup', 'vitamins', 'orsalt', 'balm', 'firstAid'],
  'Computer Showroom': ['laptop', 'earphones', 'radio', 'bulb'],
  'Top-up & Money Transfer': ['topup', 'phoneCase', 'earphones', 'phone'],
  'Rice & Cooking Oil': ['pawsan', 'peanutOil', 'chickpeas', 'salt'],
  'Pickled Tea & Fried Beans': ['teaSalad', 'teaBox', 'beans', 'jaggery', 'sunflower'],
  'Children\'s Wear': ['kidShirt', 'kidDress', 'kidShoes', 'toy'],
  'Watches & Optical': ['watch', 'watchGold', 'glasses', 'sunglasses', 'wallClock'],
  'Bus Tickets': ['ticket', 'cityMap', 'water', 'biscuits'],
};
export const stockOf = (board: { en: string; shop: ShopKind }) => SPECIAL[board.en] ?? STOCK[board.shop];

/** Carts at the kerb and stalls in the riverside market. */
export const CARTS: { name: T2; stock: GoodId[] }[] = [
  { name: ['မုန့်လင်မယားသည်', 'Mont lin mayar cart'], stock: ['linmayar', 'lonyaybaw', 'semolina', 'sugarcane'] },
  { name: ['အကြော်သည်', 'Fritter cart'], stock: ['friedMix', 'gourd', 'samosa', 'ikyakway'] },
  { name: ['တုတ်ထိုးသည်', 'Skewer cart'], stock: ['skewers', 'corn', 'lime', 'water'] },
  { name: ['လက်ဖက်သုပ်သည်', 'Salad cart'], stock: ['teaSalad', 'paungdin', 'coconut', 'water'] },
];
export const BETEL: { name: T2; stock: GoodId[] } = { name: ['ကွမ်းယာဆိုင်', 'Betel stand'], stock: ['betel', 'candy', 'sunflower', 'water', 'newspaper'] };
export const STALLS: { name: T2; stock: GoodId[] }[] = [
  { name: ['သစ်သီးဆိုင်', 'Fruit stall'], stock: ['bananas', 'oranges', 'melon', 'coconut'] },
  { name: ['ဟင်းသီးဟင်းရွက်ဆိုင်', 'Vegetable stall'], stock: ['tomatoes', 'greens', 'chickpeas', 'salt'] },
  { name: ['ပန်းဆိုင်', 'Flower stall'], stock: ['jasmine', 'roses', 'lotus', 'candles', 'incense'] },
  { name: ['ငါးခြောက်ဆိုင်', 'Dried fish stall'], stock: ['fishDry', 'ngapi', 'prawns', 'salt'] },
  { name: ['မုန့်ဆိုင်', 'Snack stall'], stock: ['linmayar', 'paungdin', 'semolina', 'jaggery', 'teaSalad'] },
  { name: ['အမှတ်တရပစ္စည်းဆိုင်', 'Souvenir stall'], stock: ['puppet', 'marble', 'toy', 'bagShan', 'hatBamboo'] },
];
/** What the stalls at the hill, the pagodas and U Bein Bridge sell, by kind and for the odd one by its id. */
export const SIGHTS: Record<Stall['sells'], GoodId[]> = {
  flowers: ['jasmine', 'roses', 'lotus', 'candles', 'incense', 'goldLeaf'],
  snacks: ['friedMix', 'corn', 'teaSalad', 'paungdin', 'water'],
  drinks: ['sugarcane', 'lime', 'coconut', 'icecream', 'water'],
  souvenirs: ['puppet', 'marble', 'jadePendant', 'bagShan', 'hatBamboo', 'cityMap'],
  tea: ['tea', 'teaStrong', 'coffee', 'samosa', 'ikyakway'],
  fruit: ['bananas', 'oranges', 'melon', 'coconut'],
};
export const SIGHT: Record<string, GoodId[]> = { 'ubein-snacks': ['fishFried', 'prawnFried', 'gourd', 'lime', 'water'] };

/** What a gold shop pays, against its own price. */
export const BUYBACK = 0.95;
/** Off the price for someone who asks nicely, by how the town thinks of them; 0 is a no. */
export const bargain = (goodwill: number) => (goodwill < 0 ? 0 : goodwill < 8 ? 0.05 : goodwill < 20 ? 0.1 : 0.15);
/** Nobody haggles over a bowl of noodles or a doctor's fee. */
export const haggles = (g: Good) => !g.eat && !g.drink && !g.service && !g.ticket && !g.gold;
