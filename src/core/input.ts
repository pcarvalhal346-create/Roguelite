/** Estado de entrada compartilhado entre a cena de HUD (toque) e a cena de jogo. */
export const Input = {
  moveX: 0,
  moveY: 0,
  /** pedidos de ação (consumidos pela cena de jogo) */
  dash: false,
  ult: false,
  potion: false,
  interact: false,
  reset(): void {
    this.moveX = 0;
    this.moveY = 0;
    this.dash = this.ult = this.potion = this.interact = false;
  },
};
