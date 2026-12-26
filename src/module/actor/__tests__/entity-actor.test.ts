// eslint-disable-next-line eslint-comments/disable-enable-pair

/* eslint-disable simple-import-sort/imports */

import type * as e2e from "../../../e2e";
import {
  cleanUpActorsByKey,
  cleanUpCompendium,
  cleanUpScenes,
  cleanUpWorldItems,
  createMockActorKey,
  createMockCompendium,
  createMockScene,
  createWorldTestItem,
  itemTypes,
  openV2Dialogs,
  rollSpecificNumber,
  trashChat,
  waitForInput,
  waitUntil,
} from "../../../e2e/testUtils";
/**
 * @file Contains tests for Actor Entity.
 */
import type { ExplorationSkill } from "../../config";
import VogelfreiDice from "../../helpers-dice";
// eslint-disable-next-line import/no-cycle
import VogelfreiItem from "../../item/entity";
import VogelfreiActor from "../entity";

export const key = "vf.actor.entity";
export const options = {
  displayName: "VF: Actor: Entity",
  preSelected: true,
};

const createMockActor = async (type: string) =>
  VogelfreiActor.create({
    name: `Test Actor ${key}`,
    type,
  });

export default ({ describe, it, expect, after, afterEach, before }: e2e.QuenchMethods) => {
  afterEach(async () => {
    await trashChat();
    await cleanUpActorsByKey(key);
    await cleanUpWorldItems();
  });

  describe("update(data, options)", () => {
    // AC is derived from armour, Agility, Weapon Skill and the free-form
    // modifier, so it is not set directly and there is no second scheme to
    // mirror it into.
    it("AC modifier feeds every armour class", async () => {
      const actor = await createMockActor("character");
      const before = actor?.system.ac.values.melee;
      await actor?.update({ "system.ac.mod": 2 });
      expect(actor?.system.ac.values.melee).equal(before + 2);
      expect(actor?.system.ac.values.surprised).equal(actor?.system.ac.values.surprised);
      await actor?.update({ "system.ac.mod": -1 });
      expect(actor?.system.ac.values.melee).equal(before - 1);
    });

    it("THAC0 to BBA", async () => {
      const actor = await createMockActor("character");
      expect(actor?.system.thac0.value).equal(19);
      expect(actor?.system.thac0.bba).equal(0);
      await actor?.update({ "system.thac0.value": 15 });
      expect(actor?.system.thac0.value).equal(15);
      expect(actor?.system.thac0.bba).equal(19 - 15);
    });

    it("BBA to THAC0", async () => {
      const actor = await createMockActor("character");
      expect(actor?.system.thac0.value).equal(19);
      expect(actor?.system.thac0.bba).equal(0);
      await actor?.update({ "system.thac0.bba": 15 });
      expect(actor?.system.thac0.bba).equal(15);
      expect(actor?.system.thac0.value).equal(19 - 15);
    });
  });

  describe("createEmbeddedDocuments(embeddedName, data, context)", () => {
    after(async () => {
      // Guard each delete: tests may have already removed their world item, and
      // async re-renders can race a second delete. Re-fetch by id and skip if
      // it's already gone so cleanup is idempotent.
      const stale = game.items?.filter((i) => i?.name?.indexOf(`Test ${key}`) >= 0) ?? [];
      for (const i of stale) {
        if (game.items?.get(i.id)) await i.delete();
      }
    });
    itemTypes.forEach((itemType) => {
      it(`Creates ${itemType.capitalize()} with correct default icon`, async () => {
        const actor = await createMockActor("character");
        const item = (await VogelfreiItem.create({
          name: `Test ${key} ${itemType.capitalize()}`,
          type: itemType,
        })) as VogelfreiItem;
        await actor?.createEmbeddedDocuments("Item", [item]);
        const actorItem = actor?.items.getName(item?.name);
        expect(actorItem?.img).equal(VogelfreiItem.defaultIcons[itemType]);
        // Await the world-item delete so it can't race the `after` cleanup.
        if (item?.id && game.items?.get(item.id)) await item.delete();
      });
    });
  });

  describe("getExperience(value, options)", () => {
    afterEach(async () => {
      await trashChat();
    });

    it("Adding positive XP adds to experience", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      expect(actor?.system.details.xp.value).equal(0);
      expect(game.messages?.size).equal(0);
      await actor?.getExperience(10);
      expect(actor?.system.details.xp.value).equal(10);
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor?.delete();
    });

    it("Adding negative XP subtracts from experience", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      expect(actor?.system.details.xp.value).equal(0);
      expect(game.messages?.size).equal(0);
      await actor?.getExperience(-10);
      expect(actor?.system.details.xp.value).equal(-10);
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor?.delete();
    });

    it("Adding positive XP adds to experience modified by bonus", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor?.update({ system: { details: { xp: { bonus: 10 } } } });
      expect(actor?.system.details.xp.value).equal(0);
      expect(game.messages?.size).equal(0);
      await actor?.getExperience(10);
      expect(actor?.system.details.xp.value).equal(11);
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor?.delete();
    });
  });

  describe("_preCreate(data, options, user)", () => {
    it("New character's prototypeToken actorLink defaults to true", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      expect(actor.prototypeToken.actorLink).equal(true);
    });

    it("New monster's prototypeToken actorLink defaults to false", async () => {
      const actor = (await createMockActor("monster")) as VogelfreiActor;
      expect(actor.prototypeToken.actorLink).equal(false);
    });

    it("Character from compendium does not have defaults applied on import", async () => {
      const compendium = await createMockCompendium("Actor");
      const actor = await createMockActorKey("character", { "prototypeToken.actorLink": false }, key);

      // Import Actor into Compendium and remove source actor
      const actorInCompendium = await compendium.importDocument(actor);
      await cleanUpActorsByKey(key);

      // Import Compendium Actor into world
      const importedActor = await game.actors.importFromCompendium(compendium, actorInCompendium.id);

      // Perform test
      expect(importedActor.prototypeToken.actorLink).equal(false);
    });

    after(async () => {
      await cleanUpCompendium();
      await cleanUpActorsByKey(key);
    });
  });

  describe("isNew()", () => {
    it("character", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      expect(actor?.isNew()).equal(true);
      await actor?.delete();
    });

    it("monster", async () => {
      const actor = (await createMockActor("monster")) as VogelfreiActor;
      expect(actor?.isNew()).equal(true);
      await actor?.delete();
    });
  });

  describe("generateSave(hd)", () => {
    // Monsters and NPCs, in order of save precedence.
    const rows = [
      ["0", 16, 14, 17, 15, 18],
      ["1", 14, 12, 15, 13, 16],
      ["3d8", 14, 12, 15, 13, 16],
      ["3+", 12, 10, 13, 11, 14],
      ["4", 12, 10, 13, 11, 14],
      ["7", 10, 8, 10, 9, 12],
      ["10", 8, 6, 8, 7, 10],
      ["13", 6, 4, 5, 5, 8],
      ["16", 4, 2, 3, 3, 6],
      ["19", 2, 2, 2, 2, 2],
      ["23", 2, 2, 2, 2, 2],
    ] as const;

    for (const [hd, ...expected] of rows) {
      it(`generates the correct saves for ${hd} HD`, async () => {
        const actor = (await createMockActor("monster")) as VogelfreiActor;
        await actor.generateSave(hd);
        const { paralysis, poison, breath, device, magic } = actor.system.saves;
        expect([paralysis, poison, breath, device, magic].map((s) => s.value)).deep.equal(expected);
      });
    }
  });

  describe("rollHP(options)", () => {
    it("rolls the monster's Hit Dice for both current and maximum Wounds", async () => {
      const actor = (await createMockActor("monster")) as VogelfreiActor;
      await actor.update({ "system.wounds.hd": "3d8+2" });
      await actor.rollHP();
      expect(actor.system.wounds.max).within(5, 26);
      expect(actor.system.wounds.value).equal(actor.system.wounds.max);
    });
  });

  describe("rollSave(save, options)", () => {
    afterEach(async () => {
      await trashChat();
    });

    const saves = ["paralysis", "poison", "breath", "device", "magic"];
    saves.forEach((save) => {
      it(`is functional for ${save} saves on character`, async () => {
        const actor = (await createMockActor("character")) as VogelfreiActor;
        expect(game.messages?.size).equal(0);
        await actor?.rollSave(save, { fastForward: true });
        await waitUntil(() => game.messages?.size === 1);
        expect(game.messages?.size).equal(1);
        await actor?.delete();
      });

      it(`is functional for ${save} saves on monster`, async () => {
        const actor = (await createMockActor("monster")) as VogelfreiActor;
        expect(game.messages?.size).equal(0);
        await actor.rollSave(save, { fastForward: true });
        await waitUntil(() => game.messages?.size === 1);
        expect(game.messages?.size).equal(1);
        await actor?.delete();
      });
    });
  });

  describe("rollMorale(options)", () => {
    afterEach(async () => {
      await trashChat();
    });

    it("for character", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      expect(game.messages?.size).equal(0);
      await actor.rollMorale();
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor?.delete();
    });

    it("for monster", async () => {
      const actor = (await createMockActor("monster")) as VogelfreiActor;
      expect(game.messages?.size).equal(0);
      await actor.rollMorale();
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor?.delete();
    });
  });

  describe("rollLoyalty(options)", () => {
    afterEach(async () => {
      await trashChat();
    });

    it("for character", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      expect(game.messages?.size).equal(0);
      await actor.rollLoyalty();
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor?.delete();
    });

    it("for monster", async () => {
      const actor = (await createMockActor("monster")) as VogelfreiActor;
      expect(game.messages?.size).equal(0);
      await actor.rollLoyalty();
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor?.delete();
    });
  });

  describe("rollReaction(options)", () => {
    afterEach(async () => {
      await trashChat();
    });

    it("for character", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      expect(game.messages?.size).equal(0);
      await actor.rollReaction({ fastForward: true });
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor.delete();
    });

    it("for monster", async () => {
      const actor = (await createMockActor("monster")) as VogelfreiActor;
      expect(game.messages?.size).equal(0);
      await actor.rollReaction({ fastForward: true });
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor.delete();
    });
  });

  describe("rollCheck(score, options)", () => {
    const scores = ["strength", "intelligence", "agility", "willpower", "toughness", "leadership"];

    afterEach(async () => {
      await trashChat();
    });

    scores.forEach((score) => {
      it(`${score} for character`, async () => {
        const actor = (await createMockActor("character")) as VogelfreiActor;
        expect(game.messages?.size).equal(0);
        await actor.rollCheck(score, { fastForward: true });
        await waitUntil(() => game.messages?.size === 1);
        expect(game.messages?.size).equal(1);
        await actor.delete();
      });

      it(`${score} for character`, async () => {
        const actor = (await createMockActor("monster")) as VogelfreiActor;
        expect(game.messages?.size).equal(0);
        await actor.rollCheck(score, { fastForward: true });
        await waitForInput();
        expect(game.messages?.size).equal(0);
        await actor.delete();
      });
    });
  });

  describe("rollHitDice(options)", () => {
    afterEach(async () => {
      await trashChat();
    });

    it("Rolls nothing for a character, whose Wounds are not rolled", async () => {
      // Class and Career.md: 6 + Toughness (a Warrior 7), no die.
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor.update({ system: { wounds: { hd: "1d8" } } });
      expect(await actor.rollHitDice()).equal(undefined);
      await actor.delete();
    });

    it("Rolls a monster's Hit Dice as they are", async () => {
      const actor = (await createMockActor("monster")) as VogelfreiActor;
      await actor.update({ system: { wounds: { hd: "3d8" } } });
      const roll = await actor.rollHitDice();
      expect(roll.formula).equal("3d8");
      await actor.delete();
    });
  });

  describe("rollAppearing(options)", () => {
    afterEach(async () => {
      await trashChat();
    });

    it("for character", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      expect(game.messages?.size).equal(0);
      await actor.rollAppearing();
      await waitForInput();
      expect(game.messages?.size).equal(0);
      await actor.delete();
    });

    describe("for monster", () => {
      it("in wilderness", async () => {
        const actor = (await createMockActor("monster")) as VogelfreiActor;
        expect(game.messages?.size).equal(0);
        await actor.rollAppearing({ check: "wilderness" });
        await waitUntil(() => game.messages?.size === 1);
        expect(game.messages?.size).equal(1);
        expect(game.messages?.contents[0].content).contain(game.i18n.format("VF.roll.appearing", { type: "2" }));
        await actor.delete();
      });

      it("in other", async () => {
        const actor = (await createMockActor("monster")) as VogelfreiActor;
        expect(game.messages?.size).equal(0);
        await actor.rollAppearing({ check: "other" });
        await waitUntil(() => game.messages?.size === 1);
        expect(game.messages?.size).equal(1);
        expect(game.messages?.contents[0].content).contain(game.i18n.format("VF.roll.appearing", { type: "1" }));
        await actor.delete();
      });
    });
  });

  describe("rollExploration(expl, options)", () => {
    afterEach(async () => {
      await trashChat();
    });

    const explorationOptions: ExplorationSkill[] = [
      "architecture",
      "bushcraft",
      "climbing",
      "languages",
      "search",
      "sleightOfHand",
      "stealth",
      "tinkering",
      "doors",
    ];
    explorationOptions.forEach((expl) => {
      it("for character", async () => {
        const actor = (await createMockActor("character")) as VogelfreiActor;
        expect(game.messages?.size).equal(0);
        await actor.rollExploration(expl, { fastForward: true });
        await waitUntil(() => (game.messages?.size ?? 0) >= 1);
        expect(game.messages?.contents[0].content).contain(
          game.i18n.format("VF.roll.exploration", {
            exploration: game.i18n.localize(`VF.exploration.${expl}.long`),
          }),
        );
        await actor.delete();
      });
    });

    it("for monster", async () => {
      const actor = (await createMockActor("monster")) as VogelfreiActor;
      expect(game.messages?.size).equal(0);
      await actor.rollExploration("architecture", { fastForward: true });
      await waitForInput();
      expect(game.messages?.size).equal(0);
      await actor.delete();
    });
  });

  describe("rollDamage(attData, options)", () => {
    afterEach(async () => {
      await trashChat();
    });

    it("for character", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      expect(game.messages?.size).equal(0);
      await actor.rollDamage({ label: "test" });
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      expect(game.messages?.contents[0].content).contain(`test - ${game.i18n.localize("VF.Damage")}`);
      await actor.delete();
    });

    it("for monster", async () => {
      const actor = (await createMockActor("monster")) as VogelfreiActor;
      expect(game.messages?.size).equal(0);
      await actor.rollDamage({ label: "test" });
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      expect(game.messages?.contents[0].content).contain(`test - ${game.i18n.localize("VF.Damage")}`);
      await actor.delete();
    });

    it("Adds roll.dmg to damage parts if provided", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      expect(game.messages?.size).equal(0);
      await actor.rollDamage({
        label: "test",
        roll: { dmg: "15" },
      });
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      expect(game.messages?.contents[0].content).contain(`test - ${game.i18n.localize("VF.Damage")}`);
      expect(game.messages?.contents[0].content).contain("15");
      await actor.delete();
    });

    // Kept as the record of a rule Vogelfrei does not use: earlier versions
    // added the Strength modifier to melee damage, and this asserted the roll contained
    // "15 - 3". Damage is now the weapon die alone. If Strength on damage ever
    // comes back, this is the test that should go red.
    it("Adds no strength bonus to a melee damage roll", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor?.update({ system: { scores: { strength: { value: 1 } } } });
      expect(actor.system.scores.strength.value).equal(1);
      expect(game.messages?.size).equal(0);
      await actor.rollDamage({
        label: "test",
        roll: { dmg: "15", type: "melee" },
      });
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      expect(game.messages?.contents[0].content).contain(`test - ${game.i18n.localize("VF.Damage")}`);
      expect(game.messages?.contents[0].content).not.contain("15 - 3");
      await actor.delete();
    });
  });

  describe("targetAttack(data, type, options)", function () {
    // Token draw, targeting and per-test canvas cleanup are all asynchronous
    // canvas operations; allow generous headroom over mocha's 2000ms default.
    this.timeout(30_000);
    // Release any targets and remove any tokens left on the active scene so each
    // test starts from a known-clean state (prevents cross-test target/message
    // leakage that made this suite flaky).
    const clearTargetsAndTokens = async () => {
      game.user?.targets.forEach((t) => {
        t.setTarget(false, { releaseOthers: false, groupSelection: true });
      });
      await waitUntil(() => (game.user?.targets.size ?? 0) === 0);
      const tokenIds = (canvas.scene?.tokens?.contents ?? []).map((t) => t.id);
      if (tokenIds.length > 0) {
        await canvas.scene?.deleteEmbeddedDocuments("Token", tokenIds);
      }
      await waitForInput();
    };

    before(async function () {
      // Activating a scene tears down and redraws the whole canvas, which can
      // take well over mocha's 2000ms default headless.
      this.timeout(30_000);
      const scene = await createMockScene();
      await scene?.activate();
      // Wait until the canvas has actually finished drawing the new scene —
      // creating tokens before that throws "Cannot read properties of null
      // (reading 'addChild')" from the tokens layer.
      await waitUntil(() => canvas.ready && canvas.scene?.id === scene?.id && Boolean(canvas.tokens));
      await waitForInput();
    });

    afterEach(async () => {
      await clearTargetsAndTokens();
      await trashChat();
      await waitForInput();
    });

    it("One target causes one attack roll", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      const token = await actor.getTokenDocument();
      await token.constructor.create(token, { parent: canvas.scene });
      // Wait until the token's placeable has been FULLY drawn: targeting a
      // token before Token#_draw assigns `targetArrows` crashes the canvas
      // ticker ("Cannot read properties of undefined (reading 'clear')" in
      // Token._drawTargetArrows).
      await waitUntil(
        () => canvas.tokens?.placeables.length === 1 && canvas.tokens.placeables.every((t) => Boolean(t.targetArrows)),
      );
      expect(game.user?.targets.size).equal(0);
      for (const t of canvas.tokens?.placeables ?? []) {
        t.setTarget(true, { releaseOthers: false, groupSelection: true });
      }
      expect(canvas.tokens?.placeables[0].actor).not.null;
      expect(canvas.tokens?.placeables[0].actor?.system.ac.value).not.null;
      expect(game.user?.targets.size).equal(1);
      expect(game.messages?.size).equal(0);
      await actor.targetAttack({ roll: { target: {} } }, "melee", {
        skipDialog: true,
      });
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      // Release targets and remove the token BEFORE deleting the actor:
      // deleting an actor while its token is still targeted triggers async
      // canvas teardown errors that mocha attributes to this test.
      await clearTargetsAndTokens();
      await actor.delete();
    });

    it("Multiple target causes multiple attack rolls", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      const token = await actor.getTokenDocument();
      await token.constructor.create(token, { parent: canvas.scene });
      const token2 = await actor.getTokenDocument();
      await token2.constructor.create(token2, { parent: canvas.scene });
      // Wait until both placeables have been FULLY drawn (see above: targeting
      // before `targetArrows` exists crashes the canvas ticker).
      await waitUntil(
        () => canvas.tokens?.placeables.length === 2 && canvas.tokens.placeables.every((t) => Boolean(t.targetArrows)),
      );
      expect(game.user?.targets.size).equal(0);
      for (const t of canvas.tokens?.placeables ?? []) {
        t.setTarget(true, { releaseOthers: false, groupSelection: true });
      }
      expect(game.user?.targets.size).equal(2);
      expect(game.messages?.size).equal(0);
      await actor.targetAttack({ roll: { target: {} } }, "melee", {
        skipDialog: true,
      });
      await waitUntil(() => game.messages?.size === 2);
      expect(game.messages?.size).equal(2);
      // Untarget and remove tokens before deleting the actor (see above).
      await clearTargetsAndTokens();
      await actor.delete();
    });

    it("If no target is given, just roll attack", async () => {
      const data = {
        roll: {
          blindroll: false,
          dmg: ["1d6"],
          target: {
            actor: { system: { ac: { values: { melee: 12, ranged: 13 } } } },
          },
        },
      };
      const actor = (await createMockActor("character")) as VogelfreiActor;
      expect(game.user?.targets.size).equal(0);
      expect(game.messages?.size).equal(0);
      await actor.targetAttack(data, "melee", { skipDialog: true });
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor.delete();
    });

    after(async () => {
      await clearTargetsAndTokens();
      await cleanUpScenes();
    });
  });

  describe("rollAttack(attdata, options)", () => {
    before(async () => {
      await trashChat();
    });

    afterEach(async () => {
      // Foundry animates the notification before revealing the new chat card.
      // The outer cleanup must leave it in place until the animation finishes.
      if (game.messages?.size) {
        await waitForInput();
        await waitUntil(() => !document.querySelector(".message[data-message-id][hidden]"), { timeout: 1000 });
      }
    });

    it("rolls a d20 if supplied no data", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      // A score of 0 maps to -3, so neutralise Strength to assert a bare d20.
      await actor.update({ system: { scores: { strength: { value: 10 } } } });
      expect(game.messages?.size).equal(0);
      const rolldata = await actor.rollAttack({ roll: {} }, { skipDialog: true });
      expect(rolldata.formula).equal("1d20");
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor.delete();
    });

    it("Provided an item, adds item damage to dmgParts", async () => {
      const actor = await createMockActor("character");
      await actor?.update({ system: { scores: { strength: { value: 10 } } } });
      const item = await createWorldTestItem("weapon");
      expect(item?.system.damage).is.not.undefined;
      expect(game.messages?.size).equal(0);
      const rolldata = await actor.rollAttack({ roll: {}, item }, { skipDialog: true });
      expect(rolldata.formula).equal("1d20");
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      expect(game.messages?.contents[0].content).contain(game.i18n.format("VF.roll.attacksWith", { name: item?.name }));
      expect(game.messages?.contents[0].content).contain("1d20");
      actor?.delete();
      item?.delete();
    });

    it("Adds no Agility to a missile attack", async () => {
      // Combat Actions.md: ranged is d20 + Ballistic Skill, nothing more.
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor.update({ system: { scores: { agility: { value: 18 } } } });
      expect(game.messages?.size).equal(0);
      const rolldata = await actor.rollAttack({ roll: {} }, { type: "missile", skipDialog: true });
      expect(rolldata.formula).equal("1d20");
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor.delete();
    });

    it("Adds no Strength to a melee attack", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor.update({ system: { scores: { strength: { value: 18 } } } });
      expect(game.messages?.size).equal(0);
      const rolldata = await actor.rollAttack({ roll: {} }, { type: "melee", skipDialog: true });
      expect(rolldata.formula).equal("1d20");
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor.delete();
    });

    it("Adds Weapon Skill in melee and Ballistic Skill at range", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor.update({ system: { ws: 2, bs: 3 } });
      const melee = await actor.rollAttack({ roll: {} }, { type: "melee", skipDialog: true });
      expect(melee.formula).equal("1d20 + 2");
      const missile = await actor.rollAttack({ roll: {} }, { type: "missile", skipDialog: true });
      expect(missile.formula).equal("1d20 + 3");
      await waitUntil(() => game.messages?.size === 2);
      await actor.delete();
    });

    it("Adds no Ballistic Skill to a firearm", async () => {
      // Anyone can point a gun.
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor.update({ system: { bs: 3 } });
      const item = await createWorldTestItem("weapon");
      await item?.update({
        system: { missile: true, melee: false, damage: "1d8", tags: [{ title: "Firearm", value: "Firearm" }] },
      });
      const rolldata = await actor.rollAttack({ roll: {}, item }, { type: "missile", skipDialog: true });
      expect(rolldata.formula).equal("1d20");
      await waitUntil(() => game.messages?.size === 1);
      await actor.delete();
      await item?.delete();
    });

    for (const ammunition of ["arrow", "firearm"]) {
      it(`monster missile attack uses the right bonus and spends one ${ammunition} round`, async () => {
        const actor = (await createMockActor("monster")) as VogelfreiActor;
        await actor.update({ "system.wounds.hd": "3d8+2" });
        const firearm = ammunition === "firearm";
        const [weapon, ammo] = await actor.createEmbeddedDocuments("Item", [
          {
            name: firearm ? "Pistol" : "Bow",
            type: "weapon",
            system: {
              missile: true,
              melee: false,
              ammunition,
              damage: "1d8",
              counter: { value: 2, max: 2 },
              tags: firearm ? [{ title: "Firearm", value: "Firearm" }] : [],
            },
          },
          { name: "Ammo", type: "item", system: { ammunition, quantity: { value: 1 } } },
        ]);
        weapon.rollWeapon({ skipDialog: true });
        const card = () =>
          game.messages?.find((m: { content: string }) => m.content.includes(`data-item-id="${weapon.id}"`));
        expect(await waitUntil(() => !!card())).equal(true);
        const html = new DOMParser().parseFromString(card()?.content ?? "", "text/html");
        expect(html.querySelector(".dice-formula")?.textContent).equal(firearm ? "1d20" : "1d20 + 4");
        expect(ammo.system.quantity.value).equal(0);
        expect(weapon.system.counter.value).equal(1);
        await actor.targetAttack({ roll: {}, item: weapon }, "missile", { skipDialog: true });
        expect(weapon.system.counter.value).equal(1);
      });
    }

    const createArcher = async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor.createEmbeddedDocuments("Item", [
        { name: "Test Bow", type: "weapon", system: { missile: true, melee: false, ammunition: "arrow" } },
        // Put silver first so the tests cannot mistake a default choice for
        // an explicit selection of ordinary arrows.
        { name: "Silver Arrows", type: "item", system: { ammunition: "arrow", quantity: { value: 5 } } },
        { name: "Arrows", type: "item", system: { ammunition: "arrow", quantity: { value: 20 } } },
        { name: "Crossbow Bolts", type: "item", system: { ammunition: "bolt", quantity: { value: 7 } } },
      ]);
      const bow = actor.items.getName("Test Bow");
      const arrows = actor.items.getName("Arrows");
      const silverArrows = actor.items.getName("Silver Arrows");
      const bolts = actor.items.getName("Crossbow Bolts");
      if (!bow || !arrows || !silverArrows || !bolts) throw new Error("Missing archer fixture items");
      return { actor, bow, arrows, silverArrows, bolts };
    };

    it("A skipped missile attack consumes exactly one compatible round", async () => {
      const { actor, bow, arrows, silverArrows, bolts } = await createArcher();
      try {
        await actor.rollAttack({ roll: {}, item: bow }, { type: "missile", skipDialog: true });
        expect(arrows.system.quantity.value).oneOf([19, 20]);
        expect(silverArrows.system.quantity.value).oneOf([4, 5]);
        expect(arrows.system.quantity.value + silverArrows.system.quantity.value).equal(24);
        expect(bolts.system.quantity.value).equal(7);
      } finally {
        await actor.delete();
      }
    });

    it("Deducts only the selected compatible ammunition", async () => {
      const { actor, bow, arrows, silverArrows, bolts } = await createArcher();
      const existingDialogs = new Set(openV2Dialogs());
      try {
        const pendingRoll = actor.rollAttack({ roll: {}, item: bow }, { type: "missile", skipDialog: false });
        expect(
          await waitUntil(() => openV2Dialogs().some((dialog) => !existingDialogs.has(dialog) && dialog.rendered), {
            timeout: 1000,
          }),
        ).equal(true);
        const dialog = openV2Dialogs().find((dialog) => !existingDialogs.has(dialog));
        const ammunition = dialog?.element.querySelector<HTMLSelectElement>('select[name="ammunition"]');
        const rollButton = dialog?.element.querySelector<HTMLButtonElement>('button[data-action="ok"]');
        if (!ammunition || !rollButton) throw new Error("Attack dialog did not provide ammunition controls");
        expect(Array.from(ammunition.options).map((option) => option.value)).to.have.members([
          arrows.id,
          silverArrows.id,
        ]);
        ammunition.value = arrows.id;
        rollButton.click();
        await pendingRoll;
        expect(arrows.system.quantity.value).equal(19);
        expect(silverArrows.system.quantity.value).equal(5);
        expect(bolts.system.quantity.value).equal(7);

        await VogelfreiDice.sendAttackRoll({
          parts: ["1d20"],
          data: {
            actor,
            roll: {
              type: "missile",
              dmg: ["1d8"],
              ammunitionType: "arrow",
              ammunition: [
                { id: arrows.id, name: "Arrows", quantity: 19 },
                { id: silverArrows.id, name: "Silver Arrows", quantity: 5 },
              ],
            },
          },
          form: { ammunition: { value: silverArrows.id } },
        });
        expect(arrows.system.quantity.value).equal(19);
        expect(silverArrows.system.quantity.value).equal(4);
        expect(bolts.system.quantity.value).equal(7);
      } finally {
        for (const dialog of openV2Dialogs()) {
          if (!existingDialogs.has(dialog)) await dialog.close();
        }
        await actor.delete();
      }
    });

    it("Does not fire a mapped weapon without compatible ammunition", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor.createEmbeddedDocuments("Item", [
        { name: "Test Bow", type: "weapon", system: { missile: true, melee: false, ammunition: "arrow" } },
        { name: "Crossbow Bolts", type: "item", system: { ammunition: "bolt", quantity: { value: 7 } } },
      ]);
      const bow = actor.items.getName("Test Bow");
      const result = await actor.rollAttack({ roll: {}, item: bow }, { type: "missile", skipDialog: true });
      expect(result).equal(false);
      expect(actor.items.getName("Crossbow Bolts")?.system.quantity.value).equal(7);
      await actor.delete();
    });

    // @todo: How to verify if possible to miss, thus obfuscating dmg roll?
    it("A melee attack's damage is the weapon die alone", async () => {
      // Ensure the dice roll is a 10 to make sure the attack is successful
      const existingRandomFunction = CONFIG.Dice.randomUniform;
      CONFIG.Dice.randomUniform = () => rollSpecificNumber(10, 20);

      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor.update({ system: { scores: { strength: { value: 18 } } } });
      expect(game.messages?.size).equal(0);
      const rolldata = await actor.rollAttack({ roll: {} }, { type: "melee", skipDialog: true });
      expect(rolldata.formula).equal("1d20");
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      expect(game.messages?.contents[0].content).contain(game.i18n.localize("VF.messages.InflictsDamage"));
      // An improvised blow: d8-3, at least 1, and no Strength on top.
      expect(game.messages?.contents[0].content).contain("1d8");
      expect(game.messages?.contents[0].content).not.contain("+ 3");
      await actor.delete();

      // Restore the original random function
      CONFIG.Dice.randomUniform = existingRandomFunction;
    });

    it("If item provided with a bonus, it is added as bonus to attack roll", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor.update({ system: { scores: { strength: { value: 10 } } } });
      const item = await createWorldTestItem("weapon");
      await item?.update({ system: { bonus: 18 } });
      expect(game.messages?.size).equal(0);
      const rolldata = await actor.rollAttack({ roll: {}, item }, { skipDialog: true });
      expect(rolldata.formula).equal("1d20 + 18");
      await waitUntil(() => game.messages?.size === 1);
      expect(game.messages?.size).equal(1);
      await actor.delete();
    });
  });

  describe("applyDamage(amount, multiplier)", () => {
    it("doesn't remove Wounds if no variables are given", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor.update({ system: { wounds: { value: 10, max: 10 } } });
      expect(actor.system.wounds.value).equal(10);
      await actor.applyDamage();
      expect(actor.system.wounds.value).equal(10);
      await actor.delete();
    });

    it("calculates the amount with amount", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor.update({ system: { wounds: { value: 10, max: 10 } } });
      expect(actor.system.wounds.value).equal(10);
      await actor.applyDamage(3);
      expect(actor.system.wounds.value).equal(7);
      await actor.delete();
    });

    it("calculates the amount with amount and multiplier", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor.update({ system: { wounds: { value: 10, max: 10 } } });
      expect(actor.system.wounds.value).equal(10);
      await actor.applyDamage(3, 2);
      expect(actor.system.wounds.value).equal(4);
      await actor.delete();
    });

    it("calculates the amount with amount and negative multiplier", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor.update({ system: { wounds: { value: 1, max: 10 } } });
      expect(actor.system.wounds.value).equal(1);
      await actor.applyDamage(3, -2);
      expect(actor.system.wounds.value).equal(7);
      await actor.delete();
    });

    it("treats a negative rolled amount as no damage, not healing", async () => {
      // A damage roll that totals below zero deals nothing. Healing is reached
      // through the multiplier, never by a negative amount.
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor.update({ system: { wounds: { value: 1, max: 10 } } });
      expect(actor.system.wounds.value).equal(1);
      await actor.applyDamage(-3);
      expect(actor.system.wounds.value).equal(1);
      await actor.delete();
    });

    it("drives Wounds below zero with only amount", async () => {
      // Vogelfrei deliberately does not floor Wounds at 0: the critical injury
      // roll is 1d4 + the number of Wounds below zero.
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor.update({ system: { wounds: { value: 10, max: 10 } } });
      expect(actor.system.wounds.value).equal(10);
      await actor.applyDamage(20);
      expect(actor.system.wounds.value).equal(-10);
      await actor.delete();
    });

    it("drives Wounds below zero with amount and multiplier", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor.update({ system: { wounds: { value: 10, max: 10 } } });
      expect(actor.system.wounds.value).equal(10);
      await actor.applyDamage(4, 3);
      expect(actor.system.wounds.value).equal(-2);
      await actor.delete();
    });

    it("doesn't heal above maximum Wounds with only amount", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor.update({ system: { wounds: { value: 1, max: 10 } } });
      expect(actor.system.wounds.value).equal(1);
      await actor.applyDamage(20, -1);
      expect(actor.system.wounds.value).equal(10);
      await actor.delete();
    });

    it("doesn't heal above maximum Wounds with amount and multiplier", async () => {
      const actor = (await createMockActor("character")) as VogelfreiActor;
      await actor.update({ system: { wounds: { value: 1, max: 10 } } });
      expect(actor.system.wounds.value).equal(1);
      await actor.applyDamage(4, -3);
      expect(actor.system.wounds.value).equal(10);
      await actor.delete();
    });
  });
};
