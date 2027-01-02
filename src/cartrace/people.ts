import type { T2 } from '../living/missions';
import type { Look } from '../thazin/avatar';

// The neighbours who race, and the one who tells everybody about it.

export type CarterId = 'htaung' | 'maung' | 'thandar' | 'thardin';
export type PersonId = CarterId | 'daw';
export interface Person { name: T2; role: T2; color: string; look: Look; /** Their two bullocks: hide, and shade. */ oxen?: string[]; }

export const CARTERS: Record<PersonId, Person> = {
  htaung: { name: ['ကိုဖိုးထောင်', 'Ko Phoe Htaung'], role: ['ဘေးအိမ်က အကြွားသန်ဆုံး', 'next door, and the biggest boaster in the village'], color: '#d8452e',
    look: { outfit: 'longyi', model: 'man', shirt: '#d8452e', longyi: '#2c3a58', hat: false, skin: '#a9714c' }, oxen: ['#c99a78', '#b98a6c'] },
  maung: { name: ['ကိုကြီးမောင်', 'Ko Gyi Maung'], role: ['လမ်းထိပ်က အစားကြီးသူ', 'from the end of the lane, always eating'], color: '#e0a92a',
    look: { outfit: 'longyi', model: 'farmer', shirt: '#e0a92a', longyi: '#4a2f1e', hat: true, build: 1.2, skin: '#98603f' }, oxen: ['#8f8781', '#9d948c'] },
  thandar: { name: ['မသန္တာ', 'Ma Thandar'], role: ['ဆန်စက်ပိုင်ရှင့်သမီး', 'the miller’s daughter, who never misses a bend'], color: '#2f9a8f',
    look: { outfit: 'longyi', model: 'woman', shirt: '#2f9a8f', longyi: '#5a2348', hat: false, skin: '#b9835c' }, oxen: ['#ffffff', '#f6ecd8'] },
  thardin: { name: ['ဦးသာဒင်', 'U Thar Din'], role: ['၆ နှစ်ဆက် ချန်ပီယံ', 'champion six years running'], color: '#7a4fb5',
    look: { outfit: 'longyi', model: 'elder', shirt: '#ece6d6', longyi: '#4a2a6a', old: true, hat: false }, oxen: ['#6f6662', '#655d59'] },
  daw: { name: ['ဒေါ်စိန်မြ', 'Daw Sein Mya'], role: ['ပွဲကြေညာသူ', 'who has the loudspeaker'], color: '#d86a9a',
    look: { outfit: 'longyi', model: 'auntie', shirt: '#d86a9a', longyi: '#3a2a5a', hat: false } },
};
export const CARTER_IDS: CarterId[] = ['htaung', 'maung', 'thandar', 'thardin'];
/** U Ba Hla's two, lent for the day: Big White and Little Brown. */
export const MINE: { color: string; oxen: string[] } = { color: '#2f6ac0', oxen: ['#ffffff', '#e0b48a'] };
