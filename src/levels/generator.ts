import { BOSS_BY_WORLD } from '../systems/boss';
import { caveRoom, houseRoom, ROOM_W, roomEntry } from './rooms';
import { FLYING_ENEMIES, type BlockReward, type CannonSpec, type FireBarSpec, type BlockSpec, type DoorSpec, type EnemySpec, type GroundSegment, type LevelData, type MovingPlatformSpec, type PipeSpec, type PlatformSpec, type TilePoint, type WorldTheme } from './types';

/**
 * Gerador determinístico de fases a partir de "trechos" (chunks) validados.
 * A mesma (mundo, fase) sempre gera a mesma fase; o resultado passa pelo validador
 * de fases como qualquer fase feita à mão. O objetivo é dar estrutura jogável aos
 * mundos 1–8 enquanto o desenho manual fino de cada fase fica para uma etapa futura.
 */

export const GROUND_ROW = 9;

/** Fases de mar (nado): uma por trecho do jogo. */
export const WATER_LEVELS: readonly string[] = ['2-3', '5-2', '8-3'];
const HEIGHT = 12;

export interface WorldInfo {
  world: number;
  theme: WorldTheme;
  name: string;
  /** Tons multiplicados sobre fundo e terreno (variação provisória de paleta). */
  bgTint: number;
  tileTint: number;
}

export const WORLDS: WorldInfo[] = [
  { world: 1, theme: 'oliveiras', name: 'Campos de Baraúna', bgTint: 0xffffff, tileTint: 0xffffff },
  { world: 2, theme: 'cavernas', name: 'Cavernas Cristalinas', bgTint: 0x7f93d9, tileTint: 0xa9b8f0 },
  { world: 3, theme: 'deserto', name: 'Deserto Dourado', bgTint: 0xffd98a, tileTint: 0xffe0a0 },
  { world: 4, theme: 'montanhas', name: 'Montanhas Congeladas', bgTint: 0xbfe4ff, tileTint: 0xd5f0ff },
  { world: 5, theme: 'selva', name: 'Selva dos Antigos', bgTint: 0x86d49a, tileTint: 0x9be0a8 },
  { world: 6, theme: 'engrenagens', name: 'Cidade das Engrenagens', bgTint: 0xc8b8a8, tileTint: 0xd8c8b8 },
  { world: 7, theme: 'nuvens', name: 'Reino das Nuvens', bgTint: 0xffc6e8, tileTint: 0xffdff3 },
  { world: 8, theme: 'abismo', name: 'Abismo das Sombras', bgTint: 0x7a5aa8, tileTint: 0x9a7ac8 },
];

export const worldInfo = (world: number): WorldInfo => WORLDS[world - 1] ?? WORLDS[0]!;

/** Gerador pseudoaleatório pequeno e estável (mulberry32). */
/** Sorteia o prêmio de um bloco de poder "extra": fogo, coração e (mais raros) Asas e Estrela. */
function bonusReward(r: number): BlockReward {
  if (r < 0.4) return 'flor-de-fogo';
  if (r < 0.7) return 'heart';
  return r < 0.86 ? 'asas' : 'estrela';
}

export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const line = (x0: number, x1: number, y: number): TilePoint[] => {
  const out: TilePoint[] = [];
  for (let x = x0; x <= x1; x++) out.push({ x, y });
  return out;
};

type ChunkKind =
  | 'flat'
  | 'gap'
  | 'platforms'
  | 'bridge'
  | 'spikes'
  | 'stairs'
  | 'pipes'
  | 'warp-pipe'
  | 'exit-pipe'
  | 'tower'
  | 'lifts'
  | 'tatu-run'
  | 'bat-sky'
  | 'hop-garden'
  | 'warp-door'
  | 'spike-pit'
  | 'spike-field'
  | 'gauntlet'
  | 'double-gap'
  | 'pyramid'
  | 'bridge-chain'
  | 'flyers'
  | 'mario-blocks'
  | 'mario-pipes'
  | 'mario-pit'
  | 'mario-stairs-pit'
  | 'mario-cluster'
  | 'mario-spring'
  | 'fire-bar'
  | 'cannon-alley'
  | 'falling-bridge';

/**
 * Personalidade de cada mundo: quantos trechos de cada tipo entram no sorteio.
 * Assim os mundos se jogam diferente (não só mudam de cor): cavernas têm espinhos e voadores,
 * o deserto tem vãos largos, as engrenagens têm pontes encadeadas, o abismo mistura tudo.
 */
const WORLD_MIX: Record<number, Partial<Record<ChunkKind, number>>> = {
  1: { flat: 1, gap: 2, platforms: 3, spikes: 2, stairs: 2, pipes: 2, 'hop-garden': 2, tower: 1, 'mario-blocks': 2, 'mario-pipes': 2, 'mario-pit': 3, 'mario-stairs-pit': 2, 'mario-cluster': 2, 'mario-spring': 2 },
  2: { flat: 1, gap: 1, platforms: 2, spikes: 2, stairs: 1, pipes: 1, 'spike-pit': 3, flyers: 2, gauntlet: 1, 'bat-sky': 2, tower: 2, 'hop-garden': 1, 'mario-blocks': 2, 'mario-pipes': 2, 'mario-pit': 3, 'mario-stairs-pit': 2, 'mario-cluster': 2, 'mario-spring': 2 },
  3: { flat: 1, gap: 3, platforms: 1, bridge: 3, 'double-gap': 3, pyramid: 1, spikes: 1, lifts: 2, 'tatu-run': 2, 'hop-garden': 1, 'mario-blocks': 2, 'mario-pipes': 2, 'mario-pit': 3, 'mario-stairs-pit': 2, 'mario-cluster': 2, 'mario-spring': 2 },
  4: { flat: 1, stairs: 2, pyramid: 3, gauntlet: 2, platforms: 2, 'spike-pit': 1, gap: 1, flyers: 1, tower: 2, 'tatu-run': 2, 'bat-sky': 1, 'mario-blocks': 2, 'mario-pipes': 2, 'mario-pit': 3, 'mario-stairs-pit': 2, 'mario-cluster': 2, 'mario-spring': 2 },
  5: { flat: 1, 'spike-field': 3, gauntlet: 2, flyers: 2, platforms: 2, gap: 1, pipes: 1, 'spike-pit': 1, lifts: 2, 'bat-sky': 2, 'hop-garden': 1, 'mario-blocks': 2, 'mario-pipes': 2, 'mario-pit': 3, 'mario-stairs-pit': 2, 'mario-cluster': 2, 'mario-spring': 2 },
  6: { flat: 1, 'bridge-chain': 3, 'double-gap': 2, bridge: 2, 'spike-field': 1, gauntlet: 1, pyramid: 1, lifts: 3, 'tatu-run': 2, tower: 1, 'mario-blocks': 2, 'mario-pipes': 2, 'mario-pit': 3, 'mario-stairs-pit': 2, 'mario-cluster': 2, 'mario-spring': 2 },
  7: { flat: 1, 'double-gap': 3, 'bridge-chain': 2, flyers: 3, platforms: 2, gap: 2, 'bat-sky': 3, lifts: 2, tower: 2, 'mario-blocks': 2, 'mario-pipes': 2, 'mario-pit': 3, 'mario-stairs-pit': 2, 'mario-cluster': 2, 'mario-spring': 2 },
  8: { gauntlet: 3, 'spike-field': 2, 'spike-pit': 2, 'double-gap': 2, 'bridge-chain': 2, flyers: 2, pyramid: 1, platforms: 1, 'tatu-run': 3, 'bat-sky': 2, lifts: 3, tower: 2 },
};

/** Obstáculos do estilo Mario somados ao sorteio de cada mundo (mais nos mundos avançados). */
const HAZARD_MIX: Record<number, Partial<Record<ChunkKind, number>>> = {
  1: {},
  2: { 'fire-bar': 2, 'falling-bridge': 1 },
  3: { 'fire-bar': 1, 'cannon-alley': 1, 'falling-bridge': 2 },
  4: { 'fire-bar': 2, 'cannon-alley': 1, 'falling-bridge': 1 },
  5: { 'fire-bar': 2, 'cannon-alley': 2, 'falling-bridge': 1 },
  6: { 'fire-bar': 2, 'cannon-alley': 3, 'falling-bridge': 1 },
  7: { 'fire-bar': 1, 'cannon-alley': 2, 'falling-bridge': 3 },
  8: { 'fire-bar': 3, 'cannon-alley': 3, 'falling-bridge': 2 },
};

/** Fase gerada: etapa 1..3 (a 4 é a arena do chefão). */
export function generateLevel(world: number, stage: number): LevelData {
  if (stage === 4) return generateBossArena(world);
  const info = worldInfo(world);
  const rand = rng(world * 1000 + stage * 17 + 3);
  const pick = <T,>(items: T[]): T => items[Math.floor(rand() * items.length)]!;
  const difficulty = (world - 1) / 7 + (stage - 1) * 0.12; // 0 .. ~1.2

  const ground: GroundSegment[] = [];
  const platforms: PlatformSpec[] = [];
  const movingPlatforms: MovingPlatformSpec[] = [];
  const blocks: BlockSpec[] = [];
  const coins: TilePoint[] = [];
  // Perto do início sempre há uma Fruta de Baraúna, pois o personagem começa pequeno.
  const introRow = 5 + Math.floor(rand() * 2);
  blocks.push({ kind: 'brick', x: 7, y: introRow }, { kind: 'surprise', x: 8, y: introRow, reward: 'grow' }, { kind: 'brick', x: 9, y: introRow });
  if (rand() < 0.5) blocks.push({ kind: 'surprise', x: 8, y: introRow - 3, reward: 'coin' });
  const enemies: EnemySpec[] = [];
  const spikes: TilePoint[] = [];
  const hidden: BlockSpec[] = [];
  const springs: TilePoint[] = [];
  const fireBars: FireBarSpec[] = [];
  const cannons: CannonSpec[] = [];
  const fallingPlatforms: PlatformSpec[] = [];
  const pipes: PipeSpec[] = [];
  const doors: DoorSpec[] = [];
  /** Atalhos para as salas secretas: preenchidos quando os trechos de cano/porta são criados. */
  const warpSlots: Array<{ kind: 'cano' | 'porta'; pipeIndex?: number; doorIndex?: number; exitX: number }> = [];
  const flatSpans: Array<{ from: number; to: number }> = [];
  let exitPipeIndex: number | undefined;

  let x = 0;
  const startEnd = 11;
  ground.push({ from: 0, to: startEnd });
  flatSpans.push({ from: 0, to: startEnd });
  x = startEnd + 1;
  coins.push(...line(5, 7, 8));

  // Fases bem mais longas que antes (cerca de 1,6x), crescendo com o mundo e a etapa.
  const chunkCount = 12 + stage * 3 + Math.round(difficulty * 8);
  const groundPool: EnemySpec['kind'][] = ['cogumelo-sombrio'];
  if (stage >= 2 || world >= 2) groundPool.push('besouro-saltador');
  if (world >= 2) groundPool.push('ourico-cristal');
  if (world >= 3) groundPool.push('tatu-couracado');
  const kinds: ChunkKind[] = [];
  for (const [k, w] of Object.entries(WORLD_MIX[world] ?? WORLD_MIX[1]!) as Array<[ChunkKind, number]>) {
    for (let i = 0; i < w; i++) kinds.push(k);
  }
  for (const [k, w] of Object.entries(HAZARD_MIX[world] ?? {}) as Array<[ChunkKind, number]>) {
    for (let i = 0; i < w; i++) kinds.push(k);
  }
  // Mundo 1 só ganha esses obstáculos a partir da fase 2.
  if (world === 1 && stage >= 2) kinds.push('fire-bar', 'falling-bridge');
  if (world === 1 && stage >= 3) kinds.push('cannon-alley');
  // Fases 2 e 3 de cada mundo trazem ainda mais perigo.
  if (stage >= 2) kinds.push('gauntlet', 'spike-pit', 'tower', 'hop-garden');
  if (stage >= 3) kinds.push('lifts', 'bat-sky', 'gauntlet');
  if (stage >= 3 || world >= 2) kinds.push('bridge');

  let lastKind: ChunkKind = 'flat';
  for (let n = 0; n < chunkCount; n++) {
    let kind = n === 2 ? 'warp-pipe' : n === 5 ? 'warp-door' : n === 7 ? 'exit-pipe' : pick(kinds);
    if (n === 2 || n === 5 || n === 7) lastKind = 'flat';
    // Evita repetir trechos perigosos em sequência e sempre intercala terreno firme.
    if (kind !== 'flat' && kind === lastKind) kind = 'flat';
    if (lastKind === 'gap' || lastKind === 'bridge' || lastKind === 'double-gap' || lastKind === 'bridge-chain' || lastKind === 'mario-pit' || lastKind === 'falling-bridge') kind = 'flat';
    lastKind = kind;
    const start = x;

    if (kind === 'flat') {
      const len = 8 + Math.floor(rand() * 4);
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + len - 1 });
      if (rand() < 0.7) coins.push(...line(start + 2, start + 4 + Math.floor(rand() * 2), 8));
      const count = 2 + Math.floor(rand() * (2 + difficulty * 3));
      for (let e = 0; e < count; e++) {
        enemies.push({ kind: pick(groundPool), x: start + 3 + Math.floor(rand() * (len - 6)), y: 8 });
      }
      if (world >= 2 && rand() < 0.4 + difficulty * 0.3) {
        enemies.push({ kind: 'corvo-umbral', x: start + 2 + Math.floor(rand() * (len - 4)), y: 5 });
      }
      x = start + len;
    } else if (kind === 'gap') {
      const len = 8 + Math.floor(rand() * 3);
      const gap = 3 + (difficulty > 0.3 && rand() < 0.5 ? 1 : 0); // 3..4
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + len - 1 });
      coins.push({ x: start + len, y: 6 }, { x: start + len + 1, y: 5 }, { x: start + len + (gap > 2 ? 2 : 1), y: 6 });
      x = start + len + gap;
    } else if (kind === 'bridge') {
      const gap = 9;
      ground.push({ from: start, to: start + 7 });
      flatSpans.push({ from: start, to: start + 7 });
      const prevTo = start + 7;
      movingPlatforms.push({ x: prevTo + 1, y: GROUND_ROW, w: 3, axis: 'x', range: gap - 3, period: 7 });
      coins.push(...line(prevTo + 3, prevTo + 6, 7));
      x = prevTo + 1 + gap;
    } else if (kind === 'pipes') {
      const len = 13;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + len - 1 });
      const h1 = 2 + Math.floor(rand() * 2);
      pipes.push({ x: start + 3, h: h1 }, { x: start + 9, h: 2, ...(stage >= 2 || world >= 2 ? { plant: true } : {}) });
      coins.push({ x: start + 3, y: 8 - h1 }, { x: start + 4, y: 8 - h1 }, { x: start + 9, y: 6 }, { x: start + 10, y: 6 });
      x = start + len;
    } else if (kind === 'warp-pipe') {
      const len = 14;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + len - 1 });
      pipes.push({ x: start + 5, h: 2 });
      warpSlots.push({ kind: 'cano', pipeIndex: pipes.length - 1, exitX: start + 9 });
      coins.push(...line(start + 11, start + 12, 8));
      x = start + len;
    } else if (kind === 'exit-pipe') {
      // Saída do túnel: quem entra no cano lá atrás reaparece em cima deste, bem mais à frente.
      const len = 12;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + len - 1 });
      pipes.push({ x: start + 5, h: 2 });
      exitPipeIndex = pipes.length - 1;
      coins.push(...line(start + 8, start + 10, 8));
      x = start + len;
    } else if (kind === 'warp-door') {
      const len = 14;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + len - 1 });
      doors.push({ x: start + 6, to: { x: 0, y: 8 } });
      warpSlots.push({ kind: 'porta', doorIndex: doors.length - 1, exitX: start + 9 });
      x = start + len;
    } else if (kind === 'spike-pit') {
      // Faixa larga de espinhos: exige pulo bem calculado (ou pulo duplo).
      const len = 14;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + 2 });
      const width = 3 + (difficulty > 0.55 ? 1 : 0);
      const sx = start + 5;
      for (let i = 0; i < width; i++) spikes.push({ x: sx + i, y: 8 });
      coins.push(...line(sx - 1, sx + width, 4).map((c, i, a) => ({ x: c.x, y: i === 0 || i === a.length - 1 ? 6 : 4 })));
      if (rand() < 0.5) enemies.push({ kind: 'cogumelo-sombrio', x: sx + width + 3, y: 8 });
      x = start + len;
    } else if (kind === 'spike-field') {
      // Campo de espinhos largo demais para pular: só se passa pelas plataformas flutuantes.
      const len = 15;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + 2 });
      for (let i = 3; i <= 10; i++) spikes.push({ x: start + i, y: 8 });
      platforms.push({ x: start + 4, y: 7, w: 2 }, { x: start + 8, y: 7, w: 2 });
      coins.push(...line(start + 4, start + 5, 5), ...line(start + 8, start + 9, 5));
      x = start + len;
    } else if (kind === 'gauntlet') {
      // Corredor de inimigos com tijolos no alto (presente de ajuda no meio).
      const len = 19;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + 2 });
      const count = Math.min(5, 4 + Math.floor(difficulty * 2));
      for (let e = 0; e < count; e++) enemies.push({ kind: pick(groundPool), x: start + 4 + e * 3, y: 8 });
      blocks.push({ kind: 'brick', x: start + 7, y: 5 }, { kind: 'surprise', x: start + 8, y: 5, reward: bonusReward(rand()) }, { kind: 'brick', x: start + 9, y: 5 });
      coins.push(...line(start + 12, start + 15, 6));
      x = start + len;
    } else if (kind === 'double-gap') {
      // Dois vãos seguidos separados por uma ilhota pequena.
      const g1 = 2 + Math.floor(rand() * 2);
      const g2 = 2 + Math.floor(rand() * 2);
      const island = 2 + Math.floor(rand() * 2);
      ground.push({ from: start, to: start + 6 });
      flatSpans.push({ from: start, to: start + 6 });
      const i0 = start + 7 + g1;
      ground.push({ from: i0, to: i0 + island - 1 });
      const e0 = i0 + island + g2;
      ground.push({ from: e0, to: e0 + 6 });
      flatSpans.push({ from: e0, to: e0 + 6 });
      coins.push({ x: start + 7, y: 6 }, { x: start + 8, y: 5 }, { x: i0, y: 6 }, { x: i0 + island, y: 5 }, { x: e0 - 1, y: 6 });
      x = e0 + 7;
    } else if (kind === 'pyramid') {
      // Escada que sobe e desce, com um inimigo esperando do outro lado.
      const len = 15;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + 2 });
      const heights = [1, 2, 3, 2, 1];
      heights.forEach((h, i) => {
        for (let k = 1; k <= h; k++) blocks.push({ kind: 'stone', x: start + 4 + i, y: GROUND_ROW - k });
      });
      coins.push({ x: start + 6, y: 4 }, { x: start + 7, y: 6 });
      enemies.push({ kind: world >= 2 ? 'ourico-cristal' : 'cogumelo-sombrio', x: start + 11, y: 8 });
      x = start + len;
    } else if (kind === 'bridge-chain') {
      // Duas pontes móveis seguidas, cada uma com ritmo próprio (mais rápidas nos mundos finais).
      const period = Math.max(5, 7.4 - difficulty * 2.4);
      const gap = 9;
      ground.push({ from: start, to: start + 6 });
      flatSpans.push({ from: start, to: start + 6 });
      let prevTo = start + 6;
      movingPlatforms.push({ x: prevTo + 1, y: GROUND_ROW, w: 3, axis: 'x', range: gap - 3, period });
      const mid = prevTo + 1 + gap;
      ground.push({ from: mid, to: mid + 2 });
      prevTo = mid + 2;
      movingPlatforms.push({ x: prevTo + 1, y: GROUND_ROW, w: 3, axis: 'x', range: gap - 3, period: period + 0.8, phase: 0.5 });
      const end = prevTo + 1 + gap;
      ground.push({ from: end, to: end + 5 });
      flatSpans.push({ from: end, to: end + 5 });
      coins.push(...line(start + 9, start + 12, 7), ...line(mid + 5, mid + 8, 7));
      x = end + 6;
    } else if (kind === 'mario-blocks') {
      // Fileira clássica de ? e tijolos no alto, bichos andando embaixo e um bloco extra mais acima.
      const len = 17;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + 2 });
      blocks.push(
        { kind: 'brick', x: start + 4, y: 5 },
        { kind: 'surprise', x: start + 5, y: 5, reward: 'moedas' },
        { kind: 'brick', x: start + 6, y: 5 },
        { kind: 'surprise', x: start + 7, y: 5, reward: bonusReward(rand()) },
        { kind: 'brick', x: start + 8, y: 5 },
        { kind: 'surprise', x: start + 6, y: 2, reward: 'coin' },
      );
      for (const dx of [4, 8, 11, 14]) enemies.push({ kind: pick(groundPool), x: start + dx, y: 8 });
      coins.push(...line(start + 4, start + 8, 4));
      // Às vezes há um bloco escondido com vida extra no caminho (bata de baixo para revelar).
      if (rand() < 0.5) hidden.push({ kind: 'surprise', x: start + 13, y: 6, reward: 'vida' });
      x = start + len;
    } else if (kind === 'mario-pipes') {
      // Canos de alturas diferentes em fila, com bicho no vão entre eles: pulos precisos e ritmo.
      const len = 26;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + 2 });
      for (const [dx, h] of [[4, 2], [10, 3], [16, 2 + (rand() < 0.5 ? 1 : 0)], [22, 3]] as Array<[number, number]>) {
        // Plantas Carnívoras em dois dos canos (menos na primeira fase do jogo, para dar tempo de aprender).
        const plant = !(world === 1 && stage === 1) && (dx === 10 || dx === 22);
        pipes.push({ x: start + dx, h, ...(plant ? { plant: true } : {}) });
        coins.push({ x: start + dx, y: 8 - h }, { x: start + dx + 1, y: 8 - h });
      }
      for (const dx of [7, 13, 19]) enemies.push({ kind: pick(groundPool), x: start + dx, y: 8 });
      x = start + len;
    } else if (kind === 'mario-pit') {
      // Abismo largo com tijolos flutuantes por cima; do outro lado, um bicho espera depois do pouso.
      const gap = world === 1 && stage === 1 ? 3 : 4;
      ground.push({ from: start, to: start + 7 });
      flatSpans.push({ from: start, to: start + 7 });
      const far = start + 8 + gap;
      ground.push({ from: far, to: far + 9 });
      flatSpans.push({ from: far, to: far + 9 });
      blocks.push({ kind: 'brick', x: start + 9, y: 5 }, { kind: 'surprise', x: start + 10, y: 5, reward: 'coin' }, { kind: 'brick', x: start + 11, y: 5 });
      coins.push(...line(start + 8, start + 8 + gap - 1, 3));
      enemies.push({ kind: pick(groundPool), x: start + 4, y: 8 }, { kind: pick(groundPool), x: far + 7, y: 8 });
      x = far + 10;
    } else if (kind === 'mario-stairs-pit') {
      // Escada que sobe, abismo no topo e escada que desce: só se passa com pulo em corrida.
      const heights = [1, 2, 3, 4];
      ground.push({ from: start, to: start + 9 });
      flatSpans.push({ from: start, to: start + 4 });
      heights.forEach((h, i) => {
        for (let k = 1; k <= h; k++) blocks.push({ kind: 'stone', x: start + 6 + i, y: GROUND_ROW - k });
      });
      const down = start + 13;
      ground.push({ from: down, to: down + 11 });
      flatSpans.push({ from: down + 5, to: down + 11 });
      heights.forEach((h, i) => {
        for (let k = 1; k <= h; k++) blocks.push({ kind: 'stone', x: down + 3 - i, y: GROUND_ROW - k });
      });
      coins.push({ x: start + 10, y: 4 }, { x: start + 11, y: 3 }, { x: start + 12, y: 4 });
      enemies.push({ kind: pick(groundPool), x: down + 9, y: 8 });
      x = down + 12;
    } else if (kind === 'mario-cluster') {
      // Bando de bichos juntos: pise um, pule o outro. Nos mundos 2+ ainda tem um voador por cima.
      const len = 15;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + 2 });
      for (const dx of [6, 7, 10, 12]) enemies.push({ kind: pick(groundPool), x: start + dx, y: 8 });
      if (world >= 2) enemies.push({ kind: 'corvo-umbral', x: start + 9, y: 4 });
      coins.push(...line(start + 3, start + 4, 8));
      x = start + len;
    } else if (kind === 'mario-spring') {
      // Trampolim de mola lança o jogador até uma plataforma alta cheia de moedas e um bloco de várias moedas.
      const len = 18;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + 2 });
      springs.push({ x: start + 5, y: 8 });
      platforms.push({ x: start + 9, y: 3, w: 4 });
      blocks.push({ kind: 'surprise', x: start + 10, y: 0, reward: 'moedas' });
      coins.push(...line(start + 9, start + 12, 2));
      enemies.push({ kind: pick(groundPool), x: start + 12, y: 8 }, { kind: pick(groundPool), x: start + 15, y: 8 });
      x = start + len;
    } else if (kind === 'fire-bar') {
      // Barras de fogo giratórias presas a blocos no ar: espere o momento e passe correndo ou pulando.
      const len = 20;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + 2 });
      const pair = difficulty > 0.35 || stage >= 2;
      const speed = 1.5 + difficulty * 1.1;
      const anchors = pair ? [start + 6, start + 14] : [start + 9];
      anchors.forEach((ax, i) => {
        blocks.push({ kind: 'stone', x: ax, y: 6 });
        fireBars.push({ x: ax, y: 6, len: 4, speed, dir: i % 2 === 0 ? 1 : -1, phase: rand() });
      });
      enemies.push({ kind: pick(groundPool), x: start + (pair ? 18 : 15), y: 8 });
      coins.push(...line(start + 3, start + 4, 8));
      x = start + len;
    } else if (kind === 'cannon-alley') {
      // Canhões atiram balas: pule por cima ou pise nelas. Um é alto, o outro baixo.
      const len = 24;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + 2 });
      const every = Math.max(2.4, 3.8 - difficulty * 1.2);
      blocks.push({ kind: 'stone', x: start + 14, y: 8 }, { kind: 'stone', x: start + 14, y: 7 }, { kind: 'stone', x: start + 20, y: 8 });
      cannons.push({ x: start + 14, y: 7, dir: -1, every, phase: 0.2 }, { x: start + 20, y: 8, dir: -1, every: every + 0.6, phase: 0.6 });
      enemies.push({ kind: pick(groundPool), x: start + 9, y: 8 });
      coins.push(...line(start + 4, start + 6, 8), { x: start + 16, y: 4 }, { x: start + 17, y: 4 });
      x = start + len;
    } else if (kind === 'falling-bridge') {
      // Abismo atravessado por plataformas que caem logo depois de pisadas: não pare.
      ground.push({ from: start, to: start + 5 });
      flatSpans.push({ from: start, to: start + 5 });
      for (const dx of [7, 10, 13]) fallingPlatforms.push({ x: start + dx, y: GROUND_ROW, w: 2 });
      const post = start + 15;
      ground.push({ from: post, to: post + 7 });
      flatSpans.push({ from: post, to: post + 7 });
      coins.push(...line(start + 7, start + 14, 7));
      x = post + 8;
    } else if (kind === 'flyers') {
      // Terreno limpo, mas o céu está cheio de corvos em alturas diferentes.
      // O primeiro corvo fica a 6 blocos da entrada: o patrulhamento (±3) não cobre o pouso do trecho anterior.
      const len = 17;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + len - 1 });
      const count = 2 + (difficulty > 0.5 ? 1 : 0);
      for (let e = 0; e < count; e++) enemies.push({ kind: 'corvo-umbral', x: start + 6 + e * 4, y: 4 + (e % 2) });
      coins.push(...line(start + 3, start + 5, 8));
      x = start + len;
    } else if (kind === 'tower') {
      // Torre: sobe e desce por plataformas sobre espinhos; no alto há moedas e um presente para quem arrisca.
      const len = 17;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + 2 });
      for (let i = 4; i <= 13; i++) spikes.push({ x: start + i, y: 8 });
      platforms.push({ x: start + 4, y: 6, w: 2 }, { x: start + 8, y: 4, w: 2 }, { x: start + 12, y: 6, w: 2 });
      coins.push(...line(start + 4, start + 5, 5), ...line(start + 8, start + 9, 3), ...line(start + 12, start + 13, 5));
      blocks.push({ kind: 'surprise', x: start + 8, y: 1, reward: rand() < 0.5 ? 'estrela' : 'asas' });
      x = start + len;
    } else if (kind === 'lifts') {
      // Elevadores: duas plataformas que sobem e descem sobre os espinhos. É preciso esperar o momento certo.
      const len = 16;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + 2 });
      for (let i = 3; i <= 12; i++) spikes.push({ x: start + i, y: 8 });
      const period = Math.max(3.6, 5 - difficulty * 1.2);
      movingPlatforms.push({ x: start + 4, y: 7, w: 3, axis: 'y', range: 3, period }, { x: start + 9, y: 7, w: 3, axis: 'y', range: 3, period, phase: 0.5 });
      coins.push(...line(start + 4, start + 6, 3), ...line(start + 9, start + 11, 3));
      x = start + len;
    } else if (kind === 'tatu-run') {
      // Um Tatu Couraçado (não se pisa!) vem correndo: fogo do bloco, pulo duplo ou subir na plataforma.
      const len = 19;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + 2 });
      blocks.push({ kind: 'brick', x: start + 3, y: 5 }, { kind: 'surprise', x: start + 4, y: 5, reward: 'flor-de-fogo' }, { kind: 'brick', x: start + 5, y: 5 });
      platforms.push({ x: start + 8, y: 6, w: 3 });
      coins.push(...line(start + 8, start + 10, 5));
      enemies.push({ kind: 'tatu-couracado', x: start + 15, y: 8 }, { kind: 'besouro-saltador', x: start + 11, y: 8 });
      x = start + len;
    } else if (kind === 'bat-sky') {
      // Morcegos de Cristal em "cobra": cada um numa fase da onda. Leia o ritmo e passe no vão.
      const len = 25;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + 2 });
      for (let e = 0; e < 3; e++) enemies.push({ kind: 'morcego-cristal', x: start + 9 + e * 4, y: 6 + (e % 2) });
      coins.push(...line(start + 4, start + 6, 8), ...line(start + 20, start + 22, 8));
      x = start + len;
    } else if (kind === 'hop-garden') {
      // Besouros saltadores: pulam a cada poucos segundos. Pise neles no momento certo.
      const len = 16;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + 2 });
      for (let e = 0; e < 3; e++) enemies.push({ kind: 'besouro-saltador', x: start + 5 + e * 4, y: 8 });
      coins.push(...line(start + 4, start + 6, 5), ...line(start + 12, start + 14, 5));
      x = start + len;
    } else if (kind === 'platforms') {
      const len = 12;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + len - 1 });
      platforms.push({ x: start + 2, y: 6, w: 3 }, { x: start + 7, y: 4, w: 3 });
      coins.push(...line(start + 2, start + 4, 5), ...line(start + 7, start + 9, 3));
      const reward = rand() < 0.5 ? 'flor-de-fogo' : 'heart';
      const rowA = pick([4, 5, 6]);
      const rowB = pick([5, 6]);
      blocks.push({ kind: 'surprise', x: start + 5, y: rowA }, { kind: 'brick', x: start + 10, y: rowB });
      if (rand() < 0.6) blocks.push({ kind: 'surprise', x: start + 11, y: rowB === 6 ? 5 : 6, reward });
      enemies.push({ kind: 'cogumelo-sombrio', x: start + 9, y: 8 });
      x = start + len;
    } else if (kind === 'spikes') {
      const len = 11;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + len - 1 });
      const sx = start + 4 + Math.floor(rand() * 2);
      spikes.push({ x: sx, y: 8 }, { x: sx + 1, y: 8 });
      coins.push(...line(sx - 1, sx + 2, 5));
      x = start + len;
    } else {
      const len = 12;
      ground.push({ from: start, to: start + len - 1 });
      flatSpans.push({ from: start, to: start + len - 1 });
      for (let i = 0; i < 3; i++) for (let h = 1; h <= i + 1; h++) blocks.push({ kind: 'stone', x: start + 3 + i, y: GROUND_ROW - h });
      coins.push(...line(start + 8, start + 10, 8));
      x = start + len;
    }
  }

  // Trecho final plano com a meta.
  const endStart = x;
  ground.push({ from: endStart, to: endStart + 14 });
  flatSpans.push({ from: endStart, to: endStart + 14 });
  // Escadaria final estilo Mario: sobe 8 degraus e a meta fica logo depois do topo.
  for (let i = 0; i < 8; i++) for (let k = 1; k <= i + 1; k++) blocks.push({ kind: 'stone', x: endStart + 1 + i, y: GROUND_ROW - k });
  const goalX = endStart + 11;
  const mainWidth = endStart + 15;

  // Salas secretas depois do fim da fase: cada cano/porta tem a sua e a saída volta para perto da entrada.
  const rooms: LevelData['rooms'] = [];
  const roomKits: Array<ReturnType<typeof caveRoom>> = [];
  let roomX = mainWidth + 10;
  for (const slot of warpSlots) {
    const exitPipe = exitPipeIndex !== undefined ? pipes[exitPipeIndex] : undefined;
    // Túnel (cano): sai em cima do cano de saída lá na frente. Casa (porta): volta para perto da porta.
    const back = slot.kind === 'cano' && exitPipe ? { x: exitPipe.x, y: GROUND_ROW - exitPipe.h - 1 } : { x: slot.exitX, y: 8 };
    const grow: BlockReward = rand() < 0.5 ? 'flor-de-fogo' : 'heart';
    const seq = (world - 1) * 3 + (stage - 1);
    const sky = world === 7 || seq % 3 === 2;
    const kit = slot.kind === 'cano' ? caveRoom(roomX, back, seq, sky ? 'ceu' : 'caverna') : houseRoom(roomX, back, grow, seq);
    roomKits.push(kit);
    rooms.push(kit.room);
    const entry = roomEntry(kit.room);
    if (slot.pipeIndex !== undefined) pipes[slot.pipeIndex] = { ...pipes[slot.pipeIndex]!, to: entry };
    if (slot.doorIndex !== undefined) doors[slot.doorIndex] = { ...doors[slot.doorIndex]!, to: entry };
    roomX += ROOM_W + 4;
  }
  for (const kit of roomKits) {
    ground.push(kit.ground);
    blocks.push(...kit.blocks);
    platforms.push(...kit.platforms);
    coins.push(...kit.coins);
    pipes.push(...kit.pipes);
    doors.push(...kit.doors);
  }
  for (let y = 0; y < GROUND_ROW; y++) blocks.push({ kind: 'stone', x: mainWidth - 1, y });
  const widthTiles = rooms.length > 0 ? roomX - 4 : mainWidth;

  // Checkpoints no meio de trechos planos livres de espinhos, inimigos e blocos.
  const taken = (c: number): boolean =>
    spikes.some((s) => Math.abs(s.x - c) <= 1) ||
    enemies.some((e) => Math.abs(e.x - c) <= 1) ||
    blocks.some((b) => Math.abs(b.x - c) <= 0) ||
    pipes.some((p) => c >= p.x - 2 && c <= p.x + 3) ||
    doors.some((d) => Math.abs(d.x - c) <= 2);
  const checkpoints: TilePoint[] = [];
  for (const frac of [0.4, 0.7]) {
    const target = Math.floor(widthTiles * frac);
    const span = flatSpans.find((f) => f.to - f.from >= 8 && f.from > 12 && f.to >= target && f.to < mainWidth);
    if (!span) continue;
    for (let c = Math.max(span.from + 2, target); c <= span.to - 2; c++) {
      if (!taken(c) && !checkpoints.some((k) => Math.abs(k.x - c) < 8) && c < goalX - 6) {
        checkpoints.push({ x: c, y: 8 });
        break;
      }
    }
  }

  // Zona de pouso: depois de um vão (ou ponte) nenhum inimigo de chão nos 5 primeiros blocos,
  // senão o jogador (pequeno, 1 coração) cai direto em cima dele sem chance de reagir.
  const sortedGround = [...ground].sort((a, b) => a.from - b.from);
  const landings: number[] = [];
  sortedGround.forEach((seg, i) => {
    const prev = sortedGround[i - 1];
    if (prev && seg.from > prev.to + 1) landings.push(seg.from);
  });
  const inLanding = (x: number): boolean => landings.some((l) => x >= l && x < l + 5);

  // Remove inimigos que ficaram sobre a mesma coluna de espinhos/blocos/checkpoints.
  const cleanEnemies = enemies.filter((e) => {
    // Corvo patrulha ±3 blocos: não pode sobrevoar o pouso de um vão/ponte.
    if (FLYING_ENEMIES.includes(e.kind)) return !landings.some((l) => e.x >= l - 4 && e.x < l + 4);
    if (inLanding(e.x)) return false;
    return (
      !spikes.some((s) => Math.abs(s.x - e.x) <= 1) &&
      !blocks.some((b) => b.kind === 'stone' && Math.abs(b.x - e.x) <= 1) &&
      !pipes.some((p) => e.x >= p.x - 1 && e.x <= p.x + 2) &&
      !doors.some((d) => Math.abs(d.x - e.x) <= 2) &&
      !checkpoints.some((c) => Math.abs(c.x - e.x) <= 1) &&
      e.x < goalX - 3
    );
  });

  return {
    id: `${world}-${stage}`,
    name: `${info.name} ${stage}`,
    world,
    theme: info.theme,
    widthTiles,
    mainWidthTiles: mainWidth,
    ...(world === 6 || world === 8 ? { lava: true } : {}),
    ...(WATER_LEVELS.includes(`${world}-${stage}`) ? { water: true } : {}),
    heightTiles: HEIGHT,
    groundRow: GROUND_ROW,
    timeLimit: 320 + Math.round(widthTiles * 0.5),
    spawn: { x: 3, y: 8 },
    ground,
    platforms,
    movingPlatforms,
    pipes,
    doors,
    rooms,
    blocks: dedupeBlocks(blocks),
    coins: coins.filter((c) => !blocks.some((b) => b.x === c.x && b.y === c.y)),
    enemies: cleanEnemies,
    spikes,
    checkpoints,
    goal: { x: goalX, y: 8 },
    hidden,
    springs,
    fireBars,
    cannons,
    fallingPlatforms,
  };
}

function dedupeBlocks(blocks: BlockSpec[]): BlockSpec[] {
  const seen = new Set<string>();
  return blocks.filter((b) => {
    const key = `${b.x},${b.y}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Arena fechada (paredes de pedra) com o chefão do mundo. A meta aparece quando ele cai. */
export function generateBossArena(world: number): LevelData {
  const info = worldInfo(world);
  const boss = BOSS_BY_WORLD[world - 1] ?? 'gronk';
  const W = 24;
  const walls: BlockSpec[] = [];
  for (let y = 0; y < GROUND_ROW; y++) walls.push({ kind: 'stone', x: 0, y }, { kind: 'stone', x: W - 1, y });
  // A partir do mundo 2 a arena é um castelo: ponte de tábuas sobre a lava, que desaba sob o chefão derrotado.
  const castle = world >= 2;
  const BRIDGE = { from: 7, to: 16 };
  if (castle) for (let x = BRIDGE.from; x <= BRIDGE.to; x++) walls.push({ kind: 'stone', x, y: GROUND_ROW });
  return {
    id: `${world}-4`,
    name: `Covil do ${boss.charAt(0).toUpperCase()}${boss.slice(1)}`,
    world,
    theme: info.theme,
    widthTiles: W,
    heightTiles: HEIGHT,
    groundRow: GROUND_ROW,
    timeLimit: 240,
    spawn: { x: 3, y: 8 },
    ground: castle ? [{ from: 0, to: BRIDGE.from - 1 }, { from: BRIDGE.to + 1, to: W - 1 }] : [{ from: 0, to: W - 1 }],
    ...(castle ? { lava: true, bossBridge: BRIDGE } : {}),
    platforms: [
      { x: 5, y: 6, w: 3 },
      { x: 16, y: 6, w: 3 },
    ],
    movingPlatforms: [],
    pipes: [],
    doors: [],
    rooms: [],
    blocks: [
      ...walls,
      // Blocos de poder (o 1º dá a fruta se o jogador estiver pequeno, depois a flor), um coração e um reforço
      // para quem perder o fogo no meio da luta.
      { kind: 'surprise', x: 8, y: 6, reward: 'flor-de-fogo' },
      { kind: 'surprise', x: 10, y: 6, reward: 'flor-de-fogo' },
      { kind: 'surprise', x: 12, y: 6, reward: 'heart' },
      { kind: 'surprise', x: 14, y: 6, reward: 'flor-de-fogo' },
    ],
    coins: [...line(5, 7, 5), ...line(16, 18, 5), ...line(9, 13, 8)],
    enemies: [],
    spikes: [],
    checkpoints: [],
    goal: { x: 21, y: 8 },
    boss: { kind: boss, x: 18, y: 8 },
  };
}
