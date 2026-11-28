/** Planta carnívora de cano: sobe, fica, desce e fica escondida, em ciclo. Lógica pura. */
export interface PlantCycle {
  hidden: number;
  rising: number;
  up: number;
  falling: number;
}

export const PLANT_CYCLE: PlantCycle = { hidden: 1.9, rising: 0.55, up: 1.5, falling: 0.55 };

export function cycleLength(c: PlantCycle = PLANT_CYCLE): number {
  return c.hidden + c.rising + c.up + c.falling;
}

/** Quanto da planta está para fora do cano (0 = escondida, 1 = totalmente fora) no instante `t` (segundos). */
export function plantExposure(t: number, c: PlantCycle = PLANT_CYCLE, phase = 0): number {
  const len = cycleLength(c);
  const k = (((t + phase) % len) + len) % len;
  if (k < c.hidden) return 0;
  if (k < c.hidden + c.rising) return (k - c.hidden) / c.rising;
  if (k < c.hidden + c.rising + c.up) return 1;
  return 1 - (k - c.hidden - c.rising - c.up) / c.falling;
}

/** A planta só machuca com boa parte do corpo para fora. */
export const plantIsDangerous = (exposure: number): boolean => exposure > 0.3;

/** Planta não sobe se o jogador está bem em cima do cano (dá tempo de passar). */
export function plantHoldsBack(playerDx: number, playerAbovePipe: boolean, halfPipeWidth: number): boolean {
  return playerAbovePipe && Math.abs(playerDx) < halfPipeWidth + 20;
}
