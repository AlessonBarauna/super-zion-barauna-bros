/** Lógica pura dos obstáculos estilo Mario: barra de fogo giratória e plataforma que cai. */
import type { FireBarSpec } from '../levels/types';

export const FIRE_BALL_SPACING = 0.55; // blocos entre bolas
export const FIRE_BALL_RADIUS = 0.2; // blocos

/** Centros das bolas de fogo (em blocos) no instante `t`. A âncora é o centro do bloco (x+0,5; y+0,5). */
export function fireBarBalls(spec: FireBarSpec, t: number): Array<{ x: number; y: number }> {
  const angle = (spec.phase ?? 0) * Math.PI * 2 + (spec.dir ?? 1) * t * spec.speed;
  const cx = spec.x + 0.5;
  const cy = spec.y + 0.5;
  const out: Array<{ x: number; y: number }> = [];
  for (let i = 1; i <= spec.len; i++) {
    const d = i * FIRE_BALL_SPACING;
    out.push({ x: cx + Math.cos(angle) * d, y: cy + Math.sin(angle) * d });
  }
  return out;
}

export interface TileRect {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Alguma bola encosta no retângulo (em blocos)? */
export function fireBarHits(balls: ReadonlyArray<{ x: number; y: number }>, rect: TileRect, radius = FIRE_BALL_RADIUS): boolean {
  return balls.some((b) => {
    const nx = Math.max(rect.left, Math.min(b.x, rect.right));
    const ny = Math.max(rect.top, Math.min(b.y, rect.bottom));
    return (b.x - nx) ** 2 + (b.y - ny) ** 2 <= radius * radius;
  });
}

/** Maior alcance da barra a partir do centro da âncora, em blocos. */
export const fireBarReach = (spec: FireBarSpec): number => spec.len * FIRE_BALL_SPACING + FIRE_BALL_RADIUS;

export type FallPhase = 'idle' | 'shake' | 'fall' | 'gone';

export interface FallState {
  phase: FallPhase;
  /** Tempo na fase atual (s). */
  time: number;
  /** Velocidade de queda (px/s). */
  vy: number;
}

export const FALLING = { shake: 0.45, fallTime: 1.1, goneTime: 2.8, gravity: 2200 } as const;

export const newFallState = (): FallState => ({ phase: 'idle', time: 0, vy: 0 });

/** Avança a plataforma que cai. `respawned` = voltou ao lugar neste passo. */
export function stepFalling(s: FallState, dt: number, steppedOn: boolean): { state: FallState; respawned: boolean } {
  switch (s.phase) {
    case 'idle':
      return { state: steppedOn ? { phase: 'shake', time: 0, vy: 0 } : s, respawned: false };
    case 'shake': {
      const time = s.time + dt;
      return { state: time >= FALLING.shake ? { phase: 'fall', time: 0, vy: 0 } : { ...s, time }, respawned: false };
    }
    case 'fall': {
      const time = s.time + dt;
      if (time >= FALLING.fallTime) return { state: { phase: 'gone', time: 0, vy: 0 }, respawned: false };
      return { state: { phase: 'fall', time, vy: s.vy + FALLING.gravity * dt }, respawned: false };
    }
    case 'gone': {
      const time = s.time + dt;
      if (time >= FALLING.goneTime) return { state: newFallState(), respawned: true };
      return { state: { ...s, time }, respawned: false };
    }
  }
}
