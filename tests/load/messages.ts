import type { Dealt } from '../late_nights_plan.ts';

/** What `run.ts`, the server it starts and the bots' processes say to each other. */

export interface ServerSettings {
  readonly db: string;
  readonly names: readonly string[];
  /** A test's own radius, or the game's. */
  readonly viewRadius: number | undefined;
}

export interface BotSettings {
  readonly url: string;
  readonly crews: readonly (readonly string[])[];
  readonly tokens: Readonly<Record<string, string>>;
  readonly kind: 'crews' | 'solo';
}

/** A crew's `Dealt` without its functions, as it stands now. */
export type DealtNow = Omit<Dealt, 'branches' | 'twoBagsAt'> & { readonly branches: number[]; readonly twoBagsAt: readonly string[] };

export type Phase = 'login' | 'yard' | 'road' | 'home';

export type ToServer =
  | { readonly t: 'phase'; readonly phase: Phase }
  | { readonly t: 'parties'; readonly crews: readonly (readonly string[])[] }
  | { readonly t: 'setOut'; readonly names: readonly string[] }
  | { readonly t: 'report' };

export type FromServer =
  | { readonly t: 'ready'; readonly url: string; readonly tokens: Record<string, string>; readonly viewRadius: number }
  | { readonly t: 'dealt'; readonly leader: string; readonly dealt: DealtNow }
  | { readonly t: 'log'; readonly line: string }
  | { readonly t: 'report'; readonly report: ServerReport };

export interface TickSummary {
  readonly ticks: number;
  readonly p50: number;
  readonly p95: number;
  readonly p99: number;
  readonly max: number;
  /** Ticks that took longer than the 50 ms there are for one. */
  readonly over: number;
  /** The slowest 1 percent of the time from one tick's start to the next, which is 50 ms when all is well. */
  readonly gapP99: number;
  /** Mean bytes a second to each player. */
  readonly bytesPerPlayer: number;
}

/** One second of the test. */
export interface Second {
  readonly at: number;
  readonly phase: Phase;
  readonly players: number;
  readonly copies: number;
  readonly entities: number;
  readonly rssMb: number;
  readonly heapMb: number;
  /** Of one core. */
  readonly cpu: number;
  readonly bytes: number;
  /** The mean and the longest tick in it. */
  readonly tickMean: number;
  readonly tickMax: number;
}

export interface ServerReport {
  readonly phases: Partial<Record<Phase, TickSummary>>;
  /** The road while every copy had a coach on it. */
  readonly fullRoad: TickSummary;
  readonly seconds: readonly Second[];
  readonly longestGcMs: number;
  /** Every tick's milliseconds, from the first. What a tick does depends on its number: some systems run every tenth. */
  readonly tickMs: readonly number[];
}

export type ToBots = { readonly t: 'start'; readonly settings: BotSettings } | { readonly t: 'wander'; readonly on: boolean } | Extract<FromServer, { t: 'dealt' }> | { readonly t: 'end' };

export interface CrewResult {
  readonly crew: string;
  readonly stoppedAt?: string | undefined;
  readonly score?: number | undefined;
  /** The first thing that went wrong for one of its bots. */
  readonly trouble?: string | undefined;
}
export type FromBots = { readonly t: 'joined' } | { readonly t: 'result'; readonly result: CrewResult } | { readonly t: 'lag'; readonly p99: number; readonly max: number };
