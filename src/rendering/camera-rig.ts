import { type Camera, MathUtils, OrthographicCamera, PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { BEHIND } from '../assets/materials.ts';
import { add, clamp, copy, damp, length, scale, smoothstep, sub, type Vec2, vec } from '../core/math.ts';
import view from '../data/view.json' with { type: 'json' };
import type { CameraView } from '../story/script.ts';

const CAMERA_DISTANCE = 60;
const UP = new Vector3(0, 1, 0);
/** Lente tão fechada que já não se distingue de uma vista isométrica. */
const FLAT = 1.5;
/** Largura mínima à vista numa cutscene, em relação à altura: num telemóvel em pé, a lente abre. */
const FILM_ASPECT = 0.95;

/** Onde Lucius deve aparecer num retrato: centro e tamanho, em píxeis. */
export interface Portrait {
  x: number;
  y: number;
  size: number;
}

/** Uma janela redonda para um palco fixo: onde fica no ecrã, em píxeis, e o que se vê por ela, em metros. */
export interface Booth extends Portrait {
  at: Vec2;
  metres: number;
}

/** Quantos metros à frente de Lucius se põe a câmara quando ele vai de passada larga. */
const AHEAD = 2.1;

/** Altura de Lucius no ecrã, em metros de câmara, e onde lhe fica o meio. */
const FIGURE = { tall: 2.35, middle: 0.98 };

/** Câmara ortográfica isométrica: segue Lucius, espreita na direção da mira e treme com os impactos. */
export class CameraRig {
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 1, 160);
  readonly #focus = new Vector3();
  readonly #offset: Vector3;
  readonly #right = new Vector3();
  readonly #up = new Vector3();
  readonly #raycaster = new Raycaster();
  readonly #plane = new Plane(UP.clone(), 0);
  #lookAhead = vec();
  readonly #last = vec();
  #shake = 0;
  /** Quanto se chegou agora, e em quanto tempo se afasta outra vez. */
  #close = { by: 0, left: 0, span: 1 };
  #posing = false;
  #portrait: Portrait | null = null;
  /** Filma sempre o mesmo sítio, por uma janela no ecrã, em vez de seguir Lucius. */
  booth: Booth | null = null;
  readonly #film = new PerspectiveCamera();
  #filming = false;
  /** Quanto treme, de 0 a 1: é uma escolha do jogador. */
  shakeScale = 1;
  #time = 0;
  #width = 1;
  #height = 1;

  constructor() {
    const { yaw, pitch } = view.camera;
    this.#offset = new Vector3().setFromSphericalCoords(
      CAMERA_DISTANCE,
      MathUtils.degToRad(90 - pitch),
      MathUtils.degToRad(yaw),
    );
    this.camera.layers.enable(BEHIND);
    this.camera.position.copy(this.#offset);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
    this.camera.matrixWorld.extractBasis(this.#right, this.#up, new Vector3());
  }

  /** A câmara com que se desenha este instante. */
  get active(): Camera {
    return this.#filming ? this.#film : this.camera;
  }

  /** Se se vê o horizonte. */
  get low(): boolean {
    return this.#filming || this.#posing;
  }

  /** Mostra Lucius de perto num sítio do ecrã, sem sair do jogo. `null` volta ao plano normal. */
  set portrait(portrait: Portrait | null) {
    this.#portrait = portrait;
    this.camera.zoom = portrait ? (portrait.size / FIGURE.tall) * ((this.camera.top * 2) / this.#height) : 1;
    this.camera.updateProjectionMatrix();
  }

  get portrait(): Portrait | null {
    return this.#portrait;
  }

  /** Onde a câmara do jogo está agora, para uma cutscene poder sair dela e voltar. */
  get gameView(): CameraView {
    const { yaw, pitch } = view.camera;
    return { x: this.#focus.x + this.#lookAhead.x, y: 0, z: this.#focus.z + this.#lookAhead.z, yaw, pitch, size: this.camera.top, lens: FLAT, spread: 1 };
  }

  get filmSpread(): number {
    return Math.max(1, FILM_ASPECT / (this.#width / this.#height));
  }

  /** Filma de outro sítio; `null` devolve a câmara ao jogo. */
  shoot(shot: CameraView | null, dt = 0): void {
    this.#filming = shot !== null;
    if (!shot) return;
    const slope = Math.tan(MathUtils.degToRad(shot.lens / 2));
    const distance = shot.size / slope;
    const film = this.#film;
    film.fov = MathUtils.radToDeg(2 * Math.atan(slope * shot.spread));
    film.aspect = this.#width / this.#height;
    film.near = Math.max(0.2, distance - 80);
    film.far = distance + 200;
    film.updateProjectionMatrix();
    const [sx, sy] = this.#tremble(dt);
    const target = new Vector3(shot.x, shot.y, shot.z);
    film.position.setFromSphericalCoords(distance, MathUtils.degToRad(90 - shot.pitch), MathUtils.degToRad(shot.yaw)).add(target);
    film.lookAt(target);
    // O abanão acompanha o plano: num grande plano, a mesma força enjoava.
    film.translateX((sx * shot.size) / 7.8).translateY((sy * shot.size) / 7.8);
    film.updateMatrixWorld();
  }

  resize(width: number, height: number): void {
    this.#width = width;
    this.#height = height;
    if (this.#posing) return;
    const aspect = width / height;
    const { halfHeight: tall, minHalfWidth: wide, minScale } = view.camera;
    // Num telemóvel mostra menos mundo, para as personagens não ficarem minúsculas.
    const fit = (pixels: number, wanted: number) => clamp(pixels / 2 / minScale, wanted * 0.75, wanted);
    // Em janelas estreitas afasta-se, para nunca esconder o que está ao alcance.
    const halfHeight = Math.max(fit(height, tall), fit(width, wide) / aspect);
    this.camera.top = halfHeight;
    this.camera.bottom = -halfHeight;
    this.camera.right = halfHeight * aspect;
    this.camera.left = -this.camera.right;
    this.camera.updateProjectionMatrix();
  }

  /** Larga o jogo e fica a filmar a imagem do título. */
  pose(): void {
    this.#posing = true;
  }

  snapTo(target: Vec2): void {
    if (this.#posing) {
      this.#posing = false;
      this.camera.position.copy(this.#offset);
      this.camera.lookAt(0, 0, 0);
      this.resize(this.#width, this.#height);
    }
    this.#focus.set(target.x, 0, target.z);
    this.#lookAhead = vec();
  }

  shake(amount: number): void {
    this.#shake = Math.min(0.6, Math.max(this.#shake, amount * this.shakeScale));
  }

  /** Chega-se um pouco, de repente, e afasta-se devagar: só nos golpes que acabam um combate. */
  lean(by: number, span: number): void {
    this.#close = { by: by * this.shakeScale, left: span, span };
  }

  #zoom(dt: number): void {
    const close = this.#close;
    if (close.left <= 0) return;
    close.left = Math.max(0, close.left - dt);
    const t = 1 - close.left / close.span;
    // Chega depressa, fica um instante e volta.
    this.camera.zoom = 1 + close.by * Math.min(1, t / 0.12) * (1 - smoothstep((t - 0.35) / 0.65));
    this.camera.updateProjectionMatrix();
  }

  /** `stride`: de 0 a 1, a que ponto Lucius vai de passada larga. A câmara põe-se à frente dele. */
  update(target: Vec2, aim: Vec2 | null, dt: number, stride = 0): void {
    if (this.#posing) {
      this.#frameTitle(dt);
      return;
    }
    if (this.#portrait) {
      const { x, y, size } = this.#portrait;
      const metres = FIGURE.tall / size;
      this.camera.position.set(target.x, FIGURE.middle, target.z).add(this.#offset)
        .addScaledVector(this.#right, (this.#width / 2 - x) * metres)
        .addScaledVector(this.#up, (y - this.#height / 2) * metres);
      this.camera.updateMatrixWorld();
      return;
    }
    if (this.booth) {
      this.#watch(this.booth, dt);
      return;
    }
    this.#zoom(dt);
    const { follow, aimLookAhead, maxLookAhead } = view.camera;
    let wanted = vec();
    if (aim) {
      const toAim = scale(sub(aim, target), aimLookAhead);
      const len = length(toAim);
      wanted = len > maxLookAhead ? scale(toAim, maxLookAhead / len) : toAim;
    }
    if (dt > 0) {
      const going = scale(sub(target, this.#last), 1 / dt);
      const pace = length(going);
      if (stride > 0 && pace > 2 && pace < 30) wanted = add(wanted, scale(going, (stride * AHEAD) / pace));
      copy(this.#last, target);
    }
    const slow = damp(stride > 0 ? 2.2 : 4, dt);
    this.#lookAhead.x += (wanted.x - this.#lookAhead.x) * slow;
    this.#lookAhead.z += (wanted.z - this.#lookAhead.z) * slow;

    const t = damp(follow, dt);
    this.#focus.x += (target.x - this.#focus.x) * t;
    this.#focus.z += (target.z - this.#focus.z) * t;

    const [sx, sy] = this.#tremble(dt);
    this.camera.position
      .copy(this.#focus)
      .add(this.#offset)
      .addScaledVector(this.#right, sx)
      .addScaledVector(this.#up, sy);
    this.camera.position.x += this.#lookAhead.x;
    this.camera.position.z += this.#lookAhead.z;
    this.camera.updateMatrixWorld();
  }

  #watch({ x, y, size, at, metres }: Booth, dt: number): void {
    const each = metres / size;
    const zoom = (this.camera.top * 2) / this.#height / each;
    if (zoom !== this.camera.zoom) {
      this.camera.zoom = zoom;
      this.camera.updateProjectionMatrix();
    }
    const [sx, sy] = this.#tremble(dt);
    this.camera.position.set(at.x, 0, at.z).add(this.#offset)
      .addScaledVector(this.#right, (this.#width / 2 - x) * each + sx * 0.5)
      .addScaledVector(this.#up, (y - this.#height / 2) * each + sy * 0.5);
    this.camera.updateMatrixWorld();
  }

  /** Plano do título: ângulo baixo sobre o relógio partido, com um balanço quase impercetível. */
  #frameTitle(dt: number): void {
    const { yaw, pitch, sway, breath, wide, tall } = view.title;
    this.#time += dt;
    const aspect = this.#width / this.#height;
    const shot = aspect > 1 ? wide : tall;
    const halfHeight = ('halfHeight' in shot ? shot.halfHeight : shot.halfWidth / aspect) + Math.sin(this.#time * 0.21) * breath;
    // `right` e `up` descentram a cena, para o menu e o logótipo terem o seu lugar.
    this.camera.top = halfHeight + shot.up;
    this.camera.bottom = -halfHeight + shot.up;
    this.camera.right = halfHeight * aspect + shot.right;
    this.camera.left = -halfHeight * aspect + shot.right;
    this.camera.updateProjectionMatrix();
    this.camera.position
      .setFromSphericalCoords(CAMERA_DISTANCE, MathUtils.degToRad(90 - pitch), MathUtils.degToRad(yaw + Math.sin(this.#time * 0.13) * sway))
      .add({ x: shot.x, y: shot.y, z: shot.z });
    this.camera.lookAt(shot.x, shot.y, shot.z);
    this.camera.updateMatrixWorld();
  }

  #tremble(dt: number): [number, number] {
    this.#time += dt;
    this.#shake = Math.max(0, this.#shake - dt * 1.6);
    const force = this.#shake ** 2 * 2.4;
    return [Math.sin(this.#time * 71) * force, Math.sin(this.#time * 53 + 1.3) * force];
  }

  /** Ponto do plano horizontal à altura `height` debaixo de um píxel do ecrã. */
  screenToGround(x: number, y: number, height = 0): Vec2 {
    const ndc = new Vector2((x / this.#width) * 2 - 1, 1 - (y / this.#height) * 2);
    this.#raycaster.setFromCamera(ndc, this.camera);
    this.#plane.constant = -height;
    const hit = this.#raycaster.ray.intersectPlane(this.#plane, new Vector3());
    return hit ? vec(hit.x, hit.z) : vec(this.#focus.x, this.#focus.z);
  }

  worldToScreen(pos: Vec2, height: number): { x: number; y: number } {
    const p = new Vector3(pos.x, height, pos.z).project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.#width, y: (0.5 - p.y * 0.5) * this.#height };
  }

  /** Metros visíveis na vertical, para dimensionar a sombra e os efeitos. */
  get visibleRadius(): number {
    return clamp(Math.hypot(this.camera.right, this.camera.top * 1.5), 12, 40);
  }
}
