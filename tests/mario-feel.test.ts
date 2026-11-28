import { describe, expect, it } from 'vitest';
import { BARA_PARAMS, createMovementState, NEUTRAL_INPUT, stepMovement, ZION_PARAMS, type MovementInput, type MovementParams } from '../src/systems/movement';
import { TILE } from '../src/game/constants';

const dt = 1 / 60;

/** Simula corpo simples no chão (y=0) e devolve o estado após `frames` quadros com o comando dado. */
function sim(p: MovementParams, frames: number, input: MovementInput, start = { x: 0, vx: 0 }) {
  let s = createMovementState();
  let x = start.x, vx = start.vx, vy = 0, y = 0;
  const trace: number[] = [];
  for (let i = 0; i < frames; i++) {
    s = stepMovement(s, input, dt, p, y >= 0 && vy >= 0, vx, vy);
    vx = s.vx;
    vy = s.vy + 0;
    vy += p.gravity * s.gravityScale * dt;
    x += vx * dt;
    y += vy * dt;
    if (y > 0) { y = 0; vy = 0; }
    trace.push(vx);
  }
  return { x, vx, y, trace };
}

describe('jogabilidade estilo Mario', () => {
  it('não há pulo duplo por padrão (Zion e Bara)', () => {
    expect(ZION_PARAMS.airJumps).toBe(0);
    expect(BARA_PARAMS.airJumps).toBe(0);
  });

  it('a corrida tem inércia: não chega à velocidade máxima em 0,15 s e chega em menos de 0,6 s', () => {
    const run = { ...NEUTRAL_INPUT, moveX: 1 as const, run: true };
    const early = sim(ZION_PARAMS, 9, run);
    expect(early.vx).toBeLessThan(ZION_PARAMS.runSpeed * 0.6);
    const late = sim(ZION_PARAMS, 36, run);
    expect(late.vx).toBeCloseTo(ZION_PARAMS.runSpeed, 0);
  });

  it('ao soltar a direção ele escorrega um pouco antes de parar', () => {
    const r = sim(ZION_PARAMS, 6, NEUTRAL_INPUT, { x: 0, vx: ZION_PARAMS.runSpeed });
    expect(r.vx).toBeGreaterThan(0);
    expect(r.vx).toBeLessThan(ZION_PARAMS.runSpeed);
  });

  it('correndo o pulo sai mais alto que parado', () => {
    const jump = { ...NEUTRAL_INPUT, jumpPressed: true, jumpHeld: true };
    const standing = stepMovement(createMovementState(), jump, dt, ZION_PARAMS, true, 0, 0);
    const running = stepMovement(createMovementState(), jump, dt, ZION_PARAMS, true, ZION_PARAMS.runSpeed, 0);
    expect(-running.vy).toBeGreaterThan(-standing.vy * 1.08);
  });

  it('com o impulso da corrida, vãos de 4 blocos continuam possíveis', () => {
    for (const p of [ZION_PARAMS, BARA_PARAMS]) {
      let s = createMovementState();
      let x = 0, vx = 0, vy = 0, y = 0, jumped = false, xJump = 0;
      for (let i = 0; i < 300; i++) {
        const onGround = y >= 0 && vy >= 0;
        const input: MovementInput = { moveX: 1, run: true, jumpPressed: i === 40, jumpHeld: i < 40 + 60 };
        s = stepMovement(s, input, dt, p, onGround, vx, vy);
        if (s.justJumped) { jumped = true; xJump = x; }
        vx = s.vx; vy = s.vy + p.gravity * s.gravityScale * dt;
        x += vx * dt; y += vy * dt;
        if (y > 0) { y = 0; vy = 0; if (jumped && i > 45) break; }
      }
      expect((x - xJump) / TILE).toBeGreaterThan(4.5);
    }
  });
});
