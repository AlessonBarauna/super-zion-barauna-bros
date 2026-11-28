import Phaser from 'phaser';
import { canvasTexture, circle, ellipse, fillStroke, OUT, polygon, type Ctx } from './canvasArt';

/** Arte dos obstáculos estilo Mario: orbe de fogo, canhão, bala e plataforma que cai. Provisória. */

export const BALA_FRAME = { w: 42, h: 32 } as const;
export const BALA_BODY = { w: 32, h: 22, offsetX: 6, offsetY: 5 } as const;

function fireOrb(ctx: Ctx): void {
  const g = ctx.createRadialGradient(10, 10, 1, 10, 10, 10);
  g.addColorStop(0, '#FFFBE0');
  g.addColorStop(0.35, '#FFD84A');
  g.addColorStop(0.75, '#F28B36');
  g.addColorStop(1, 'rgba(232,69,60,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 20, 20);
}

function cannon(ctx: Ctx): void {
  // base já é o bloco de pedra desenhado por baixo; aqui só o tubo (virado para a direita)
  ctx.beginPath();
  ctx.roundRect(6, 10, 33, 25, 7);
  fillStroke(ctx, '#3B4252', 2.8);
  ctx.fillStyle = '#242a36';
  ctx.beginPath();
  ctx.ellipse(38, 22.5, 5, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.fillRect(10, 13, 20, 3);
  circle(ctx, 14, 30, 2);
  ctx.fillStyle = '#9AA3B5';
  ctx.fill();
  circle(ctx, 24, 30, 2);
  ctx.fill();
}

function bala(ctx: Ctx): void {
  // fogo atrás
  polygon(ctx, [[2, 16], [12, 8], [12, 24]]);
  fillStroke(ctx, '#F28B36', 2);
  // corpo
  ctx.beginPath();
  ctx.moveTo(10, 5);
  ctx.lineTo(28, 5);
  ctx.quadraticCurveTo(42, 5, 40, 16);
  ctx.quadraticCurveTo(42, 27, 28, 27);
  ctx.lineTo(10, 27);
  ctx.closePath();
  fillStroke(ctx, '#2B2F3C', 2.8);
  ellipse(ctx, 20, 10, 8, 2.4, -0.1);
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fill();
  // olho bravo
  circle(ctx, 30, 14, 4.6);
  fillStroke(ctx, '#FFFFFF', 1.8);
  circle(ctx, 31.5, 14.5, 2);
  ctx.fillStyle = OUT;
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(24, 8);
  ctx.lineTo(35, 11);
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // dentes
  ctx.fillStyle = '#FFFFFF';
  for (const x of [26, 30, 34]) ctx.fillRect(x, 21, 2.4, 3);
}

/** Laje que cai: pedra rachada com tremores desenhados. */
function fallingTile(ctx: Ctx): void {
  ctx.beginPath();
  ctx.roundRect(1, 2, 43, 22, 5);
  fillStroke(ctx, '#B79B73', 2.6);
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.fillRect(4, 4, 37, 3);
  ctx.strokeStyle = '#6E573A';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(14, 8);
  ctx.lineTo(18, 14);
  ctx.lineTo(15, 21);
  ctx.moveTo(30, 6);
  ctx.lineTo(27, 12);
  ctx.lineTo(32, 20);
  ctx.stroke();
}

/** Lava: faixa repetível com bolhas; o brilho do topo é desenhado à parte. */
function lava(ctx: Ctx): void {
  const g = ctx.createLinearGradient(0, 0, 0, 60);
  g.addColorStop(0, '#FFC94A');
  g.addColorStop(0.18, '#F28B36');
  g.addColorStop(1, '#B3261E');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 60, 60);
  ctx.fillStyle = 'rgba(255,240,170,0.55)';
  for (const [x, y, r] of [[10, 14, 4], [34, 26, 5], [50, 12, 3], [22, 42, 4], [46, 48, 3]] as const) {
    circle(ctx, x, y, r);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(120,10,10,0.35)';
  ctx.fillRect(0, 30, 60, 4);
}

/** Tábua da ponte do chefão (madeira escura com ferragens). */
function bridgePlank(ctx: Ctx): void {
  ctx.beginPath();
  ctx.roundRect(1, 1, 43, 43, 4);
  fillStroke(ctx, '#6B4A2B', 2.6);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(4, 4, 37, 4);
  ctx.strokeStyle = '#3E2A18';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(4, 18);
  ctx.lineTo(41, 18);
  ctx.moveTo(4, 31);
  ctx.lineTo(41, 31);
  ctx.stroke();
  for (const [x, y] of [[8, 12], [37, 12], [8, 38], [37, 38]] as const) {
    circle(ctx, x, y, 2);
    ctx.fillStyle = '#B8B2A4';
    ctx.fill();
  }
}

export function createHazardTextures(scene: Phaser.Scene): void {
  canvasTexture(scene, 'fire-orb', 20, 20, fireOrb);
  canvasTexture(scene, 'cannon', 45, 45, cannon);
  canvasTexture(scene, 'bala', BALA_FRAME.w, BALA_FRAME.h, bala);
  canvasTexture(scene, 'tile-falling', 45, 27, fallingTile);
  canvasTexture(scene, 'lava', 45, 45, lava);
  canvasTexture(scene, 'tile-bridge', 45, 45, bridgePlank);
}
