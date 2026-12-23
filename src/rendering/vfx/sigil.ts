import { AdditiveBlending, CanvasTexture, Color, DoubleSide, LinearMipmapLinearFilter, Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three';
import { NOISE_GLSL } from '../../assets/materials.ts';

const SIZE = 1024;
const NUMERALS = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];

let texture: CanvasTexture | undefined;

/**
 * O mostrador mágico, gravado uma só vez: no vermelho o aro das horas, no verde o mecanismo de
 * dentro, no azul os ponteiros. Cada parte roda à sua velocidade no shader.
 */
function engraving(): CanvasTexture {
  if (texture) return texture;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(SIZE / 2, SIZE / 2);
  const unit = SIZE / 2;
  const ring = (r: number, width: number, from = 0, to = Math.PI * 2) => {
    ctx.lineWidth = width * unit;
    ctx.beginPath();
    ctx.arc(0, 0, r * unit, from, to);
    ctx.stroke();
  };
  const line = (x1: number, y1: number, x2: number, y2: number, width: number) => {
    ctx.lineWidth = width * unit;
    ctx.beginPath();
    ctx.moveTo(x1 * unit, y1 * unit);
    ctx.lineTo(x2 * unit, y2 * unit);
    ctx.stroke();
  };
  const turned = (angle: number, draw: () => void) => {
    ctx.save();
    ctx.rotate(angle);
    draw();
    ctx.restore();
  };

  ctx.strokeStyle = ctx.fillStyle = '#f00';
  ring(0.955, 0.012);
  ring(0.925, 0.004);
  ring(0.7, 0.007);
  ring(0.675, 0.003);
  for (let i = 0; i < 60; i++) turned((i / 60) * Math.PI * 2, () => line(0, -0.925, 0, i % 5 ? -0.9 : -0.875, i % 5 ? 0.004 : 0.012));
  NUMERALS.forEach((numeral, i) => turned((i / 12) * Math.PI * 2, () => drawNumeral(numeral, line)));

  ctx.strokeStyle = ctx.fillStyle = '#0f0';
  ring(0.6, 0.005);
  ring(0.3, 0.008);
  ring(0.26, 0.003);
  // Estrela de doze pontas: cada hora ligada à quinta a seguir.
  for (let i = 0; i < 12; i++) {
    const [a, b] = [(i / 12) * Math.PI * 2, ((i + 5) / 12) * Math.PI * 2];
    line(Math.sin(a) * 0.6, Math.cos(a) * 0.6, Math.sin(b) * 0.6, Math.cos(b) * 0.6, 0.0035);
    turned(a, () => {
      ctx.beginPath();
      ctx.moveTo(0, -0.665 * unit);
      ctx.lineTo(0.02 * unit, -0.63 * unit);
      ctx.lineTo(0, -0.6 * unit);
      ctx.lineTo(-0.02 * unit, -0.63 * unit);
      ctx.fill();
    });
  }
  // Roda dentada no centro.
  for (let i = 0; i < 24; i++) turned((i / 24) * Math.PI * 2, () => line(0, -0.3, 0, -0.335, 0.03));

  ctx.strokeStyle = ctx.fillStyle = '#00f';
  for (const [angle, reach, width] of [[0, 0.86, 0.03], [2.2, 0.56, 0.042]] as const) {
    turned(angle, () => {
      ctx.beginPath();
      ctx.moveTo(0, -reach * unit);
      ctx.lineTo(width * unit, -reach * 0.62 * unit);
      ctx.lineTo(width * 0.3 * unit, 0.1 * unit);
      ctx.lineTo(-width * 0.3 * unit, 0.1 * unit);
      ctx.lineTo(-width * unit, -reach * 0.62 * unit);
      ctx.fill();
    });
  }
  ring(0.045, 0.02);

  texture = new CanvasTexture(canvas);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 4;
  return texture;
}

/** Numerais romanos a traço, de pé no aro, com o topo para fora. */
function drawNumeral(text: string, line: (x1: number, y1: number, x2: number, y2: number, width: number) => void): void {
  const [top, bottom, thick, thin] = [-0.86, -0.735, 0.017, 0.007];
  const wide = { I: 0.032, V: 0.07, X: 0.07 } as Record<string, number>;
  const total = [...text].reduce((sum, c) => sum + wide[c]!, 0);
  let x = -total / 2;
  for (const c of text) {
    const w = wide[c]!;
    const [l, r, m] = [x + 0.008, x + w - 0.008, x + w / 2];
    if (c === 'I') line(m, top, m, bottom, thick);
    if (c === 'V') {
      line(l, top, m, bottom, thick);
      line(r, top, m, bottom, thin);
    }
    if (c === 'X') {
      line(l, top, r, bottom, thick);
      line(r, top, l, bottom, thin);
    }
    x += w;
  }
  for (const y of [top, bottom]) line(-total / 2, y, total / 2, y, 0.006);
}

export interface SigilLook {
  /** Cor do aro das horas e dos ponteiros. */
  rim: number;
  /** Cor do mecanismo e da luz no chão. */
  core: number;
  force?: number;
  /** Quanto rodam, em radianos por segundo. Negativo anda para trás. */
  spin?: number;
  /** Luz derramada no chão, de 0 a 1. */
  pool?: number;
}

const plane = new PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

/** Um mostrador mágico: desenha-se à volta, como um ponteiro a passar, e no fim desfaz-se em cinza de luz. */
export class Sigil {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  #spin = 0.8;

  constructor() {
    this.mesh = new Mesh(plane, sigilMaterial());
    this.mesh.renderOrder = 3;
  }

  dress({ rim, core, force = 1, spin = 0.8, pool = 0.5 }: SigilLook): this {
    const u = this.mesh.material.uniforms;
    u.uRim!.value.setHex(rim).multiplyScalar(1.5 * force);
    u.uCore!.value.setHex(core).multiplyScalar(1.3 * force);
    u.uPool!.value = pool;
    u.uSeed!.value.set(Math.random() * 9, Math.random() * 9);
    u.uTurn!.value = Math.random() * 6;
    this.#spin = spin;
    return this;
  }

  /** `drawn` de 0 a 1 desenha-o; `gone` de 0 a 1 desfá-lo. */
  show(drawn: number, gone: number, dt: number): void {
    const u = this.mesh.material.uniforms;
    u.uDrawn!.value = drawn;
    u.uGone!.value = gone;
    u.uTurn!.value += this.#spin * dt;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.material.dispose();
  }
}

function sigilMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: {
      uMap: { value: engraving() },
      uRim: { value: new Color() },
      uCore: { value: new Color() },
      uSeed: { value: new Vector2() },
      uPool: { value: 0.5 },
      uTurn: { value: 0 },
      uDrawn: { value: 1 },
      uGone: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vP;
      void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap; uniform vec3 uRim, uCore; uniform vec2 uSeed; uniform float uPool, uTurn, uDrawn, uGone;
      varying vec2 vP;
      ${NOISE_GLSL}
      vec2 turned(vec2 p, float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)) * p * 0.5 + 0.5; }
      void main() {
        float r = length(vP);
        if (r > 1.0) discard;
        vec2 rim = turned(vP, uTurn * 0.35), inner = turned(vP, -uTurn), hands = turned(vP, uTurn * 1.8);
        float outer = texture2D(uMap, rim).r, gear = texture2D(uMap, inner).g, hand = texture2D(uMap, hands).b;
        // A mesma gravura muito desfocada faz de halo.
        float haloRim = texture2D(uMap, rim, 4.2).r, haloCore = texture2D(uMap, inner, 4.2).g + texture2D(uMap, hands, 4.0).b;

        // Desenha-se em volta: o arco já percorrido fica, e a ponta vai a arder.
        float around = fract(atan(vP.x, vP.y) / 6.28318 + 0.5);
        float ahead = uDrawn * 1.08 - around;
        float there = uDrawn >= 1.0 ? 1.0 : smoothstep(0.0, 0.04, ahead);
        float tip = uDrawn >= 1.0 ? 0.0 : smoothstep(0.09, 0.0, abs(ahead - 0.03)) * step(0.6, r);

        float grain = fbm(vP * 3.4 + uSeed);
        float left = uGone <= 0.0 ? 1.0 : smoothstep(uGone * 1.25 - 0.22, uGone * 1.25, grain + 0.18);
        float burn = uGone <= 0.0 ? 0.0 : left * (1.0 - smoothstep(uGone * 1.25, uGone * 1.25 + 0.16, grain + 0.18));

        vec3 light = uRim * (outer * 1.5 + haloRim * 0.85) + uCore * (gear * 1.4 + haloCore * 0.7) + mix(uRim, uCore, 0.3) * hand * 1.7;
        light *= 1.0 + burn * 2.2;
        light += uRim * tip * (outer * 4.0 + haloRim * 5.0);
        light += uCore * uPool * (0.16 + 0.2 * smoothstep(0.25, 1.0, r)) * (1.0 - smoothstep(0.8, 1.0, r)) * (0.65 + 0.7 * grain);
        gl_FragColor = vec4(light * there * left * (1.0 - uGone * uGone), 1.0);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
  });
}
