import { describe, expect, it } from 'vitest';
import { PLANT_CYCLE, cycleLength, plantExposure, plantHoldsBack, plantIsDangerous } from '../src/systems/plant';
import { shellContact, shellKillPoints } from '../src/systems/shell';

describe('casco chutável', () => {
  it('pisar num bicho andando vira casco parado, sem dano', () => {
    expect(shellContact('walk', 'stomp', false)).toEqual({ mode: 'idle', hurtPlayer: false, bounce: true, kick: false });
  });
  it('tocar no casco parado chuta, e pisar nele também', () => {
    expect(shellContact('idle', 'side', false).kick).toBe(true);
    expect(shellContact('idle', 'stomp', false)).toMatchObject({ mode: 'slide', kick: true });
  });
  it('casco deslizando machuca de lado (menos na folga do chute) e para ao ser pisado', () => {
    expect(shellContact('slide', 'side', false).hurtPlayer).toBe(true);
    expect(shellContact('slide', 'side', true).hurtPlayer).toBe(false);
    expect(shellContact('slide', 'stomp', false).mode).toBe('idle');
  });
  it('bicho andando machuca de lado', () => {
    expect(shellContact('walk', 'side', false).hurtPlayer).toBe(true);
  });
  it('vítimas seguidas valem mais', () => {
    expect([0, 1, 2, 3].map(shellKillPoints)).toEqual([500, 1000, 2000, 4000]);
    expect(shellKillPoints(20)).toBe(8000);
  });
});

describe('planta carnívora', () => {
  it('fica escondida, sobe, fica fora e desce em ciclo', () => {
    expect(plantExposure(0)).toBe(0);
    expect(plantExposure(PLANT_CYCLE.hidden + PLANT_CYCLE.rising / 2)).toBeCloseTo(0.5);
    expect(plantExposure(PLANT_CYCLE.hidden + PLANT_CYCLE.rising + 0.1)).toBe(1);
    expect(plantExposure(cycleLength() - 0.01)).toBeLessThan(0.05);
    expect(plantExposure(cycleLength() + 0.2)).toBe(0);
  });
  it('só é perigosa com boa parte para fora', () => {
    expect(plantIsDangerous(0.2)).toBe(false);
    expect(plantIsDangerous(0.8)).toBe(true);
  });
  it('não sobe com o jogador em cima do cano', () => {
    expect(plantHoldsBack(10, true, 60)).toBe(true);
    expect(plantHoldsBack(300, true, 60)).toBe(false);
    expect(plantHoldsBack(10, false, 60)).toBe(false);
  });
});
