import type * as THREE from 'three';
import type { TripSound } from '../trip/audio';
import type { Walker } from '../trip/chapter';
import type { P2 } from '../trip/layout';
import type { TripUI } from '../trip/ui';
import type { TripWorld } from '../trip/world';
import type { Driving } from '../drive';
import type { Game } from '../game';
import type { RingGame } from '../living/games';
import type { JournalRow } from '../living/journal';
import type { Ctx } from '../living/missions';
import type { Say, T2 } from '../living/missions';
import type { TalkChoice, TalkLine, Townsfolk, Townsman } from '../open/people';
import type { OwnRow } from '../shops';
import type { Avatar } from '../thazin/avatar';
import type { MoodId } from './slot';
import type { AutoJob, AutoPick } from '../auto';

// What a game mood is. All moods share one world (villages, river, Mandalay,
// people, shops, vehicles); a mood adds its own things, talk and goals to it.

/** Something in the world that can be hovered, clicked and used with E. */
export interface MoodThing {
  id: string;
  /** Radius for pointing at. */
  r: number;
  /** null while it is not there. */
  pos(): THREE.Vector3 | null;
  /** For something wide and flat, such as a field: how far along the pointer's ray it is, or null. */
  hit?(ray: THREE.Ray): number | null;
  /** Metres further off than it stands, where E is concerned: for something that follows at the player's heels. */
  shy?(): number;
  /** A click on it that needs no menu; x and z are where on the ground it fell. True when used. */
  tap?(at: { x: number; z: number }): boolean;
  name(): string;
  state(): string;
  menu(): { my: string; en: string; ok: boolean; reason?: string; go?: () => void }[];
}

/** A contest that costs years of life when it is lost: one of Grandpa's dreams, or a hard one. */
export type Wager = 'dream' | 'hard';
/** Years of life won and lost (src/dreams/years.ts). Only the life in which Grandpa's story is told has them. */
export interface Stakes {
  /** What winning pays, where `usual` is the prize elsewhere. */
  prize(kind: Wager, usual: number): number;
  /** Whether there are years enough left to lose. */
  enough(kind: Wager): boolean;
  /** What there is to lose, for the button that begins it. */
  risk(kind: Wager): string;
  /** And under it: what there is to win, or what is missing. */
  say(kind: Wager, usual: number): string;
  /** Takes the years, and says what is left. */
  lose(kind: Wager): string;
  /** How much slower Grandpa makes the others, as a share. */
  help(): number;
}

/** What a mood is given to work with. Positions are in the world's metres (src/trip/layout.ts; `F()` turns farm metres into them). */
export interface MoodHost {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  world: TripWorld;
  game: Game;
  me: Avatar;
  /** The player's body. Write to it to push them about. */
  p: Walker;
  folk: Townsfolk;
  /** Vehicles, roads and traffic. */
  drive: Driving;
  ui: TripUI;
  sound: TripSound;
  /** The timing game (Space, E or a click as the ring closes). */
  ring: RingGame;
  name(): string;
  /** On foot or on a vehicle of their own, and not in the middle of the rice trip. */
  free(): boolean;
  /** On foot, with nothing else going on. */
  afoot(): boolean;
  /** Someone is speaking, or a page or a menu has the screen. */
  reading(): boolean;
  /** Gets the player off a bicycle or a vehicle. */
  dismount(): void;
  pay(n: number, what: T2): boolean;
  earn(n: number, what: T2): void;
  goodwill(n: number): void;
  toast(text: T2, good?: boolean): void;
  say(line: TalkLine): void;
  /** Walks there, round whatever is in the way, then does it. Any walking key stops. */
  walkTo(label: string, at: P2, reach: number, then: () => void): void;
  /** Lets game time pass behind a fade. */
  pass(minutes: number): void;
  /** Fades out, does it, and fades in again. */
  behindFade(then: () => void): void;
  setPose(x: number, z: number, heading: number): void;
  /** Puts down whatever they are doing and is there at once, behind a fade. Says why when it cannot be. */
  travel(to: { x: number; z: number; h: number }): boolean;
  /** The nearest spot to this where a person can stand. */
  clear(at: P2): P2;
  /** The mood's own record, kept in its save. `load` gives what was kept, or `fresh()`. */
  load<T extends object>(fresh: () => T): T;
  keep(state: object): void;
  /** Writes the whole game down now. */
  persist(): void;
  /** The main story of the open world (src/living/bell.ts), for a mood that tells it as part of its own. */
  tale: { ctx: Ctx; bell: { frame: P2; turn: number; ring(): void; stay(on: boolean): void } };
  /** The farm that works by itself (src/auto). */
  auto: { readonly on: boolean; start(): void };
  /** The nearest tea stall with a board to play chess or checkers at (src/board). */
  boardGame(): { my: string; en: string; at: P2; /** From the player's seat to the other one. */ dir: P2 } | null;
  /** Big letters that float up: what was just gained. */
  pop(text: string): void;
  /** A scene of a mood built round this one has the player's hands and keys just now. */
  held?(): boolean;
  readonly stakes?: Stakes;
  /** Clears this mood's save and starts it again from the beginning. */
  restart(): void;
}

/** A gun in the player's hands. While there is one the mouse aims it, and the everyday view gives way to it. */
export interface Shooter {
  /** Degrees across the sights, or null with them down. */
  readonly fov: number | null;
  /** Metres the eyes sink, crouching. */
  readonly low: number;
  /** Pressed up against cover: seen from behind, looking over it. */
  readonly behind?: boolean;
  /** How fast the sights turn with the mouse, 1 as usual; less while they are on someone. */
  readonly steady?: number;
  trigger(down: boolean): void;
  sights(down: boolean): void;
  /** One notch of the wheel; 1 is away. */
  wheel(way: number): void;
}

/** A mood while it is being played. Everything is optional. */
export interface MoodRun {
  things?: MoodThing[];
  /** The Activities card and the gold ring; null leaves it to the farm. A story followed in the journal comes first. */
  next?(): { my: string; en: string; at?: P2 | null; /** Someone or somewhere worth being led to: the map shows nothing but this, by name, and no arrow floats over the road. */ who?: T2 } | null;
  /** What the Auto farm button does next on this mood's land; null when there is nothing. The family's rice comes after it. */
  job?(): AutoJob | null;
  /** The player's hands are on this mood's field work. */
  readonly working?: boolean;
  /** Whether the E key is the mood's own just now, so that nothing else near by offers itself for it. */
  reaches?(): boolean;
  /** Bits fly from under the player's hands while they work, though nothing goes by itself. */
  readonly dusty?: boolean;
  /** Stops that work. */
  halt?(): void;
  /** What there is to choose for the Auto farm button's work. */
  picks?(): AutoPick[];
  pick?(id: string): void;
  /** More to say to someone who lives here. */
  talk?(who: Townsman, say: Say): TalkChoice[];
  /** Rows at the top of the journal (J). */
  journal?(): JournalRow[];
  /** Rows in the bag. */
  bag?(): OwnRow[];
  /** Dots on the corner map. */
  dots?(): { x: number; z: number; color: string }[];
  /** A line to follow on the corner map. */
  route?(): { line: P2[]; name: T2; sure: boolean } | null;
  /** Keys come here before the rest of the game, unless someone is speaking. True when used. */
  key?(code: string): boolean;
  keyUp?(code: string): void;
  /** A click on nothing in particular. True when used. */
  click?(): boolean;
  /** The player cannot walk just now. */
  readonly locked?: boolean;
  /** What the body is doing, over whatever the farm would show. */
  readonly pose?: Avatar['work'] | null;
  /** What they are carrying, over the same. */
  readonly hold?: Avatar['hold'] | null;
  /** The mood holds the player's feet off the ground. */
  readonly lifted?: boolean;
  /** Walking speed, 1 as usual. */
  readonly pace?: number;
  /** Something quick is going on in one small place: what is far off is left out of the picture, to keep it smooth. */
  readonly lite?: boolean;
  /** Set while the player is taking aim at things. */
  readonly shooter?: Shooter | null;
  /** Radians the camera rolls. */
  readonly sway?: number;
  /** The last word on the camera each frame, for a blow that shakes it. */
  view?(camera: THREE.PerspectiveCamera): void;
  /**
   * Danger: the streets are empty, nobody can be spoken with, and E and the pointer reach only the
   * mood's own things and vehicles. Farm work waits.
   */
  readonly alarm?: boolean;
  /** A scene is being played in the open street: people go about their day, but the new player's guide keeps quiet. */
  readonly scene?: boolean;
  /** Someone of the mood's own has the passenger's seat, so nobody else asks for a ride. */
  readonly full?: boolean;
  /** No going home to sleep just now, for the same reasons or in the middle of a fight. */
  readonly restless?: boolean;
  /** Things of the mood that E goes to before the farm's own jobs and the people standing by. */
  before?(id: string): boolean;
  /** Replaces what someone says first. */
  greet?(who: Townsman): T2 | null;
  /** Every frame, not while the mood menu is open. */
  update?(dt: number, time: number): void;
  /** For automated checks. */
  debug?: unknown;
}

export interface Mood {
  id: MoodId;
  title: T2;
  /** One line under the title. */
  line: T2;
  about: T2;
  /** Picture on the card, in public/moods. */
  image: string;
  /** Which of the city's stories are told: the main one and the rest, only the rest, or none. */
  stories: 'all' | 'side' | 'none';
  /** Game minutes from watering to ripe rice; two days unless given. */
  grow?: number;
  /** Once, when a new game begins in this mood. */
  begin?(game: Game): void;
  create?(host: MoodHost): MoodRun;
}
