import type { ClientContext } from '@flagstone-engine/client';
import type { z } from '@flagstone-engine/schema';
import {
  ABOARD_POINTS,
  CLEAN_SWAP_POINTS,
  CoachLeaves,
  DELIVERY_POINTS,
  LOST_POINTS,
  QUAY_POINTS,
  RESULT_MS,
  RunEnded,
  type runModule,
} from './shared.ts';

/** The rows of the result, in order: what it is and how it reads. */
export function resultLines({
  aboard,
  delivered,
  cleanSwaps,
  lost,
  score,
  best,
  stoppedAt,
}: z.output<typeof RunEnded.schema>): [label: string, value: string][] {
  return [
    stoppedAt === undefined ? ['The coach reached the quay', `${QUAY_POINTS}`] : ['The coach', `stopped at ${stoppedAt}`],
    ['Bags aboard', `${aboard} × ${ABOARD_POINTS}`],
    ['Bags delivered', `${delivered} × ${DELIVERY_POINTS}`],
    ['Clean swaps', `${cleanSwaps} × ${CLEAN_SWAP_POINTS}`],
    ['Bags lost', `${lost} × −${LOST_POINTS}`],
    ['Score', `${score} of ${best}`],
  ];
}

/** What a player sees of the run's start and end: the count to the coach leaving (R3), and the result (R19, R23). */
export function startAndResult(ctx: ClientContext<typeof runModule>): void {
  let leavesAtMs: number | undefined;
  let closesAtMs: number | undefined;

  ctx.panel({
    id: 'run:start',
    title: 'The coach leaves',
    hud: true,
    position: 'top-left',
    mount(el) {
      el.style.cssText = 'padding:4px 10px;background:#f1ead6;color:#1c1a16;border-radius:3px;font-size:14px;font-weight:600';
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
    title: 'The run is over',
    position: 'center',
    mount() {
      ctx.onFrame(() => {
        if (closesAtMs === undefined || ctx.clock() < closesAtMs) return;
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
        row.style.cssText = `display:flex;justify-content:space-between;gap:24px;font-size:14px;${label === 'Score' ? 'margin-top:4px;padding-top:4px;border-top:1px solid #556;font-weight:700' : ''}`;
        row.append(...[label, value].map((text) => Object.assign(document.createElement('span'), { textContent: text })));
        return row;
      }),
    );
    closesAtMs = ctx.clock() + RESULT_MS;
    result.open();
  });
  // Neither belongs to the next map.
  ctx.onMapEnter(() => {
    leavesAtMs = undefined;
    closesAtMs = undefined;
    result.close();
  });
}
