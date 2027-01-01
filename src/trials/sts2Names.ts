// Turns the engine's ids into readable Korean or English labels. No id is ever
// returned: an unknown one yields a generic word and is reported to onMissing.

export interface NameEntry {
  en: string;
  ko: string;
}

export type NameTable = Record<string, Record<string, NameEntry>>;

export interface ActionData {
  kind: string;
  card_id?: string;
  card_ids?: string[];
  relic_id?: string;
  potion_id?: string;
  option_id?: string;
  /** Colour option: the character whose card pool it offers. */
  pool_id?: string;
  /** Conveyor belt option: the dish on offer. */
  dish?: string;
  point_type?: string;
  upgraded?: boolean;
  target?: { id?: number; kind?: string; model?: string | null } | null;
}

export interface LabelStrings {
  actionKinds: Record<string, string>;
  mapPoints: Record<string, string>;
  eventWords: Record<string, string>;
  unknownFoe: string;
  unknownCard: string;
  selfTarget: string;
}

/** What the labels need from the current frame. */
export interface FrameRefs {
  ev?: string;
  /** Monster model id per enemy, in the order the frame lists them. */
  foes: string[];
  /** Combat entity id per enemy, same order. */
  foeIds: number[];
}

const INTENT_ALIASES: Record<string, string> = { MULTI_ATTACK: 'ATTACK', STATUS_CARD: 'STATUS' };

// The simulator's dish names, paired with the game's option keys.
const DISH_KEYS: Record<string, string> = {
  Caviar: 'caviar',
  Spicy: 'spicy_snappy',
  Jelly: 'jelly_liver',
  Eel: 'fried_eel',
  Condiment: 'suspicious_condiment',
  Clam: 'clam_roll',
  Fysh: 'golden_fysh',
  Salad: 'seapunk_salad',
};

const snake = (text: string): string =>
  text.replace(/([a-z0-9])([A-Z])/g, '$1_$2').replace(/([A-Z])([A-Z][a-z])/g, '$1_$2').toUpperCase();

export function createLabeler(
  names: NameTable,
  lang: 'ko' | 'en',
  strings: LabelStrings,
  onMissing: (what: string) => void,
) {
  function find(category: string, ...keys: string[]): string | undefined {
    for (const key of keys) {
      const entry = names[category]?.[key];
      if (entry) return entry[lang];
    }
    return undefined;
  }

  function need(fallback: string, category: string, ...keys: string[]): string {
    const hit = find(category, ...keys);
    if (hit !== undefined) return hit;
    onMissing(`${category}:${keys[0]}`);
    return fallback;
  }

  const card = (id: string, upgraded = false): string =>
    need(strings.unknownCard, 'cards', id, id.replace(/_(CARD|STATUS)$/, '')) + (upgraded ? '+' : '');
  const relic = (id: string): string => need('', 'relics', id);
  const potion = (id: string): string => need('', 'potions', snake(id));
  const monster = (id: string): string =>
    need(strings.unknownFoe, 'monsters', id, id.replace(/_(FRONT|MIDDLE|BACK)$/, ''));

  function intent(kind: string): string {
    const key = snake(kind);
    return need('', 'intents', INTENT_ALIASES[key] ?? key);
  }

  /** Enemy names, numbered when two of them share one. */
  function foeNames(ids: string[]): string[] {
    const plain = ids.map(monster);
    return plain.map((name, i) => {
      if (plain.indexOf(name) === plain.lastIndexOf(name)) return name;
      return `${name} ${plain.slice(0, i + 1).filter((n) => n === name).length}`;
    });
  }

  function item(data: ActionData): string {
    if (data.card_ids?.length) return data.card_ids.map((id) => card(id)).join(', ');
    if (data.card_id) return card(data.card_id, data.upgraded);
    if (data.potion_id) return potion(data.potion_id);
    if (data.relic_id) return relic(data.relic_id);
    return '';
  }

  function eventOption(data: ActionData, ev: string | undefined): string {
    const option = data.option_id ?? '';
    const key = data.pool_id?.toLowerCase() ?? (data.dish ? DISH_KEYS[data.dish] : undefined) ?? option;
    const title = find('eventOptions', `${ev}.${key}`);
    const thing = item(data);
    if (title !== undefined) {
      const filled = title.replace(/\{(Relic|Potion)\}/g, () => thing);
      if (!filled.includes('{')) return filled;
    }
    if (strings.eventWords[option]) return strings.eventWords[option];
    if (thing) return thing;
    onMissing(`eventOptions:${ev}.${option}`);
    return '';
  }

  function subject(data: ActionData, frame: FrameRefs): string {
    if (data.kind === 'event_choice') return eventOption(data, frame.ev);
    if (data.kind === 'rest_option') return need('', 'restOptions', data.option_id ?? '');
    if (data.point_type) {
      const word = strings.mapPoints[data.point_type];
      if (!word) onMissing(`mapPoints:${data.point_type}`);
      return word ?? '';
    }
    return item(data);
  }

  function target(data: ActionData, frame: FrameRefs): string {
    const hit = data.target;
    if (!hit) return '';
    const index = hit.id === undefined ? -1 : frame.foeIds.indexOf(hit.id);
    if (index >= 0) return foeNames(frame.foes)[index];
    return hit.model ? monster(hit.model) : strings.selfTarget;
  }

  function action(data: ActionData, frame: FrameRefs): string {
    let kind = strings.actionKinds[data.kind];
    if (!kind) {
      onMissing(`actionKinds:${data.kind}`);
      kind = strings.actionKinds.choose;
    }
    const what = subject(data, frame);
    const at = target(data, frame);
    return kind + (what ? `: ${what}` : '') + (at ? ` → ${at}` : '');
  }

  function kind(id: string): string {
    const word = strings.actionKinds[id];
    if (!word) onMissing(`actionKinds:${id}`);
    return word ?? strings.actionKinds.choose;
  }

  /** The name of an event or of the ancient met there. */
  const place = (ev: string): string =>
    find('events', ev, snake(ev)) ?? need('', 'ancients', snake(ev));

  return { card, relic, potion, monster, intent, foeNames, kind, place, subject, action };
}
