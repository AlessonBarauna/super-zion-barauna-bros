import { describe, expect, it } from 'vitest';
import { FALLING, fireBarBalls, fireBarHits, fireBarReach, newFallState, stepFalling } from '../src/systems/hazards';
import type { FireBarSpec } from '../src/levels/types';

const bar: FireBarSpec = { x: 10, y: 5, len: 4, speed: Math.PI / 2 };

describe('barra de fogo', () => {
  it('gira em torno do centro do bloco com bolas espaçadas', () => {
    const t0 = fireBarBalls(bar, 0);
    expect(t0).toHaveLength(4);
    expect(t0[0]!.y).toBeCloseTo(5.5);
    expect(t0[3]!.x).toBeGreaterThan(t0[0]!.x);
    const t1 = fireBarBalls(bar, 1); // um quarto de volta: aponta para baixo
    expect(t1[3]!.x).toBeCloseTo(10.5, 3);
    expect(t1[3]!.y).toBeGreaterThan(t0[3]!.y);
  });
  it('detecta contato com o jogador e respeita o alcance', () => {
    const balls = fireBarBalls(bar, 1);
    const last = balls[3]!;
    expect(fireBarHits(balls, { left: last.x - 0.3, right: last.x + 0.3, top: last.y - 0.3, bottom: last.y + 0.3 })).toBe(true);
    expect(fireBarHits(balls, { left: 30, right: 31, top: 5, bottom: 6 })).toBe(false);
    expect(fireBarReach(bar)).toBeCloseTo(4 * 0.55 + 0.2);
  });
  it('sentido contrário gira para o outro lado', () => {
    const a = fireBarBalls({ ...bar, dir: 1 }, 0.5)[3]!;
    const b = fireBarBalls({ ...bar, dir: -1 }, 0.5)[3]!;
    expect(a.y).toBeGreaterThan(5.5);
    expect(b.y).toBeLessThan(5.5);
  });
});

describe('plataforma que cai', () => {
  it('só treme depois de pisada, cai, some e volta', () => {
    let s = newFallState();
    s = stepFalling(s, 0.1, false).state;
    expect(s.phase).toBe('idle');
    s = stepFalling(s, 0.1, true).state;
    expect(s.phase).toBe('shake');
    s = stepFalling(s, FALLING.shake + 0.01, false).state;
    expect(s.phase).toBe('fall');
    s = stepFalling(s, 0.3, false).state;
    expect(s.vy).toBeGreaterThan(0);
    s = stepFalling(s, FALLING.fallTime, false).state;
    expect(s.phase).toBe('gone');
    const back = stepFalling(s, FALLING.goneTime + 0.1, false);
    expect(back.respawned).toBe(true);
    expect(back.state.phase).toBe('idle');
  });
});
