import { myNum } from '../trip/ui';
import type { Team } from './drive';
import './cartrace.css';

// The bullocks' wind, and the beat of their hooves to call them on.

export function createBars() {
  const box = document.createElement('div');
  box.className = 'cart-reins';
  box.hidden = true;
  box.innerHTML = '<label><span>နွားအား · Wind</span><b></b></label><div class="wind"><i></i></div><label><span>Space · အလယ်ရောက်ရင် အော်ပါ · Call them at the middle</span><b></b></label><div class="beat"><u></u><i></i></div>';
  document.body.append(box);
  const [state, streak] = box.querySelectorAll('b');
  const wind = box.querySelector<HTMLElement>('.wind i')!, beat = box.querySelector<HTMLElement>('.beat')!, dot = box.querySelector<HTMLElement>('.beat i')!;
  let glow = 0;
  const text = (n: Node, v: string) => { if (n.textContent !== v) n.textContent = v; };
  return {
    show(on: boolean) { box.hidden = !on; },
    /** The call was in time, or it was not. */
    called(how: 'good' | 'bad') { beat.classList.remove('good', 'bad'); beat.classList.add(how); glow = 0.3; },
    update(t: Team, dt: number) {
      const k = t.wind / t.most;
      wind.style.transform = `scaleX(${k.toFixed(3)})`;
      box.classList.toggle('low', k < 0.35 && !t.spent);
      box.classList.toggle('spent', t.spent);
      text(state, t.spent ? 'မောနေပြီ · Out of breath' : '');
      text(streak, t.streak > 1 ? `×${myNum(t.streak)} ♪` : '');
      dot.style.left = `${(t.beat * 100).toFixed(1)}%`;
      beat.classList.toggle('done', t.called);
      glow -= dt;
      if (glow <= 0) beat.classList.remove('good', 'bad');
    },
  };
}
