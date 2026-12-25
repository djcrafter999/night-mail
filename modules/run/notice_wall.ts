import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { type FloorPoint, type MapInstance, OK, Position, reject } from '@flagstone-engine/sim';
import type {} from '../roadworks/shared.ts';
import type { NightProgress } from './night_progress.ts';
import { isBeside, NOTICE_WALL_TILES, NoticesRead, NoticeWallOpened, ReadNoticeIntent, type runModule } from './shared.ts';

/** The notice wall in the yard: a page of the story for each night a character has finished, and which of them they have read. */
export function noticeWall(ctx: ServerContext<typeof runModule>, progress: NightProgress): void {
  const { world } = ctx;
  const notices = ctx.content('notices');
  const readBy = (player: EntityId): readonly string[] => world.instanceOf(player)?.entities.get(player, NoticesRead)?.read ?? [];
  const wallsOn = (instance: MapInstance): FloorPoint[] =>
    ctx
      .placed('notice_wall')
      .filter(({ mapId }) => mapId === instance.mapId)
      .map(({ entity: { x, y, floor } }) => ({ x, y, floor }));

  const earned = (player: EntityId) => {
    const read = readBy(player);
    return [...notices]
      .filter(([, { night }]) => progress.hasFinishedNight(player, night))
      .sort(([, a], [, b]) => a.night - b.night)
      .map(([id, { night: _, ...page }]) => ({ id, ...page, read: read.includes(id) }));
  };

  // The action key opens the wall from any tile beside it.
  ctx.use('roadworks').features((instance) =>
    wallsOn(instance).flatMap((at) =>
      Array.from({ length: NOTICE_WALL_TILES }, (_, i) => ({
        at: { ...at, x: at.x + i },
        use: (player: EntityId) => {
          ctx.notify(NoticeWallOpened, { at, notices: earned(player) }, [player]);
          return undefined;
        },
      })),
    ),
  );

  ctx.intent(ReadNoticeIntent, (instance, player, { notice: id }) => {
    const notice = notices.get(id);
    // The same answer for both, so that nobody learns of a notice they have not earned.
    if (notice === undefined || !progress.hasFinishedNight(player, notice.night)) return reject('no_such_notice');
    const at = instance.entities.get(player, Position);
    if (!wallsOn(instance).some((wall) => isBeside(at, wall, NOTICE_WALL_TILES))) return reject('not_at_wall');
    const read = readBy(player);
    if (read.includes(id)) return OK;
    instance.entities.set(player, NoticesRead, { read: [...read, id] });
    ctx.saveNow([player]);
    return OK;
  });
}
