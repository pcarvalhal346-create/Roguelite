import { MathUtils, OrthographicCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { clamp, damp, length, scale, sub, type Vec2, vec } from '../core/math.ts';
import view from '../data/view.json' with { type: 'json' };

const CAMERA_DISTANCE = 60;
const UP = new Vector3(0, 1, 0);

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
  #shake = 0;
  #posing = false;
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
    this.camera.position.copy(this.#offset);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();
    this.camera.matrixWorld.extractBasis(this.#right, this.#up, new Vector3());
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

  update(target: Vec2, aim: Vec2 | null, dt: number): void {
    if (this.#posing) {
      this.#film(dt);
      return;
    }
    const { follow, aimLookAhead, maxLookAhead } = view.camera;
    let wanted = vec();
    if (aim) {
      const toAim = scale(sub(aim, target), aimLookAhead);
      const len = length(toAim);
      wanted = len > maxLookAhead ? scale(toAim, maxLookAhead / len) : toAim;
    }
    const slow = damp(4, dt);
    this.#lookAhead.x += (wanted.x - this.#lookAhead.x) * slow;
    this.#lookAhead.z += (wanted.z - this.#lookAhead.z) * slow;

    const t = damp(follow, dt);
    this.#focus.x += (target.x - this.#focus.x) * t;
    this.#focus.z += (target.z - this.#focus.z) * t;

    this.#time += dt;
    this.#shake = Math.max(0, this.#shake - dt * 1.6);
    const force = this.#shake ** 2 * 2.4;
    const sx = Math.sin(this.#time * 71) * force;
    const sy = Math.sin(this.#time * 53 + 1.3) * force;

    this.camera.position
      .copy(this.#focus)
      .add(this.#offset)
      .addScaledVector(this.#right, sx)
      .addScaledVector(this.#up, sy);
    this.camera.position.x += this.#lookAhead.x;
    this.camera.position.z += this.#lookAhead.z;
    this.camera.updateMatrixWorld();
  }

  /** Plano do título: ângulo baixo sobre o relógio partido, com um balanço quase impercetível. */
  #film(dt: number): void {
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
