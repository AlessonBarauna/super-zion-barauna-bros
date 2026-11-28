/** Casco chutável (estilo Mario): pisar no Besouro Saltador vira casco; casco parado é chutado; casco deslizando derruba bichos. */
export type ShellMode = 'walk' | 'idle' | 'slide';

export interface ShellOutcome {
  mode: ShellMode;
  /** O jogador toma dano? */
  hurtPlayer: boolean;
  /** O jogador quica no casco? */
  bounce: boolean;
  /** O casco foi chutado agora (começa a deslizar)? */
  kick: boolean;
}

/** Resultado de um contato do jogador com o bicho/casco. `grace` = acabou de ser chutado (não machuca quem chutou). */
export function shellContact(mode: ShellMode, how: 'stomp' | 'side', grace: boolean): ShellOutcome {
  if (how === 'stomp') {
    if (mode === 'idle') return { mode: 'slide', hurtPlayer: false, bounce: true, kick: true };
    return { mode: 'idle', hurtPlayer: false, bounce: true, kick: false };
  }
  if (mode === 'idle') return { mode: 'slide', hurtPlayer: false, bounce: false, kick: true };
  if (mode === 'slide') return { mode: 'slide', hurtPlayer: !grace, bounce: false, kick: false };
  return { mode: 'walk', hurtPlayer: true, bounce: false, kick: false };
}

/** Pontos de um bicho derrubado por casco deslizando: sobem a cada vítima da mesma deslizada. */
export function shellKillPoints(victimsSoFar: number): number {
  return Math.min(8000, 500 * 2 ** victimsSoFar);
}

export const SHELL_SPEED = 400;
export const SHELL_GRACE_MS = 380;
