/**
 * @file The data model for Actors of type Character.
 */

import { parryingPair, twoHanded } from "../item/weapon-traits";
import { purseValue } from "../purse";
import { normaliseAlignment } from "./alignment";
import { visibleContainers } from "./containers";
import VogelfreiDataModelCharacterAC from "./data-model-classes/data-model-character-ac";
import VogelfreiDataModelCharacterMove from "./data-model-classes/data-model-character-move";
import VogelfreiDataModelCharacterScores from "./data-model-classes/data-model-character-scores";
import VogelfreiDataModelCharacterSpells from "./data-model-classes/data-model-character-spells";
import { stanceAc } from "./stance";
import { currentStance } from "./stance-store";

const getItemsOfActorOfType = (actor, filterType, filterFn = null) =>
  actor.items.filter(({ type }) => type === filterType).filter(filterFn || (() => true));

export default class VogelfreiDataModelCharacter extends foundry.abstract.TypeDataModel {
  prepareDerivedData() {
    this.scores = new VogelfreiDataModelCharacterScores(this.scores);

    // eslint-disable-next-line new-cap
    this.encumbrance = new CONFIG.VF.encumbrance(
      this.encumbrance.max,
      [...this.parent.items],
      {
        significantTreasure: game.settings.get(game.system.id, "significantTreasure"),
        scores: this.scores,
        coins: this.coins,
      },
      this.scores.strength.mod,
    );

    this.movement = new VogelfreiDataModelCharacterMove(this.encumbrance, this.config.movementAuto, this.movement.base);

    // @todo Once we create the new character sheet,
    //       we shouldn't need to list both AC schemes
    // Vogelfrei is ascending-only, so there is one AC object holding several
    // values rather than a descending/ascending pair.
    const weapons = this.weapons.filter((item) => item.system.equipped);
    const handsFull = weapons.some(twoHanded);
    const equippedArmour = this.armor.filter(
      ({ system }) => system.equipped && !(handsFull && system.type === "shield"),
    );
    // Guard's +4 wants "a weapon or shield at hand" (Combat Actions.md#guard).
    const shield = equippedArmour.some(({ system }) => system.type === "shield");
    const armed = shield || weapons.length > 0;
    this.ac = new VogelfreiDataModelCharacterAC(
      equippedArmour,
      this.scores.agility.mod,
      this.ws,
      this.ac.mod,
      stanceAc(currentStance(this.parent), { weaponSkill: this.ws ?? 0, armed }),
      !shield && !handsFull && parryingPair(weapons) ? 1 : 0,
    );

    this.spells = new VogelfreiDataModelCharacterSpells(this.spells, this.#spellList);
  }

  // @todo define schema options; stuff like min/max values and so on.
  static defineSchema() {
    const { BooleanField, NumberField, ObjectField, SchemaField, StringField } = foundry.data.fields;

    return {
      spells: new ObjectField(),
      scores: new ObjectField(),
      details: new ObjectField(),
      ac: new ObjectField(),
      aac: new ObjectField(),
      ws: new NumberField({ integer: true, initial: 0 }),
      bs: new NumberField({ integer: true, initial: 0 }),
      encumbrance: CONFIG.VF.encumbrance.defineSchema(),
      movement: new ObjectField(),
      config: new ObjectField(),
      initiative: new SchemaField({
        value: new NumberField({ integer: false, initial: 0 }),
        mod: new NumberField({ integer: false, initial: 0 }),
      }),
      // The purse. Coins are counted, not carried as Items: see purse.ts.
      coins: new SchemaField({
        gp: new NumberField({ integer: true, min: 0, initial: 0 }),
        sp: new NumberField({ integer: true, min: 0, initial: 0 }),
        bp: new NumberField({ integer: true, min: 0, initial: 0 }),
      }),
      wounds: new SchemaField({
        hd: new StringField(),
        value: new NumberField({ integer: true }),
        max: new NumberField({ integer: true }),
      }),
      stamina: new SchemaField({
        value: new NumberField({ integer: true, initial: 0 }),
        max: new NumberField({ integer: true, initial: 0 }),
        // The class Stamina die, rolled at first level and again at every
        // level after (Class and Career.md). The Wounds die is wounds.hd.
        die: new StringField({ initial: "" }),
      }),
      thac0: new ObjectField(),
      languages: new ObjectField(),
      // In the book's order: see CONFIG.VF.saves_short.
      saves: new SchemaField({
        paralysis: new SchemaField({ value: new NumberField({ integer: true }) }),
        poison: new SchemaField({ value: new NumberField({ integer: true }) }),
        breath: new SchemaField({ value: new NumberField({ integer: true }) }),
        device: new SchemaField({ value: new NumberField({ integer: true }) }),
        magic: new SchemaField({ value: new NumberField({ integer: true }) }),
      }),
      exploration: new SchemaField({
        architecture: new NumberField({ integer: true, min: 0, initial: 1 }),
        bushcraft: new NumberField({ integer: true, min: 0, initial: 1 }),
        climbing: new NumberField({ integer: true, min: 0, initial: 1 }),
        languages: new NumberField({ integer: true, min: 0, initial: 1 }),
        search: new NumberField({ integer: true, min: 0, initial: 1 }),
        sleightOfHand: new NumberField({ integer: true, min: 0, initial: 1 }),
        stealth: new NumberField({ integer: true, min: 0, initial: 1 }),
        tinkering: new NumberField({ integer: true, min: 0, initial: 1 }),
        doors: new NumberField({ integer: true, min: 0, initial: 1 }),
      }),
      retainer: new SchemaField({
        enabled: new BooleanField(),
        loyalty: new NumberField({ integer: true }),
        wage: new StringField(),
      }),
    };
  }

  /**
   * @inheritdoc
   */
  static migrateData(source) {
    VogelfreiDataModelCharacter.#migrateLanguages(source);
    VogelfreiDataModelCharacter.#migrateCantrips(source);

    // Two save bonuses, one per source. Ability Scores.md gives Intelligence to
    // saves against spells and Willpower to everything else; these are the flat
    // additions on top of those, for whatever the class or a career grants.
    if (source?.details && source?.details?.magic?.bonus === undefined) {
      source.details.magic = {
        bonus: 0,
      };
    }

    if (source?.details && source?.details?.nonmagic?.bonus === undefined) {
      source.details.nonmagic = {
        bonus: 0,
      };
    }

    // Alignment is a dropdown now, and a dropdown cannot show a value that is
    // not one of its options.
    if (source?.details) {
      source.details.alignment = normaliseAlignment(source.details.alignment);
    }

    // biome-ignore lint/complexity/noThisInStatic: super.migrateData() correctly calls parent static method
    return super.migrateData(source);
  }

  static #migrateLanguages(source) {
    const languages = source.languages ?? {};
    source.languages = languages;

    if (!Array.isArray(languages.value)) languages.value = [];
    if (!Array.isArray(languages.unknown)) languages.unknown = [];
  }

  /**
   * Ensure cantrips (level 0 spells) exist in the spells object.
   * @param {VogelfreiDataModelCharacter} source - Source data to migrate
   */
  static #migrateCantrips(source) {
    const spells = source.spells ?? {};

    // If there are spells but no cantrips (level 0 spells),
    // add an empty cantrip entry.
    if (spells && !spells["0"]) {
      spells["0"] = { max: 0, value: 0 };
    }
  }

  // @todo This only needs to be public until
  //       we can ditch sharing out AC/AAC.
  // eslint-disable-next-line class-methods-use-this
  get usesAscendingAC() {
    return game.settings.get(game.system.id, "ascendingAC");
  }

  get meleeMod() {
    const ascendingAcMod = this.usesAscendingAC ? this.thac0.bba || 0 : 0;
    // Combat Actions.md: no ability modifier adds to an attack roll.
    return (this.thac0?.mod?.melee || 0) + ascendingAcMod;
  }

  get rangedMod() {
    const ascendingAcMod = this.usesAscendingAC ? this.thac0.bba || 0 : 0;
    return (this.thac0?.mod?.missile || 0) + ascendingAcMod;
  }

  get isNew() {
    const { strength, intelligence, willpower, agility, toughness, leadership } = this.scores;
    return ![strength, intelligence, willpower, agility, toughness, leadership].reduce((acc, el) => acc + el.value, 0);
  }

  get containers() {
    return visibleContainers(this.parent.items);
  }

  get treasures() {
    return getItemsOfActorOfType(
      this.parent,
      "item",
      ({ system: { treasure, containerId } }) => treasure && !containerId,
    );
  }

  /** What the carried treasure is worth, in whole brass pieces. */
  get carriedTreasure() {
    // Brass is the smallest coin, so the total is always whole. Earlier versions
    // rounded to two decimals because their prices were decimal gold; ours are not.
    const goods = this.treasures.reduce((acc, { system: { quantity, cost } }) => acc + quantity.value * cost, 0);
    return goods + purseValue(this.coins);
  }

  get items() {
    return getItemsOfActorOfType(
      this.parent,
      "item",
      ({ system: { treasure, containerId } }) => !treasure && !containerId,
    );
  }

  get weapons() {
    return getItemsOfActorOfType(this.parent, "weapon", ({ system: { containerId } }) => !containerId);
  }

  get armor() {
    return getItemsOfActorOfType(this.parent, "armor", ({ system: { containerId } }) => !containerId);
  }

  get abilities() {
    return getItemsOfActorOfType(this.parent, "ability", ({ system: { containerId } }) => !containerId).sort(
      (a, b) => (a.sort || 0) - (b.sort || 0),
    );
  }

  get spellList() {
    return getItemsOfActorOfType(this.parent, "spell", ({ system: { containerId } }) => !containerId);
  }

  get #spellList() {
    // Maintain backwards compatibility
    return this.spellList;
  }

  get isSlow() {
    return this.weapons.length === 0
      ? false
      : this.weapons.some((item) => !(item.type !== "weapon" || !item.system.slow || !item.system.equipped));
  }

  get init() {
    const group = game.settings.get(game.system.id, "initiative") !== "group";

    return group ? (this.initiative.value || 0) + (this.initiative.mod || 0) + this.scores.agility.init : 0;
  }
}
