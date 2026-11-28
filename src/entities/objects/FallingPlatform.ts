import Phaser from 'phaser';
import { DEPTH, PX, TILE } from '../../game/constants';
import type { PlatformSpec } from '../../levels/types';
import { FALLING, newFallState, stepFalling, type FallState } from '../../systems/hazards';

const THICKNESS = 27 * PX;

/** Plataforma de passagem única que treme e cai depois de pisada, some e volta ao lugar. */
export class FallingPlatform extends Phaser.GameObjects.TileSprite {
  private fall: FallState = newFallState();
  /** Marcado pelo colisor a cada quadro em que alguém pisa em cima. */
  steppedOn = false;
  private readonly homeX: number;
  private readonly homeY: number;
  /** Chamado quando a plataforma começa a tremer (som). */
  onShake?: () => void;

  constructor(scene: Phaser.Scene, readonly spec: PlatformSpec) {
    super(scene, spec.x * TILE, spec.y * TILE, spec.w * TILE, THICKNESS, 'tile-falling');
    this.homeX = spec.x * TILE;
    this.homeY = spec.y * TILE;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(DEPTH.tiles);
    this.setOrigin(0, 0);
    const body = this.arcadeBody;
    body.setAllowGravity(false);
    body.setImmovable(true);
    body.checkCollision.down = false;
    body.checkCollision.left = false;
    body.checkCollision.right = false;
    body.reset(this.homeX, this.homeY);
  }

  get arcadeBody(): Phaser.Physics.Arcade.Body {
    return this.body as Phaser.Physics.Arcade.Body;
  }

  step(dt: number, time: number): void {
    const before = this.fall.phase;
    const r = stepFalling(this.fall, dt, this.steppedOn);
    this.steppedOn = false;
    this.fall = r.state;
    const body = this.arcadeBody;
    if (before === 'idle' && this.fall.phase === 'shake') this.onShake?.();
    switch (this.fall.phase) {
      case 'idle':
        if (r.respawned) {
          this.setVisible(true).setAlpha(1);
          body.enable = true;
          body.reset(this.homeX, this.homeY);
        }
        this.setX(this.homeX);
        break;
      case 'shake':
        this.setX(this.homeX + Math.sin(time / 28) * 3 * PX);
        body.reset(this.x, this.homeY);
        break;
      case 'fall':
        body.setVelocityY(this.fall.vy);
        this.setAlpha(Math.max(0.25, 1 - this.fall.time / FALLING.fallTime));
        break;
      case 'gone':
        this.setVisible(false);
        body.enable = false;
        body.setVelocity(0, 0);
        break;
    }
  }
}
