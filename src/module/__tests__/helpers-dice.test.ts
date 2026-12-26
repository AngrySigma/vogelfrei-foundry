/**
 * @file Contains tests for dice helpers
 */
// eslint-disable-next-line prettier/prettier, import/no-cycle
import type { QuenchMethods } from "../../e2e";
import {
  closeV2Dialogs,
  getActiveNotifications,
  rollSpecificNumber,
  trashChat,
  waitForInput,
  waitUntil,
} from "../../e2e/testUtils";
import VogelfreiDice from "../helpers-dice";

export const key = "vf.helpers.dice";
export const options = {
  displayName: "VF: Helpers: Dice",
};

const createMockRoll = (target: number, resultArray: Array<number | string> = [target]) => {
  const results: Array<object> = [];
  resultArray.forEach((r: number | string) => {
    results.push({ result: r });
  });
  return {
    terms: [{ results }],
    total: target,
  };
};

export default ({ describe, it, after, afterEach, before, expect }: QuenchMethods) => {
  const acSetting = game.settings.get(game.system.id, "ascendingAC");

  before(async () => {
    await ui.notifications?.clear();
  });

  after(async () => {
    game.settings.set(game.system.id, "ascendingAC", acSetting);
    await ui.notifications?.clear();
  });

  describe("sendRoll(parts, data, title, flavor, speaker, form, chatMessage)", () => {
    before(async () => {
      await trashChat();
    });

    it("waits for the chat message to be saved before resolving", async () => {
      const originalCreate = ChatMessage.create;
      let saved = false;
      ChatMessage.create = (async (...args: Parameters<typeof originalCreate>) => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        const message = await originalCreate.apply(ChatMessage, args);
        saved = true;
        return message;
      }) as typeof originalCreate;
      try {
        await VogelfreiDice.sendRoll({ parts: ["1d20"], data: { roll: { type: "above", target: 10 } } });
        expect(saved).equal(true);
      } finally {
        // Let a prematurely returned create finish before restoring the method
        // or letting the next test delete its message.
        await waitUntil(() => saved);
        ChatMessage.create = originalCreate;
      }
    });

    it("Can roll with single part", async () => {
      const dice = await VogelfreiDice.sendRoll({
        parts: ["1d10"],
        data: { roll: { blindroll: false } },
      });
      await waitForInput();
      await waitForInput();
      const chatCard = document.querySelector(".chat-message .dice-formula")?.innerHTML;
      expect(Object.keys(dice)).contain("_evaluated");
      expect(dice.total).to.be.a("number");
      expect(Object.keys(dice)).contain("_formula");
      expect(dice.formula).equal("1d10");
      expect(chatCard).equal("1d10");
    });

    it("Can roll with multiple parts", async () => {
      const dice = await VogelfreiDice.sendRoll({
        parts: ["1d10", "1d20"],
        data: { roll: { blindroll: false } },
      });
      await waitForInput();
      await waitForInput();
      const chatCard = document.querySelector(".chat-message .dice-formula")?.innerHTML;
      expect(Object.keys(dice)).contain("_evaluated");
      expect(dice.total).to.be.a("number");
      expect(Object.keys(dice)).contain("_formula");
      expect(dice.formula).equal("1d10 + 1d20");
      expect(chatCard).equal("1d10 + 1d20");
    });

    afterEach(async () => {
      await trashChat();
    });
  });

  describe("digestResult(data, roll)", () => {
    // eslint-disable-next-line unicorn/consistent-function-scoping
    const createMockData = (type: string, target: number, thac0 = 0) => ({
      roll: { type, target, thac0 },
    });
    describe("result type", () => {
      const data = createMockData("result", 10);
      it("Successful roll hitting target", () => {
        const roll = createMockRoll(10);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(true);
        expect(VogelfreiDice.digestResult(data, roll).isFailure).equal(false);
      });

      it("Unsuccessful roll under", () => {
        const roll = createMockRoll(9);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(false);
        expect(VogelfreiDice.digestResult(data, roll).isFailure).equal(true);
      });

      it("Unsuccessful roll over", () => {
        const roll = createMockRoll(11);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(false);
        expect(VogelfreiDice.digestResult(data, roll).isFailure).equal(true);
      });
    });

    describe("above type", () => {
      const data = createMockData("above", 10);
      it("resolves natural saves before applying modifiers", () => {
        const save = { roll: { type: "above", target: 10, savingThrow: true } };
        const result = (face: number, total: number) =>
          VogelfreiDice.digestResult(save, { total, dice: [{ results: [{ result: face }] }] });
        expect(result(1, 10)).to.include({ isFailure: true });
        expect(result(20, 9)).to.include({ isSuccess: true });
        expect(result(8, 10)).to.include({ isSuccess: true });
      });
      it("Successful roll hitting target", () => {
        const roll = createMockRoll(10);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(true);
        expect(VogelfreiDice.digestResult(data, roll).isFailure).equal(false);
      });

      it("Unsuccessful roll under", () => {
        const roll = createMockRoll(9);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(false);
        expect(VogelfreiDice.digestResult(data, roll).isFailure).equal(true);
      });

      it("Successful roll over", () => {
        const roll = createMockRoll(11);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(true);
        expect(VogelfreiDice.digestResult(data, roll).isFailure).equal(false);
      });
    });

    describe("below type", () => {
      const data = createMockData("below", 10);
      it("Successful roll hitting target", () => {
        const roll = createMockRoll(10);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(true);
        expect(VogelfreiDice.digestResult(data, roll).isFailure).equal(false);
      });

      it("Successful roll under", () => {
        const roll = createMockRoll(9);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(true);
        expect(VogelfreiDice.digestResult(data, roll).isFailure).equal(false);
      });

      it("Unsuccessful roll over", () => {
        const roll = createMockRoll(11);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(false);
        expect(VogelfreiDice.digestResult(data, roll).isFailure).equal(true);
      });
    });

    describe("check type", () => {
      const data = createMockData("check", 10);
      it("Successful roll on a nat 1", () => {
        const roll = createMockRoll(1);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(true);
        expect(VogelfreiDice.digestResult(data, roll).isFailure).equal(false);
      });

      it("Unsuccessful roll on a nat 20", () => {
        const dataNat20 = createMockData("check", 20);
        const roll = createMockRoll(20);
        expect(VogelfreiDice.digestResult(dataNat20, roll).isSuccess).equal(false);
        expect(VogelfreiDice.digestResult(dataNat20, roll).isFailure).equal(true);
      });

      it("Successful roll hitting target", () => {
        const roll = createMockRoll(10);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(true);
        expect(VogelfreiDice.digestResult(data, roll).isFailure).equal(false);
      });

      it("Successful roll under", () => {
        const roll = createMockRoll(9);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(true);
        expect(VogelfreiDice.digestResult(data, roll).isFailure).equal(false);
      });

      it("Unsuccessful roll over", () => {
        const roll = createMockRoll(11);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(false);
        expect(VogelfreiDice.digestResult(data, roll).isFailure).equal(true);
      });
    });

    describe("table type", () => {
      const data = {
        roll: {
          type: "table",
          target: 10,
          table: {
            9: "Success",
            10: "Failure",
          },
        },
      };

      it("Successful roll hitting target", () => {
        const roll = createMockRoll(9);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(false);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(false);
        expect(VogelfreiDice.digestResult(data, roll).details).equal("Success");
      });

      it("Successful roll under", () => {
        const roll = createMockRoll(10);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(false);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(false);
        expect(VogelfreiDice.digestResult(data, roll).details).equal("Failure");
      });
    });

    describe("unknown type", () => {
      const data = createMockData("unknown", 10);
      it("Returns default result", () => {
        const roll = createMockRoll(4);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(false);
        expect(VogelfreiDice.digestResult(data, roll).isSuccess).equal(false);
        expect(VogelfreiDice.digestResult(data, roll).target).equal(10);
        expect(VogelfreiDice.digestResult(data, roll).total).equal(4);
      });
    });
  });

  describe("attackIsSuccess(roll, target, bonus)", () => {
    describe("Ascending AC", () => {
      before(async () => {
        await game.settings.set(game.system.id, "ascendingAC", true);
      });

      it("Natural 1 always fails", () => {
        const rollTargetOne = createMockRoll(1, [1]);
        expect(VogelfreiDice.attackIsSuccess(rollTargetOne, 100, 0)).equal(false);
        const rollTargetTwenty = createMockRoll(20, [1]);
        expect(VogelfreiDice.attackIsSuccess(rollTargetTwenty, 100, 0)).equal(false);
      });

      it("Natural 20 always succeeds", () => {
        const rollTargetOne = createMockRoll(1, [20]);
        expect(VogelfreiDice.attackIsSuccess(rollTargetOne, 0, 100)).equal(true);
        const rollTargetTwenty = createMockRoll(20, [20]);
        expect(VogelfreiDice.attackIsSuccess(rollTargetTwenty, 0, 100)).equal(true);
      });

      it("Roll + bonus equal target is successful", () => {
        const roll = createMockRoll(10);
        const target = 20;
        const bonus = 10;
        expect(VogelfreiDice.attackIsSuccess(roll, target, bonus)).equal(true);
      });

      it("Roll + bonus above target is successful", () => {
        const roll = createMockRoll(10);
        const target = 19;
        const bonus = 10;
        expect(VogelfreiDice.attackIsSuccess(roll, target, bonus)).equal(true);
      });

      it("Roll + bonus under target is unsuccessful", () => {
        const roll = createMockRoll(10);
        const target = 21;
        const bonus = 10;
        expect(VogelfreiDice.attackIsSuccess(roll, target, bonus)).equal(false);
      });
    });

    describe("Descending AC", () => {
      before(async () => {
        await game.settings.set(game.system.id, "ascendingAC", false);
      });

      it("Natural 1 always fails", () => {
        const rollTargetOne = createMockRoll(1, [1]);
        expect(VogelfreiDice.attackIsSuccess(rollTargetOne, 100, 0)).equal(false);
        const rollTargetTwenty = createMockRoll(20, [1]);
        expect(VogelfreiDice.attackIsSuccess(rollTargetTwenty, 100, 0)).equal(false);
      });

      it("Natural 20 always succeeds", () => {
        const rollTargetOne = createMockRoll(1, [20]);
        expect(VogelfreiDice.attackIsSuccess(rollTargetOne, 0, 100)).equal(true);
        const rollTargetTwenty = createMockRoll(20, [20]);
        expect(VogelfreiDice.attackIsSuccess(rollTargetTwenty, 0, 100)).equal(true);
      });

      it("Roll + ac equal thac0 is successful", () => {
        const roll = createMockRoll(10);
        const thac0 = 20;
        const ac = 10;
        expect(VogelfreiDice.attackIsSuccess(roll, thac0, ac)).equal(true);
      });

      it("Roll + ac above thac0 is successful", () => {
        const roll = createMockRoll(10);
        const thac0 = 19;
        const ac = 10;
        expect(VogelfreiDice.attackIsSuccess(roll, thac0, ac)).equal(true);
      });

      it("Roll + ac under thac0 is unsuccessful", () => {
        const roll = createMockRoll(10);
        const thac0 = 21;
        const ac = 10;
        expect(VogelfreiDice.attackIsSuccess(roll, thac0, ac)).equal(false);
      });
    });
  });

  describe("digestAttackResult(data, roll)", () => {
    /** A character defender, carrying the whole Vogelfrei armour class table. */
    const defender = (values: Record<string, number>) => ({
      roll: {
        type: "melee",
        target: { actor: { system: { ac: { values } } } },
      },
    });

    const data = defender({ melee: 14, meleeMonster: 12, ranged: 15, surprised: 10 });

    it("a war flail bypasses the shield without removing body armour", () => {
      const ac = { values: { melee: 15, surprised: 13 }, components: { shieldMelee: 2 } };
      const item = { name: "War flail (2H)", system: {} };
      const roll = { type: "melee", target: { actor: { system: { ac } } } };
      expect(VogelfreiDice.digestAttackResult({ item, roll }, createMockRoll(13))).to.include({
        isSuccess: true,
        target: 13,
      });
      expect(
        VogelfreiDice.digestAttackResult({ item, roll: { ...roll, acVariant: "surprised" } }, createMockRoll(12)),
      ).to.include({ isFailure: true, target: 13 });
    });

    it("Hits on equal to the target's AC", () => {
      // A total that exactly matches the AC lands; it need not beat it.
      const roll = createMockRoll(14);
      expect(VogelfreiDice.digestAttackResult(data, roll).isSuccess).equal(true);
      expect(VogelfreiDice.digestAttackResult(data, roll).isFailure).equal(false);
    });

    it("Hits above the target's AC", () => {
      const roll = createMockRoll(15);
      expect(VogelfreiDice.digestAttackResult(data, roll).isSuccess).equal(true);
    });

    it("Misses below the target's AC", () => {
      const roll = createMockRoll(13);
      expect(VogelfreiDice.digestAttackResult(data, roll).isSuccess).equal(false);
      expect(VogelfreiDice.digestAttackResult(data, roll).isFailure).equal(true);
    });

    it("Uses the AC variant the attacker chose", () => {
      const vsMonster = { roll: { ...data.roll, acVariant: "meleeMonster" } };
      const roll = createMockRoll(12);
      // 12 misses AC 14 but lands on the monster variant's 12.
      expect(VogelfreiDice.digestAttackResult(data, roll).isSuccess).equal(false);
      expect(VogelfreiDice.digestAttackResult(vsMonster, roll).isSuccess).equal(true);
    });

    it("Defaults a ranged attack to the ranged AC", () => {
      const ranged = { roll: { ...data.roll, type: "missile" } };
      const roll = createMockRoll(15);
      expect(VogelfreiDice.digestAttackResult(ranged, roll).isSuccess).equal(true);
      expect(VogelfreiDice.digestAttackResult(ranged, createMockRoll(14)).isSuccess).equal(false);
    });

    it("Natural 1 always misses, whatever the total", () => {
      const roll = createMockRoll(100, [1]);
      expect(VogelfreiDice.digestAttackResult(data, roll).isSuccess).equal(false);
      expect(VogelfreiDice.digestAttackResult(data, roll).isFailure).equal(true);
    });

    it("Natural 20 always hits, whatever the total", () => {
      const roll = createMockRoll(0, [20]);
      expect(VogelfreiDice.digestAttackResult(data, roll).isSuccess).equal(true);
      expect(VogelfreiDice.digestAttackResult(data, roll).isFailure).equal(false);
    });

    it("Flags a natural 20 as a critical", () => {
      expect(VogelfreiDice.digestAttackResult(data, createMockRoll(0, [20])).isCritical).equal(true);
      expect(VogelfreiDice.digestAttackResult(data, createMockRoll(14, [14])).isCritical).equal(false);
    });

    describe("Monsters, which carry one AC rather than a table", () => {
      /** A monster defender: the single number the Referee typed. */
      const monster = (value: number) => ({
        roll: {
          type: "melee",
          target: { actor: { system: { ac: { value } } } },
        },
      });

      it("Reads the monster's single AC", () => {
        expect(VogelfreiDice.digestAttackResult(monster(12), createMockRoll(12)).target).equal(12);
      });

      it("Hits a monster on equal or above", () => {
        expect(VogelfreiDice.digestAttackResult(monster(12), createMockRoll(12)).isSuccess).equal(true);
        expect(VogelfreiDice.digestAttackResult(monster(12), createMockRoll(13)).isSuccess).equal(true);
      });

      it("Misses a monster below its AC", () => {
        // Before the single-AC fallback this came back as a hit: the variant
        // lookup found nothing and the roll was treated as untargeted.
        const result = VogelfreiDice.digestAttackResult(monster(12), createMockRoll(11));
        expect(result.isSuccess).equal(false);
        expect(result.isFailure).equal(true);
      });

      it("Prefers the variant table when the defender has one", () => {
        const both = {
          roll: {
            type: "melee",
            target: { actor: { system: { ac: { value: 99, values: { melee: 14 } } } } },
          },
        };
        expect(VogelfreiDice.digestAttackResult(both, createMockRoll(14)).target).equal(14);
      });
    });

    it("Reports the total when there is no target, rather than inventing a defender", () => {
      const noTarget = { roll: { type: "melee" } };
      const roll = createMockRoll(3);
      expect(VogelfreiDice.digestAttackResult(noTarget, roll).isSuccess).equal(true);
      expect(VogelfreiDice.digestAttackResult(noTarget, roll).target).equal(null);
    });
  });

  describe("sendAttackRoll(parts, data, flags, title, flavor, speaker, form)", () => {
    // eslint-disable-next-line unicorn/consistent-function-scoping
    const createMockAttackData = () => ({
      parts: ["1d20", "0", "0", "0"],
      data: {
        roll: {
          type: "melee",
          dmg: ["1d6"],
          thac0: 15,
          target: {
            actor: { system: { ac: { value: 0 }, aac: { value: 9 } } },
          },
        },
      },
    });

    before(async () => {
      await trashChat();
      await game.settings.set(game.system.id, "ascendingAC", true);
    });

    it("Missing dmg roll shows notification", async () => {
      ui.notifications?.clear();
      const rollData = createMockAttackData();
      rollData.data.roll.dmg = [];
      await VogelfreiDice.sendAttackRoll(rollData);
      await waitForInput();
      expect(getActiveNotifications().map((li) => li?.textContent?.trim()))
        .to.be.an("array")
        .that.includes("Attack has no damage dice terms; be sure to set the attack's damage");
    });

    it("Can roll with single part and single dmg die", async () => {
      // Ensure the dice roll is a 10 to make sure the attack is successful
      const existingRandomFunction = CONFIG.Dice.randomUniform;
      CONFIG.Dice.randomUniform = () => rollSpecificNumber(10, 20);

      const rollData = createMockAttackData();
      await VogelfreiDice.sendAttackRoll(rollData);
      await waitForInput();
      await waitForInput();
      await waitForInput();
      await waitForInput();
      const attackDiceResult = document.querySelector(".dice-formula")?.innerHTML;
      expect(attackDiceResult).equal("1d20 + 0 + 0 + 0");
      const damageDiceResult = document.querySelector(".damage-roll .dice-formula")?.innerHTML;
      expect(damageDiceResult).equal("1d6");

      // Restore the original random function
      CONFIG.Dice.randomUniform = existingRandomFunction;
    });
    afterEach(async () => {
      await trashChat();
    });
  });

  describe("RollSave(parts, data, skipDialog, speaker, flavor, title, chatMessage)", () => {
    describe("Skipping dialog", () => {
      const skipDialog = true;
      it("produces a roll chat message", async () => {
        await VogelfreiDice.RollSave({
          parts: ["1d10"],
          skipDialog,
          data: { roll: { blindroll: false } },
          title: "Test Roll",
        });
        await waitForInput();
        expect(game.messages.size).equal(1);
        expect(document.querySelector(".roll-result")).not.undefined;
      });
    });

    describe("Not skipping dialog", () => {
      it("produces a dialog", async () => {
        VogelfreiDice.RollSave({
          parts: ["1d10"],
          data: { roll: { blindroll: false } },
          title: "Test Roll",
        });
        await waitForInput();
        const dialog = document.querySelector(".dialog");
        expect(dialog?.querySelector("button[data-action='ok']")).not.null;
        expect(dialog?.querySelector("button[data-action='magic']")).not.null;
        expect(dialog?.querySelector("button[data-action='cancel']")).not.null;
        await closeV2Dialogs();
      });
    });

    afterEach(async () => {
      await trashChat();
      await closeV2Dialogs();
    });
  });

  describe("Roll(parts, data, skipDialog, speaker, flavor, title, chatMessage, flags)", () => {
    describe("Skipping dialog", () => {
      const skipDialog = true;
      it("produces a roll chat message", async () => {
        await VogelfreiDice.Roll({
          parts: ["1d10"],
          skipDialog,
          data: { roll: { blindroll: false } },
          title: "Test Roll",
        });
        await waitForInput();
        expect(game.messages.size).equal(1);
        expect(document.querySelector(".roll-result")).not.undefined;
      });
    });

    describe("Not skipping dialog", () => {
      it("produces a dialog", async () => {
        VogelfreiDice.Roll({
          parts: ["1d10"],
          data: { roll: { blindroll: false } },
          title: "Test Roll",
        });
        await waitForInput();
        const dialog = document.querySelector(".dialog");
        expect(dialog?.querySelector("button[data-action='ok']")).not.null;
        expect(dialog?.querySelector("button[data-action='magic']")).is.null;
        expect(dialog?.querySelector("button[data-action='cancel']")).not.null;
        await closeV2Dialogs();
      });
    });

    afterEach(async () => {
      await trashChat();
      await closeV2Dialogs();
      await waitForInput();
    });
  });
};
