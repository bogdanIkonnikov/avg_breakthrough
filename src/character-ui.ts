import { catalog, gripName, type Player } from './players.ts'
import { escapeHTML } from './markup.ts'

export function characterScreen(selected: Player) {
  return `<section class="panel modal character"><h2>Хоккеисты «Авангарда»</h2>
    <div class="player-list">${catalog.map(player => `<button class="player" data-player="${player.id}" aria-pressed="${selected.id === player.id}"><span class="jersey">${player.number}</span><span>${escapeHTML(player.name)}<small>${gripName(player.grip)}</small></span><span aria-hidden="true">${selected.id === player.id ? '✓' : '›'}</span></button>`).join('')}</div>
    <button class="quiet" id="close-screen">← В меню</button></section>`
}
