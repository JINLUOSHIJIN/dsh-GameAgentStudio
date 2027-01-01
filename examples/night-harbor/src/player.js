export const PLAYER = { hp: 5, speed: 24 }

export function moveX(player, dx) {
  return { ...player, x: (player.x ?? 0) + dx }
}
