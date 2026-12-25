import { audio } from '../audio';
import { Sound } from '../thazin/audio';

// Chapter 3 sounds on top of the village set: horns, bells, sacks and ropes.
// Engines, traffic and the places along the way are in soundscape.ts.

export class TripSound extends Sound {
  horn(level = 1) { audio.play('horn.truck', null, { level }); }
  bikeBell(level = 1) { audio.play('bell.bicycle', null, { level }); }

  /** The bronze bell at the ghat, struck three times. */
  ghatBell(level = 1) {
    for (let i = 0; i < 3; i++) audio.play('bell.small', null, { level, delay: i * 1.1 });
  }

  /** A sack set down on boards. */
  sackDown() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.burst(t, 0.18, 'lowpass', 500, 0.8, 0.3);
    this.tone(t, 90, 60, 0.15, 0.15, 'sine');
  }

  rope() {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 4; i++) this.burst(t + i * 0.18, 0.12, 'bandpass', 1800, 2, 0.06, 900);
  }
}
