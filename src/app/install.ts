import { create } from 'zustand'

/* Installing the game like an app. Chrome, Edge and Samsung's browser hand over a question that may be asked once, when a button is pressed.
   iPhones and iPads never ask: there it is in the Share menu. Everywhere else nothing is offered. */
type Question = Event & { prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }> }
const apple = /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)         // an iPad says it is a Mac
const installed = matchMedia('(display-mode: standalone)').matches

export const useInstall = create<{ can: 'ask' | 'share' | null }>(() => ({ can: apple && !installed ? 'share' : null }))
let question: Question | null = null

addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()                         // no bar across the landing page: the button is in Settings, and the browser's own menu has one too
  question = e as Question
  useInstall.setState({ can: 'ask' })
})
addEventListener('appinstalled', () => { question = null; useInstall.setState({ can: null }) })

export async function install() {
  const asked = question
  question = null; useInstall.setState({ can: null })
  await asked?.prompt()                      // after a no, the browser sends a new question when it wants to
}
