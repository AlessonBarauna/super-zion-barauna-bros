/** Combo de pisões: cada bicho pisado sem tocar o chão vale mais; depois do último degrau vem uma vida extra. */
export const COMBO_POINTS: readonly number[] = [100, 200, 400, 800, 1000, 2000, 4000, 8000];

export interface ComboResult {
  points: number;
  /** Chegou ao fim da escada: ganha uma vida extra. */
  life: boolean;
}

export class StompCombo {
  private count = 0;

  stomp(): ComboResult {
    const i = this.count;
    this.count += 1;
    if (i >= COMBO_POINTS.length) return { points: 0, life: true };
    return { points: COMBO_POINTS[i]!, life: false };
  }

  /** Voltou ao chão (ou tomou dano): o combo recomeça. */
  reset(): void {
    this.count = 0;
  }

  get length(): number {
    return this.count;
  }
}

/** Pontos pela altura em que se pega a bandeira (0 = base do mastro, 1 = topo). */
export function flagPoints(fraction: number): number {
  const f = Math.max(0, Math.min(1, fraction));
  if (f < 0.12) return 100;
  if (f < 0.32) return 400;
  if (f < 0.58) return 800;
  if (f < 0.85) return 2000;
  return 5000;
}
