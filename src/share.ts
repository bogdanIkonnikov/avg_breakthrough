import { createCard, saveCard } from './card.ts'
import { seconds } from './persistence.ts'
import type { Simulation } from './simulation.ts'

export const shareDialog = `
  <dialog class="panel share-dialog" aria-labelledby="share-title">
    <h2 id="share-title">Поделиться результатом</h2>
    <textarea id="share-text" rows="4" readonly aria-label="Текст результата"></textarea>
    <button id="copy-result" class="primary" type="button">Скопировать текст</button>
    <button id="download-card" class="secondary" type="button">Сохранить картинку</button>
    <p class="message" id="card-status" role="status"></p>
    <form method="dialog"><button class="quiet" type="submit">Закрыть</button></form>
  </dialog>`

export function bindResultShare(container: HTMLElement, run: Simulation, playerName: string) {
  const button = container.querySelector<HTMLButtonElement>('#card')!
  const dialog = container.querySelector<HTMLDialogElement>('.share-dialog')!
  const textBox = dialog.querySelector<HTMLTextAreaElement>('#share-text')!
  const status = dialog.querySelector<HTMLElement>('#card-status')!
  const download = dialog.querySelector<HTMLButtonElement>('#download-card')!
  const title = 'Авангард: Прорыв'
  const distance = (run.distance / 10).toFixed(1).replace('.', ',')
  const text = `Мой забег в «${title}» 🏒\n${seconds(run.tick)} с на льду · ${distance} м · ${run.points} очк.\nХоккеист — ${playerName}\nСможешь обойти?`
  textBox.value = text

  let file: File | undefined
  const canSendFiles = typeof navigator.share === 'function' && typeof navigator.canShare === 'function'
  if (canSendFiles) {
    // Pre-encode the file so the share call can run in the click's user-activation window.
    button.disabled = true
    void createCard(run, playerName).then(card => { file = card }).catch(() => {
      // The fallback still lets the player share the text.
    }).finally(() => { button.disabled = false })
  }

  button.addEventListener('click', async () => {
    status.textContent = ''
    if (canSendFiles && file) {
      const payload = { title, text, files: [file] }
      if (navigator.canShare(payload)) {
        button.disabled = true
        try {
          await navigator.share(payload)
          return
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return
        } finally {
          button.disabled = false
        }
      }
    }
    if (dialog.isConnected) dialog.showModal()
  })

  dialog.querySelector('#copy-result')!.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(text)
      status.textContent = 'Текст скопирован.'
    } catch {
      textBox.focus()
      textBox.select()
      status.textContent = 'Текст выделен. Скопируй его через меню устройства.'
    }
  })

  download.addEventListener('click', async () => {
    download.disabled = true
    status.textContent = ''
    try {
      saveCard(file ?? await createCard(run, playerName))
      status.textContent = 'Скачивание картинки началось.'
    } catch {
      status.textContent = 'Не удалось сохранить картинку. Попробуй ещё раз.'
    } finally {
      download.disabled = false
    }
  })
}
