import { twoHanded } from "./weapon-traits";

type Gear = {
  id: string;
  type: string;
  name: string;
  system: { equipped?: boolean; type?: string; containerId?: string; tags?: { value: string }[] };
};

function slot(item: Gear) {
  if (!item.system.equipped || item.system.containerId) return null;
  if (item.type === "armor") return item.system.type === "shield" ? "shield" : "body";
  return item.type === "weapon" && twoHanded(item) ? "bothHands" : null;
}

/** Resolve an entire Foundry batch together so two simultaneous imports cannot displace each other. */
export default function registerArmourEquipHooks() {
  const pending = new Map<Actor, Set<string>>();
  function reconcile(item: Item, userId: string) {
    const actor = item.parent;
    if (userId !== game.user?.id || !(actor instanceof Actor) || actor.type !== "character" || !slot(item)) return;
    const queued = pending.get(actor);
    if (queued) {
      queued.add(item.id);
      return;
    }
    const ids = new Set([item.id]);
    pending.set(actor, ids);
    setTimeout(async () => {
      pending.delete(actor);
      const changed = [...ids].map((id) => actor.items.get(id)).filter((i): i is Item => !!i);
      const body = changed.findLast((i) => slot(i) === "body");
      const hands = changed.findLast((i) => slot(i) === "shield" || slot(i) === "bothHands");
      const displaced = actor.items.filter((other: Item) => {
        switch (slot(other)) {
          case "body":
            return body && other !== body;
          case "shield":
            return hands && other !== hands;
          case "bothHands":
            return hands && slot(hands) === "shield";
          default:
            return false;
        }
      });
      if (displaced.length) {
        await actor.updateEmbeddedDocuments(
          "Item",
          displaced.map((other: Item) => ({ _id: other.id, "system.equipped": false })),
        );
      }
    }, 0);
  }

  Hooks.on("createItem", (item: Item, _options: unknown, userId: string) => reconcile(item, userId));
  Hooks.on(
    "updateItem",
    (item: Item, changes: { system?: object; name?: string }, _options: unknown, userId: string) => {
      const system = changes.system ?? {};
      if (
        "equipped" in system ||
        "type" in system ||
        "tags" in system ||
        "containerId" in system ||
        "name" in changes
      ) {
        reconcile(item, userId);
      }
    },
  );
}
