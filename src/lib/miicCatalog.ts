/**
 * Mii Creator's current hat and accessory catalog (0-based IDs as stored in
 * .miic files), limited to the items MiiTuber ships its own models for.
 * Generated from the editor's client code; see assets-src/accessories/FINDINGS.md.
 *
 * Not recreated (characters from other franchises): hats 10 (Boo Crown), 15 (Pikmin), 17 (Boo Hat), 21 (Rabbid Ears), 29 (Toad), 52 (Hammer Helmet);
 * accessory 2 (Shell). Those IDs render nothing.
 */

export type HatHead = "hat" | "normal";
/** Where a hat sits: FFL's hat anchor, that plus the head-top height, or the head origin. */
export type HatAnchor = "hatTranslate" | "headTop" | "origin";

export type HatEntry = { label: string; head: HatHead; anchor: HatAnchor; slots: number };
export type AcceEntry = { label: string; region: string };

export const HAT_CATALOG: Readonly<Record<number, HatEntry>> = {
  0: { label: "Cap", head: "hat", anchor: "hatTranslate", slots: 1 },
  1: { label: "Beanie", head: "hat", anchor: "hatTranslate", slots: 1 },
  2: { label: "Top Hat", head: "hat", anchor: "hatTranslate", slots: 3 },
  3: { label: "Ribbon", head: "normal", anchor: "origin", slots: 1 },
  4: { label: "Bow", head: "normal", anchor: "origin", slots: 1 },
  5: { label: "Cat Ears", head: "normal", anchor: "hatTranslate", slots: 1 },
  6: { label: "Straw Hat", head: "hat", anchor: "hatTranslate", slots: 3 },
  7: { label: "Pot", head: "hat", anchor: "hatTranslate", slots: 1 },
  8: { label: "Bike Helmet", head: "hat", anchor: "hatTranslate", slots: 1 },
  9: { label: "King's Crown", head: "normal", anchor: "headTop", slots: 3 },
  11: { label: "Cowboy Hat", head: "hat", anchor: "hatTranslate", slots: 3 },
  12: { label: "Bucket Hat", head: "hat", anchor: "hatTranslate", slots: 3 },
  13: { label: "Viking Helmet", head: "hat", anchor: "hatTranslate", slots: 3 },
  14: { label: "Eye Patch", head: "normal", anchor: "hatTranslate", slots: 1 },
  16: { label: "Propeller Hat", head: "normal", anchor: "headTop", slots: 3 },
  18: { label: "Imp Horns", head: "normal", anchor: "hatTranslate", slots: 1 },
  19: { label: "Halo", head: "normal", anchor: "headTop", slots: 1 },
  20: { label: "Snow Hat", head: "hat", anchor: "hatTranslate", slots: 3 },
  22: { label: "Chef Hat", head: "hat", anchor: "hatTranslate", slots: 3 },
  23: { label: "Hunting Cap", head: "hat", anchor: "hatTranslate", slots: 3 },
  24: { label: "Party Hat", head: "normal", anchor: "hatTranslate", slots: 3 },
  25: { label: "Santa Hat", head: "hat", anchor: "hatTranslate", slots: 3 },
  26: { label: "Swordplay", head: "normal", anchor: "hatTranslate", slots: 1 },
  27: { label: "Pirate", head: "hat", anchor: "hatTranslate", slots: 3 },
  28: { label: "Pilgrim", head: "hat", anchor: "hatTranslate", slots: 3 },
  30: { label: "Cat Beanie", head: "hat", anchor: "hatTranslate", slots: 3 },
  31: { label: "Jester", head: "hat", anchor: "hatTranslate", slots: 3 },
  32: { label: "New Beanie", head: "hat", anchor: "hatTranslate", slots: 1 },
  33: { label: "Antennas", head: "normal", anchor: "hatTranslate", slots: 3 },
  34: { label: "Dog/Wolf Ears", head: "normal", anchor: "hatTranslate", slots: 3 },
  35: { label: "Sun Hat", head: "hat", anchor: "hatTranslate", slots: 3 },
  36: { label: "Circle Hat with Bow", head: "hat", anchor: "hatTranslate", slots: 3 },
  37: { label: "Beret", head: "hat", anchor: "hatTranslate", slots: 3 },
  38: { label: "Goat Horns", head: "normal", anchor: "hatTranslate", slots: 3 },
  39: { label: "Textured Cap", head: "hat", anchor: "hatTranslate", slots: 1 },
  40: { label: "Flower Pin", head: "normal", anchor: "hatTranslate", slots: 3 },
  41: { label: "Simple Cap", head: "hat", anchor: "hatTranslate", slots: 1 },
  42: { label: "Apple", head: "normal", anchor: "hatTranslate", slots: 3 },
  43: { label: "Antlers", head: "normal", anchor: "hatTranslate", slots: 1 },
  44: { label: "Unicorn Horn", head: "normal", anchor: "hatTranslate", slots: 3 },
  45: { label: "Captain Hat", head: "hat", anchor: "hatTranslate", slots: 3 },
  46: { label: "Fries", head: "normal", anchor: "hatTranslate", slots: 3 },
  47: { label: "Knitted Cap", head: "hat", anchor: "hatTranslate", slots: 1 },
  48: { label: "Woven Beanie", head: "hat", anchor: "hatTranslate", slots: 3 },
  49: { label: "Mesh Cap", head: "hat", anchor: "hatTranslate", slots: 3 },
  50: { label: "Sun Visor", head: "normal", anchor: "hatTranslate", slots: 3 },
  51: { label: "Backwards Cap", head: "hat", anchor: "hatTranslate", slots: 3 },
};

export const ACCE_CATALOG: Readonly<Record<number, AcceEntry>> = {
  0: { label: "Butterfly Wings", region: "back" },
  1: { label: "Staff", region: "back" },
  3: { label: "Cat Tail", region: "tail" },
  4: { label: "Dog Tail", region: "tail" },
  5: { label: "Demon Tail", region: "tail" },
  6: { label: "Headphones", region: "neck area" },
  7: { label: "Scarf", region: "neck area" },
  8: { label: "Sword", region: "back" },
  9: { label: "Bat", region: "back" },
  10: { label: "Wind-up Key", region: "back" },
  11: { label: "Tank", region: "neck area" },
  12: { label: "Bracelets", region: "arms" },
  13: { label: "Gloves", region: "arms" },
  14: { label: "Bunny Tail", region: "tail" },
  15: { label: "Bandana", region: "neck area" },
  16: { label: "Crowbar", region: "back" },
};

/** Hats whose unset secondary color defaults to white instead of a shade. */
export const HAT_WHITE_SECONDARY = new Set([25, 29, 50, 52]);
/** Accessories whose unset secondary color defaults to white. */
export const ACCE_WHITE_SECONDARY = new Set([1, 2, 6, 8]);
/** Accessories with a fixed default tertiary color. */
export const ACCE_TERTIARY_DEFAULT: Readonly<Record<number, readonly [number, number, number]>> = {
  2: [0.8627451, 0.8431373, 0.8039216],
  6: [0.05, 0.05, 0.05],
};
