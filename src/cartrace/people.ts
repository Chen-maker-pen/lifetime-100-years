import type { T2 } from '../living/missions';
import type { Look } from '../thazin/avatar';

// The neighbours who race, and the one who tells everybody about it.

export type CarterId = 'htaung' | 'maung' | 'thandar' | 'thardin';
export type PersonId = CarterId | 'daw';
export interface Person { name: T2; role: T2; color: string; look: Look; /** Their two bullocks: hide, and shade. */ oxen?: [string, string][]; }

export const CARTERS: Record<PersonId, Person> = {
  htaung: { name: ['ကိုဖိုးထောင်', 'Ko Phoe Htaung'], role: ['ဘေးအိမ်က အကြွားသန်ဆုံး', 'next door, and the biggest boaster in the village'], color: '#d8452e',
    look: { outfit: 'longyi', model: 'man', shirt: '#d8452e', longyi: '#2c3a58', hat: false, skin: '#a9714c' }, oxen: [['#8a5a3a', 'rgba(50,28,16,0.6)'], ['#7a4e34', 'rgba(45,25,15,0.6)']] },
  maung: { name: ['ကိုကြီးမောင်', 'Ko Gyi Maung'], role: ['လမ်းထိပ်က အစားကြီးသူ', 'from the end of the lane, always eating'], color: '#e0a92a',
    look: { outfit: 'longyi', model: 'farmer', shirt: '#e0a92a', longyi: '#4a2f1e', hat: true, build: 1.2, skin: '#98603f' }, oxen: [['#5a524c', 'rgba(20,18,16,0.6)'], ['#69605a', 'rgba(25,22,20,0.6)']] },
  thandar: { name: ['မသန္တာ', 'Ma Thandar'], role: ['ဆန်စက်ပိုင်ရှင့်သမီး', 'the miller’s daughter, who never misses a bend'], color: '#2f9a8f',
    look: { outfit: 'longyi', model: 'woman', shirt: '#2f9a8f', longyi: '#5a2348', hat: false, skin: '#b9835c' }, oxen: [['#efe8da', 'rgba(120,100,80,0.45)'], ['#e6dcc8', 'rgba(120,100,80,0.45)']] },
  thardin: { name: ['ဦးသာဒင်', 'U Thar Din'], role: ['၆ နှစ်ဆက် ချန်ပီယံ', 'champion six years running'], color: '#7a4fb5',
    look: { outfit: 'longyi', model: 'elder', shirt: '#ece6d6', longyi: '#4a2a6a', old: true, hat: false }, oxen: [['#3a3330', 'rgba(10,8,8,0.6)'], ['#322c2a', 'rgba(10,8,8,0.6)']] },
  daw: { name: ['ဒေါ်စိန်မြ', 'Daw Sein Mya'], role: ['ပွဲကြေညာသူ', 'who has the loudspeaker'], color: '#d86a9a',
    look: { outfit: 'longyi', model: 'auntie', shirt: '#d86a9a', longyi: '#3a2a5a', hat: false } },
};
export const CARTER_IDS: CarterId[] = ['htaung', 'maung', 'thandar', 'thardin'];
/** U Ba Hla's two, lent for the day: Big White and Little Brown. */
export const MINE: { color: string; oxen: [string, string][] } = { color: '#2f6ac0', oxen: [['#e4ddce', 'rgba(70,60,50,0.55)'], ['#b98f68', 'rgba(70,45,28,0.6)']] };
