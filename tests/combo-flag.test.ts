import { describe, expect, it } from 'vitest';
import { COMBO_POINTS, flagPoints, StompCombo } from '../src/systems/combo';

describe('combo de pisões', () => {
  it('sobe a pontuação a cada pisão e dá vida extra no fim da escada', () => {
    const c = new StompCombo();
    for (const p of COMBO_POINTS) expect(c.stomp()).toEqual({ points: p, life: false });
    expect(c.stomp()).toEqual({ points: 0, life: true });
  });
  it('reinicia ao voltar ao chão', () => {
    const c = new StompCombo();
    c.stomp();
    c.stomp();
    c.reset();
    expect(c.stomp().points).toBe(100);
  });
});

describe('bandeira com altura', () => {
  it('quanto mais alto, mais pontos', () => {
    const values = [0, 0.2, 0.45, 0.7, 0.95].map(flagPoints);
    expect(values).toEqual([100, 400, 800, 2000, 5000]);
    expect(flagPoints(-3)).toBe(100);
    expect(flagPoints(9)).toBe(5000);
  });
});
