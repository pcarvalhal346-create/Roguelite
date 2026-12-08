import Phaser from 'phaser';

export interface SheetDef {
  file: string;
  fw: number;
  fh: number;
  frames: number;
  anims: Record<string, [number, number, number, number]>;
  index?: Record<string, number>;
}
export interface ManifestData {
  sheets: Record<string, SheetDef>;
  images: Record<string, string>;
  audio: Record<string, string[]>;
  fonts: Record<string, { png: string; xml: string }>;
}

let data: ManifestData | null = null;

export const Manifest = {
  set(d: ManifestData): void {
    data = d;
  },
  get(): ManifestData {
    if (!data) throw new Error('manifest não carregado');
    return data;
  },
  /** Enfileira todos os assets do manifesto no loader. */
  queue(load: Phaser.Loader.LoaderPlugin): void {
    const d = this.get();
    const tex = load.textureManager;
    for (const [k, s] of Object.entries(d.sheets)) if (!tex.exists(k)) load.spritesheet(k, s.file, { frameWidth: s.fw, frameHeight: s.fh });
    for (const [k, f] of Object.entries(d.images)) if (!tex.exists(k)) load.image(k, f);
    for (const [k, f] of Object.entries(d.fonts)) if (!load.cacheManager.bitmapFont.exists(k)) load.bitmapFont(k, f.png, f.xml);
    for (const [k, files] of Object.entries(d.audio)) load.audio(k, files);
  },
  /** Cria as animações nomeadas "<sheet>:<anim>". */
  createAnims(anims: Phaser.Animations.AnimationManager): void {
    const d = this.get();
    for (const [k, s] of Object.entries(d.sheets)) {
      for (const [name, [a, b, fps, rep]] of Object.entries(s.anims)) {
        const key = `${k}:${name}`;
        if (anims.exists(key)) continue;
        anims.create({ key, frames: anims.generateFrameNumbers(k, { start: a, end: b }), frameRate: fps, repeat: rep });
      }
    }
  },
  icon(key: string): number {
    const idx = this.get().sheets.icons.index ?? {};
    return idx[key] ?? 0;
  },
  hasAnim(sheet: string, anim: string): boolean {
    return !!this.get().sheets[sheet]?.anims[anim];
  },
};
