/** Monsters and NPCs: a positive HD bonus counts as one extra die, regardless of its size. */
export function monsterAttackBonus(hd: string | undefined): number {
  const match = /^(\d+)?(d\d+)?(\+\d*|-\d+)?$/i.exec((hd ?? "").replace(/\s/g, ""));
  if (!match || (!match[1] && !match[2])) return 0;
  return Number(match[1] ?? 1) + (match[3] === "+" || Number(match[3]) > 0 ? 1 : 0);
}
