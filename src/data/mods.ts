// Names, links and versions of the three mods: the one place the pages read them from.
export type ModId = 'cards' | 'arms' | 'navi';

export interface Mod {
  name: string;
  /** HTML: the GTA 6 note carries its own data-t key. */
  game: string;
  /** Page of the trial and the label key of the button that opens it. */
  url: string;
  version?: string;
  licence: { name: string; url: string };
  /** Jamo stroke drawn beside the name. */
  mark: string;
  links: { label: string; url: string }[];
  /** Source of the WASM file this site serves for the mod, in the site's own repository. */
  wasm?: string;
}

const GH = 'https://github.com/moooohung/';
const WASM = `${GH}mod.pqp.me/tree/main/wasm/`;

export const MODS: Record<ModId, Mod> = {
  cards: {
    name: 'sts2-pqp-ai-guide',
    game: 'Slay the Spire 2',
    url: '/cards',
    version: '0.4.0',
    licence: { name: 'AGPL-3.0', url: `${GH}sts2-pqp-ai-guide/blob/main/LICENSE` },
    mark: 'M6 4h22v26H6z',
    links: [
      { label: 'Steam', url: 'https://steamcommunity.com/sharedfiles/filedetails/?id=3829382996' },
      { label: 'GitHub', url: `${GH}sts2-pqp-ai-guide/tree/6ffe8ac5599f0a5d9381f3bc53586792412a32b9` },
    ],
    wasm: `${WASM}sts2`,
  },
  arms: {
    name: 'pqp-ZagreusArms',
    game: 'Hades II',
    url: '/arms',
    licence: { name: 'GPL-3.0', url: `${GH}pqp-ZagreusArms/blob/main/LICENSE` },
    mark: 'M17 2v26M1 30h32',
    links: [{ label: 'GitHub', url: `${GH}pqp-ZagreusArms` }],
  },
  navi: {
    name: 'PqpNavi',
    game: 'GTA IV · <span data-t="gta6">GTA 6 (실험)</span>',
    url: '/navi',
    version: '0.2.0',
    licence: { name: 'AGPL-3.0', url: `${GH}pqpnavi/blob/main/LICENSE` },
    mark: 'M30 4H6v26h24',
    links: [{ label: 'GitHub', url: `${GH}pqpnavi/tree/0238674bfbc1f36d59434fc0c78387b7bdfb1e70` }],
    wasm: `${WASM}pqpnavi`,
  },
};
