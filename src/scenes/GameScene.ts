import { captureCarry, carryFor, type CarryEntry } from '../systems/carry';
import { PowerFx } from '../game/PowerFx';
import { flagPoints, StompCombo } from '../systems/combo';
import { nextPowerDrop } from '../systems/powerDrop';
import Phaser from 'phaser';
import { layersForTheme } from '../art/backgroundArt';
import { BESOURO_CONFIG, CogumeloSombrio, OURICO_CONFIG, TATU_CONFIG } from '../entities/enemies/CogumeloSombrio';
import { MorcegoCristal } from '../entities/enemies/MorcegoCristal';
import { CorvoUmbral } from '../entities/enemies/CorvoUmbral';
import { BalaCanhao } from '../entities/enemies/BalaCanhao';
import { fireBarBalls, fireBarHits } from '../systems/hazards';
import { PlantaCarnivora } from '../entities/enemies/PlantaCarnivora';
import { shellContact, shellKillPoints } from '../systems/shell';
import type { Enemy } from '../entities/enemies/Enemy';
import { BossFight } from '../game/BossFight';
import { worldInfo } from '../levels/generator';
import { CHARACTERS } from '../entities/characters/characters';
import { Player } from '../entities/characters/Player';
import { buildLevel, type BuiltLevel, type CheckpointObject, type WarpPoint, type SpringObject } from '../game/LevelBuilder';
import { HEADROOM, DEPTH, GAME_HEIGHT, GAME_WIDTH, PALETTE, PX, SCENE_KEYS, TILE } from '../game/constants';
import { saveManager } from '../game/saveStore';
import { FIRST_LEVEL_ID, LEVELS, nextLevelId } from '../levels';
import { computeStars } from '../systems/worldMap';
import { isBreakable, TileGrid } from '../levels/TileGrid';
import { FLYING_ENEMIES, type LevelData } from '../levels/types';
import { GoalTracker, cameraFocusX, charactersFor, clampToView, nearestAlive, resolveDeath, type GameMode } from '../systems/coop';
import { CombinedControls, GamepadControls, KeyboardControls, INPUT_PROFILES } from '../systems/input';
import { MusicPlayer } from '../systems/music';
import { ZION_PARAMS } from '../systems/movement';
import { POWERS } from '../systems/powers';
import { GameProgress } from '../systems/progress';
import { Sfx } from '../systems/sfx';
import { createButton, UI_FONT } from '../ui/Button';
import { ParallaxBackground } from '../ui/ParallaxBackground';
import { HUD_EVENT, LEVEL_INTRO_EVENT, type HudSnapshot } from './UIScene';

interface GameSceneData {
  levelId?: string;
  /** Tamanho e poder que os jogadores trazem da fase anterior. */
  carry?: CarryEntry[];
}

const COIN_SCORE = 50;
const STOMP_SCORE = 100;
const BOSS_SCORE = 2000;
const TIME_BONUS_PER_SECOND = 10;
const RESPAWN_DELAY_MS = 1400;
const ITEM_SCORE = 200;
const BRICK_SCORE = 20;
const FIREBALL_SPEED = 560;
/** Distância horizontal entre os personagens ao começar e ao renascer no checkpoint. */
const PLAYER_SPACING = 56;
/** O mundo tem uma única gravidade (a mesma para todos os personagens). */
const WORLD_GRAVITY = ZION_PARAMS.gravity;

interface SafeSpot {
  x: number;
  bottom: number;
}

/** Cena principal: monta a fase a partir dos dados e coordena as regras de jogo (1 ou 2 jogadores). */
export class GameScene extends Phaser.Scene {
  private level!: LevelData;
  private grid!: TileGrid;
  private built!: BuiltLevel;
  /** Região da câmera: a fase principal (-1) ou o índice de uma sala secreta. */
  private region = -1;
  private warping = false;
  private mode: GameMode = 'solo';
  private players: Player[] = [];
  private enemies: Enemy[] = [];
  private bossFight?: BossFight;
  private startCarry?: CarryEntry[];
  private carryOut: CarryEntry[] = [];
  private goalOpen = true;
  private progress!: GameProgress;
  private sfx!: Sfx;
  private music!: MusicPlayer;
  private bg!: ParallaxBackground;
  private dustEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparkEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private fireballs!: Phaser.Physics.Arcade.Group;
  private emberEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
  private powerFx: PowerFx[] = [];
  private combos = new Map<string, StompCombo>();
  private flagBonus = 0;
  private items!: Phaser.Physics.Arcade.Group;
  private camTarget!: Phaser.GameObjects.Zone;

  private platformClock = 0;
  /** Jogadores que pisaram numa plataforma móvel neste quadro (marcado pelo colisor). */
  private riding = new Set<Player>();
  private goal = new GoalTracker();
  private lastSafe = new Map<Player, SafeSpot>();
  private lookAhead = 0;
  private timeLeft = 0;
  private elapsed = 0;
  private finished = false;
  private fading = false;
  private gameOverShown = false;
  /** Mortes simultâneas (tempo esgotado) que não custam vida extra à equipe. */
  private freeDeaths = 0;
  private bumpedThisFrame = false;
  private checkpoint: SafeSpot = { x: 0, bottom: 0 };

  constructor() {
    super(SCENE_KEYS.Game);
  }

  /** Jogador 1 (Zion). Atalho usado no modo individual e pelos scripts de validação. */
  private get player(): Player {
    return this.players[0]!;
  }

  create(data: GameSceneData): void {
    this.startCarry = data.carry;
    this.level = LEVELS[data.levelId ?? FIRST_LEVEL_ID] ?? LEVELS[FIRST_LEVEL_ID]!;
    this.grid = new TileGrid(this.level);
    this.progress = new GameProgress();
    this.sfx = new Sfx(this);
    this.sfx.muted = saveManager.data.settings.muted;
    this.music = new MusicPlayer(this);
    this.music.muted = this.sfx.muted;
    this.music.play(worldInfo(this.level.world).theme, this.level.boss !== undefined);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.music.stop());
    this.mode = saveManager.data.mode;
    this.timeLeft = this.level.timeLimit;
    this.elapsed = 0;
    this.finished = false;
    this.fading = false;
    this.gameOverShown = false;
    this.freeDeaths = 0;
    this.enemies = [];
    this.bossFight = undefined;
    this.goalOpen = true;
    this.players = [];
    this.combos = new Map();
    this.flagBonus = 0;
    this.powerFx = [];
    this.lastSafe = new Map();
    this.goal = new GoalTracker();
    this.lookAhead = 0;
    this.platformClock = 0;
    this.riding = new Set();
    this.bumpedThisFrame = false;
    this.region = -1;
    this.warping = false;

    const worldW = this.level.widthTiles * TILE;
    const worldH = this.level.heightTiles * TILE;
    this.physics.world.setBounds(0, -HEADROOM, worldW, worldH + HEADROOM, true, true, true, false);

    const theme = worldInfo(this.level.world);
    this.bg = new ParallaxBackground(this, layersForTheme(this.level.theme));
    if (this.level.water) {
      this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x1d7fd6, 0.3).setOrigin(0, 0).setScrollFactor(0).setDepth(DEPTH.fx + 5);
      this.time.addEvent({
        delay: 450,
        loop: true,
        callback: () => {
          const cam = this.cameras.main;
          this.bubbles(cam.scrollX + Phaser.Math.Between(40, GAME_WIDTH - 40), cam.scrollY + GAME_HEIGHT - 20);
        },
      });
    }
    this.bg.setTint(theme.bgTint);
    this.built = buildLevel(this, this.level, this.grid);
    this.checkpoint = { ...this.built.spawn };

    this.dustEmitter = this.add
      .particles(0, 0, 'dust', {
        speed: { min: 40 * PX, max: 120 * PX },
        angle: { min: 195, max: 345 },
        lifespan: 380,
        scale: { start: 0.9, end: 0 },
        alpha: { start: 0.8, end: 0 },
        gravityY: 260,
        emitting: false,
      })
      .setDepth(DEPTH.fx);
    this.emberEmitter = this.add
      .particles(0, 0, 'ember', {
        speed: { min: 10 * PX, max: 70 * PX },
        angle: { min: 200, max: 340 },
        lifespan: 420,
        scale: { start: 1.1, end: 0 },
        alpha: { start: 1, end: 0 },
        gravityY: -120,
        blendMode: 'ADD',
        emitting: false,
      })
      .setDepth(DEPTH.fx);
    this.sparkEmitter = this.add
      .particles(0, 0, 'spark', {
        speed: { min: 70 * PX, max: 210 * PX },
        angle: { min: 0, max: 360 },
        lifespan: 520,
        scale: { start: 0.9, end: 0 },
        alpha: { start: 1, end: 0 },
        rotate: { min: 0, max: 360 },
        emitting: false,
      })
      .setDepth(DEPTH.fx);

    this.fireballs = this.physics.add.group({ allowGravity: true });
    this.items = this.physics.add.group({ allowGravity: false });

    charactersFor(this.mode).forEach((id, i) => {
      const controls = new CombinedControls([
        new KeyboardControls(this, i === 0 ? INPUT_PROFILES.player1 : INPUT_PROFILES.player2),
        new GamepadControls(i),
      ]);
      const player = new Player(this, this.built.spawn.x + i * PLAYER_SPACING, this.built.spawn.bottom, controls, CHARACTERS[id]);
      player.on('jump', () => {
        this.sfx.play('jump');
        this.puff(player.x, player.arcadeBody.bottom, 3);
      });
      player.swimming = this.level.water === true;
      player.on('airjump', () => {
        this.sfx.play(player.swimming ? 'jump' : 'airjump');
        if (player.swimming) {
          this.bubbles(player.x, player.y - 10);
          return;
        }
        this.puff(player.x, player.arcadeBody.bottom, 5);
        this.sparkEmitter.explode(4, player.x, player.arcadeBody.bottom);
      });
      player.on('grow', () => {
        this.sfx.play('grow');
        this.sparkEmitter.explode(14, player.x, player.y);
      });
      player.on('land', () => {
        this.sfx.play('land');
        this.puff(player.x, player.arcadeBody.bottom, 6);
      });
      player.on('skid', () => this.puff(player.x, player.arcadeBody.bottom, 2));
      player.on('hurt', () => this.sfx.play('hurt'));
      player.on('fire', () => this.shootFireball(player));
      player.on('died', () => this.onPlayerDied(player));
      const carried = carryFor(this.startCarry, id);
      if (carried) player.restore(carried.hp, carried.power);
      this.players.push(player);
      this.powerFx.push(new PowerFx(this, player, this.sparkEmitter));
    });

    this.physics.add.collider(this.fireballs, this.built.solids, (f) => this.onFireballSolid(f as Phaser.Physics.Arcade.Sprite));
    this.physics.add.collider(
      this.items,
      this.built.solids,
      (i) => this.onItemSolid(i as Phaser.Physics.Arcade.Sprite),
      (i) => (i as Phaser.Physics.Arcade.Sprite).getData('ready') === true,
    );

    for (const spec of this.level.enemies) {
      const cx = (spec.x + 0.5) * TILE;
      let enemy: Enemy;
      if (spec.kind === 'corvo-umbral') enemy = new CorvoUmbral(this, cx, (spec.y + 0.5) * TILE);
      else if (spec.kind === 'ourico-cristal') enemy = new CogumeloSombrio(this, cx, (spec.y + 1) * TILE, OURICO_CONFIG);
      else if (spec.kind === 'morcego-cristal') enemy = new MorcegoCristal(this, cx, (spec.y + 0.5) * TILE, spec.x);
      else if (spec.kind === 'besouro-saltador') enemy = new CogumeloSombrio(this, cx, (spec.y + 1) * TILE, BESOURO_CONFIG);
      else if (spec.kind === 'tatu-couracado') enemy = new CogumeloSombrio(this, cx, (spec.y + 1) * TILE, TATU_CONFIG);
      else enemy = new CogumeloSombrio(this, cx, (spec.y + 1) * TILE);
      this.enemies.push(enemy);
      if (!FLYING_ENEMIES.includes(spec.kind)) this.physics.add.collider(enemy as unknown as Phaser.Physics.Arcade.Sprite, this.built.solids);
      for (const player of this.players) this.physics.add.overlap(player, enemy as unknown as Phaser.Physics.Arcade.Sprite, () => this.onEnemyTouch(player, enemy));
    }

    for (const plat of this.built.falling) plat.onShake = () => this.sfx.play('crumble');

    // Plantas Carnívoras nos canos marcados.
    this.level.pipes.forEach((pipe, i) => {
      if (!pipe.plant) return;
      const plant = new PlantaCarnivora(this, (pipe.x + 1) * TILE, (this.level.groundRow - pipe.h) * TILE, (i * 1.37) % 3);
      this.enemies.push(plant);
      for (const player of this.players) this.physics.add.overlap(player, plant, () => this.onEnemyTouch(player, plant));
    });

    for (const player of this.players) {
      for (const mover of this.built.movers) this.physics.add.collider(player, mover, () => this.riding.add(player));
      for (const plat of this.built.falling) this.physics.add.collider(player, plat, () => {
        plat.steppedOn = true;
        this.riding.add(player);
      });
      this.physics.add.overlap(player, this.items, (_p, i) => this.collectItem(player, i as Phaser.Physics.Arcade.Sprite));
      this.physics.add.collider(player, this.built.solids, (_p, tile) => this.onSolidTouch(player, tile as Phaser.Physics.Arcade.Sprite));
      this.physics.add.collider(
        player,
        this.built.hidden,
        (_p, tile) => this.onHiddenTouch(player, tile as Phaser.Physics.Arcade.Sprite),
        (_p, tile) => this.hiddenSolidFor(player, tile as Phaser.Physics.Arcade.Sprite),
      );
      for (const spring of this.built.springs) this.physics.add.overlap(player, spring.zone, () => this.onSpring(player, spring));
      this.physics.add.overlap(player, this.built.coins, (_p, coin) => this.collectCoin(player, coin as Phaser.Physics.Arcade.Sprite));
      this.physics.add.overlap(player, this.built.spikes, (_p, spike) => {
        if (!player.dead) player.takeHit((spike as Phaser.Physics.Arcade.Sprite).x);
      });
      for (const cp of this.built.checkpoints) {
        this.physics.add.overlap(player, cp.zone, () => this.activateCheckpoint(cp, player));
      }
      this.physics.add.overlap(player, this.built.goalZone, () => this.onGoal(player));
    }

    if (this.level.boss) {
      this.goalOpen = false;
      for (const visual of this.built.goalVisuals) visual.setVisible(false);
      this.bossFight = new BossFight(this, this.level.boss, this.built.solids, this.players, {
        onHit: () => {
          this.sfx.play('stomp');
          this.cameras.main.shake(160, 0.004);
          this.progress.addScore(STOMP_SCORE);
        },
        onWall: () => {
          this.sfx.play('bump');
          this.cameras.main.shake(260, 0.008);
        },
        onDefeated: () => this.onBossDefeated(),
        onSfx: (name) => this.sfx.play(name),
      }, { widthTiles: this.level.widthTiles, groundRow: this.level.groundRow });
    }

    // A câmera segue um ponto invisível: o jogador (solo) ou o meio entre os dois (cooperativo).
    this.camTarget = this.add.zone(this.player.x, GAME_HEIGHT / 2, 1, 1);
    const cam = this.cameras.main;
    cam.setBounds(0, -HEADROOM, (this.level.mainWidthTiles ?? this.level.widthTiles) * TILE, worldH + HEADROOM);
    cam.setBackgroundColor('#6EC3F0');
    cam.startFollow(this.camTarget, true, 0.12, 0.2);
    cam.setScroll(0, 0);
    cam.fadeIn(350, 16, 32, 44);

    this.input.keyboard?.on('keydown-P', () => this.pause());
    this.input.keyboard?.on('keydown-ESC', () => this.pause());
    this.input.keyboard?.on('keydown-F', () => this.scale.toggleFullscreen());
    this.input.keyboard?.on('keydown-M', () => {
      this.sfx.muted = !this.sfx.muted;
      this.music.setMuted(this.sfx.muted);
      saveManager.setMuted(this.sfx.muted);
    });

    this.scene.launch(SCENE_KEYS.UI);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.scene.stop(SCENE_KEYS.UI));
    this.time.delayedCall(120, () => this.game.events.emit(LEVEL_INTRO_EVENT, this.level.id, this.level.name));
  }

  override update(time: number, delta: number): void {
    const dt = Math.min(delta / 1000, 0.05);
    const cam = this.cameras.main;
    this.bumpedThisFrame = false;

    this.platformClock += dt;
    for (const mover of this.built.movers) mover.follow(this.platformClock, dt);
    for (const p of this.players) {
      p.update(dt, time);
      if (p.onGround) this.combos.get(p.def.id)?.reset();
    }

    const view = { scrollX: cam.scrollX, viewWidth: GAME_WIDTH, marginLeft: 6, marginRight: 6 };
    for (const p of this.players) {
      if (p.dead || p.victory || this.finished) continue;
      // Ninguém sai pela esquerda da tela; no cooperativo também não se foge pela direita.
      const body = p.arcadeBody;
      const fit = clampToView(body.x, body.width, view, this.players.length > 1);
      if (fit.clamped !== 0) {
        body.x = fit.x;
        if ((fit.clamped < 0 && body.velocity.x < 0) || (fit.clamped > 0 && body.velocity.x > 0)) body.setVelocityX(0);
      }
      // Não guarda como ponto seguro o que está sobre plataforma móvel (ela se afasta).
      if (p.onGround && !this.riding.has(p)) this.lastSafe.set(p, { x: p.x, bottom: body.bottom });
      if (p.y > GAME_HEIGHT + 140) p.kill();
    }

    if (!this.finished && this.players.some((p) => !p.dead && !p.victory)) {
      this.elapsed += dt;
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft === 0) this.onTimeUp();
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      if (!enemy) continue;
      if (!enemy.active) {
        this.enemies.splice(i, 1);
        continue;
      }
      const target = this.players[nearestAlive(enemy.x, this.players)];
      const alive = enemy.tick(this.grid, target?.x ?? enemy.x, target?.y ?? enemy.y, target !== undefined, cam.scrollX + GAME_WIDTH / 2);
      if (!alive) {
        enemy.destroy();
        this.enemies.splice(i, 1);
      }
    }

    this.bossFight?.step(dt, this.players);
    this.riding.clear();
    this.updateWarps();
    this.updateRegion();
    this.updateCamera(dt);
    this.updateFireballs(time);
    for (const fx of this.powerFx) fx.update(time);
    this.updateShellKills();
    this.updateHazards(dt, time);
    this.bg.update(cam.scrollX, time);
    this.emitHud();
  }

  /** ↓ sobre um cano ou diante de uma porta leva a equipe para o destino. */
  private updateWarps(): void {
    if (this.warping || this.finished || this.built.warps.length === 0) return;
    for (const p of this.players) {
      if (p.dead || p.victory || !p.downPressed) continue;
      const bottom = p.feetY;
      const warp = this.built.warps.find((w) => Math.abs(p.x - w.x) <= w.halfW && Math.abs(bottom - w.feetY) <= 8);
      if (warp) {
        this.startWarp(warp);
        return;
      }
    }
  }

  private startWarp(warp: WarpPoint): void {
    this.warping = true;
    const team = this.players.filter((p) => !p.dead && !p.victory);
    this.sfx.play('warp');
    for (const p of team) {
      p.locked = true;
      p.arcadeBody.setVelocity(0, 0);
      this.tweens.add({ targets: p, alpha: 0, y: warp.kind === 'cano' ? p.y + 36 * PX : p.y, duration: 220 });
    }
    const cam = this.cameras.main;
    this.time.delayedCall(200, () => cam.fadeOut(160, 16, 32, 44));
    this.time.delayedCall(380, () => {
      team.forEach((p, i) => {
        if (p.dead) return;
        p.teleport(warp.toX + i * PLAYER_SPACING, warp.toBottom);
        p.locked = false;
        this.lastSafe.set(p, { x: p.x, bottom: warp.toBottom });
      });
      this.updateRegion(true);
      cam.fadeIn(220, 16, 32, 44);
      this.warping = false;
    });
  }

  /** Troca os limites da câmera quando a equipe está numa sala secreta (ou volta à fase). */
  private updateRegion(snap = false): void {
    const lead = this.players.find((p) => !p.dead && !p.victory);
    if (!lead || this.level.rooms.length === 0) return;
    const col = lead.x / TILE;
    const idx = this.level.rooms.findIndex((r) => col >= r.x && col < r.x + r.w);
    if (idx === this.region && !snap) return;
    this.region = idx;
    const room = idx >= 0 ? this.level.rooms[idx] : undefined;
    const x0 = room ? room.x * TILE : 0;
    const x1 = room ? (room.x + room.w) * TILE : (this.level.mainWidthTiles ?? this.level.widthTiles) * TILE;
    const cam = this.cameras.main;
    cam.setBounds(x0, -HEADROOM, x1 - x0, this.level.heightTiles * TILE + HEADROOM);
    this.camTarget.setPosition(lead.x, GAME_HEIGHT / 2);
    cam.setScroll(Math.min(Math.max(lead.x - GAME_WIDTH / 2, x0), x1 - GAME_WIDTH), 0);
  }

  private updateCamera(dt: number): void {
    const focus = cameraFocusX(this.players.map((p) => ({ x: p.x, dead: p.dead, reachedGoal: p.victory })));
    // Câmera vertical: parada no chão; sobe quando alguém está alto (escadaria, torres, nuvens).
    const alive = this.players.filter((p) => !p.dead);
    if (alive.length > 0) {
      const top = Math.min(...alive.map((p) => p.y));
      this.camTarget.y = Math.min(GAME_HEIGHT / 2, top - 70);
    }
    if (focus !== null) this.camTarget.x = focus;
    // Olha um pouco à frente na direção do movimento (média dos jogadores em jogo).
    const moving = this.players.filter((p) => !p.dead && !p.victory);
    const looks = moving.map((p) => (Math.abs(p.arcadeBody.velocity.x) > 40 ? p.facing * 90 : 0));
    const targetLook = looks.length > 0 ? looks.reduce((a, b) => a + b, 0) / looks.length : 0;
    this.lookAhead += (targetLook - this.lookAhead) * Math.min(1, dt * 3);
    this.cameras.main.setFollowOffset(-this.lookAhead, 0);
  }

  /** Tempo esgotado: todos os jogadores em jogo perdem, mas a equipe gasta uma única vida. */
  private onTimeUp(): void {
    const victims = this.players.filter((p) => !p.dead && !p.victory);
    this.freeDeaths = victims.length - 1;
    victims.forEach((p) => p.kill());
    this.freeDeaths = 0;
  }

  private emitHud(): void {
    const snapshot: HudSnapshot = {
      lives: this.progress.lives,
      coins: this.progress.coins,
      score: this.progress.score,
      timeLeft: this.timeLeft,
      levelId: this.level.id,
      levelName: this.level.name,
      players: this.players.map((p) => ({
        id: p.def.id,
        hp: p.vitality.hp,
        maxHp: p.vitality.maxHp,
        power: p.powers.current,
        timed: p.timed.id ? { id: p.timed.id, fraction: p.timed.fraction } : null,
        dead: p.dead,
      })),
    };
    this.game.events.emit(HUD_EVENT, snapshot);
  }

  private puff(x: number, y: number, count: number): void {
    this.dustEmitter.explode(count, x, y);
  }

  private onSolidTouch(player: Player, tile: Phaser.Physics.Arcade.Sprite): void {
    const kind = tile.getData('kind') as string | undefined;
    if ((kind !== 'brick' && kind !== 'surprise') || this.bumpedThisFrame) return;
    if (!player.arcadeBody.touching.up || tile.getData('bumping') === true) return;
    this.bumpedThisFrame = true;
    if (kind !== 'brick') {
      tile.setData('bumping', true);
      this.tweens.add({
        targets: tile,
        y: tile.y - 11 * PX,
        duration: 80,
        yoyo: true,
        onComplete: () => tile.setData('bumping', false),
      });
    }
    if (kind === 'brick') {
      this.breakBrick(tile);
      return;
    }
    if (kind === 'surprise') {
      tile.setTexture('tile-used');
      tile.setData('kind', 'used');
      const reward = (tile.getData('reward') as string | undefined) ?? 'coin';
      if (reward === 'moedas') {
        // Bloco de várias moedas: continua ativo até acabarem.
        const left = ((tile.getData('coinsLeft') as number | undefined) ?? 6) - 1;
        tile.setData('coinsLeft', left);
        this.popCoin(tile.x, tile.y - TILE);
        if (left > 0) {
          tile.setTexture('tile-surprise');
          tile.setData('kind', 'surprise');
        }
        return;
      }
      this.giveBlockReward(player, tile, reward);
    }
  }

  /** Entrega o prêmio de um bloco (surpresa ou escondido). */
  private giveBlockReward(player: Player, tile: Phaser.Physics.Arcade.Sprite, reward: string): void {
    if (reward === 'coin') this.popCoin(tile.x, tile.y - TILE);
    else if (reward === 'vida') this.spawnItem('vida', tile.x, tile.y);
    else {
      // Bloco de poder entrega o próximo que falta para quem bateu (fruta → flor); quem já tem tudo ganha moeda.
      const kind = reward === 'heart' || reward === 'estrela' || reward === 'asas' ? reward : nextPowerDrop({ isBig: player.isBig, hasFire: player.powers.current !== null });
      if (kind === 'coin') this.popCoin(tile.x, tile.y - TILE);
      else this.spawnItem(kind, tile.x, tile.y);
    }
  }

  /** Bloco escondido só é sólido para quem vem de baixo subindo (ou depois de revelado). */
  private hiddenSolidFor(player: Player, tile: Phaser.Physics.Arcade.Sprite): boolean {
    if (tile.getData('revealed') === true) return true;
    const pb = player.arcadeBody;
    return pb.velocity.y < 0 && pb.prev.y > tile.y;
  }

  private onHiddenTouch(player: Player, tile: Phaser.Physics.Arcade.Sprite): void {
    if (tile.getData('revealed') === true || !player.arcadeBody.touching.up) return;
    tile.setData('revealed', true);
    tile.setVisible(true).setTexture('tile-used');
    this.tweens.add({ targets: tile, y: tile.y - 11 * PX, duration: 80, yoyo: true });
    const reward = (tile.getData('reward') as string | undefined) ?? 'vida';
    this.giveBlockReward(player, tile, reward);
  }

  /** Trampolim: cair por cima lança o jogador bem alto. */
  private onSpring(player: Player, spring: SpringObject): void {
    const pb = player.arcadeBody;
    if (player.dead || pb.velocity.y <= 0 || pb.bottom > spring.top + 22 * PX) return;
    player.launch(1.45);
    spring.sprite.setTexture('spring-1');
    this.time.delayedCall(140, () => spring.sprite.setTexture('spring-0'));
    this.sfx.play('spring');
    this.puff(spring.x, spring.top + 30 * PX, 4);
  }

  /** Pisão com combo: pontos crescentes e vida extra no fim da escada. */
  private stompReward(player: Player, x: number, y: number): void {
    let combo = this.combos.get(player.def.id);
    if (!combo) {
      combo = new StompCombo();
      this.combos.set(player.def.id, combo);
    }
    const r = combo.stomp();
    if (r.life) {
      this.progress.lives += 1;
      this.floatText(x, y - 10, '1UP', '#7CFF8A');
      this.sfx.play('life');
    } else {
      this.progress.addScore(r.points);
      this.floatText(x, y - 10, String(r.points), r.points >= 800 ? '#FFD84A' : '#FFFFFF');
      if (combo.length > 1) this.sfx.play('combo');
    }
  }

  private floatText(x: number, y: number, text: string, color = '#FFFFFF'): void {
    const t = this.add
      .text(x, y, text, { fontFamily: 'sans-serif', fontSize: '26px', fontStyle: 'bold', color, stroke: '#16202b', strokeThickness: 5 })
      .setOrigin(0.5, 1)
      .setDepth(DEPTH.fx + 2);
    this.tweens.add({ targets: t, y: y - 60, alpha: 0, duration: 900, ease: 'Quad.easeOut', onComplete: () => t.destroy() });
  }

  /** Tijolo atingido por baixo: quebra, solta estilhaços, dá pontos e derruba inimigos que estavam em cima. */
  private breakBrick(tile: Phaser.Physics.Arcade.Sprite): void {
    const col = tile.getData('col') as number;
    const row = tile.getData('row') as number;
    if (!isBreakable(this.grid.kindAt(col, row))) return;
    const x = tile.x;
    const top = tile.y - TILE / 2;
    this.grid.removeCell(col, row);
    tile.destroy();
    this.progress.addScore(BRICK_SCORE);
    this.sfx.play('break');
    for (const [i, dir] of ([-1, -1, 1, 1] as const).entries()) {
      const shard = this.add.image(x + dir * 12 * PX, tile.y + (i % 2 === 0 ? -10 : 8) * PX, 'brick-shard').setDepth(DEPTH.fx);
      this.tweens.add({ targets: shard, x: shard.x + dir * (50 + i * 12) * PX, angle: dir * 320, duration: 650, ease: 'Quad.easeOut' });
      this.tweens.add({
        targets: shard,
        y: shard.y - (110 - i * 14) * PX,
        duration: 260,
        ease: 'Quad.easeOut',
        yoyo: true,
        onYoyo: () => this.tweens.add({ targets: shard, y: shard.y + 420 * PX, alpha: 0, duration: 420, ease: 'Quad.easeIn', onComplete: () => shard.destroy() }),
      });
    }
    for (const enemy of this.enemies) {
      if (enemy.dead || !enemy.active) continue;
      const eb = enemy.arcadeBody;
      const onTop = Math.abs(eb.bottom - top) < 10 * PX && Math.abs(enemy.x - x) < TILE * 0.75;
      if (onTop) {
        enemy.knockOut(enemy.x >= x ? 1 : -1);
        this.progress.addScore(STOMP_SCORE);
      }
    }
  }

  private popCoin(x: number, y: number): void {
    const coin = this.add.image(x, y + TILE * 0.4, 'coin-0').setDepth(DEPTH.items + 1);
    this.tweens.add({
      targets: coin,
      y: y - TILE * 1.1,
      duration: 380,
      ease: 'Quad.easeOut',
      yoyo: false,
      onComplete: () => {
        this.sparkEmitter.explode(6, coin.x, coin.y);
        coin.destroy();
      },
    });
    this.grantCoin(1);
  }

  private spawnItem(kind: 'flor-de-fogo' | 'heart' | 'grow' | 'estrela' | 'asas' | 'vida', x: number, y: number): void {
    const key = { heart: 'heart-full', grow: 'item-grow', 'flor-de-fogo': 'item-flower', estrela: 'item-star', asas: 'item-wings', vida: 'item-1up' }[kind];
    const item = this.items.create(x, y, key) as Phaser.Physics.Arcade.Sprite;
    item.setDepth(DEPTH.tiles - 1);
    item.setData('kind', kind);
    item.setData('ready', false);
    if (kind === 'heart') item.setScale(1.5);
    const body = item.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    this.sfx.play('bump');
    this.tweens.add({
      targets: item,
      y: y - TILE,
      duration: 480,
      ease: 'Sine.easeOut',
      onComplete: () => {
        if (!item.active) return;
        item.setData('ready', true);
        item.setDepth(DEPTH.items + 1);
        body.setAllowGravity(true);
        body.setVelocityX(110 * PX);
      },
    });
  }

  private onItemSolid(item: Phaser.Physics.Arcade.Sprite): void {
    const body = item.body as Phaser.Physics.Arcade.Body;
    if (body.blocked.right || body.touching.right) body.setVelocityX(-110 * PX);
    else if (body.blocked.left || body.touching.left) body.setVelocityX(110 * PX);
  }

  /** Quem encosta primeiro leva o item: poder e coração são individuais, a pontuação é da equipe. */
  private collectItem(player: Player, item: Phaser.Physics.Arcade.Sprite): void {
    if (item.getData('ready') !== true || player.dead || !item.active) return;
    const kind = item.getData('kind') as string;
    this.sparkEmitter.explode(10, item.x, item.y);
    item.destroy();
    this.progress.addScore(ITEM_SCORE);
    this.sfx.play('powerup');
    if (kind === 'heart') {
      player.vitality.heal(1);
      player.grow();
    } else if (kind === 'grow') player.grow();
    else if (kind === 'vida') {
      this.progress.lives += 1;
      this.sfx.play('life');
      this.floatText(item.x, item.y - 20, '1UP', '#7CFF8A');
    } else if (kind === 'estrela') {
      player.timed.collect('estrela');
      this.sfx.play('star');
    } else if (kind === 'asas') {
      player.timed.collect('asas');
      this.sfx.play('wing');
    } else player.powers.collect('flor-de-fogo');
  }

  private shootFireball(owner: Player): void {
    const dir = owner.facing;
    const fb = this.fireballs.create(owner.x + dir * 30 * PX, owner.y + 4 * PX, 'flame-0') as Phaser.Physics.Arcade.Sprite;
    fb.setDepth(DEPTH.items + 2);
    fb.setFlipX(dir === -1);
    fb.play('flame');
    fb.setData('born', this.time.now);
    fb.setData('dir', dir);
    fb.setData('owner', owner);
    const body = fb.body as Phaser.Physics.Arcade.Body;
    body.setSize(26 * PX, 14 * PX);
    body.setGravityY(-WORLD_GRAVITY * 0.55);
    body.setVelocity(dir * FIREBALL_SPEED * PX, 60 * PX);
    this.sfx.play('flame');
  }

  private onFireballSolid(fb: Phaser.Physics.Arcade.Sprite): void {
    const body = fb.body as Phaser.Physics.Arcade.Body;
    if (body.blocked.left || body.blocked.right || body.touching.left || body.touching.right || body.touching.up) {
      this.explodeFireball(fb);
    } else if (body.blocked.down || body.touching.down) {
      body.setVelocityY(-340 * PX);
    }
  }

  private explodeFireball(fb: Phaser.Physics.Arcade.Sprite): void {
    if (!fb.active) return;
    this.sparkEmitter.explode(6, fb.x, fb.y);
    this.emberEmitter.explode(12, fb.x, fb.y);
    this.add.image(fb.x, fb.y, 'burst').setDepth(DEPTH.fx).setScale(0.6).setBlendMode(Phaser.BlendModes.ADD);
    fb.destroy();
  }

  private updateFireballs(time: number): void {
    const cam = this.cameras.main;
    const lifetime = POWERS['flor-de-fogo'].projectileLifetime * 1000;
    const worldH = this.level.heightTiles * TILE;
    for (const child of this.fireballs.getChildren() as Phaser.Physics.Arcade.Sprite[]) {
      if (!child.active) continue;
      const dir = child.getData('dir') as 1 | -1;
      if (time % 3 < 1) this.emberEmitter.explode(1, child.x - dir * 14 * PX, child.y);
      const expired = time - (child.getData('born') as number) > lifetime;
      const outside = child.x < cam.scrollX - 200 || child.x > cam.scrollX + GAME_WIDTH + 200 || child.y > worldH + 100;
      if (expired || outside) {
        this.explodeFireball(child);
        continue;
      }
      const box = child.getBounds();
      if (this.bossFight?.fireHit(box)) {
        this.sfx.play('stomp');
        this.explodeFireball(child);
        continue;
      }
      for (const enemy of this.enemies) {
        if (enemy.dead || !enemy.active) continue;
        if (enemy instanceof PlantaCarnivora && !enemy.dangerous) continue;
        if (Phaser.Geom.Intersects.RectangleToRectangle(box, enemy.getBounds())) {
          enemy.knockOut(dir);
          this.progress.addScore(STOMP_SCORE);
          this.sfx.play('stomp');
          this.explodeFireball(child);
          break;
        }
      }
    }
    // Cada jogador tem o seu próprio limite de bolas de fogo ao mesmo tempo.
    for (const p of this.players) p.activeShots = 0;
    for (const child of this.fireballs.getChildren() as Phaser.Physics.Arcade.Sprite[]) {
      if (!child.active) continue;
      const owner = child.getData('owner') as Player | undefined;
      if (owner) owner.activeShots += 1;
    }
  }

  private grantCoin(value: number): void {
    const result = this.progress.collectCoin(value);
    this.progress.addScore(COIN_SCORE * value);
    this.sfx.play(result.lifeGained ? 'life' : 'coin');
  }

  private collectCoin(player: Player, coin: Phaser.Physics.Arcade.Sprite): void {
    if (!coin.active || player.dead) return;
    coin.disableBody(true, true);
    this.sparkEmitter.explode(5, coin.x, coin.y);
    this.grantCoin(1);
  }

  private onEnemyTouch(player: Player, enemy: Enemy): void {
    if (enemy.dead || player.dead || this.finished) return;
    if (enemy instanceof PlantaCarnivora && !enemy.dangerous) return;
    if (enemy instanceof CogumeloSombrio && enemy.hasShell) {
      this.onShellTouch(player, enemy);
      return;
    }
    if (player.timed.has('estrela')) {
      enemy.knockOut(player.facing);
      this.progress.addScore(STOMP_SCORE);
      this.sfx.play('stomp');
      this.sparkEmitter.explode(8, enemy.x, enemy.y);
      return;
    }
    const pb = player.arcadeBody;
    const eb = enemy.arcadeBody;
    const falling = pb.velocity.y > 40 * PX;
    const fromAbove = pb.bottom - eb.top < eb.height * 0.6;
    if (falling && fromAbove && enemy.stompable) {
      enemy.squash();
      player.bounce();
      this.stompReward(player, enemy.x, eb.top);
      this.sfx.play('stomp');
      this.puff(enemy.x, eb.bottom, 5);
      return;
    }
    player.takeHit(enemy.x);
  }

  /** Contato com o Besouro (andando, casco parado ou casco deslizando). */
  private onShellTouch(player: Player, enemy: CogumeloSombrio): void {
    const pb = player.arcadeBody;
    const eb = enemy.arcadeBody;
    if (player.timed.has('estrela') && enemy.shell === 'walk') {
      enemy.knockOut(player.facing);
      this.progress.addScore(STOMP_SCORE);
      this.sfx.play('stomp');
      this.sparkEmitter.explode(8, enemy.x, enemy.y);
      return;
    }
    const falling = pb.velocity.y > 40 * PX;
    const fromAbove = pb.bottom - eb.top < eb.height * 0.6;
    const how = falling && fromAbove ? 'stomp' : 'side';
    const out = shellContact(enemy.shell, how, enemy.inKickGrace(this.time.now));
    if (out.kick) {
      enemy.kick(enemy.x >= player.x ? 1 : -1, this.time.now);
      this.sfx.play('kick');
    } else if (out.mode === 'idle' && enemy.shell !== 'idle') {
      enemy.toIdleShell();
    }
    if (out.bounce) {
      player.bounce();
      this.stompReward(player, enemy.x, eb.top);
      if (!out.kick) this.sfx.play('stomp');
      this.puff(enemy.x, eb.bottom, 4);
    }
    if (out.hurtPlayer) player.takeHit(enemy.x);
  }

  /** Barras de fogo, canhões e plataformas que caem. */
  private updateHazards(dt: number, time: number): void {
    for (const plat of this.built.falling) plat.step(dt, time);
    const t = this.platformClock;
    for (const bar of this.built.fireBars) {
      const balls = fireBarBalls(bar.spec, t);
      balls.forEach((b, i) => bar.orbs[i]?.setPosition(b.x * TILE, b.y * TILE));
      for (const p of this.players) {
        if (p.dead || p.victory || this.finished) continue;
        const pb = p.arcadeBody;
        const rect = { left: pb.left / TILE, right: pb.right / TILE, top: pb.top / TILE, bottom: pb.bottom / TILE };
        if (fireBarHits(balls, rect)) p.takeHit(bar.orbs[0]?.x ?? p.x);
      }
    }
    const cam = this.cameras.main;
    for (const cannon of this.built.cannons) {
      const onScreen = cannon.sprite.x > cam.scrollX - 60 && cannon.sprite.x < cam.scrollX + GAME_WIDTH + 60;
      if (!onScreen || this.finished) continue;
      cannon.timer -= dt;
      if (cannon.timer > 0) continue;
      cannon.timer = cannon.spec.every;
      const bullet = new BalaCanhao(this, cannon.sprite.x + cannon.spec.dir * TILE * 0.6, cannon.sprite.y, cannon.spec.dir);
      this.enemies.push(bullet);
      for (const p of this.players) this.physics.add.overlap(p, bullet, () => this.onEnemyTouch(p, bullet));
      this.sfx.play('cannon');
      this.puff(bullet.x, bullet.y, 4);
    }
  }

  /** Casco deslizando derruba tudo que encontrar, com pontos crescentes. */
  private updateShellKills(): void {
    for (const shell of this.enemies) {
      if (!(shell instanceof CogumeloSombrio) || !shell.isSlidingShell || shell.dead || !shell.active) continue;
      const box = shell.getBounds();
      for (const other of this.enemies) {
        if (other === shell || other.dead || !other.active) continue;
        if (other instanceof PlantaCarnivora && !other.dangerous) continue;
        if (!Phaser.Geom.Intersects.RectangleToRectangle(box, other.getBounds())) continue;
        other.knockOut(shell.arcadeBody.velocity.x >= 0 ? 1 : -1);
        const pts = shellKillPoints(shell.victims);
        shell.victims += 1;
        this.progress.addScore(pts);
        this.floatText(other.x, other.y - 30, String(pts), '#FFD84A');
        this.sfx.play('stomp');
        this.sparkEmitter.explode(8, other.x, other.y);
      }
    }
  }

  private activateCheckpoint(cp: CheckpointObject, player: Player): void {
    if (cp.active || player.dead) return;
    cp.active = true;
    cp.sprite.setTexture('checkpoint-on');
    this.checkpoint = { x: cp.x, bottom: cp.bottom };
    this.sparkEmitter.explode(10, cp.x, cp.bottom - TILE * 1.1);
    this.sfx.play('checkpoint');
  }

  /** Cada morte custa uma vida da equipe (exceto mortes simultâneas por tempo) e agenda o renascimento. */
  private onPlayerDied(player: Player): void {
    this.sfx.play('death');
    if (this.freeDeaths > 0) this.freeDeaths -= 1;
    else this.progress.loseLife();
    this.time.delayedCall(RESPAWN_DELAY_MS, () => this.resolveRespawn(player));
  }

  private resolveRespawn(player: Player): void {
    if (!player.dead) return; // já renasceu junto com o parceiro, no checkpoint
    const partner = this.players.find((q) => q !== player && !q.dead);
    const outcome = resolveDeath(this.progress.lives, partner !== undefined);
    if (outcome === 'game-over') {
      if (this.gameOverShown) return;
      this.gameOverShown = true;
      const who = this.players.length > 1 ? 'A equipe precisa de mais coragem!' : 'Zion precisa de mais coragem!';
      this.showEndOverlay('FIM DE JOGO', [who], 'TENTAR DE NOVO');
      return;
    }
    if (outcome === 'respawn-near-partner' && partner) {
      // Volta perto do parceiro, no último ponto firme onde ele pisou (sem tela preta).
      const spot = this.lastSafe.get(partner) ?? this.checkpoint;
      player.respawn(spot.x, spot.bottom);
      return;
    }
    if (this.fading) return;
    this.fading = true;
    const cam = this.cameras.main;
    cam.fadeOut(260, 16, 32, 44);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      this.timeLeft = Math.max(this.timeLeft, 120);
      this.players
        .filter((q) => q.dead)
        .forEach((q, i) => q.respawn(this.checkpoint.x + i * PLAYER_SPACING, this.checkpoint.bottom));
      const maxScroll = this.level.widthTiles * TILE - GAME_WIDTH;
      this.camTarget.setPosition(this.checkpoint.x, GAME_HEIGHT / 2);
      cam.setScroll(Phaser.Math.Clamp(this.checkpoint.x - GAME_WIDTH / 2, 0, maxScroll), 0);
      this.fading = false;
      cam.fadeIn(260, 16, 32, 44);
    });
  }

  /** Um jogador chegou à bandeira. A fase só termina quando todos os da partida chegarem. */
  private onGoal(player: Player): void {
    if (!this.goalOpen || this.finished || player.dead || player.victory) return;
    const first = this.goal.count === 0;
    this.goal.reach(player.def.id);
    // Quanto mais alto na bandeira, mais pontos.
    const zone = this.built.goalZone;
    const poleBottom = zone.y + zone.height / 2;
    const fraction = (poleBottom - player.arcadeBody.bottom) / zone.height;
    const pts = flagPoints(fraction);
    this.flagBonus += pts;
    this.progress.addScore(pts);
    this.floatText(player.x, player.y - 50, `+${pts}`, pts >= 2000 ? '#FFD84A' : '#FFFFFF');
    player.celebrate();
    this.sfx.play('win');
    this.sparkEmitter.explode(24, player.x, player.y - 40);
    if (first) {
      this.tweens.add({
        targets: this.built.banner,
        y: this.built.bannerLowY,
        duration: 900,
        ease: 'Sine.easeInOut',
      });
    }
    if (this.goal.isComplete(this.players.map((p) => p.def.id))) this.finishLevel();
  }

  private onBossDefeated(): void {
    this.progress.addScore(BOSS_SCORE);
    this.sfx.play('bossdown');
    this.cameras.main.flash(300, 255, 240, 180);
    this.collapseBridge();
    this.time.delayedCall(1800, () => {
      this.goalOpen = true;
      for (const visual of this.built.goalVisuals) visual.setVisible(true).setAlpha(0);
      this.tweens.add({ targets: this.built.goalVisuals, alpha: 1, duration: 600 });
      this.sparkEmitter.explode(30, this.built.goalZone.x, this.built.goalZone.y);
    });
  }

  /** Bolhas de nado: pequenos círculos que sobem e somem. */
  private bubbles(x: number, y: number): void {
    for (let i = 0; i < 4; i++) {
      const b = this.add.circle(x + Phaser.Math.Between(-14, 14), y + Phaser.Math.Between(-8, 8), Phaser.Math.Between(3, 6), 0xdff6ff, 0.75).setStrokeStyle(2, 0xffffff, 0.9).setDepth(DEPTH.fx);
      this.tweens.add({ targets: b, y: b.y - Phaser.Math.Between(50, 110), alpha: 0, duration: Phaser.Math.Between(500, 900), onComplete: () => b.destroy() });
    }
  }

  /** Ponte do chefão: as tábuas sob ele (e uma de cada lado) despencam na lava, uma após a outra. */
  private collapseBridge(): void {
    const bridge = this.level.bossBridge;
    const boss = this.bossFight?.boss;
    if (!bridge || !boss) return;
    const center = Math.floor(boss.x / TILE);
    const planks = (this.built.solids.getChildren() as Phaser.Physics.Arcade.Sprite[])
      .filter((s) => s.getData('bridge') === true && Math.abs((s.getData('col') as number) - center) <= 1)
      .sort((a, b) => Math.abs((a.getData('col') as number) - center) - Math.abs((b.getData('col') as number) - center));
    this.tweens.add({ targets: boss, y: boss.y + TILE * 2, delay: 900, duration: 900, ease: 'Quad.easeIn' });
    planks.forEach((plank, i) => {
      this.time.delayedCall(200 + i * 220, () => {
        if (!plank.active) return;
        this.sfx.play('crumble');
        this.emberEmitter.explode(8, plank.x, plank.y);
        plank.disableBody(true, false);
        this.tweens.add({ targets: plank, y: plank.y + TILE * 3, angle: Phaser.Math.Between(-40, 40), alpha: 0, duration: 700, onComplete: () => plank.destroy() });
      });
    });
  }

  private finishLevel(): void {
    this.finished = true;
    this.carryOut = captureCarry(this.players.map((p) => ({ characterId: p.def.id, dead: p.dead, hp: p.vitality.hp, power: p.powers.current })));
    const bonus = Math.floor(this.timeLeft) * TIME_BONUS_PER_SECOND;
    this.progress.addScore(bonus);
    // Fogos de artifício sobre a bandeira.
    for (let i = 0; i < 7; i++) {
      this.time.delayedCall(250 + i * 260, () => {
        const gz = this.built.goalZone;
        const fx = gz.x + Phaser.Math.Between(-260, 260);
        const fy = gz.y - Phaser.Math.Between(120, 260);
        this.sparkEmitter.explode(18, fx, fy);
        this.emberEmitter.explode(14, fx, fy);
        this.sfx.play('combo');
      });
    }
    const previousBest = saveManager.data.bestScores[this.level.id] ?? 0;
    const stars = computeStars({
      coinsCollected: this.progress.totalCoinsCollected,
      totalCoins: this.level.coins.length,
      timeLeft: this.timeLeft,
      timeLimit: this.level.timeLimit,
    });
    saveManager.recordLevelComplete(this.level.id, this.progress.score, this.progress.totalCoinsCollected, stars);
    const seconds = Math.floor(this.elapsed);
    const lines = [
      `Tempo: ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}   •   Estrelas: ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`,
      `Bandeira: ${this.flagBonus}   •   Bônus de tempo: ${bonus}`,
      `Pontuação: ${String(this.progress.score).padStart(6, '0')}${this.progress.score > previousBest ? '  ★ Novo recorde!' : ''}`,
    ];
    const next = nextLevelId(this.level.id);
    if (!next) lines.push('Você derrotou o Imperador Umbrax! Fim da aventura.');
    this.time.delayedCall(1700, () => this.showEndOverlay('FASE CONCLUÍDA!', lines, 'JOGAR DE NOVO', next));
  }

  private pause(): void {
    if (this.finished || this.fading || this.players.some((p) => p.dead) || this.scene.isPaused()) return;
    this.scene.launch(SCENE_KEYS.Pause);
    this.scene.pause();
  }

  private showEndOverlay(title: string, lines: string[], primaryLabel: string, next: string | null = null): void {
    const cx = GAME_WIDTH / 2;
    const fixed = <T extends Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.ScrollFactor & Phaser.GameObjects.Components.Depth>(
      obj: T,
    ): T => {
      obj.setScrollFactor(0).setDepth(DEPTH.overlay);
      return obj;
    };
    fixed(this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x0b1620, 0.6).setOrigin(0, 0));
    const panel = this.add.graphics();
    panel.fillStyle(0x1b2a3a, 1);
    panel.fillRoundedRect(cx - 330, 110, 660, 500, 36);
    panel.fillStyle(0xf7c948, 1);
    panel.fillRoundedRect(cx - 322, 118, 644, 484, 30);
    panel.fillStyle(0x2a4258, 1);
    panel.fillRoundedRect(cx - 312, 128, 624, 464, 24);
    fixed(panel);
    fixed(
      this.add
        .text(cx, 190, title, {
          fontFamily: UI_FONT,
          fontStyle: 'bold',
          fontSize: '62px',
          color: PALETTE.douradoAurora,
          stroke: PALETTE.contorno,
          strokeThickness: 10,
        })
        .setOrigin(0.5),
    );
    lines.forEach((line, i) =>
      fixed(
        this.add
          .text(cx, 285 + i * 48, line, {
            fontFamily: UI_FONT,
            fontStyle: 'bold',
            fontSize: '30px',
            color: PALETTE.creme,
            stroke: PALETTE.contorno,
            strokeThickness: 5,
          })
          .setOrigin(0.5),
      ),
    );
    const toMap = (): void => {
      this.scene.stop(SCENE_KEYS.UI);
      this.scene.start(SCENE_KEYS.WorldSelect);
    };
    const small = { height: 56, fontSize: 26, fill: Phaser.Display.Color.HexStringToColor(PALETTE.roxoUmbrax).color };
    if (next) {
      fixed(createButton(this, cx, 440, 'PRÓXIMA FASE', () => this.scene.start(SCENE_KEYS.Game, { levelId: next, carry: this.carryOut })));
      fixed(createButton(this, cx, 510, primaryLabel, () => this.scene.restart(), { ...small, fill: Phaser.Display.Color.HexStringToColor(PALETTE.azulZion).color }));
      fixed(createButton(this, cx, 574, 'MAPA DE MUNDOS', toMap, small));
    } else {
      fixed(createButton(this, cx, 470, primaryLabel, () => this.scene.restart()));
      fixed(createButton(this, cx, 556, 'MAPA DE MUNDOS', toMap, small));
    }
  }

  /** Utilitário de depuração/validação (usado pelos scripts de teste visual). */
  debugState(): Record<string, unknown> {
    const p = this.player;
    return {
      x: Math.round(p.x),
      y: Math.round(p.y),
      vx: Math.round(p.arcadeBody.velocity.x),
      vy: Math.round(p.arcadeBody.velocity.y),
      onGround: p.onGround,
      hp: p.vitality.hp,
      lives: this.progress.lives,
      coins: this.progress.coins,
      score: this.progress.score,
      dead: p.dead,
      finished: this.finished,
      enemies: this.enemies.filter((e) => e.active && !e.dead).length,
      checkpoint: this.checkpoint.x,
      power: p.powers.current,
      shots: this.fireballs.countActive(true),
      items: this.items.countActive(true),
      totalCoins: this.progress.totalCoinsCollected,
      timeLeft: Math.round(this.timeLeft),
      jumpVelocity: ZION_PARAMS.jumpVelocity,
      mode: this.mode,
      levelId: this.level.id,
      goalOpen: this.goalOpen,
      boss: this.bossFight ? { hp: this.bossFight.boss.ai.hp, mode: this.bossFight.boss.ai.mode, x: Math.round(this.bossFight.boss.x) } : null,
      enemyKinds: this.enemies.map((e) => e.kind),
      goalReached: this.goal.count,
      scrollX: Math.round(this.cameras.main.scrollX),
      players: this.players.map((q) => ({
        id: q.def.id,
        x: Math.round(q.x),
        y: Math.round(q.y),
        vx: Math.round(q.arcadeBody.velocity.x),
        onGround: q.onGround,
        hp: q.vitality.hp,
        power: q.powers.current,
        dead: q.dead,
        victory: q.victory,
        shots: q.activeShots,
        height: Math.round(q.arcadeBody.height),
      })),
    };
  }
}
