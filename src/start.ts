import { boot } from './boot';
import { intro } from './intro';
import { choosePlayer } from './who';

// The first thing that runs. A phone has no keys to walk with, so it is told to
// come back on a computer, and nothing of the game is downloaded there.

/** Touched with a finger and nothing finer. A laptop with a touch screen still has its touchpad. */
function handheld() {
  const ua = navigator.userAgent;
  const phone = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData?.mobile || /iPhone|iPod|Android.+Mobile/.test(ua);
  return !!phone || (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches);
}

function play() {
  document.documentElement.classList.remove('handheld');
  boot.progress(0.12);
  // somebody new says who they are first: the film then has its sound, and the game is loaded behind it
  choosePlayer().then(() => intro()).then(() => import('./trip/main')).catch((e: unknown) => {
    console.error(e);
    boot.fail('ဂိမ်း ဖွင့်လို့မရဘူး။ အင်တာနက်ကို စစ်ပြီး ပြန်စမ်းပါ', 'The game could not start. Check your connection and try again');
  });
}

document.querySelector('#boot .retry')!.addEventListener('click', () => location.reload());

if (handheld()) {
  document.documentElement.classList.add('handheld');
  document.querySelector('#boot .anyway')!.addEventListener('click', play);
  const send = document.querySelector<HTMLButtonElement>('#boot .send')!;
  send.addEventListener('click', async () => {
    const url = location.origin + location.pathname;
    try {
      if (navigator.share) { await navigator.share({ title: document.title, url }); return; }
      await navigator.clipboard.writeText(url);
      send.textContent = 'ကူးပြီးပြီ ✓ · Copied';
    } catch (e) {
      // closing the share sheet is not a fault
      if ((e as Error).name !== 'AbortError') send.textContent = url;
    }
  });
} else play();
