import type { ClientContext, PanelHandle } from '@flagstone-engine/client';
import type { z } from '@flagstone-engine/schema';
import type { FloorPoint } from '@flagstone-engine/sim';
import { button, COLUMN, element, PAPER } from './paper.ts';
import { isBeside, NOTICE_WALL_TILES, NoticeWallOpened, ReadNoticeIntent, type runModule } from './shared.ts';
import { handbill } from './theme.ts';

type Notice = z.output<typeof NoticeWallOpened.schema>['notices'][number];

/** The wall: every notice earned by its title, the unread ones marked. */
function wallPage(notices: readonly Notice[], open: (notice: Notice) => void): HTMLElement {
  return element(
    'div',
    'width:min(440px, 90vw);font-size:13px',
    ...notices.map((notice) =>
      handbill(
        element(
          'div',
          `${PAPER};margin-bottom:6px;display:flex;align-items:center;gap:10px`,
          element('span', `flex:1;font-size:14px;${notice.read ? '' : 'font-weight:700'}`, notice.title),
          ...(notice.read ? [] : [element('span', 'background:#8a1f11;color:#fff;border-radius:3px;padding:1px 6px;font-weight:700', 'New')]),
          button('Read', () => open(notice)),
        ),
      ),
    ),
    ...(notices.length > 0 ? [] : [element('div', `${PAPER};font-style:italic`, 'Nothing here for you yet. Finish a night, and there will be.')]),
  );
}

function noticePage(notice: Notice, back: () => void): HTMLElement {
  const toWall = button('Back to the wall', back);
  toWall.style.alignSelf = 'flex-start';
  // A long page is higher than a small window, so its text scrolls between its title and the button.
  return element(
    'div',
    `${PAPER};${COLUMN};width:min(440px, 90vw);box-sizing:border-box;font-size:14px;line-height:1.4`,
    element('div', 'font-weight:700;font-size:16px;text-align:center;margin:4px 0 8px', notice.title),
    element(
      'div',
      'min-height:0;overflow-y:auto;margin-bottom:8px',
      ...notice.text.map((paragraph) => element('p', 'margin:0 0 8px', paragraph)),
      element('p', 'margin:0;text-align:right;font-style:italic', notice.signed),
    ),
    toWall,
  );
}

/** The notice wall in the yard. */
export function noticeWallPanel(ctx: ClientContext<typeof runModule>): void {
  /** The left tile of the wall that is being read. */
  let wallAt: FloorPoint | undefined;
  const wall: PanelHandle = ctx.panel({
    id: 'run:noticeWall',
    title: 'The notice wall',
    position: 'center',
    mount(el) {
      el.style.cssText = COLUMN;
      ctx.onFrame(() => {
        if (wallAt === undefined) return;
        const self = ctx.self();
        // Someone who walks off has done reading.
        if (isBeside(self === null ? undefined : ctx.entity(self)?.position, wallAt, NOTICE_WALL_TILES)) return;
        wallAt = undefined;
        wall.close();
      });
      return undefined;
    },
  });
  ctx.on(NoticeWallOpened, ({ at, notices }) => {
    wallAt = at;
    let pages = notices;
    const showWall = (): void => wall.element.replaceChildren(wallPage(pages, open));
    const open = (notice: Notice): void => {
      wall.element.replaceChildren(handbill(noticePage(notice, showWall)));
      if (notice.read) return;
      pages = pages.map((page) => (page.id === notice.id ? { ...page, read: true } : page));
      void ctx.send(ReadNoticeIntent, { notice: notice.id });
    };
    showWall();
    wall.open();
  });
  ctx.onMapEnter(() => {
    wallAt = undefined;
    wall.close();
  });
}
