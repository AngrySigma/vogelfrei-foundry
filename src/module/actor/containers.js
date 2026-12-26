/** Follow parent links, including nested bags. Existing loops are never valid destinations. */
export function canContain(items, container, item) {
  const seen = new Set([item.id]);
  let parent = container;
  while (parent) {
    if (parent.type !== "container" || seen.has(parent.id)) return false;
    seen.add(parent.id);
    if (!parent.system.containerId) return true;
    parent = items.get(parent.system.containerId);
  }
  return false;
}

/** Keep the item's parent and both bags' contents in sync in one update. */
export async function moveItemToContainer(actor, item, containerId) {
  const previousId = item.system.containerId ?? "";
  if (previousId === containerId) return;
  const previous = previousId && actor.items.get(previousId);
  const target = containerId && actor.items.get(containerId);
  if (containerId && !canContain(actor.items, target, item)) return;

  const change = { _id: item.id, "system.containerId": containerId };
  if (target && "equipped" in item.system) change["system.equipped"] = false;
  const updates = [change];
  if (previous?.type === "container") {
    const contents = previous.system.itemIds.filter((id) => id !== item.id);
    if (previous.id === item.id) change["system.itemIds"] = contents;
    else updates.push({ _id: previous.id, "system.itemIds": contents });
  }
  if (target && !target.system.itemIds.includes(item.id)) {
    updates.push({ _id: target.id, "system.itemIds": [...target.system.itemIds, item.id] });
  }
  await actor.updateEmbeddedDocuments("Item", updates);
}

/** Make orphaned or cyclic containers reachable so their owner can move them back out. */
export function visibleContainers(items) {
  return items.filter(
    (item) =>
      item.type === "container" &&
      (!item.system.containerId || !canContain(items, items.get(item.system.containerId), item)),
  );
}
