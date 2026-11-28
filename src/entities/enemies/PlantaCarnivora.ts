import Phaser from 'phaser';
import { PLANTA_BODY, PLANTA_FRAME } from '../../art/newCreatureArt';
import { DEPTH, PX, TILE } from '../../game/constants';
import type { TileGrid } from '../../levels/TileGrid';
import type { EnemyKind } from '../../levels/types';
import { plantExposure, plantHoldsBack, plantIsDangerous } from '../../systems/plant';

const ACTIVATION_RANGE = 1100;

/** Planta Carnívora que sobe e desce de um cano. Não se pisa; fogo, Estrela e casco derrotam. */
export class PlantaCarnivora extends Phaser.Physics.Arcade.Sprite {
  dead = false;
  readonly kind: EnemyKind = 'planta-carnivora';
  readonly stompable = false;
  private t = 0;
  private readonly hiddenBottom: number;
  private readonly shownBottom: number;

  /** `pipeX` = centro do cano; `pipeTop` = y do topo do cano (px). */
  constructor(scene: Phaser.Scene, private readonly pipeX: number, private readonly pipeTop: number, private readonly phase: number) {
    super(scene, pipeX, pipeTop, 'planta-0');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setOrigin(0.5, 1);
    // Atrás do cano: só se vê o que sai pela boca.
    this.setDepth(DEPTH.tiles - 1);
    this.shownBottom = pipeTop + 16 * PX;
    this.hiddenBottom = pipeTop + PLANTA_FRAME.h * PX;
    const body = this.arcadeBody;
    body.setAllowGravity(false);
    body.setImmovable(true);
    body.setSize(PLANTA_BODY.w * PX, PLANTA_BODY.h * PX, false);
    body.setOffset(PLANTA_BODY.offsetX * PX, PLANTA_BODY.offsetY * PX);
    this.setY(this.hiddenBottom);
    this.play('planta-chomp');
  }

  get arcadeBody(): Phaser.Physics.Arcade.Body {
    return this.body as Phaser.Physics.Arcade.Body;
  }

  get exposure(): number {
    return plantExposure(this.t, undefined, this.phase);
  }

  /** Só machuca com o corpo bem para fora do cano. */
  get dangerous(): boolean {
    return !this.dead && plantIsDangerous(this.exposure);
  }

  tick(_grid: TileGrid, playerX: number, playerY: number, playerAlive: boolean, cameraCenterX: number): boolean {
    if (this.dead) return true;
    if (Math.abs(this.x - cameraCenterX) > ACTIVATION_RANGE) return true;
    const e = plantExposure(this.t, undefined, this.phase);
    // Com o jogador em cima do cano, a planta não sobe (dá para passar).
    const hold = playerAlive && e === 0 && plantHoldsBack(playerX - this.pipeX, playerY < this.pipeTop, TILE);
    if (!hold) this.t += this.scene.game.loop.delta / 1000;
    const now = plantExposure(this.t, undefined, this.phase);
    this.setY(this.hiddenBottom + (this.shownBottom - this.hiddenBottom) * now);
    return true;
  }

  knockOut(dir: 1 | -1): void {
    if (this.dead) return;
    this.dead = true;
    this.arcadeBody.enable = false;
    this.anims.stop();
    this.setDepth(DEPTH.enemies);
    this.scene.tweens.add({ targets: this, x: this.x + dir * 90, angle: dir * 160, duration: 700 });
    this.scene.tweens.add({ targets: this, y: this.y + 600, duration: 800, ease: 'Quad.easeIn', onComplete: () => this.destroy() });
  }

  squash(): void {
    // Não se pisa.
  }
}
