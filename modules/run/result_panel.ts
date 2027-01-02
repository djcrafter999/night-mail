import type { ClientContext } from '@flagstone-engine/client';
import type { z } from '@flagstone-engine/schema';
import { IN_TEXT, mark } from '../shared/marks.ts';
import {
  ABOARD_POINTS,
  CLEAN_SWAP_POINTS,
  CoachLeaves,
  CrewGoesHome,
  DELIVERY_POINTS,
  LOST_POINTS,
  QUAY_POINTS,
  RESULT_MS,
  RunEnded,
  type runModule,
} from './shared.ts';
import { stamps } from './theme.ts';

const WAYS: Readonly<Record<string, string>> = { high_road: 'High Road', low_road: 'Low Road', old_road: 'Old Road', new_cut: 'New Cut' };

/** What the road rolled that run, on a night that rolls. */
function rollLines({ washedOut, branchesNear, twoBagsAt }: NonNullable<z.output<typeof RunEnded.schema>['roll']>): [label: string, value: string][] {
  return [
    ['Washed out', washedOut.map((way) => WAYS[way] ?? way).join(', ')],
    ['Branches near', branchesNear.join(', ')],
    ['Two bags at', twoBagsAt.join(', ')],
  ];
}

/** The rows of the result, in order: what it is and how it reads. */
export function resultLines({
  aboard,
  delivered,
  cleanSwaps,
  lost,
  score,
  best,
  lamp,
  practice,
  stoppedAt,
  roll,
}: z.output<typeof RunEnded.schema>): [label: string, value: string][] {
  return [
    stoppedAt === undefined ? ['The coach reached the quay', `${QUAY_POINTS}`] : ['The coach', `stopped at ${stoppedAt}`],
    ['Bags aboard', `${aboard} × ${ABOARD_POINTS}`],
    ['Bags delivered', `${delivered} × ${DELIVERY_POINTS}`],
    ['Clean swaps', `${cleanSwaps} × ${CLEAN_SWAP_POINTS}`],
    ['Bags lost', `${lost} × −${LOST_POINTS}`],
    ['Score', `${score} of ${best}`],
    ['Lamp', practice ? 'none in practice' : (lamp ?? 'none')],
    ...(roll === undefined ? [] : rollLines(roll)),
  ];
}

/** What a player sees of the run's start and end: the count to the coach leaving (R3), and the result (R19, R23). */
export function startAndResult(ctx: ClientContext<typeof runModule>): void {
  let leavesAtMs: number | undefined;
  let closesAtMs: number | undefined;
  let goingHome = false;
  /** The last line of the result: when the crew goes home. */
  let wayHome: HTMLElement | undefined;

  ctx.panel({
    id: 'run:start',
    title: 'The coach leaves',
    hud: true,
    position: 'top-left',
    mount(el) {
      el.style.cssText = 'padding:4px 10px;background:#f1ead6;color:#1c1a16;border-radius:3px;font-size:14px;font-weight:600;width:max-content';
      el.hidden = true;
      ctx.onFrame(() => {
        const left = leavesAtMs === undefined ? 0 : Math.ceil((leavesAtMs - ctx.clock()) / 1000);
        el.hidden = left <= 0;
        const text = `The coach leaves in ${left} s`;
        if (!el.hidden && el.textContent !== text) el.textContent = text;
      });
      return undefined;
    },
  });

  const result = ctx.panel({
    id: 'run:result',
    title: 'The way-bill',
    position: 'center',
    mount(el) {
      // A window is at most 45% of the page wide unless what is in it asks for more, which a narrow page needs.
      el.style.minWidth = 'min(235px, 80vw)';
      const line = document.createElement('div');
      line.style.cssText = 'margin-top:8px;font-size:13px;opacity:.8;text-align:center';
      wayHome = line;
      ctx.onFrame(() => {
        if (closesAtMs === undefined) return;
        const left = Math.ceil((closesAtMs - ctx.clock()) / 1000);
        const text = goingHome ? `Back to the yard in ${left} s` : '';
        if (left > 0) {
          if (line.textContent !== text) line.textContent = text;
          return;
        }
        closesAtMs = undefined;
        result.close();
      });
      return undefined;
    },
  });

  ctx.on(CoachLeaves, ({ atMs }) => {
    leavesAtMs = atMs;
  });
  ctx.on(RunEnded, (e) => {
    result.element.replaceChildren(
      ...resultLines(e).map(([label, value]) => {
        const row = document.createElement('div');
        row.style.cssText = `display:flex;justify-content:space-between;gap:24px;font-size:14px;${label === 'Score' ? 'margin-top:4px;padding-top:4px;border-top:1px solid #1c1a16;font-weight:700' : ''}`;
        row.append(...[label, value].map((text) => Object.assign(document.createElement('span'), { textContent: text })));
        const bags = stamps(label, { 'Bags aboard': e.aboard, 'Bags delivered': e.delivered, 'Bags lost': e.lost }[label] ?? 0);
        if (bags !== undefined) row.lastElementChild?.before(bags);
        if (label === 'Lamp' && e.lamp !== undefined) row.lastElementChild?.prepend(mark(ctx, `lamp_${e.lamp}`, IN_TEXT));
        return row;
      }),
      ...(wayHome === undefined ? [] : [wayHome]),
    );
    if (wayHome !== undefined) wayHome.textContent = '';
    goingHome = false;
    closesAtMs = ctx.clock() + RESULT_MS;
    result.open();
  });
  ctx.on(CrewGoesHome, ({ atMs }) => {
    goingHome = true;
    closesAtMs = atMs;
  });
  // Neither belongs to the next map.
  ctx.onMapEnter(() => {
    leavesAtMs = undefined;
    closesAtMs = undefined;
    result.close();
  });
}
