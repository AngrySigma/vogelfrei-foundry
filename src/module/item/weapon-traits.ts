/** Existing imports predate trait tags. Match the book names as well as tags on custom weapons. */
type Weapon = {
  name?: string;
  system: { tags?: { value?: string }[]; melee?: boolean };
};

function hasTag(weapon: Weapon, tag: string) {
  return weapon.system.tags?.some(({ value }) => value?.trim().toLowerCase() === tag);
}

export function twoHanded(weapon: Weapon) {
  return hasTag(weapon, "two-handed") || /\(2h\)$/i.test(weapon.name ?? "");
}

export function ignoresShield(weapon?: Weapon) {
  return !!weapon && (hasTag(weapon, "ignores shields") || /^war flail(?: \(2h\))?$/i.test(weapon.name ?? ""));
}

/** A main-gauche parries only alongside a sword. Its bonus is not Armour Rating. */
export function parryingPair(weapons: Weapon[]) {
  const dagger = weapons.find((w) => hasTag(w, "main-gauche") || /^main[- ]gauche$/i.test(w.name ?? ""));
  return (
    !!dagger &&
    weapons.some(
      (w) =>
        w !== dagger &&
        w.system.melee !== false &&
        !twoHanded(w) &&
        (hasTag(w, "sword") ||
          hasTag(w, "rapier") ||
          /\b(?:rapier|(?:short|long|back|broad)?sword|sabre|saber)\b/i.test(w.name ?? "")),
    )
  );
}
