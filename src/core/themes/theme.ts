/**
 * A theme is pure data: palette, sprites, captions. The choreography in
 * scene.ts places these sprites, so a new theme (grim reaper, wizard, cat…)
 * only needs to redraw the same named sprites at roughly the same sizes.
 *
 * Sprites are rows of palette keys; '.' is transparent.
 */
export type Sprite = readonly string[];

export interface ThemeSprites {
  /** Officiant, ~10x16. Two walk frames, standing, and talking. */
  officiantWalkA: Sprite;
  officiantWalkB: Sprite;
  officiantStand: Sprite;
  officiantTalk: Sprite;
  /** Coffin body ~16x4 and lid ~16x2, side view. */
  coffinBody: Sprite;
  coffinLid: Sprite;
  /** Whatever pops out of the coffin. */
  riser: Sprite;
  bell: Sprite;
  bellSwing: Sprite;
  tombstone: Sprite;
  moon: Sprite;
}

export interface ThemeCaptions {
  funeralTitle: string; // "RIP"
  resurrectionLine: string; // "Oh shit, it’s alive."
  bellCaption: string; // shown when the bell tolls, for muted/no-audio viewers
  popCaption: string;
  fictionalLastWords: readonly string[];
}

export interface Theme {
  id: string;
  name: string;
  free: boolean;
  palette: Readonly<Record<string, string>>;
  /** Sky bands top to bottom, night and after the lights come back. */
  skyNight: readonly string[];
  skyDawn: readonly string[];
  sprites: ThemeSprites;
  captions: ThemeCaptions;
}
