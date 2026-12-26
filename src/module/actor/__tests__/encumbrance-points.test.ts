/**
 * @file Tests for Vogelfrei encumbrance, counted in points.
 *
 * Rules: docs/Adventuring/Time and Movement.md#encumbrance
 */
import type { QuenchMethods } from "../../../e2e";
import {
  ARMOUR_POINTS,
  countedItems,
  ENCUMBRANCE_LIMIT,
  encumbranceBreakdown,
  encumbranceStateLabel,
  ITEMS_PER_POINT,
  itemsPerPoint,
  pointsFromItemCount,
} from "../encumbrance-points";

export const key = "vogelfrei.actor.encumbrance";
export const options = { displayName: "Vogelfrei: Actor: Encumbrance Points" };

/** A plain carried item. */
const item = (system: Record<string, unknown> = {}) =>
  ({ type: "item", system: { quantity: { value: 1 }, ...system } }) as never;

/** A suit of body armour. */
const armour = (type: string, equipped = true) =>
  ({ type: "armor", system: { type, equipped, quantity: { value: 1 } } }) as never;

/** A shield, which is held rather than worn, and is oversized. */
const shield = () =>
  ({
    type: "armor",
    system: { type: "shield", equipped: true, encumbrance: "oversized", quantity: { value: 1 } },
  }) as never;

const many = (count: number, make: () => unknown) => Array.from({ length: count }, make) as never[];

/** Movement, exactly as VogelfreiDataModelCharacterMove derives it from breakpoints. */
const feetPerTurn = (points: number, base = 120) => {
  if (points >= ENCUMBRANCE_LIMIT) return 0;
  if (points >= 4) return base * 0.25;
  if (points >= 3) return base * 0.5;
  if (points >= 2) return base * 0.75;
  return base;
};

export default ({ describe, it, expect }: QuenchMethods) => {
  describe("The item ladder", () => {
    it("Leaves the first five items free", () => {
      for (const count of [0, 1, 5]) expect(pointsFromItemCount(count)).equal(0);
    });

    it("Charges a point at six, two at eleven, three at sixteen", () => {
      expect(pointsFromItemCount(6)).equal(1);
      expect(pointsFromItemCount(11)).equal(2);
      expect(pointsFromItemCount(16)).equal(3);
    });

    it("Holds each point until the next five are gathered", () => {
      expect(pointsFromItemCount(10)).equal(1);
      expect(pointsFromItemCount(15)).equal(2);
      expect(pointsFromItemCount(20)).equal(3);
    });

    it("Counts five items to a point", () => {
      expect(ITEMS_PER_POINT).equal(5);
    });
  });

  describe("Strength", () => {
    // Time and Movement.md: one point per 5 + Strength modifier items.
    it("Makes a point of every two items at Strength 3 (-3)", () => {
      expect(itemsPerPoint(-3)).equal(2);
      expect(pointsFromItemCount(2, -3)).equal(0);
      expect(pointsFromItemCount(3, -3)).equal(1);
      expect(pointsFromItemCount(5, -3)).equal(2);
    });

    it("Makes a point of every eight items at Strength 18 (+3)", () => {
      expect(itemsPerPoint(3)).equal(8);
      expect(pointsFromItemCount(8, 3)).equal(0);
      expect(pointsFromItemCount(9, 3)).equal(1);
      expect(pointsFromItemCount(17, 3)).equal(2);
    });

    it("Leaves oversized items at a point each, whatever the Strength", () => {
      const big = () => item({ encumbrance: "oversized" });
      expect(encumbranceBreakdown([big(), big()], 0, 3).points).equal(2);
      expect(encumbranceBreakdown([big(), big()], 0, -3).points).equal(2);
    });

    it("Scales the ordinary items in a full breakdown", () => {
      expect(encumbranceBreakdown(many(6, item), 0, 0).points).equal(1);
      expect(encumbranceBreakdown(many(6, item), 0, 1).points).equal(0);
      expect(encumbranceBreakdown(many(6, item), 0, -1).points).equal(1);
      expect(encumbranceBreakdown(many(9, item), 0, -1).points).equal(2);
    });
  });

  describe("Stacking", () => {
    it("Counts each one separately without a stack size", () => {
      expect(countedItems(3, 0)).equal(3);
      expect(countedItems(3, 1)).equal(3);
    });

    it("Makes three rations one item, and four rations two", () => {
      expect(countedItems(3, 3)).equal(1);
      expect(countedItems(4, 3)).equal(2);
      expect(countedItems(6, 3)).equal(2);
      expect(countedItems(7, 3)).equal(3);
    });

    it("Makes twenty arrows one item, and twenty-one two", () => {
      expect(countedItems(20, 20)).equal(1);
      expect(countedItems(21, 20)).equal(2);
      expect(countedItems(40, 20)).equal(2);
    });

    it("Counts nothing when none are held", () => {
      expect(countedItems(0, 20)).equal(0);
    });
  });

  describe("How an item counts", () => {
    it("Charges a point for the sixth ordinary item", () => {
      expect(encumbranceBreakdown(many(5, item)).points).equal(0);
      expect(encumbranceBreakdown(many(6, item)).points).equal(1);
    });

    it("Never charges for a non-encumbering item, however many", () => {
      expect(encumbranceBreakdown(many(20, () => item({ encumbrance: "none" }))).points).equal(0);
    });

    it("Charges a point for each oversized item", () => {
      expect(encumbranceBreakdown([item({ encumbrance: "oversized" })]).points).equal(1);
      expect(encumbranceBreakdown(many(3, () => item({ encumbrance: "oversized" }))).points).equal(3);
    });

    it("Counts oversized items separately from the ordinary tally", () => {
      const carried = [...many(5, item), item({ encumbrance: "oversized" })];
      expect(encumbranceBreakdown(carried).itemCount).equal(5);
      expect(encumbranceBreakdown(carried).points).equal(1);
    });

    it("Ignores anything that is not carried at all", () => {
      const spells = many(30, () => ({ type: "spell", system: {} }));
      expect(encumbranceBreakdown(spells).points).equal(0);
    });
  });

  describe("Coins", () => {
    // Time and Movement.md: 100 coins count as one regular item.
    it("Counts every hundred coins as one item", () => {
      expect(encumbranceBreakdown([], 100).itemCount).equal(1);
      expect(encumbranceBreakdown([], 250).itemCount).equal(2);
      expect(encumbranceBreakdown([], 250).coinItems).equal(2);
    });

    it("Counts fewer than a hundred coins as nothing", () => {
      expect(encumbranceBreakdown([], 0).itemCount).equal(0);
      expect(encumbranceBreakdown([], 10).itemCount).equal(0);
      expect(encumbranceBreakdown([], 99).itemCount).equal(0);
    });

    it("Adds the purse to the ordinary items it is carried with", () => {
      // Five items are free; a full hundred coins makes the sixth.
      expect(encumbranceBreakdown(many(5, item), 0).points).equal(0);
      expect(encumbranceBreakdown(many(5, item), 40).points).equal(0);
      expect(encumbranceBreakdown(many(5, item), 100).points).equal(1);
    });
  });

  describe("Armour", () => {
    it("Charges nothing for light, one for medium, two for heavy", () => {
      expect(encumbranceBreakdown([armour("light")]).points).equal(0);
      expect(encumbranceBreakdown([armour("medium")]).points).equal(1);
      expect(encumbranceBreakdown([armour("heavy")]).points).equal(2);
      expect(encumbranceBreakdown([armour("unarmored")]).points).equal(0);
    });

    it("Charges a harness's own Enc figure over its type", () => {
      // Armor.md: a full harness with a proved breast is +3.
      const harness = {
        type: "armor",
        system: { type: "heavy", equipped: true, encumbrancePoints: 3, quantity: { value: 1 } },
      } as never;
      expect(encumbranceBreakdown([harness]).armourPoints).equal(3);
    });

    it("Charges a shield its own Enc figure instead of counting it", () => {
      // Armor.md: a target of proof is +2, whether or not it is on the arm.
      const proved = (equipped: boolean) =>
        ({
          type: "armor",
          system: { type: "shield", equipped, encumbrance: "normal", encumbrancePoints: 2, quantity: { value: 1 } },
        }) as never;
      expect(encumbranceBreakdown([proved(true)]).points).equal(2);
      expect(encumbranceBreakdown([proved(false)]).points).equal(2);
      expect(encumbranceBreakdown([proved(true)]).itemCount).equal(0);
    });

    it("Keeps worn armour out of the carried tally", () => {
      // Time and Movement.md: worn clothing, armour and jewelry do not count.
      expect(encumbranceBreakdown([armour("heavy")]).itemCount).equal(0);
    });

    it("Treats armour in the pack as a carried item, not as armour", () => {
      const packed = encumbranceBreakdown([armour("heavy", false)]);
      expect(packed.armourPoints).equal(0);
      expect(packed.itemCount).equal(1);
    });

    it("Treats a shield as carried rather than worn, so its oversize counts", () => {
      expect(encumbranceBreakdown([shield()]).points).equal(1);
      expect(encumbranceBreakdown([shield()]).armourPoints).equal(0);
    });

    it("Carries the armour table the rules name", () => {
      expect(ARMOUR_POINTS.light).equal(0);
      expect(ARMOUR_POINTS.medium).equal(1);
      expect(ARMOUR_POINTS.heavy).equal(2);
    });
  });

  describe("Items created without a quantity", () => {
    // Weapons and armour are created with quantity 0 -- they are one of
    // themselves, not a pile. Reading that as "none" made a shield free.
    const bare = (type: string, system: Record<string, unknown>) => ({ type, system }) as never;

    it("Still charges for a shield", () => {
      expect(
        encumbranceBreakdown([bare("armor", { type: "shield", equipped: true, encumbrance: "oversized" })]).points,
      ).equal(1);
    });

    it("Counts a weapon as one item", () => {
      expect(encumbranceBreakdown([bare("weapon", { equipped: true })]).itemCount).equal(1);
      expect(encumbranceBreakdown(many(6, () => bare("weapon", {}))).points).equal(1);
    });

    it("Still keeps worn armour out of the tally and charges its type", () => {
      const worn = encumbranceBreakdown([bare("armor", { type: "medium", equipped: true })]);
      expect(worn.itemCount).equal(0);
      expect(worn.armourPoints).equal(1);
    });

    it("Lets an explicit quantity win", () => {
      expect(encumbranceBreakdown([bare("item", { quantity: { value: 21 }, stackSize: 20 })]).itemCount).equal(2);
    });

    it("Stops counting ammunition when the last round is spent", () => {
      const empty = bare("item", { ammunition: "arrow", quantity: { value: 0 }, stackSize: 20 });
      expect(encumbranceBreakdown([empty]).itemCount).equal(0);
    });
  });

  describe("A whole character", () => {
    // Eleven odds and ends, a shield in hand, and a suit of heavy armour.
    const loaded = encumbranceBreakdown([...many(11, item), shield(), armour("heavy")]);

    it("Adds the three sources together", () => {
      expect(loaded.itemCount).equal(11);
      expect(loaded.itemPoints).equal(2);
      expect(loaded.oversizedPoints).equal(1);
      expect(loaded.armourPoints).equal(2);
      expect(loaded.points).equal(5);
    });

    it("Stops them moving at five points", () => {
      expect(loaded.points).least(ENCUMBRANCE_LIMIT);
      expect(feetPerTurn(loaded.points)).equal(0);
    });
  });

  describe("Encumbrance states", () => {
    it("Names each band", () => {
      expect(encumbranceStateLabel(0)).equal("VF.encumbrance.unencumbered");
      expect(encumbranceStateLabel(1)).equal("VF.encumbrance.unencumbered");
      expect(encumbranceStateLabel(2)).equal("VF.encumbrance.light");
      expect(encumbranceStateLabel(3)).equal("VF.encumbrance.heavy");
      expect(encumbranceStateLabel(4)).equal("VF.encumbrance.severe");
      expect(encumbranceStateLabel(5)).equal("VF.encumbrance.over");
      expect(encumbranceStateLabel(12)).equal("VF.encumbrance.over");
    });
  });

  describe("The movement table those points drive", () => {
    // Time and Movement.md#movement, read across: feet per turn, feet per
    // combat round, miles per day.
    const table: [number, number, number, number][] = [
      [0, 120, 40, 24],
      [1, 120, 40, 24],
      [2, 90, 30, 18],
      [3, 60, 20, 12],
      [4, 30, 10, 6],
      [5, 0, 0, 0],
      [8, 0, 0, 0],
    ];

    for (const [points, turn, round, miles] of table) {
      it(`Moves ${turn}' per turn at ${points} points`, () => {
        expect(feetPerTurn(points)).equal(turn);
        // The move model derives these two from the turn rate.
        expect(feetPerTurn(points) / 3).equal(round);
        expect(feetPerTurn(points) / 5).equal(miles);
      });
    }
  });
  describe("A handcart", () => {
    /** A cart that bears 10 points, and things in it. */
    const cart = () => ({ type: "container", id: "cart", system: { encumbrance: "oversized", relief: 10 } }) as never;
    const inCart = (system: Record<string, unknown> = {}) => item({ containerId: "cart", ...system });

    it("Costs a point of its own, empty", () => {
      expect(encumbranceBreakdown([cart()]).points).equal(1);
    });

    it("Takes its contents off the carrier", () => {
      const load = encumbranceBreakdown([cart(), ...many(30, () => inCart())]);
      expect(load.points).equal(1);
      expect(load.reliefPoints).equal(5);
    });

    it("Bears its 10 points the carrier's own way, so the weak fit less in it", () => {
      // Strength mod -3: 2 items a point. Forty items are 19 points; the cart
      // bears 10 of them, leaving 9 plus its own.
      expect(encumbranceBreakdown([cart(), ...many(40, () => inCart())], 0, -3).points).equal(10);
      // Strength mod +3: 8 a point. The same forty are 4 points, all borne.
      expect(encumbranceBreakdown([cart(), ...many(40, () => inCart())], 0, 3).points).equal(1);
    });

    it("Bears oversized things as a point each", () => {
      const load = encumbranceBreakdown([cart(), ...many(3, () => inCart({ encumbrance: "oversized" }))]);
      expect(load.points).equal(1);
    });

    it("Never takes off what the carrier holds themselves", () => {
      const own = many(16, item);
      expect(encumbranceBreakdown([cart(), ...own]).points).equal(4);
      expect(encumbranceBreakdown([cart(), ...own, ...many(5, () => inCart())]).points).equal(4);
    });

    it("Counts what overflows its 10 points on the carrier", () => {
      // Seventy items are 13 points; the cart bears 10.
      expect(encumbranceBreakdown([cart(), ...many(70, () => inCart())]).points).equal(4);
    });

    it("Bears what is in a sack in the cart, but not a sack on the back", () => {
      const sack = (containerId = "") =>
        ({ type: "container", id: "sack", system: { encumbrance: "none", containerId } }) as never;
      const inSack = () => item({ containerId: "sack" });
      expect(encumbranceBreakdown([cart(), sack("cart"), ...many(10, inSack)]).points).equal(1);
      expect(encumbranceBreakdown([cart(), sack(), ...many(10, inSack)]).points).equal(2);
    });
  });
};
