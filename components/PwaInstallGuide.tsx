'use client'

import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { BookOpen, CheckCircle2, Download, ExternalLink, MoreVertical, Share, X } from 'lucide-react'

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

type Platform = 'android' | 'ios' | 'in-app' | 'other'
type Language = 'th' | 'en'

type InstallWindow = Window & {
  __kmtDeferredInstallPrompt?: InstallPromptEvent
}

const DISMISS_KEY = 'kmt_install_guide_dismissed_v2'
const INSTALL_PROMPT_READY_EVENT = 'kmt:install-prompt-ready'
export const OPEN_INSTALL_GUIDE_EVENT = 'kmt:open-install-guide'

const copy = {
  th: {
    guide: 'คู่มือติดตั้ง',
    title: 'ติดตั้ง KMT Crew Portal',
    subtitle: 'เพิ่มแอปไว้บนหน้าจอหลัก เพื่อเปิดใช้งานได้ง่ายและเต็มหน้าจอ',
    androidSteps: ['กดปุ่ม “ติดตั้งแอป” ด้านล่าง', 'ยืนยัน Install ในหน้าต่างของเบราว์เซอร์', 'เปิด KMT Crew Portal จากไอคอนบนหน้าจอหลัก'],
    androidFallback: ['กดเมนู ⋮ ของ Chrome', 'เลือก “ติดตั้งแอป” หรือ “เพิ่มไปยังหน้าจอหลัก”', 'กดยืนยัน แล้วเปิดแอปจากหน้าจอหลัก'],
    iosSteps: ['เปิดลิงก์นี้ด้วย Safari', 'กดปุ่ม Share ที่แถบเครื่องมือ', 'เลือก “Add to Home Screen” และเปิด “Open as Web App”', 'กด Add แล้วเปิดแอปจากหน้าจอหลัก'],
    inAppTitle: 'กรุณาเปิดด้วยเบราว์เซอร์',
    inAppText: 'เบราว์เซอร์ใน LINE, Facebook หรือ Messenger ติดตั้งแอปไม่ได้ ให้เปิดเมนูแล้วเลือก Open in Chrome / Open in Safari ก่อน',
    otherSteps: ['เปิดเมนูของเบราว์เซอร์', 'เลือก “Install app” หรือ “Add to Home screen”', 'เปิดแอปจากไอคอนบนหน้าจอหลัก'],
    install: 'ติดตั้งแอป',
    preparingInstall: 'กำลังเตรียมปุ่มติดตั้ง…',
    installing: 'กำลังเปิดหน้าติดตั้ง…',
    understood: 'เข้าใจแล้ว',
    later: 'ไว้ภายหลัง',
    installed: 'ติดตั้งเรียบร้อยแล้ว',
    fallbackHint: 'หากปุ่มติดตั้งยังไม่พร้อม ให้ใช้เมนูของ Chrome ตามขั้นตอนด้านบน',
  },
  en: {
    guide: 'Install Guide',
    title: 'Install KMT Crew Portal',
    subtitle: 'Add the app to your home screen for quick, full-screen access.',
    androidSteps: ['Tap “Install App” below.', 'Confirm Install in the browser prompt.', 'Open KMT Crew Portal from your home screen.'],
    androidFallback: ['Open the Chrome menu ⋮.', 'Choose “Install app” or “Add to Home screen”.', 'Confirm, then open the app from your home screen.'],
    iosSteps: ['Open this link in Safari.', 'Tap Share in the toolbar.', 'Choose “Add to Home Screen” and enable “Open as Web App”.', 'Tap Add, then open the app from your home screen.'],
    inAppTitle: 'Open in a browser first',
    inAppText: 'The browser inside LINE, Facebook, or Messenger cannot install the app. Open its menu and choose Open in Chrome / Open in Safari first.',
    otherSteps: ['Open the browser menu.', 'Choose “Install app” or “Add to Home screen”.', 'Open the app from your home screen.'],
    install: 'Install App',
    preparingInstall: 'Preparing install button…',
    installing: 'Opening installer…',
    understood: 'Got it',
    later: 'Maybe later',
    installed: 'App installed',
    fallbackHint: 'If the install button is not ready, use the Chrome menu and follow the steps above.',
  },
} as const

function detectPlatform(): Platform {
  const userAgent = navigator.userAgent || ''
  const isIos = /iPad|iPhone|iPod/i.test(userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  const isAndroid = /Android/i.test(userAgent)
  const isInApp = /FBAN|FBAV|Instagram|Line\/|\bwv\b/i.test(userAgent)
  if (isInApp) return 'in-app'
  if (isIos) return 'ios'
  if (isAndroid) return 'android'
  return 'other'
}

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
}

export default function PwaInstallGuide() {
  const [open, setOpen] = useState(false)
  const [language, setLanguage] = useState<Language>('th')
  const [platform, setPlatform] = useState<Platform>('other')
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null)
  const [installing, setInstalling] = useState(false)
  const [installed, setInstalled] = useState(false)
  const text = copy[language]

  useEffect(() => {
    const installWindow = window as InstallWindow
    const detectedPlatform = detectPlatform()
    const mobile = detectedPlatform !== 'other' || window.matchMedia('(max-width: 767px)').matches
    setPlatform(detectedPlatform)
    setLanguage(navigator.language.toLowerCase().startsWith('th') ? 'th' : 'en')

    if (installWindow.__kmtDeferredInstallPrompt) setInstallPrompt(installWindow.__kmtDeferredInstallPrompt)
    if (!isStandalone() && mobile && localStorage.getItem(DISMISS_KEY) !== '1') setOpen(true)

    const handlePrompt = (event: Event) => {
      event.preventDefault()
      const promptEvent = event as InstallPromptEvent
      installWindow.__kmtDeferredInstallPrompt = promptEvent
      setInstallPrompt(promptEvent)
      if (!isStandalone() && localStorage.getItem(DISMISS_KEY) !== '1') setOpen(true)
    }
    const handlePromptReady = () => {
      if (installWindow.__kmtDeferredInstallPrompt) setInstallPrompt(installWindow.__kmtDeferredInstallPrompt)
    }
    const handleInstalled = () => {
      setInstalled(true)
      setInstallPrompt(null)
      delete installWindow.__kmtDeferredInstallPrompt
      localStorage.setItem(DISMISS_KEY, '1')
    }
    const handleManualOpen = () => {
      setInstalled(isStandalone())
      setOpen(true)
    }

    window.addEventListener('beforeinstallprompt', handlePrompt)
    window.addEventListener(INSTALL_PROMPT_READY_EVENT, handlePromptReady)
    window.addEventListener('appinstalled', handleInstalled)
    window.addEventListener(OPEN_INSTALL_GUIDE_EVENT, handleManualOpen)
    return () => {
      window.removeEventListener('beforeinstallprompt', handlePrompt)
      window.removeEventListener(INSTALL_PROMPT_READY_EVENT, handlePromptReady)
      window.removeEventListener('appinstalled', handleInstalled)
      window.removeEventListener(OPEN_INSTALL_GUIDE_EVENT, handleManualOpen)
    }
  }, [])

  const steps = useMemo(() => {
    if (installPrompt) return text.androidSteps
    if (platform === 'ios') return text.iosSteps
    if (platform === 'android') return text.androidFallback
    return text.otherSteps
  }, [installPrompt, platform, text])

  const supportsDirectInstall = platform === 'android' || platform === 'other'

  const closeGuide = (remember: boolean) => {
    if (remember) localStorage.setItem(DISMISS_KEY, '1')
    setOpen(false)
  }

  const handleInstall = async () => {
    if (!installPrompt) return
    setInstalling(true)
    try {
      await installPrompt.prompt()
      const choice = await installPrompt.userChoice
      if (choice.outcome === 'accepted') localStorage.setItem(DISMISS_KEY, '1')
      delete (window as InstallWindow).__kmtDeferredInstallPrompt
      setInstallPrompt(null)
      if (choice.outcome === 'accepted') setOpen(false)
    } finally {
      setInstalling(false)
    }
  }

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[10000] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-5" role="dialog" aria-modal="true" aria-labelledby="install-guide-title">
      <section data-pwa-install-guide className="relative max-h-[94dvh] w-full overflow-y-auto rounded-t-[32px] border border-white/10 bg-[#211f20] px-5 pb-6 pt-5 text-white shadow-2xl sm:max-w-md sm:rounded-[32px] sm:px-7">
        <div className="mb-7 flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-xs font-black uppercase tracking-wider text-zinc-100">
            <BookOpen size={15} /> {text.guide}
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-full bg-black/30 p-1 text-xs font-black">
              <button type="button" onClick={() => setLanguage('en')} className={`rounded-full px-3 py-2 transition ${language === 'en' ? 'bg-orange-500 text-white' : 'text-zinc-400'}`}>EN</button>
              <button type="button" onClick={() => setLanguage('th')} className={`rounded-full px-3 py-2 transition ${language === 'th' ? 'bg-orange-500 text-white' : 'text-zinc-400'}`}>ไทย</button>
            </div>
            <button type="button" onClick={() => closeGuide(false)} aria-label="Close install guide" className="rounded-full bg-white/10 p-2.5 text-zinc-300 hover:bg-white/20">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="mb-5 flex justify-center">
          <div className="relative grid h-24 w-24 place-items-center rounded-[28px] border-2 border-orange-400 bg-white shadow-[0_0_40px_rgba(249,115,22,0.3)]">
            <Image src="/icon.svg" width={88} height={88} alt="KMT Crew Portal" className="rounded-[24px]" priority />
            <span className="absolute -bottom-2 -right-2 rounded-full bg-emerald-400 p-1.5 text-black"><Download size={16} strokeWidth={3} /></span>
          </div>
        </div>

        <div className="text-center">
          <h2 id="install-guide-title" className="text-2xl font-black tracking-tight">{installed ? text.installed : text.title}</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-zinc-300">{text.subtitle}</p>
        </div>

        {installed ? (
          <div className="my-6 flex justify-center text-emerald-400"><CheckCircle2 size={64} /></div>
        ) : platform === 'in-app' ? (
          <div className="my-6 rounded-2xl border border-amber-400/30 bg-amber-400/10 p-5">
            <div className="mb-3 flex items-center gap-2 font-black text-amber-300"><ExternalLink size={19} /> {text.inAppTitle}</div>
            <p className="text-sm leading-6 text-zinc-200">{text.inAppText}</p>
          </div>
        ) : (
          <div className="my-6 rounded-2xl bg-white/[0.07] p-5">
            <ol className="space-y-3 text-sm leading-6 text-zinc-100">
              {steps.map((step, index) => (
                <li key={step} className="flex gap-3">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-orange-500 text-xs font-black text-white">{index + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
            {platform === 'ios' && <div className="mt-4 flex items-center justify-center gap-3 text-orange-300"><Share size={22} /><span className="text-xs font-bold">Share → Add to Home Screen</span></div>}
            {platform === 'android' && !installPrompt && <div className="mt-4 flex items-start gap-2 text-xs leading-5 text-zinc-400"><MoreVertical size={17} className="shrink-0" />{text.fallbackHint}</div>}
          </div>
        )}

        {supportsDirectInstall && !installed ? (
          <button type="button" disabled={installing || !installPrompt} onClick={handleInstall} className="pwa-install-button flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-500 px-5 py-4 text-base font-black text-white shadow-lg shadow-orange-950/30 transition hover:bg-orange-400 active:scale-[0.99] disabled:cursor-wait disabled:bg-zinc-700 disabled:text-zinc-300 disabled:shadow-none">
            <Download size={20} /> {installPrompt ? (installing ? text.installing : text.install) : text.preparingInstall}
          </button>
        ) : (
          <button type="button" onClick={() => closeGuide(true)} className="pwa-install-button w-full rounded-2xl bg-orange-500 px-5 py-4 text-base font-black text-white transition hover:bg-orange-400 active:scale-[0.99]">
            {text.understood}
          </button>
        )}
        {!installed && supportsDirectInstall && (
          <button type="button" onClick={() => closeGuide(true)} className="mt-3 w-full py-2 text-xs font-bold text-zinc-400 hover:text-white">{text.later}</button>
        )}
      </section>
    </div>
  )
}
