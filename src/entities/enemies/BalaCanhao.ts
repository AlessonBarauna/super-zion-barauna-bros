import Phaser from 'phaser';
import { BALA_BODY, BALA_FRAME } from '../../art/hazardArt';
import { DEPTH, PX } from '../../game/constants';
import type { TileGrid } from '../../levels/TileGrid';
import type { EnemyKind } from '../../levels/types';

const SPEED = 230 * PX;
const LIFETIME_S = 9;

/** Bala de canhão: voa reta; pode ser pisada, e fogo/Estrela/casco também a derrotam. */
export class BalaCanhao extends Phaser.Physics.Arcade.Sprite {
  dead = false;
  readonly kind: EnemyKind = 'bala-canhao';
  readonly stompable = true;
  private age = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, private readonly dir: 1 | -1) {
    super(scene, x, y, 'bala');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.enemies);
    this.setFlipX(dir === -1);
    const body = this.arcadeBody;
    body.setAllowGravity(false);
    body.setSize(BALA_BODY.w * PX, BALA_BODY.h * PX, false);
    body.setOffset((dir === 1 ? BALA_BODY.offsetX : BALA_FRAME.w - BALA_BODY.offsetX - BALA_BODY.w) * PX, BALA_BODY.offsetY * PX);
    body.setVelocityX(dir * SPEED);
  }

  get arcadeBody(): Phaser.Physics.Arcade.Body {
    return this.body as Phaser.Physics.Arcade.Body;
  }

  tick(_grid: TileGrid, _px: number, _py: number, _alive: boolean, cameraCenterX: number): boolean {
    if (this.dead) return true;
    this.age += this.scene.game.loop.delta / 1000;
    this.arcadeBody.setVelocityX(this.dir * SPEED);
    return this.age < LIFETIME_S && Math.abs(this.x - cameraCenterX) < 1500;
  }

  knockOut(dir: 1 | -1): void {
    if (this.dead) return;
    this.dead = true;
    this.arcadeBody.enable = false;
    this.scene.tweens.add({ targets: this, x: this.x + dir * 80, angle: dir * 120, y: this.y + 520, duration: 800, ease: 'Quad.easeIn', onComplete: () => this.destroy() });
  }

  squash(): void {
    this.knockOut(this.dir);
  }
}
