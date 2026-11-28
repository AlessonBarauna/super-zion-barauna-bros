import Phaser from 'phaser';
import { OLIVEIRAS_LAYERS } from '../art/backgroundArt';
import { GAME_HEIGHT, GAME_WIDTH, PALETTE, SCENE_KEYS } from '../game/constants';
import { saveManager } from '../game/saveStore';
import { WORLDS } from '../levels/generator';
import { LEVELS } from '../levels';
import { BOSSES, BOSS_BY_WORLD } from '../systems/boss';
import { isLevelUnlocked, MAP_BLOCK_W, MAP_ROW_H, MAP_TOP, mapNodePosition, MAX_STARS, suggestedLevel, totalStars } from '../systems/worldMap';
import { UI_FONT } from '../ui/Button';
import { ParallaxBackground } from '../ui/ParallaxBackground';


/** Mapa interativo: 8 mundos, 4 fases cada, com bloqueios, estrelas e progresso geral. */
export class WorldSelectScene extends Phaser.Scene {
  private bg!: ParallaxBackground;
  private selected = '1-1';
  private nodes = new Map<string, { ring: Phaser.GameObjects.Graphics; x: number; y: number }>();
  private cursor!: Phaser.GameObjects.Graphics;
  private hero!: Phaser.GameObjects.Image;
  private heroPlaced = false;

  constructor() {
    super(SCENE_KEYS.WorldSelect);
  }

  create(): void {
    this.nodes.clear();
    this.heroPlaced = false;
    const save = saveManager.data;
    this.bg = new ParallaxBackground(this, OLIVEIRAS_LAYERS);
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x0b1620, 0.62).setOrigin(0, 0).setDepth(-50);
    const style = (size: number, color: string = PALETTE.creme): Phaser.Types.GameObjects.Text.TextStyle => ({
      fontFamily: UI_FONT,
      fontStyle: 'bold',
      fontSize: `${size}px`,
      color,
      stroke: PALETTE.contorno,
      strokeThickness: Math.max(3, Math.round(size / 6)),
    });
    this.add.text(GAME_WIDTH / 2, 44, 'MAPA DE MUNDOS', style(46, PALETTE.douradoAurora)).setOrigin(0.5);
    const done = save.completedLevels.length;
    this.add
      .text(GAME_WIDTH / 2, 88, `Fases concluídas: ${done}/32   •   Estrelas: ${totalStars(save)}/${MAX_STARS}   •   Mundos abertos: ${save.unlockedWorlds}/8`, style(20))
      .setOrigin(0.5);

    // Ilhas dos mundos (fundo colorido + nome).
    WORLDS.forEach((info, i) => {
      const open = info.world <= save.unlockedWorlds;
      const row = i < 4 ? 0 : 1;
      const col = row === 0 ? i : 7 - i;
      const x = 30 + col * MAP_BLOCK_W;
      const y = MAP_TOP + row * MAP_ROW_H;
      const g = this.add.graphics().setDepth(-30);
      g.fillStyle(0x000000, 0.25).fillRoundedRect(x + 4, y + 8, MAP_BLOCK_W - 20, 236, 30);
      g.fillStyle(open ? info.bgTint : 0x55606b, open ? 0.42 : 0.3).fillRoundedRect(x, y, MAP_BLOCK_W - 20, 236, 30);
      g.lineStyle(4, open ? info.bgTint : 0x55606b, 0.9).strokeRoundedRect(x, y, MAP_BLOCK_W - 20, 236, 30);
      this.add.text(x + (MAP_BLOCK_W - 20) / 2, y + 26, `${info.world} · ${info.name}`, { ...style(19, open ? PALETTE.creme : '#8a97a3'), wordWrap: { width: MAP_BLOCK_W - 40 }, align: 'center' }).setOrigin(0.5).setDepth(-20);
      const boss = BOSSES[BOSS_BY_WORLD[info.world - 1] ?? 'gronk'];
      this.add.text(x + (MAP_BLOCK_W - 20) / 2, y + 214, open ? `Chefão: ${boss.name}` : '🔒 Bloqueado', style(16, open ? PALETTE.laranja : '#8a97a3')).setOrigin(0.5).setDepth(-20);
    });

    // Trilha: um caminho contínuo pelas 32 fases.
    const trail = this.add.graphics().setDepth(-10);
    const order: string[] = [];
    for (let w = 1; w <= 8; w++) for (let st = 1; st <= 4; st++) order.push(`${w}-${st}`);
    for (let i = 1; i < order.length; i++) {
      const a = mapNodePosition(Number(order[i - 1]![0]), Number(order[i - 1]![2]));
      const b = mapNodePosition(Number(order[i]![0]), Number(order[i]![2]));
      const reached = isLevelUnlocked(save, order[i]!);
      trail.lineStyle(14, 0x2a1f12, reached ? 0.9 : 0.4).lineBetween(a.x, a.y, b.x, b.y);
      trail.lineStyle(8, reached ? 0xf0dca8 : 0x8d8470, reached ? 1 : 0.55).lineBetween(a.x, a.y, b.x, b.y);
    }

    // Fases (nós na trilha). O castelo do chefão é maior.
    for (let world = 1; world <= 8; world++) {
      for (let stage = 1; stage <= 4; stage++) {
        const id = `${world}-${stage}`;
        const unlocked = isLevelUnlocked(save, id);
        const completed = save.completedLevels.includes(id);
        const { x: nx, y: ny } = mapNodePosition(world, stage);
        const node = this.add.graphics();
        const color = !unlocked ? 0x3b4650 : completed ? 0x43b649 : stage === 4 ? 0xe0453a : 0xf28b36;
        const r = stage === 4 ? 27 : 23;
        if (stage === 4) {
          // mini castelo
          node.fillStyle(0x1b2a3a, 1).fillRoundedRect(nx - r - 4, ny - r - 4, (r + 4) * 2, (r + 4) * 2, 8);
          node.fillStyle(color, 1).fillRoundedRect(nx - r, ny - r, r * 2, r * 2, 6);
          node.fillStyle(0x1b2a3a, 1).fillRect(nx - r, ny - r - 9, 9, 10).fillRect(nx - 4, ny - r - 9, 9, 10).fillRect(nx + r - 9, ny - r - 9, 9, 10);
        } else {
          node.fillStyle(0x1b2a3a, 1).fillCircle(nx, ny, r + 4);
          node.fillStyle(color, 1).fillCircle(nx, ny, r);
          node.fillStyle(0xffffff, 0.2).fillEllipse(nx - 4, ny - 9, 26, 10);
        }
        this.add.text(nx, ny, stage === 4 ? 'B' : String(stage), style(24, unlocked ? PALETTE.creme : '#7b8794')).setOrigin(0.5);
        const stars = save.stars[id] ?? 0;
        this.add.text(nx, ny + 40, unlocked ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '', style(14, PALETTE.douradoAurora)).setOrigin(0.5);
        if (unlocked) {
          const hit = this.add.circle(nx, ny, 32, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
          hit.on('pointerover', () => this.select(id));
          hit.on('pointerdown', () => this.play(id));
        }
        this.nodes.set(id, { ring: node, x: nx, y: ny });
      }
    }

    // Zion na trilha, andando até a fase escolhida.
    this.hero = this.add.image(0, 0, 'zion-idle-0').setOrigin(0.5, 1).setScale(0.8).setDepth(20);

    this.cursor = this.add.graphics().setDepth(10);
    this.selected = suggestedLevel(save);
    this.select(this.selected);

    this.add.text(GAME_WIDTH / 2, GAME_HEIGHT - 22, '← → ↑ ↓ escolher   •   Enter jogar   •   Esc voltar ao menu', style(19)).setOrigin(0.5, 1);
    const kb = this.input.keyboard;
    kb?.on('keydown-LEFT', () => this.move(-1, 0));
    kb?.on('keydown-RIGHT', () => this.move(1, 0));
    kb?.on('keydown-UP', () => this.move(0, -1));
    kb?.on('keydown-DOWN', () => this.move(0, 1));
    kb?.on('keydown-ENTER', () => this.play(this.selected));
    kb?.on('keydown-SPACE', () => this.play(this.selected));
    kb?.on('keydown-ESC', () => this.scene.start(SCENE_KEYS.Menu));
  }

  /** Move a seleção para a fase aberta mais próxima na direção pedida. */
  private move(dx: number, dy: number): void {
    const save = saveManager.data;
    const cur = this.nodes.get(this.selected);
    if (!cur) return;
    let best: string | null = null;
    let bestScore = Infinity;
    for (const [id, n] of this.nodes) {
      if (id === this.selected || !isLevelUnlocked(save, id)) continue;
      const vx = n.x - cur.x;
      const vy = n.y - cur.y;
      const along = vx * dx + vy * dy;
      if (along <= 4) continue;
      const across = Math.abs(dx !== 0 ? vy : vx);
      const score = along + across * 2.2;
      if (score < bestScore) {
        bestScore = score;
        best = id;
      }
    }
    if (best) this.select(best);
  }

  private select(id: string): void {
    this.selected = id;
    const n = this.nodes.get(id);
    if (!n) return;
    this.cursor.clear();
    this.cursor.lineStyle(5, 0xf7c948, 1).strokeCircle(n.x, n.y, 33);
    this.cursor.lineStyle(2, 0xffffff, 0.8).strokeCircle(n.x, n.y, 37);
    // Zion caminha até o nó (pulinhos no caminho).
    this.tweens.killTweensOf(this.hero);
    if (!this.heroPlaced) {
      this.hero.setPosition(n.x, n.y - 14);
      this.heroPlaced = true;
    } else {
      this.tweens.add({ targets: this.hero, x: n.x, y: n.y - 14, duration: 320, ease: 'Sine.easeInOut' });
    }
  }

  private play(id: string): void {
    if (!isLevelUnlocked(saveManager.data, id) || !LEVELS[id]) return;
    this.scene.start(SCENE_KEYS.Game, { levelId: id });
  }

  override update(time: number): void {
    this.bg.update(time * 0.05, time);
  }
}
