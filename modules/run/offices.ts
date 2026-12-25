import type { InventoryApi } from '@flagstone-engine/inventory/shared';
import { LightSource } from '@flagstone-engine/lighting/shared';
import type { EntityId } from '@flagstone-engine/schema';
import type { ServerContext } from '@flagstone-engine/server';
import { Blocker, type FloorPoint, type MapInstance, PlayerControlled, Position, Sprite, Unsaved } from '@flagstone-engine/sim';
import { BagTaken, MailPost, NoBagsLeft, OfficeCounter, OfficeNotice, POST_LANTERN, type RunApi, type runModule, UP_BAG } from './shared.ts';

// These float in the dark, so each is short enough to fit in the light of a lantern.
const SHUT = 'Shut: use the road post.';
const NO_MORE = 'No more bags here.';
const WRONG_POST = 'Wrong post for that bag.';
/** The light over an office door is this near its counter. */
const DOOR_REACH = 2;

/** The villages' post offices, and the roadside mail posts that stand in for some of them (R8, R12, R21). */
export function offices(
  ctx: ServerContext<typeof runModule>,
  inventory: InventoryApi,
  { carriedBag }: Pick<RunApi, 'carriedBag'>,
  refuseSecondBag: (entity: EntityId) => void,
  /** Hands in the down bag a character carries at a village's post. Returns a reject code if it is not that village's. */
  handIn: (entity: EntityId, village: string) => string | undefined,
): {
  /** Puts out the counters and the posts of a copy that has just opened. Every office is open, and no post is in use. */
  readonly open: (instance: MapInstance, bagsAt: (village: string) => number) => void;
  /** Adds up bags to the offices of a copy. */
  readonly add: (instance: MapInstance, moreAt: (village: string) => number) => void;
  /** Shuts these villages' offices and moves the bags they have left to their posts. */
  readonly usePosts: (instance: MapInstance, villages: readonly string[]) => void;
  /** The up bags a copy has been given in all. */
  readonly upBags: (instance: MapInstance) => number;
  /** Whether a village's office is shut on a copy. */
  readonly isShut: (instance: MapInstance, village: string) => boolean;
  readonly sayShut: (entity: EntityId) => void;
} {
  const lighting = ctx.use('lighting');
  const given = new WeakMap<MapInstance, number>();
  const say = (entity: EntityId, text: string): void => ctx.notify(OfficeNotice, { text }, [entity]);
  const sayShut = (entity: EntityId): void => say(entity, SHUT);

  /** Sets how many bags a counter has left. A bag lies on it while there are any, and then only the bell. */
  const stock = (instance: MapInstance, counter: EntityId, village: string, bags: number): void => {
    instance.entities.set(counter, OfficeCounter, { village, bags });
    instance.entities.set(counter, Sprite, { spriteId: 'night-mail:bags', animation: bags > 0 ? 'up' : 'bell' });
  };
  /** Sets how many bags hang on a post in use. */
  const hang = (instance: MapInstance, post: EntityId, village: string, bags: number): void => {
    instance.entities.set(post, MailPost, { village, inUse: true, bags });
    instance.entities.set(post, Sprite, { spriteId: 'night-mail:mail_post', animation: bags > 0 ? 'up' : 'empty' });
  };

  const put = (instance: MapInstance, { x, y, floor }: FloorPoint): EntityId => {
    const id = instance.entities.create();
    instance.entities.set(id, Unsaved, {});
    instance.entities.set(id, Position, { x, y, floor, facing: 'south' });
    return id;
  };
  const countersOn = (instance: MapInstance) =>
    instance.entities.with(OfficeCounter, Position).flatMap((id) => {
      const [value, at] = [instance.entities.get(id, OfficeCounter), instance.entities.get(id, Position)];
      return value === undefined || at === undefined ? [] : [{ id, at, value }];
    });
  const postsOn = (instance: MapInstance) =>
    instance.entities.with(MailPost, Position).flatMap((id) => {
      const [value, at] = [instance.entities.get(id, MailPost), instance.entities.get(id, Position)];
      return value === undefined || at === undefined ? [] : [{ id, at, value }];
    });
  /** The light over an office door goes out when the office is shut: it would call runners up a lane for nothing. */
  const darken = (instance: MapInstance, counter: FloorPoint): void => {
    for (const id of instance.entities.with(LightSource, Position)) {
      const at = instance.entities.get(id, Position);
      if (at === undefined || instance.entities.has(id, PlayerControlled)) continue;
      if (at.floor === counter.floor && Math.max(Math.abs(at.x - counter.x), Math.abs(at.y - counter.y)) <= DOOR_REACH) lighting.setLight(id, null);
    }
  };

  /** A player takes an up bag from a counter or a post, and `left` puts back what is left. */
  const take = (instance: MapInstance, entity: EntityId, village: string, bags: number, left: (bags: number) => void, atPost: boolean): string | undefined => {
    if (carriedBag(entity) !== undefined) {
      refuseSecondBag(entity);
      return 'one_bag';
    }
    if (bags === 0) {
      if (atPost) say(entity, NO_MORE);
      else instance.events.emit(NoBagsLeft, { entity, village });
      return 'none_left';
    }
    if (inventory.give(entity, UP_BAG) > 0) return 'bag_full';
    left(bags - 1);
    instance.events.emit(BagTaken, { entity, village, ...(atPost && { atPost }) });
    return undefined;
  };

  // The action key takes a bag from the counter beside the player, or works on the post.
  ctx.use('roadworks').features((instance) => [
    ...countersOn(instance).map(({ id, at, value: { village, bags, shut } }) => ({
      at,
      use: (entity: EntityId) => {
        if (shut) {
          sayShut(entity);
          return 'office_shut';
        }
        return take(instance, entity, village, bags, (left) => stock(instance, id, village, left), false);
      },
    })),
    ...postsOn(instance)
      .filter(({ value }) => value.inUse)
      .map(({ id, at, value: { village, bags } }) => ({
        at,
        use: (entity: EntityId) => {
          const carried = carriedBag(entity);
          if (carried === undefined || carried === UP_BAG)
            return take(instance, entity, village, bags, (left) => hang(instance, id, village, left), true);
          const refused = handIn(entity, village);
          if (refused === 'wrong_village') say(entity, WRONG_POST);
          return refused;
        },
      })),
  ]);

  return {
    // R8: every copy of a map has its own counters, full when it opens.
    open: (instance, bagsAt) => {
      let total = 0;
      for (const { mapId, entity, props } of ctx.placed('office_counter')) {
        if (mapId !== instance.mapId) continue;
        const bags = bagsAt(props.village);
        stock(instance, put(instance, entity), props.village, bags);
        total += bags;
      }
      for (const { mapId, entity, props } of ctx.placed('mail_post')) {
        if (mapId !== instance.mapId) continue;
        const post = put(instance, entity);
        instance.entities.set(post, Blocker, { movement: true, sight: false });
        instance.entities.set(post, MailPost, { village: props.village, inUse: false, bags: 0 });
        instance.entities.set(post, Sprite, { spriteId: 'night-mail:mail_post', animation: 'idle' });
      }
      given.set(instance, total);
    },
    add: (instance, moreAt) => {
      for (const { id, value } of countersOn(instance)) {
        const more = moreAt(value.village);
        if (more <= 0) continue;
        stock(instance, id, value.village, value.bags + more);
        given.set(instance, (given.get(instance) ?? 0) + more);
      }
    },
    usePosts: (instance, villages) => {
      for (const { id: post, value } of postsOn(instance)) {
        const counter = countersOn(instance).find((c) => c.value.village === value.village);
        if (counter === undefined || !villages.includes(value.village)) continue;
        hang(instance, post, value.village, counter.value.bags);
        lighting.setLight(post, POST_LANTERN);
        instance.entities.set(counter.id, OfficeCounter, { village: value.village, bags: 0, shut: true });
        instance.entities.set(counter.id, Sprite, { spriteId: 'night-mail:bags', animation: 'shut' });
        darken(instance, counter.at);
      }
    },
    upBags: (instance) => given.get(instance) ?? 0,
    isShut: (instance, village) => countersOn(instance).some(({ value }) => value.village === village && value.shut),
    sayShut,
  };
}
