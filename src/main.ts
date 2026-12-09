/// <reference types="vite/client" />
import Phaser from 'phaser'
import { BALANCE as B } from './balance.ts'
import { Run } from './run.ts'
import { strokeAt } from './puck.ts'
import { FixedClock } from './clock.ts'
import { Controls } from './input.ts'
import { GameAudio } from './audio.ts'
import { boolean, read, record, save, seconds } from './persistence.ts'
import { bindResultShare, shareDialog } from './share.ts'
import { paint, type ArenaLayers } from './arena.ts'
// Official club emblem from https://hawk.ru/static/hawk25/img/header/logo.svg
import avangardEmblem from './assets/avangard-emblem.png?inline'
import { mountBackdrop } from './arena-backdrop.ts'
import { Skaters3D } from './skaters3d.ts'
import { defaultPlayer, snapshot, type Player } from './players.ts'
import { characterScreen } from './character-ui.ts'
import { escapeHTML } from './markup.ts'
import './style.css'

const run = new Run()
const audio = new GameAudio()
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const bestKey = 'best:' + B.version
let best = [bestKey, 'best:2026.6', 'best:2026.4', 'best:2026.3', 'best:2026.2', 'best:2026.1', 'best']
  .map(key => read(key, record, { tick: 0, points: 0 }))
  .reduce((first, second) => second.tick > first.tick || (second.tick === first.tick && second.points > first.points) ? second : first)
let tutorial = false
let personalBest = false
const rink = document.querySelector<HTMLElement>('#rink')!
const ui = document.querySelector<HTMLElement>('#interface')!
mountBackdrop(document.querySelector<HTMLCanvasElement>('#arena-backdrop')!, rink)
const touchControls = matchMedia('(pointer: coarse)')
const controls = new Controls(rink, () => run.simulation.x)
const clock = new FixedClock()
const string = (value: unknown): value is string => typeof value === 'string'
let selected = snapshot({ id: read('selected', string, defaultPlayer.id) }) ?? defaultPlayer
let activePlayer = { ...selected }
let screen: 'catalog' | null = null

function selectPlayer(player: Player) {
  selected = player
  save('selected', player.id)
  screen = null
}


function start() {
  controls.reset()
  audio.unlock()
  tutorial = !read('tutorial', boolean, false)
  personalBest = false
  screen = null
  activePlayer = { ...selected }
  run.start(crypto.getRandomValues(new Uint32Array(1))[0], activePlayer.grip)
}
function pause() {
  controls.reset()
  run.pause()
  if (run.phase === 'paused') audio.suspend()
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
addEventListener('keydown', event => { if (event.code === 'Escape') pause() })

let phase = ''
function updateUI() {
  const sim = run.simulation
  const view = (run.phase === 'menu' || run.phase === 'result') && screen ? screen : run.phase
  if (view !== phase) {
    phase = view
    const screens = {
      menu: `<div class="title"><h1>АВАНГАРД<em>ПРОРЫВ</em></h1></div>
        <section class="panel home"><p>Обходи соперников и держи шайбу как можно дольше.</p>
        <dl class="record">
          <dt>Личный рекорд</dt><dd><strong id="personal-best">${best.tick ? seconds(best.tick) + ' с' : '—'}</strong></dd>
        </dl>
        <button id="start" class="primary">На лёд <span aria-hidden="true">↗</span></button>
        <button class="secondary player-choice" id="catalog"><small>Хоккеист</small><span>${escapeHTML(selected.name)}</span></button>
        </section>`,
      countdown: '<div class="count" id="count"></div>',
      playing: '<header class="hud" aria-label="Табло забега"><div class="hud-stat"><small>Время на льду</small><strong id="time"></strong></div><div class="hud-stat"><small>Очки</small><strong id="score"></strong></div><button id="pause" class="quiet"><span class="pause-icon" aria-hidden="true"></span>Пауза</button></header><div id="hint"></div>',
      paused: `<section class="panel modal"><h2>Пауза</h2><button class="primary" id="resume">Продолжить</button><button class="secondary" id="start">Начать заново</button></section>`,
      fall: '',
      result: `<section class="panel modal"><h2>Забег окончен</h2><p class="loss-reason">${sim.loss === 'puck' ? 'Соперник отобрал шайбу' : 'Ты столкнулся с соперником'}</p>
        <div class="result-clock"><small>Время на льду</small><div class="result-time">${seconds(sim.tick)} <small>с</small></div></div>
        <div class="stats"><div><small>Очки</small><strong>${sim.points}</strong></div><div><small>Дистанция</small><strong>${(sim.distance / 10).toFixed(1).replace('.', ',')} <span>м</span></strong></div></div>
        <p class="best">${personalBest ? 'Новый личный рекорд' : 'Личный рекорд'} · ${seconds(best.tick)} с</p>
        <button class="primary" id="start">Ещё забег <span aria-hidden="true">↗</span></button><button class="secondary" id="card">Поделиться результатом</button><button class="quiet" id="menu">В меню</button>
        </section>${shareDialog}`,
    }
    ui.innerHTML = view === 'catalog' ? characterScreen(selected) : screens[run.phase]
    ui.querySelector('#catalog')?.addEventListener('click', () => { screen = 'catalog' })
    ui.querySelector('#close-screen')?.addEventListener('click', () => { screen = null })
    ui.querySelectorAll<HTMLButtonElement>('[data-player]').forEach(button => button.addEventListener('click', () => {
      const player = snapshot({ id: button.dataset.player })
      if (player) selectPlayer(player)
    }))
    ui.querySelector('#start')?.addEventListener('click', start)
    ui.querySelector('#pause')?.addEventListener('click', pause)
    ui.querySelector('#resume')?.addEventListener('click', () => { controls.reset(); audio.unlock(); run.resume() })
    ui.querySelector('#menu')?.addEventListener('click', () => { run.phase = 'menu' })
    if (view === 'result') bindResultShare(ui, sim, activePlayer.name)
  }
  const count = ui.querySelector('#count')
  if (count) count.textContent = String(Math.ceil(run.remaining / 60))
  const time = ui.querySelector('#time')
  if (time) time.textContent = seconds(sim.tick) + ' с'
  const score = ui.querySelector('#score')
  if (score) score.textContent = String(sim.points)
  const hint = ui.querySelector('#hint')
  if (hint) {
    const instruction = touchControls.matches ? 'Веди пальцем влево или вправо' : 'Двигайся стрелками ← → или мышью'
    const message = sim.tick - sim.bonusTick < 58 ? 'Обвод соперника  +25' :
      tutorial && sim.tick < 220 ? instruction : ''
    if (hint.textContent !== message) hint.textContent = message
  }
}

function tick() {
  const was = run.phase
  const sim = run.simulation
  run.step(controls.axis(sim.x))
  if (was !== 'playing') {
    if (was === 'fall' && run.phase === 'result' && personalBest) audio.play('record')
    return
  }
  if (tutorial && sim.tick === 220) save('tutorial', true)
  if (sim.bonusTick === sim.tick) audio.play('near')
  if (sim.tick % 38 === 0 && sim.lean) audio.play('skate')
  if (strokeAt(sim.tick, sim.grip).contact) audio.play('puck')
  if (run.phase === 'fall') {
    audio.play('fall')
    personalBest = sim.tick > best.tick || (sim.tick === best.tick && sim.points > best.points)
    if (personalBest) { best = { tick: sim.tick, points: sim.points }; save(bestKey, best) }
  }
}

class Arena extends Phaser.Scene {
  private layers!: ArenaLayers
  private number!: Phaser.GameObjects.Text
  private models?: Skaters3D
  preload() {
    this.load.image('avangard-emblem', avangardEmblem)
  }

  create() {
    const ice = this.add.graphics()
    const emblems = Array.from({ length: 3 }, () => {
      const emblem = this.add.image(0, 0, 'avangard-emblem').setAlpha(.62)
      return emblem.setScale(74 / emblem.width)
    })
    this.layers = { ice, emblems, action: this.add.graphics() }
    try { this.models = new Skaters3D(rink) } catch { /* Keep the rink playable without WebGL2. */ }
    this.number = this.add.text(0, 0, String(selected.number), { color: '#fff3e7', stroke: '#191c25', strokeThickness: 1, font: 'bold 8px system-ui' }).setOrigin(.5)
  }
  update(_time: number, delta: number) {
    clock.advance(delta, tick)
    updateUI()
    const player = run.phase === 'menu' ? selected : activePlayer
    const enemies = run.simulation.visible
    const models = this.models?.ready === true
    const position = paint(this.layers, run, player, reduced, enemies, models)
    this.number.setVisible(!models).setText(String(player.number)).setPosition(position.x, position.y).setScale(position.scale).setRotation(position.rotation)
    if (models) this.models!.draw(run, player, reduced, enemies)
  }
}

new Phaser.Game({ type: Phaser.CANVAS, width: B.width, height: B.height, parent: rink, scene: Arena, banner: false, audio: { noAudio: true } })
