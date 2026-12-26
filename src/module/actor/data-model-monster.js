/**
 * @file The data model for Actors of type Monster
 */
// Encumbrance schemes

import { animalOwnPoints, BARDING_POINTS, band } from "../party/travel";
import { normaliseAlignment } from "./alignment";
import VogelfreiDataModelCharacterEncumbranceDisabled from "./data-model-classes/data-model-character-encumbrance-disabled";
import VogelfreiDataModelCharacterMove from "./data-model-classes/data-model-character-move";
import VogelfreiDataModelCharacterSpells from "./data-model-classes/data-model-character-spells";
import { encumbranceBreakdown } from "./encumbrance-points";
import { monsterAttackBonus } from "./monster-attack";

const getItemsOfActorOfType = (actor, filterType, filterFn = null) =>
  actor.items.filter(({ type }) => type === filterType).filter(filterFn || (() => true));

/** The encumbrance states' labels, by band. */
const BURDEN_STATES = [
  "VF.encumbrance.unencumbered",
  "VF.encumbrance.light",
  "VF.encumbrance.heavy",
  "VF.encumbrance.severe",
  "VF.encumbrance.over",
];

export default class VogelfreiDataModelMonster extends foundry.abstract.TypeDataModel {
  get attackBonus() {
    return this.attackBonusOverride ?? monsterAttackBonus(this.wounds.hd);
  }

  prepareDerivedData() {
    this.encumbrance = new VogelfreiDataModelCharacterEncumbranceDisabled();
    this.spells = new VogelfreiDataModelCharacterSpells(this.spells, this.#spellList);
    this.config.movementAuto = false;
    this.movement = new VogelfreiDataModelCharacterMove(this.encumbrance, false, this.movement.base);

    // A beast of burden counts its own load on the mount table (Time and
    // Movement.md#mounts). Riders and anything it pulls are the roster's
    // business: see party/travel.ts.
    if (this.burden?.enabled) {
      const { itemCount, oversizedPoints } = encumbranceBreakdown([...this.parent.items]);
      this.burden.points = animalOwnPoints(itemCount, oversizedPoints, this.burden.barding, this.burden.offset);
      this.burden.stateLabel = BURDEN_STATES[band(this.burden.points, "animal")];
    }
  }

  /**
   * @inheritdoc
   */
  static migrateData(source) {
    VogelfreiDataModelMonster.#migrateMonsterLanguages(source);
    VogelfreiDataModelMonster.#migrateCantrips(source);

    // Same dropdown as the character sheet, same normalising.
    if (source?.details) {
      source.details.alignment = normaliseAlignment(source.details.alignment);
    }

    // biome-ignore lint/complexity/noThisInStatic: super.migrateData() correctly calls parent static method
    return super.migrateData(source);
  }

  /**
   * Use empty language arrays in order to suppress Polyglot errors.
   *
   * @param {VogelfreiDataModelMonster} source - Source data to migrate
   */
  static #migrateMonsterLanguages(source) {
    const languages = source.languages ?? {};
    source.languages = languages;

    if (!Array.isArray(languages.value)) languages.value = [];
    if (!Array.isArray(languages.unknown)) languages.unknown = [];
  }

  /**
   * Ensure cantrips (level 0 spells) exist in the spells object.
   * @param {VogelfreiDataModelMonster} source - Source data to migrate
   */
  static #migrateCantrips(source) {
    const spells = source.spells ?? {};

    // If there are spells but no cantrips (level 0 spells),
    // add an empty cantrip entry.
    if (spells && !spells["0"]) {
      spells["0"] = { max: 0, value: 0 };
    }
  }

  // @todo define schema options; stuff like min/max values and so on.
  static defineSchema() {
    const { StringField, NumberField, BooleanField, ObjectField, SchemaField } = foundry.data.fields;

    return {
      spells: new ObjectField(),
      details: new ObjectField(),
      ac: new ObjectField(),
      aac: new ObjectField(),
      ws: new NumberField({ integer: true, initial: 0 }),
      bs: new NumberField({ integer: true, initial: 0 }),
      attackBonusOverride: new NumberField({ integer: true, nullable: true, initial: null }),
      // How much of the AC is armour, for weapons' armour modifiers. Natural
      // AC is not an Armour Rating (Monsters and NPCs.md), so it defaults to 0.
      armourRating: new NumberField({ integer: true, min: 0, initial: 0 }),
      encumbrance: new SchemaField({
        value: new NumberField({ integer: false }),
        max: new NumberField({ integer: false }),
      }),
      movement: new ObjectField(),
      config: new ObjectField(),
      initiative: new SchemaField({
        value: new NumberField({ integer: false, initial: 0 }),
        mod: new NumberField({ integer: false, initial: 0 }),
      }),
      wounds: new SchemaField({
        hd: new StringField(),
        value: new NumberField({ integer: true }),
        max: new NumberField({ integer: true }),
      }),
      // Monsters and unintelligent creatures have no Stamina. The pool exists
      // so one damage pipeline serves both actor types.
      stamina: new SchemaField({
        value: new NumberField({ integer: true, initial: 0 }),
        max: new NumberField({ integer: true, initial: 0 }),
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
      retainer: new SchemaField({
        enabled: new BooleanField(),
        loyalty: new NumberField({ integer: true }),
        wage: new StringField(),
      }),
      // A horse, mule or pony that carries, is ridden or pulls. Time and
      // Movement.md#mounts: a mule starts 5 points lighter and goes at half
      // speed, a pony starts with 6.
      burden: new SchemaField({
        enabled: new BooleanField({ initial: false }),
        barding: new StringField({ initial: "none", choices: Object.keys(BARDING_POINTS) }),
        offset: new NumberField({ integer: true, initial: 0 }),
        speedFactor: new NumberField({ min: 0, initial: 1 }),
      }),
    };
  }

  // @todo This only needs to be public until
  //       we can ditch sharing out AC/AAC.
  // eslint-disable-next-line class-methods-use-this
  get usesAscendingAC() {
    return game.settings.get(game.system.id, "ascendingAC");
  }

  get isNew() {
    return !Object.values(this.saves).reduce((prev, curr) => prev + (Number.parseInt(curr?.value, 10) || 0), 0);
  }

  get containers() {
    return getItemsOfActorOfType(this.parent, "container", ({ system: { containerId } }) => !containerId);
  }

  get treasures() {
    return getItemsOfActorOfType(
      this.parent,
      "item",
      ({ system: { treasure, containerId } }) => treasure && !containerId,
    ).sort((a, b) => a.name.localeCompare(b.name));
  }

  get items() {
    return getItemsOfActorOfType(
      this.parent,
      "item",
      ({ system: { treasure, containerId } }) => !treasure && !containerId,
    ).sort((a, b) => a.name.localeCompare(b.name));
  }

  get weapons() {
    return getItemsOfActorOfType(this.parent, "weapon", ({ system: { containerId } }) => !containerId).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }

  get armor() {
    return getItemsOfActorOfType(this.parent, "armor", ({ system: { containerId } }) => !containerId).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }

  get abilities() {
    return getItemsOfActorOfType(this.parent, "ability", ({ system: { containerId } }) => !containerId).sort(
      (a, b) => (a.sort || 0) - (b.sort || 0),
    );
  }

  get attackPatterns() {
    return [...this.weapons, ...this.abilities]
      .sort((a, b) => {
        // Transparent attack patterns always go last.
        if (a.system.pattern !== "transparent" && b.system.pattern === "transparent") {
          return -1;
        }
        if (a.system.pattern === "transparent" && b.system.pattern !== "transparent") {
          return 1;
        }

        // White attack patterns are used for all general monster abilities.
        // Put these at the end of the colors.
        if (a.system.pattern === "white" && b.system.pattern !== "white") {
          return 1;
        }
        if (b.system.pattern === "white" && a.system.pattern !== "white") {
          return -1;
        }

        return b.type.localeCompare(a.type) || a.name.localeCompare(b.name);
      })
      .reduce((prev, curr) => {
        const { pattern } = curr.system;
        if (!prev[pattern]) prev[pattern] = [];
        prev[pattern].push(curr);
        return prev;
      }, {});
  }

  get #spellList() {
    return getItemsOfActorOfType(this.parent, "spell", ({ system: { containerId } }) => !containerId);
  }

  get isSlow() {
    return this.weapons.length === 0
      ? false
      : this.weapons.every((item) => !(item.type !== "weapon" || !item.system.slow));
  }

  get init() {
    const group = game.settings.get(game.system.id, "initiative") !== "group";

    return group ? (this.initiative.value || 0) + (this.initiative.mod || 0) : 0;
  }
}
