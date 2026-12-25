import type { Trade } from '../world/harvest.ts';
import { Tool } from './tools.ts';
import { type Bone, Matrix4, Quaternion, type SkinnedMesh, Vector3 } from 'three';
import { angleDelta, clamp, damp, lerp, smoothstep } from '../core/math.ts';
import { Cape } from './cape.ts';
import { CharacterModel } from './character-model.ts';
import { LEGS } from './figure.ts';
import type { Triple } from './geometry.ts';
import { capeOf, tailor, type Wardrobe } from './lucius-body.ts';
import { type Guise, GUISES } from './unbound.ts';
import { type CharacterPose, type CharacterRig, HitFlash, plantFeet, reach } from './rig.ts';
import { SADDLE } from './stag.ts';
import { bladeAt, grasp, handAt, strokeOf, turnTo } from './swing.ts';

const SCALE = 1.12;
/** Quanto cresce de mão dada. */
const TALLER = 1.1;
const BLINK_EVERY = 3.7;
/** Do assento ao osso da anca. */
const SEATED = 0.13;

/** Peso de cada arma: as leves passam mais depressa e largam o corpo mais cedo. */
const HEFT: Record<string, number> = { hand: 1, hands: 0.72, pendulum: 1.7, astrolabe: 1.05 };
/** Depois deste tempo sem bater, o golpe seguinte volta a sair do ombro. */
const COMBO = 0.85;
/** Para onde aponta cada arma a passear e a correr, vista da mão direita. */
const CARRY: Record<string, { calm: Triple; run: Triple; edge: Triple }> = {
  hand: { calm: [-0.42, 0.62, -0.72], run: [-0.4, -0.36, -0.86], edge: [0.2, 0.8, 0.6] },
  hands: { calm: [-0.3, -0.52, 0.8], run: [-0.4, -0.16, -0.92], edge: [0, 0.8, 0.5] },
  pendulum: { calm: [-0.46, 0.55, -0.75], run: [-0.5, 0.42, -0.78], edge: [0.6, 0.6, 0.2] },
  astrolabe: { calm: [-0.42, -0.72, -0.5], run: [-0.5, -0.42, -0.76], edge: [0.1, -0.5, 0.85] },
};
/** O braço que leva a arma, a correr: vai atrás e quase não mexe, porque ela pesa. */
const HAUL: Record<string, [Triple, number]> = {
  hand: [[0.6, 0, -0.38], -0.3],
  hands: [[0.72, 0, -0.42], -0.32],
  pendulum: [[-0.42, 0.25, -0.36], -2.0],
  astrolabe: [[0.5, 0, -0.44], -0.4],
};
/** Cotovelos para fora e para baixo. */
/**
 * Um golpe de cada ofício: armado (`wound`) e a acertar (`hit`). A mão mede-se do peito, no espaço do corpo; `body`
 * é quanto o tronco dobra e quanto roda. `second`: onde a esquerda agarra o cabo; 0, não agarra.
 */
interface Stroke { hand: Triple; tip: Triple; edge: Triple; body: readonly [number, number] }
const WORK: Record<Trade, { wound: Stroke; hit: Stroke; second: number; kneel?: boolean }> = {
  mine: { wound: { hand: [-0.12, 0.3, 0.12], tip: [-0.1, 0.75, -0.6], edge: [0, 0.6, 0.8], body: [-0.12, 0.1] }, hit: { hand: [-0.04, -0.2, 0.42], tip: [0.02, 0.05, 1], edge: [0, -1, 0.05], body: [0.62, 0] }, second: -0.33 },
  chop: { wound: { hand: [-0.34, 0.06, 0.1], tip: [-0.75, 0.6, -0.25], edge: [0.35, 0, 0.9], body: [0.02, -0.75] }, hit: { hand: [0.02, -0.14, 0.42], tip: [0.12, -0.06, 1], edge: [1, -0.1, -0.1], body: [0.24, 0.42] }, second: -0.34 },
  reap: { wound: { hand: [-0.36, -0.3, 0.24], tip: [-0.85, 0.05, 0.5], edge: [0.5, 0, 0.85], body: [0.62, -0.4] }, hit: { hand: [0.08, -0.36, 0.42], tip: [0.55, -0.1, 0.8], edge: [0.8, 0, -0.55], body: [0.78, 0.3] }, second: 0 },
  shear: { wound: { hand: [-0.14, -0.3, 0.36], tip: [0.05, 0, 1], edge: [0.8, 0.6, 0], body: [0.3, -0.12] }, hit: { hand: [-0.02, -0.34, 0.5], tip: [0.2, -0.12, 1], edge: [0.8, -0.6, 0], body: [0.36, 0.08] }, second: 0, kneel: true },
};
/** 1 armado, 0 no instante em que acerta: sobe com calma e desce depressa. */
const woundUp = (progress: number): number => (progress < 0.58 ? smoothstep(progress / 0.58) : 1 - ((progress - 0.58) / 0.42) ** 2.6);
const ELBOW: Triple = [0.62, -0.75, -0.3];
const [TIP, EDGE, FLAT] = [new Vector3(), new Vector3(), new Vector3()];
const [HAND, AXLE] = [new Vector3(), new Vector3()];
const [WANTED, HELD, BODY, BASIS] = [new Quaternion(), new Quaternion(), new Quaternion(), new Matrix4()];

export class LuciusRig implements CharacterRig {
  readonly root;
  readonly body: SkinnedMesh;
  protected readonly model: CharacterModel;
  readonly #flash: HitFlash;
  readonly #cape: Cape;
  readonly #b: Record<string, Bone>;
  /** Que arma traz na mão. */
  readonly #form: string | null;
  #stride = 0;

  /** 0 = passeio, 1 = corrida. */
  #run = 0;
  #lastSpeed = 0;
  #lastYaw = 0;
  /** Quanto está a travar (positivo) ou a arrancar (negativo), e quanto está a virar. */
  #brake = 0;
  #bank = 0;
  #time = 0;
  /** Segundos desde que o golpe começou; infinito se não há nenhum. */
  #swing = Infinity;
  #windup = 0.09;
  /** 1: da direita para a esquerda; -1: de volta. */
  #swingSide: 1 | -1 = -1;
  #castLeft = 0;
  #castArm: 'L' | 'R' = 'R';
  #castBoth = false;
  #dialSpin = 0;
  /** Para onde aponta cada arma, nos eixos do corpo: o braço mexe e ela não abana com ele. */
  readonly #aim = { weapon: new Quaternion(), offhand: new Quaternion() };
  /** Quanto a mão esquerda já agarrou o punho. */
  #grip = 0;
  #mood = 0;
  /** Só existe depois de ele trabalhar uma vez. */
  #tool: Tool | null = null;

  /** De mão dada, é outro corpo com os mesmos gestos. */
  readonly #guise: Guise | undefined;

  constructor(worn: Wardrobe = {}, guise?: Guise) {
    const blueprint = tailor(worn, guise);
    this.#guise = guise;
    this.model = new CharacterModel(blueprint, { outline: 0.0062, silhouette: 0x8fb8ff, ...(guise ? { line: GUISES[guise].line } : {}) });
    this.#flash = new HitFlash(this.model.material);
    this.#form = worn.weapon?.kind ?? null;
    this.root = this.model.root;
    this.body = this.model.mesh;
    this.root.scale.setScalar(SCALE * (guise ? TALLER : 1));
    this.#b = Object.fromEntries(blueprint.boneNames.map((n) => [n, this.model.bone(n)]));
    this.#cape = new Cape({
      anchor: this.#b.chest!,
      offset: new Vector3(0, 0.2, -0.015),
      radius: { x: 0.235, z: 0.158 },
      arc: 3.9,
      length: guise ? 1.3 : 1.16,
      flare: guise ? 1.35 : 1.05,
      colors: capeOf(worn, guise),
      torn: guise === 'cold',
    });
  }

  get loose(): Cape['root'] {
    return this.#cape.root;
  }

  strike(windup: number): 1 | -1 {
    this.#castLeft = 0;
    this.#swingSide = this.#swingSide === 1 && this.#swing < COMBO ? -1 : 1;
    this.#swing = 0;
    this.#windup = Math.max(0.03, windup);
    this.#dialSpin += 3;
    return this.#swingSide;
  }

  /** `both`: magia maior, com os dois braços e mais demorada. */
  cast(both = false): void {
    this.#castLeft = both ? 1.7 : 1;
    this.#castBoth = both;
    this.#castArm = this.#castArm === 'L' ? 'R' : 'L';
    this.#dialSpin += 7;
  }

  flash(color: number): void {
    this.#flash.start(color);
  }

  tint(color: string): void {
    this.model.material.color.set(color);
    this.#cape.tint(color);
  }

  /** Desfaz-se dos pés à cabeça: 0 inteiro, 1 já cá não está. */
  protected fade(gone: number): void {
    this.model.dissolve(Math.max(0.001, gone));
    this.#cape.dissolve(gone);
  }

  dispose(): void {
    this.model.dispose();
    this.#cape.dispose();
    this.#tool?.dispose();
  }

  update(pose: CharacterPose, dt: number): void {
    this.#time += dt;
    this.#swing += dt;
    this.#flash.update(dt);
    this.#castLeft = Math.max(0, this.#castLeft - dt * 3.2);
    this.#dialSpin *= 1 - damp(3, dt);
    const { hips, spine, chest, head, dial, skirt } = this.#b as Record<'hips' | 'spine' | 'chest' | 'head' | 'dial' | 'skirt', Bone>;
    dial.rotation.z += (0.22 + this.#dialSpin) * dt;
    // Com o poder solto, o mostrador das costas abre-se e corre.
    const power = pose.action === 'raise' ? 1 : pose.action === 'brace' ? 0.6 : 0;
    this.#dialSpin += power * dt * 9;
    dial.scale.setScalar(dial.scale.x + (1 + 0.85 * power - dial.scale.x) * damp(2.6, dt));
    dial.position.y = 0.42 + Math.sin(this.#time * 1.3) * 0.018;

    if (pose.action === 'dead') this.#animateDeath(dt);
    else if (pose.action === 'dodge') this.#animateDodge(dt);
    else if (pose.action === 'raise') this.#animateRaise(dt);
    else if (pose.action === 'brace') this.#animateBrace(dt);
    else if (pose.action === 'land') this.#animateLanding(dt);
    else if (pose.action === 'kneel') this.#animateKneel(dt);
    else if (pose.action === 'offer') this.#animateOffer(dt);
    else if (pose.action === 'reach') this.#animateReach(dt);
    else if (pose.action === 'ride') this.#animateRide(pose, dt);
    else if (pose.action === 'work') this.#animateWork(pose, dt);
    else this.#animateMove(pose, dt);
    const moving = pose.action === 'move' ? pose.speed : 0;
    const planted = plantFeet((name) => this.#b[name]!, LEGS, 1 - 0.45 * this.#run) + this.#float(moving);
    const height = pose.action === 'ride' && pose.seat ? pose.seat.height / this.root.scale.x + SEATED : planted;
    hips.position.y += (height - hips.position.y) * damp(pose.action === 'dead' ? 9 : pose.action === 'ride' ? 60 : 34, dt);

    const breathe = Math.sin(this.#time * 1.9);
    if (pose.action === 'move') {
      const lash = this.#striking * strokeOf(this.#form).body;
      reach(spine, lash * lerp(-0.12, 0.2, (this.#sweep + 1) / 2) + 0.02 * breathe + 0.06 * this.#run - 0.05 * (1 - this.#run) + (this.#guise === 'cold' ? 0.2 : 0), 0, -hips.rotation.z * 0.9, this.#striking > 0.02 ? 34 : 14, dt);
      // Queixo erguido: a câmara vê-o de cima e a cara tem de aparecer. A cabeça não acompanha a ginga.
      const lean = hips.rotation.x + spine.rotation.x + chest.rotation.x;
      head.rotation.x = 0.03 * breathe - 0.18 - 0.75 * Math.max(0, lean);
      head.rotation.y = -(chest.rotation.y + hips.rotation.y) * 0.8 + Math.sin(this.#time * 0.6) * 0.08 * (1 - pose.speed);
      head.rotation.z = -(hips.rotation.z + spine.rotation.z + chest.rotation.z) * 0.7;
    }
    this.#wield(pose, dt);
    this.#express(pose.mood ?? 0, dt);
    skirt.rotation.x = 0.06 + (0.12 + 0.24 * this.#run) * pose.speed * pose.forward + 0.05 * Math.sin(this.#stride * 2) * pose.speed;
    // A aba da frente vai com a coxa que sobe, e ondula um nada.
    const { apron, legL, legR } = this.#b as Record<'apron' | 'legL' | 'legR', Bone>;
    reach(apron, Math.min(0.02, 0.88 * Math.min(legL.rotation.x, legR.rotation.x)) + 0.02 * Math.sin(this.#time * 2.3), 0, 0, 26, dt);
    hips.updateMatrixWorld();
    this.#cape.astride = pose.action === 'ride' && pose.seat ? pose.seat.height - SADDLE : null;
    this.#cape.update(dt, this.root.scale.x);
    const { emissive, emissiveIntensity } = this.model.material;
    this.#cape.flash(emissive, emissiveIntensity);
  }

  /** Quanto do golpe já passou, de -1 (armado atrás) a 1 (todo do outro lado). */
  get #sweep(): number {
    const { [this.#form ?? '']: weight = 1 } = HEFT;
    // Passa pela frente no instante em que acerta, e a ponta ainda desliza até parar.
    const t = clamp((this.#swing - this.#windup * 0.5) / (this.#windup * 0.6 + 0.17 * weight), 0, 1);
    return -1 + 2 * (1 - (1 - t) ** 3.4);
  }

  /** Quanto o corpo ainda está entregue ao golpe, de 1 a 0. */
  get #striking(): number {
    const { [this.#form ?? '']: weight = 1 } = HEFT;
    return this.#swing === Infinity ? 0 : 1 - smoothstep((this.#swing - this.#windup - 0.16 * weight) / (0.16 * weight));
  }

  /**
   * Para onde aponta a arma. Diz-se em relação ao corpo e não ao braço: assim a lâmina faz sempre o
   * arco que se vê, por muito que o resto se mexa.
   */
  #hold(pose: CharacterPose, dt: number): void {
    if (!this.#form) return;
    this.#b.hips!.updateMatrixWorld();
    this.root.getWorldQuaternion(BODY);
    const twin = this.#form === 'hands';
    const striking = pose.action === 'move' && this.#striking > 0.02;
    const stroke = strokeOf(this.#form);
    for (const side of twin ? ([-1, 1] as const) : ([-1] as const)) {
      const bone = side < 0 ? 'weapon' : 'offhand';
      if (striking) {
        const at = this.#sweep * this.#swingSide;
        bladeAt(stroke, at, this.#swingSide, TIP, EDGE);
        // A esquerda faz o mesmo ao espelho, como uma tesoura, um palmo mais abaixo.
        if (side > 0) { TIP.x *= -1; TIP.y -= 0.16; EDGE.x *= -1; }
        this.#reachOut(side < 0 ? 'R' : 'L', at, damp(58, dt));
        this.#point(bone, 58, dt);
        continue;
      }
      const { tip, edge, rate } = this.#carry(pose);
      const sway = 0.05 * this.#run * Math.sin(this.#stride * 2 + 0.6);
      TIP.set(tip[0] * -side, tip[1] + sway, tip[2]);
      EDGE.set(edge[0] * -side, edge[1], edge[2]);
      this.#point(bone, rate, dt);
    }
    // A mão esquerda só larga o punho quando o golpe acaba.
    this.#grip += ((striking && stroke.second && !this.#guise ? this.#striking : 0) - this.#grip) * damp(striking ? 40 : 22, dt);
    if (this.#grip < 0.03 || !stroke.second) return;
    const hand = this.#b.weapon!;
    hand.updateWorldMatrix(true, false);
    HAND.set(0, -stroke.second, 0).applyMatrix4(hand.matrixWorld);
    grasp(this.#b.armL!, this.#b.foreL!, HAND, ELBOW, this.#grip);
    this.#b.armL!.updateMatrixWorld();
  }

  /** A trabalhar, a arma dá lugar à ferramenta. */
  #wield(pose: CharacterPose, dt: number): void {
    const trade = pose.action === 'work' ? (pose.attackId as Trade) : null;
    if (trade && !this.#tool) (this.#tool = new Tool()).root.position.copy(this.#b.weapon!.position);
    const tool = this.#tool;
    const out = tool?.hold(trade, dt) ?? 0;
    for (const bone of ['weapon', 'offhand'] as const) this.#b[bone]?.scale.setScalar(Math.max(0.001, 1 - out * 1.05));
    if (!tool || !trade) return this.#hold(pose, dt);
    if (!tool.root.parent) this.#b.foreR!.add(tool.root);
    const { wound, hit, second } = WORK[trade];
    const back = woundUp(pose.progress);
    const mix = (a: Triple, b: Triple, into: Vector3): Vector3 => into.set(lerp(b[0], a[0], back), lerp(b[1], a[1], back), lerp(b[2], a[2], back));
    this.#b.hips!.updateMatrixWorld();
    this.root.getWorldQuaternion(BODY);
    const [armL, foreL, armR, foreR, chest] = ['armL', 'foreL', 'armR', 'foreR', 'chest'].map((name) => this.#b[name]!) as [Bone, Bone, Bone, Bone, Bone];
    mix(wound.hand, hit.hand, HAND).multiplyScalar(this.root.scale.x).applyQuaternion(BODY).add(AXLE.setFromMatrixPosition(chest.matrixWorld));
    grasp(armR, foreR, HAND, [-ELBOW[0], ELBOW[1], ELBOW[2]], damp(40, dt));
    armR.updateMatrixWorld();
    mix(wound.tip, hit.tip, TIP);
    mix(wound.edge, hit.edge, EDGE);
    this.#point('weapon', 40, dt);
    tool.root.quaternion.copy(this.#b.weapon!.quaternion);
    // A esquerda ajuda no cabo; com a foice e a tesoura segura o que se corta.
    if (second < 0) {
      tool.root.updateWorldMatrix(true, false);
      HAND.set(0, second, 0).applyMatrix4(tool.root.matrixWorld);
    } else HAND.set(0.16, -0.42, 0.5).multiplyScalar(this.root.scale.x).applyQuaternion(BODY).add(AXLE.setFromMatrixPosition(chest.matrixWorld));
    grasp(armL, foreL, HAND, ELBOW, damp(40, dt));
    armL.updateMatrixWorld();
  }

  /** Leva uma mão ao sítio dela no golpe. */
  #reachOut(side: 'L' | 'R', at: number, share: number): void {
    const { chest } = this.#b;
    handAt(strokeOf(this.#form), at, HAND);
    if (side === 'L') { HAND.x *= -1; HAND.y -= 0.07; }
    HAND.multiplyScalar(this.root.scale.x).applyQuaternion(BODY).add(AXLE.setFromMatrixPosition(chest!.matrixWorld));
    const [arm, fore] = [this.#b[`arm${side}`]!, this.#b[`fore${side}`]!];
    grasp(arm, fore, HAND, side === 'L' ? ELBOW : [-ELBOW[0], ELBOW[1], ELBOW[2]], share);
    arm.updateMatrixWorld();
  }

  /** Como a traz quando não está a bater com ela. */
  #carry({ action }: CharacterPose): { tip: Triple; edge: Triple; rate: number } {
    const resting = CARRY[this.#form!] ?? CARRY.hand!;
    if (action === 'raise') return { tip: [0.05, 1, 0.1], edge: [1, 0, 0], rate: 9 };
    if (action === 'brace') return { tip: [0.45, 0.85, 0.35], edge: [0.8, -0.5, 0.2], rate: 9 };
    if (action === 'land') return { tip: [-0.85, 0.22, -0.5], edge: [0, 1, 0.3], rate: 26 };
    if (action === 'dodge') return { tip: [-0.34, 0.1, -1], edge: [0, 1, 0], rate: 40 };
    if (action === 'dead') return { tip: [-0.9, -0.12, 0.4], edge: [0, 0, 1], rate: 5 };
    if (action === 'ride') return { tip: [-0.42, -0.3, -0.86], edge: [0, 1, -0.2], rate: 16 };
    if (this.#castBoth && this.#castLeft > 0.05) return { tip: [-0.25, 0.5, 0.85], edge: [1, 0, 0], rate: 26 };
    const run = this.#run;
    const mix = (a: Triple, b: Triple): Triple => [lerp(a[0], b[0], run), lerp(a[1], b[1], run), lerp(a[2], b[2], run)];
    return { tip: mix(resting.calm, resting.run), edge: mix(resting.edge, [0, 1, -0.2]), rate: 13 };
  }

  /** Vira o osso para que a lâmina aponte para `TIP`, com o gume para `EDGE`, no espaço do corpo. */
  #point(bone: 'weapon' | 'offhand', rate: number, dt: number): void {
    TIP.normalize();
    FLAT.crossVectors(EDGE, TIP).normalize();
    EDGE.crossVectors(TIP, FLAT);
    WANTED.setFromRotationMatrix(BASIS.makeBasis(EDGE, TIP, FLAT));
    const aim = this.#aim[bone].slerp(WANTED, damp(rate, dt));
    const held = this.#b[bone]!;
    held.quaternion.copy(held.parent!.getWorldQuaternion(HELD).invert().multiply(BODY).multiply(aim));
    held.updateMatrixWorld();
  }

  /** Pestaneja, e o rosto fecha-se quando a cena é grave. */
  #express(mood: number, dt: number): void {
    const { browL, browR, lids, smile, grave } = this.#b as Record<'browL' | 'browR' | 'lids' | 'smile' | 'grave', Bone>;
    this.#mood += (mood - this.#mood) * damp(7, dt);
    const sinceBlink = this.#time % BLINK_EVERY;
    const shut = Math.max(0, 1 - Math.abs(sinceBlink - 0.09) / 0.09);
    lids.scale.y = Math.max(0.001, shut);
    for (const [brow, side] of [[browL, 1], [browR, -1]] as const) {
      brow.rotation.z = 0.3 * side * this.#mood;
    }
    smile.scale.setScalar(this.#mood < 0.5 ? 1 : 0.001);
    grave.scale.setScalar(this.#mood < 0.5 ? 0.001 : 1);
  }

  /** Um braço a `null` fica como está: quem trata dele é o golpe. */
  #limbs(rate: number, dt: number, arm: ([Triple, number] | null)[], leg: [Triple, number][], step = rate): void {
    (['L', 'R'] as const).forEach((side, i) => {
      const bent = arm[i];
      if (bent) {
        turnTo(this.#b[`arm${side}`]!, ...bent[0], damp(rate, dt));
        turnTo(this.#b[`fore${side}`]!, bent[1], 0, 0, damp(rate, dt));
      }
      reach(this.#b[`leg${side}`]!, ...leg[i]![0], step, dt);
      reach(this.#b[`shin${side}`]!, leg[i]![1], 0, 0, step, dt);
    });
  }

  /** A corrida tem um instante no ar a cada passada; o passeio quase não sobe. */
  #float(speed: number): number {
    const air = Math.abs(Math.cos(this.#stride + 0.35)) ** 1.4;
    return (air * (0.03 + 0.1 * this.#run) - 0.012) * speed;
  }

  /**
   * Dois andares próprios. A passear vai direito e sereno, com uma mão atrás das costas. A correr
   * solta-se: tronco para a frente, ombros a gingar e braços baixos, a ficarem para trás.
   */
  #animateMove({ speed, forward, hand = 0, haste = 0 }: CharacterPose, dt: number): void {
    const { hips, chest } = this.#b as Record<'hips' | 'chest', Bone>;
    this.#feelMotion(speed, dt);
    const run = this.#run;
    // O passo avança como um ponteiro: demora-se no ar e assenta de repente.
    const tick = 1 + 0.32 * run * Math.sin(this.#stride * 2 + 0.6);
    this.#stride += dt * (11.6 + 1.9 * haste) * speed ** 0.6 * tick * (forward < -0.2 ? -1 : 1);
    const breathe = Math.sin(this.#time * 1.9);
    const idle = Math.max(0, 1 - speed * 4);
    const walk = 1 - run;
    // A passear, a passada é larga mesmo devagar: abranda-se a cadência, não o gesto.
    const pace = lerp(Math.min(1, speed * 2.5), speed, run);
    const wave = [Math.sin(this.#stride), Math.sin(this.#stride + Math.PI)] as const;
    const lift = [Math.cos(this.#stride), Math.cos(this.#stride + Math.PI)] as const;
    /** Os ombros chegam um pouco depois das ancas: é isso que dá a ginga. */
    const late = Math.sin(this.#stride - 0.55);

    const striking = this.#striking;
    const stroke = strokeOf(this.#form);
    /** O golpe leva o corpo todo atrás: a anca abre, a lâmina passa e o peso cai no pé da frente. */
    const lash = striking > 0.02 ? striking * stroke.body : 0;
    const across = this.#sweep * this.#swingSide;
    const drive = (this.#sweep + 1) / 2;
    const planted = lash * Math.max(0, 1 - speed * 2.4);
    reach(
      hips,
      (0.3 * run * speed + 0.1 * haste - 0.03 * walk) * forward - 0.42 * this.#brake + lash * lerp(-0.05, 0.12, drive),
      wave[0] * (0.1 + 0.12 * run) * speed * (1 - lash * 0.6) + lash * across * (planted > 0 ? 0.36 : 0.2),
      (0.035 * walk + 0.085 * run) * lift[0] * speed + 0.03 * idle - this.#bank,
      lash > 0 ? 36 : 18, dt,
    );
    hips.position.z += (planted * lerp(-0.05, 0.13, drive) - hips.position.z) * damp(24, dt);

    const cast = this.#castLeft ** 1.4;
    const twin = this.#form === 'hands';
    const shouldered = this.#form === 'hand' || this.#form === 'pendulum';
    const casting = this.#castArm === 'L' ? 0 : 1;
    const arm = ([0, 1] as const).map((i): [Triple, number] | null => {
      const side = i === 0 ? 1 : -1;
      if (this.#castLeft > 0.05 && this.#castBoth) return [[-1.75 * Math.min(1, cast * 2.2), side * -0.12, side * 0.42], -0.12];
      if (this.#castLeft > 0.05 && i === casting) return [[-1.62 * Math.min(1, cast * 2.2), 0, side * 0.06], -0.06];
      if (this.#castLeft > 0.05) return [[0.5 * cast - 0.1, 0, side * 0.35], -0.9 * cast - 0.2];
      if (striking > 0.02) {
        // A mão da arma segue o golpe; a outra agarra o punho com ela, ou abre-se para o lado contrário.
        if (this.#form && (i === 1 || twin || (stroke.second && !this.#guise))) return null;
        if (!this.#form && i === 1) return [[-1.38, 0, across * 1.1 - 0.3], -0.5];
        return [[0.35 + 0.3 * drive, 0, 0.75], -0.75];
      }
      const swing = Math.sin(this.#stride + (i ? 0 : Math.PI) - 0.45) * pace;
      // De mão dada, o braço esquerdo só acompanha.
      if (i === 0 && hand > 0) return [[swing * 0.12 - 0.12, 0, 0.3], -0.08];
      const sway = 0.015 * breathe;
      // A mão esquerda descansa atrás das costas; a direita acompanha o passo sem pressa.
      // Com a lâmina ao ombro, é o antebraço que a segura; com duas, os braços vão soltos.
      const calm: [Triple, number] = shouldered && i === 1
        ? [[-0.5 + swing * 0.12, 0.25, -0.34 - sway], -2.05 - swing * 0.05]
        : i === 0 && this.#guise
          // A garra pesa: vai aberta, à frente do corpo, sempre a caminho de agarrar.
          ? [[-0.34 + swing * 0.16 + 0.05 * breathe, 0, 0.42 + sway], -0.5 - 0.06 * breathe]
        : i === 0 && !twin
          ? [[0.62, -0.5, 0.2 + sway], -1.15]
          : [[swing * 0.42 - 0.03, 0, side * (0.13 + sway + (this.#form ? 0.12 : 0))], -0.24 - 0.12 * Math.abs(swing)];
      const haul = HAUL[this.#form ?? ''];
      // A mão vazia bombeia com o cotovelo dobrado; a que leva a arma vai firme.
      const loose: [Triple, number] = haul && (i === 1 || twin)
        ? [[haul[0][0] + swing * 0.1, side * -haul[0][1], side * -haul[0][2]], haul[1] - 0.05 * swing]
        : [[0.12 + swing * 0.78, 0, side * (0.24 + 0.05 * wave[i])], -1.0 - 0.35 * Math.max(0, -swing)];
      return [
        [lerp(calm[0][0], loose[0][0], run), lerp(calm[0][1], loose[0][1], run), lerp(calm[0][2], loose[0][2], run)],
        lerp(calm[1], loose[1], run),
      ];
    });
    const leg = ([0, 1] as const).map((i): [Triple, number] => {
      const side = i === 0 ? 1 : -1;
      const reachOut = 0.52 * walk + 0.98 * run;
      const kick = Math.max(0, lift[i]);
      // Parado, o golpe dá um passo: a perna do lado da lâmina vai à frente e a outra empurra.
      const lead = (this.#swingSide === 1) === (i === 1);
      const [thigh, bent] = lead ? [lerp(-0.25, -0.86, drive), lerp(0.4, 0.9, drive)] : [lerp(0.2, 0.58, drive), lerp(0.35, 0.12, drive)];
      const still = 1 - Math.min(1, planted);
      return [
        [
          planted * thigh + still * (-wave[i] * reachOut * pace - 0.2 * run * speed * forward + (i ? 0.05 : -0.1) * idle - 0.5 * Math.max(0, this.#brake) * (i ? 0.3 : 1)),
          side * 0.16 * idle,
          side * 0.05 + 0.6 * this.#bank,
        ],
        planted * bent + still * ((0.1 + 0.12 * run + kick * (0.62 * walk + 1.6 * run)) * pace + (i ? 0.05 : 0.14) * idle + 0.4 * Math.max(0, this.#brake)),
      ];
    });
    this.#limbs(this.#castLeft > 0.05 ? 42 : 24, dt, arm, leg, 30);
    reach(
      chest,
      -0.05 * walk,
      (this.#castBoth ? 0 : casting ? 0.5 : -0.5) * cast + 0.72 * lash * across - late * (0.13 + (this.#form ? 0.15 : 0.25) * run) * speed * (1 - lash) + 0.12 * idle,
      -late * 0.1 * run * speed - 0.14 * lash * across,
      lash > 0 ? 44 : 30, dt,
    );
  }

  /** O corpo sente o que faz: inclina-se nas curvas, atira-se ao arrancar e trava com os calcanhares. */
  #feelMotion(speed: number, dt: number): void {
    const yaw = this.root.rotation.y;
    const turning = angleDelta(this.#lastYaw, yaw) / Math.max(dt, 1e-3);
    const rushing = (speed - this.#lastSpeed) / Math.max(dt, 1e-3);
    this.#lastYaw = yaw;
    this.#lastSpeed = speed;
    this.#run += (smoothstep((speed - 0.42) / 0.36) - this.#run) * damp(9, dt);
    this.#brake += (clamp(-rushing * 0.11, -0.45, 0.6) - this.#brake) * damp(11, dt);
    this.#bank += (clamp(turning * 0.045, -0.24, 0.24) * speed - this.#bank) * damp(9, dt);
  }

  /** Montado: joelhos agarrados à sela, a esquerda nas rédeas e a arma para trás. A galope levanta-se do assento. */
  #animateRide({ speed, seat }: CharacterPose, dt: number): void {
    const { hips, chest, spine, head } = this.#b as Record<'hips' | 'chest' | 'spine' | 'head', Bone>;
    const gallop = clamp((speed - 0.5) / 0.5, 0, 1);
    const pitch = seat?.pitch ?? 0;
    const breathe = Math.sin(this.#time * 1.9);
    reach(hips, 0.06 + 0.34 * gallop + pitch * 0.55, 0, 0, 24, dt);
    reach(spine, 0.05 + 0.1 * gallop - pitch * 0.5, 0, 0, 16, dt);
    reach(chest, 0.02 * breathe + 0.06 * gallop, 0, 0, 14, dt);
    head.rotation.set(-0.12 - 0.7 * (0.1 + 0.44 * gallop), 0.1 * Math.sin(this.#time * 0.5) * (1 - gallop), 0);
    const low = -1.02 - 0.12 * gallop - hips.rotation.x * 0.8;
    this.#limbs(18, dt, [
      [[-0.62 - 0.3 * gallop + pitch * 1.2, 0, 0.1], -0.92],
      [[0.42 + 0.12 * gallop, 0, -0.4], -0.42],
    ], [[[low, 0, 0.5], 1.2 + 0.18 * gallop], [[low, 0, -0.5], 1.2 + 0.18 * gallop]]);
  }

  /** De pés afastados, a dar com o corpo todo. Os braços ficam por conta da ferramenta. */
  #animateWork({ attackId, progress }: CharacterPose, dt: number): void {
    const { hips, chest, spine, head } = this.#b as Record<'hips' | 'chest' | 'spine' | 'head', Bone>;
    const { wound, hit, kneel } = WORK[attackId as Trade];
    const back = woundUp(progress);
    const [bend, turn] = [lerp(hit.body[0], wound.body[0], back), lerp(hit.body[1], wound.body[1], back)];
    reach(hips, bend * 0.4, turn * 0.35, 0, 26, dt);
    reach(spine, bend * 0.6, turn * 0.25, 0, 26, dt);
    reach(chest, bend * 0.2, turn * 0.5, 0, 26, dt);
    reach(head, -bend * 0.5 + 0.12, -turn * 0.7, 0, 16, dt);
    const legs: [Triple, number][] = kneel
      ? [[[-1.5 - bend * 0.4, 0.08, 0.1], 1.52], [[-0.02 - bend * 0.4, 0, -0.08], 1.62]]
      : [[[-0.5 - bend * 0.4, 0.1, 0.16], 0.55], [[0.34 - bend * 0.4, -0.1, -0.16], 0.36]];
    this.#limbs(18, dt, [null, null], legs);
  }

  /** Um passo rasante, inclinado para a frente, com os braços para trás. */
  #animateDodge(dt: number): void {
    const { hips, chest, spine, head } = this.#b as Record<'hips' | 'chest' | 'spine' | 'head', Bone>;
    reach(hips, 0.62, 0, 0, 45, dt);
    reach(spine, 0.22, 0, 0, 45, dt);
    reach(chest, 0, 0.25, 0, 45, dt);
    reach(head, -0.55, 0, 0, 45, dt);
    this.#limbs(45, dt, [[[0.55, 0, 0.5], -0.35], [[0.75, 0, -0.45], -0.4]], [[[-1.25, 0, 0.05], 1.15], [[0.45, 0, -0.05], 0.55]]);
  }

  /** Peito aberto, um braço ao céu e o outro a segurar o chão: Lucius a pegar no tempo. */
  #animateRaise(dt: number): void {
    const { hips, chest, spine, head } = this.#b as Record<'hips' | 'chest' | 'spine' | 'head', Bone>;
    const strain = Math.sin(this.#time * 17) * 0.015;
    reach(hips, -0.05, 0, 0, 6, dt);
    reach(spine, -0.12, 0, 0, 6, dt);
    reach(chest, -0.1 + strain, 0.3, 0, 6, dt);
    reach(head, -0.34, -0.12, 0, 6, dt);
    this.#limbs(6, dt, [[[0.12, 0, 0.62], -0.35], [[-2.75 + strain, 0, -0.2], -0.12]], [[[-0.16, 0.2, 0.12], 0.12], [[0.24, -0.2, -0.12], 0.14]]);
  }

  /** Pés fincados e mãos à frente, contra uma força que o empurra. */
  #animateBrace(dt: number): void {
    const { hips, chest, spine, head } = this.#b as Record<'hips' | 'chest' | 'spine' | 'head', Bone>;
    const strain = Math.sin(this.#time * 19) * 0.02;
    reach(hips, 0.16, 0, 0, 7, dt);
    reach(spine, 0.14 + strain, 0, 0, 7, dt);
    reach(chest, 0.05, 0.22, 0, 7, dt);
    reach(head, 0.02, -0.16, 0, 7, dt);
    this.#limbs(7, dt, [[[-1.5 + strain, 0, 0.42], -0.28], [[-1.3 - strain, 0, -0.5], -0.5]], [[[-0.62, 0.1, 0.12], 0.62], [[0.5, -0.1, -0.12], 0.3]]);
  }

  /** Joelho e mão no chão, a travar a chegada. */
  #animateLanding(dt: number): void {
    const { hips, chest, spine, head } = this.#b as Record<'hips' | 'chest' | 'spine' | 'head', Bone>;
    reach(hips, 0.4, 0, 0, 22, dt);
    reach(spine, 0.42, 0, 0, 22, dt);
    reach(chest, 0.2, 0.3, 0, 22, dt);
    reach(head, -0.35, 0, 0, 12, dt);
    this.#limbs(22, dt, [[[0.75, 0, 0.75], -0.25], [[-1.05, 0, -0.12], -0.1]], [[[-1.75, 0.1, 0.12], 1.9], [[-0.35, 0, -0.1], 1.95]]);
  }

  /** Um joelho no chão e o tronco direito: à altura de uma criança. */
  #animateKneel(dt: number): void {
    const { hips, chest, spine, head } = this.#b as Record<'hips' | 'chest' | 'spine' | 'head', Bone>;
    const breathe = Math.sin(this.#time * 1.9) * 0.02;
    reach(hips, 0.06, 0, 0, 7, dt);
    reach(spine, 0.14 + breathe, 0, 0, 7, dt);
    reach(chest, 0.1, 0, 0, 7, dt);
    reach(head, 0.12, 0, 0, 7, dt);
    this.#limbs(7, dt, [[[-0.72, 0, 0.1], -0.75], [[-0.3, 0, -0.24], -0.5]], [[[-1.5, 0.08, 0.08], 1.52], [[-0.02, 0, -0.06], 1.62]]);
  }

  /** De pé, a olhar para o que tem na mão esquerda. */
  #animateOffer(dt: number): void {
    const { hips, chest, spine, head } = this.#b as Record<'hips' | 'chest' | 'spine' | 'head', Bone>;
    const breathe = Math.sin(this.#time * 1.9) * 0.02;
    reach(hips, 0, 0, 0, 7, dt);
    reach(spine, 0.05 + breathe, 0, 0, 7, dt);
    reach(chest, 0.02, -0.12, 0, 7, dt);
    reach(head, 0.24, 0.16, 0, 7, dt);
    this.#limbs(7, dt, [[[-0.72, -0.1, 0.02], -0.92], [[0.02, 0, -0.2], -0.25]], [[[-0.08, 0.14, 0.05], 0.1], [[0.04, -0.14, -0.05], 0.06]]);
  }

  /** A mão esquerda toda estendida para a frente, e o corpo a ir atrás dela. */
  #animateReach(dt: number): void {
    const { hips, chest, spine, head } = this.#b as Record<'hips' | 'chest' | 'spine' | 'head', Bone>;
    const strain = Math.sin(this.#time * 13) * 0.008;
    reach(hips, 0.08, 0, 0, 4, dt);
    reach(spine, 0.12, 0, 0, 4, dt);
    reach(chest, 0.04, -0.34, 0, 4, dt);
    reach(head, 0.02, 0.3, 0, 4, dt);
    this.#limbs(4, dt, [[[-1.42 + strain, 0, 0.12], -0.12], [[0.14, 0, -0.24], -0.3]], [[[-0.26, 0.12, 0.05], 0.22], [[0.24, -0.14, -0.05], 0.12]]);
  }

  #animateDeath(dt: number): void {
    const { hips, chest, spine, head } = this.#b as Record<'hips' | 'chest' | 'spine' | 'head', Bone>;
    reach(hips, 0.28, 0, 0.06, 5, dt);
    reach(spine, 0.4, 0, 0, 5, dt);
    reach(chest, 0.25, 0, 0, 5, dt);
    reach(head, 0.5, 0.15, 0, 5, dt);
    this.#limbs(5, dt, [[[-0.5, 0, 0.2], -0.35], [[-0.35, 0, -0.25], -0.5]], [[[-0.5, 0.1, 0.1], 1.75], [[-0.35, 0, -0.1], 1.8]]);
  }
}
