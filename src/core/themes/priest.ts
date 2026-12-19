import type { Theme } from './theme.ts';

/** The original, free theme. All pixel art drawn for this project. */
export const priestTheme: Theme = {
  id: 'priest',
  name: 'The Priest',
  free: true,
  palette: {
    // sky
    '1': '#07060f',
    '2': '#0d0b1d',
    '3': '#15122c',
    '4': '#1d1a3d',
    '5': '#2b4d8f',
    '6': '#4f78b8',
    '7': '#e98a5d',
    '8': '#f6c177',
    '*': '#cfd3ff', // star
    m: '#f3efd2', // moon
    n: '#c9c3a0', // moon shade
    // ground
    g: '#2f6b3a',
    G: '#1f4a28',
    d: '#5a3a22',
    D: '#3b2414',
    h: '#0a0604',
    // coffin
    w: '#9a6331',
    W: '#5e3a1a',
    c: '#e8c547',
    // officiant
    b: '#1b1b26',
    B: '#3a3a55',
    s: '#f1c27d',
    S: '#c98f55',
    e: '#111111',
    C: '#f5f5f5',
    p: '#a8323a',
    y: '#e8c547',
    Y: '#a88a22',
    // stone
    r: '#8a8f99',
    R: '#5c616b',
    // risen
    z: '#9bd37a',
    Z: '#5f9a48',
    L: '#fff6c2',
  },
  skyNight: ['1', '1', '2', '2', '3', '3', '4'],
  skyDawn: ['5', '5', '6', '6', '7', '8', '8'],
  sprites: {
    officiantWalkA: [
      '...bbbb...',
      '..bbbbbb..',
      '..ssssss..',
      '..sesses..',
      '..ssssss..',
      '...SssS...',
      '..bbCCbb..',
      '.bbbbbbbb.',
      '.bBbbbbbb.',
      '.bBbbbbppy',
      '.sBbbbbpps',
      '..Bbbbbb..',
      '..Bbbbbb..',
      '..bbbbbb..',
      '..bb..bb..',
      '.bb....bb.',
    ],
    officiantWalkB: [
      '...bbbb...',
      '..bbbbbb..',
      '..ssssss..',
      '..sesses..',
      '..ssssss..',
      '...SssS...',
      '..bbCCbb..',
      '.bbbbbbbb.',
      '.bBbbbbbb.',
      '.bBbbbbppy',
      '.sBbbbbpps',
      '..Bbbbbb..',
      '..Bbbbbb..',
      '..bbbbbb..',
      '...bbbb...',
      '...bbbb...',
    ],
    officiantStand: [
      '...bbbb...',
      '..bbbbbb..',
      '..ssssss..',
      '..sSssSs..',
      '..ssssss..',
      '...SssS...',
      '..bbCCbb..',
      '.bbbbbbbb.',
      '.bBbbbbbb.',
      '.bBbbppyb.',
      '.sBbbppss.',
      '..Bbbbbb..',
      '..Bbbbbb..',
      '..bbbbbb..',
      '..bbbbbb..',
      '..bb..bb..',
    ],
    officiantTalk: [
      '...bbbb...',
      '..bbbbbb..',
      '..ssssss..',
      '..eseese..',
      '..ssssss..',
      '...seeS...',
      '..bbCCbb..',
      's.bbbbbb.s',
      'sbbbbbbbbs',
      '.bBbbbbbb.',
      '..Bbbbbb..',
      '..Bbbbbb..',
      '..Bbbbbb..',
      '..bbbbbb..',
      '..bbbbbb..',
      '..bb..bb..',
    ],
    coffinBody: [
      'WwwwwwwwwwwwwwwW',
      'WwwwwwwcwwwwwwwW',
      'WwwwwwcccwwwwwwW',
      'WwwwwwwcwwwwwwwW',
      '.WWWWWWWWWWWWWW.',
    ],
    coffinLid: ['.WWWWWWWWWWWWWW.', 'WwwwwwwwwwwwwwwW'],
    riser: ['z.z.z', 'zzzzz', '.zzz.', '.zZz.', '.zZz.'],
    bell: ['...Y...', '..yyy..', '.yyyyy.', '.yyyyy.', '.yyyyy.', 'yyyyyyy', '...D...'],
    bellSwing: ['....Y..', '...yyy.', '..yyyyy', '..yyyyy', '.yyyyy.', 'yyyyyy.', '..D....'],
    tombstone: [
      '..rrrr..',
      '.rrrrrr.',
      'rrrRRrrR',
      'rrRRRRrR',
      'rrrRRrrR',
      'rrrRRrrR',
      'rrrrrrrR',
      'rrrrrrrR',
      'RRRRRRRR',
    ],
    moon: ['.mmm.', 'mmmmn', 'mmmnn', 'mmmmn', '.mmm.'],
  },
  captions: {
    funeralTitle: 'RIP',
    resurrectionLine: 'Oh shit, it’s alive.',
    bellCaption: '[ bell tolls ]',
    popCaption: '[ coffin lid pops ]',
    fictionalLastWords: [
      'works on my machine',
      'it was just a semicolon',
      'tell CI I loved it',
      'just one more dependency',
      'I was this close to green',
    ],
  },
};

/** Built-in themes plus any official packs loaded at startup. */
const registry = new Map<string, Theme>([[priestTheme.id, priestTheme]]);

export function registerTheme(theme: Theme): void {
  registry.set(theme.id, theme);
}

export function listThemes(): Theme[] {
  return [...registry.values()];
}

export function getTheme(id: string | undefined): Theme {
  return (id && registry.get(id)) || priestTheme;
}
