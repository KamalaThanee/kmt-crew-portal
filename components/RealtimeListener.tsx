'use client'
import { useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import { matchesPpeRequestUser } from '@/lib/ppeRequests'
import { isAdminRole } from '@/lib/roles'
import { toast } from 'sonner'
import { BellRing, CheckCircle2, XCircle } from 'lucide-react'

export function RealtimeListener() {
  useEffect(() => {
    const playNotificationSound = () => {
      try {
        const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)()
        const oscillator = audioContext.createOscillator()
        const gainNode = audioContext.createGain()

        oscillator.type = 'sine'
        oscillator.frequency.setValueAtTime(880, audioContext.currentTime)
        gainNode.gain.setValueAtTime(0.001, audioContext.currentTime)
        gainNode.gain.exponentialRampToValueAtTime(0.06, audioContext.currentTime + 0.02)
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.3)

        oscillator.connect(gainNode)
        gainNode.connect(audioContext.destination)
        oscillator.start()
        oscillator.stop(audioContext.currentTime + 0.3)
      } catch {
        // Ignore browsers that block autoplay audio.
      }
    }

    const showBrowserNotification = (title: string, body: string) => {
      if (typeof window === 'undefined' || !('Notification' in window)) return
      if (document.visibilityState === 'visible' && document.hasFocus()) return
      if (Notification.permission !== 'granted') return

      new Notification(title, {
        body,
        silent: false,
      })
    }

    const goTo = (path: string) => {
      window.location.href = path
    }

    const userStr = localStorage.getItem('kmt_user')
    if (!userStr) return
    const user = JSON.parse(userStr)
    const isAdmin = isAdminRole(user.position)
    const seenNotificationKey = `kmt:realtime-notified:v1:${user.id}`
    const markNotificationSeen = (eventKey: string) => {
      try {
        const seen = JSON.parse(localStorage.getItem(seenNotificationKey) || '[]') as string[]
        if (seen.includes(eventKey)) return false
        localStorage.setItem(seenNotificationKey, JSON.stringify([...seen, eventKey].slice(-100)))
        return true
      } catch {
        return true
      }
    }

    const requestChannel = supabase.channel('ppe-requests')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'ppe_requests' }, (payload) => {
        if (!isAdmin || !markNotificationSeen(`request:${payload.new.id}:created`)) return

        toast('New Request Arrived!', {
          icon: <BellRing className="text-amber-500" />,
          description: 'Open direct issue flow',
          duration: 8000,
          action: {
            label: 'Open',
            onClick: () => goTo('/ppe'),
          },
        })
        playNotificationSound()
        showBrowserNotification('New PPE Request', 'Open Issue PPE to handle this request.')
        window.dispatchEvent(new Event('new-notification'))
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'ppe_requests' }, async (payload) => {
        const isOwner = await matchesPpeRequestUser(payload.new, user)
        if (!isOwner) return

        const newStatus = payload.new.status
        const oldStatus = payload.old.status
        if (newStatus === 'approved' && oldStatus !== 'approved' && markNotificationSeen(`request:${payload.new.id}:approved`)) {
          toast.success('PPE Ready to Receive', {
            icon: <CheckCircle2 className="text-emerald-500"/>,
            description: 'Please confirm receiving in My Requests',
            duration: 10000,
            action: {
              label: 'Open',
              onClick: () => goTo('/my-requests'),
            },
          })
          playNotificationSound()
          showBrowserNotification('PPE Ready to Receive', 'Please confirm receiving in My Requests.')
          window.dispatchEvent(new Event('new-notification'))
        } else if (newStatus === 'rejected' && oldStatus !== 'rejected' && markNotificationSeen(`request:${payload.new.id}:rejected`)) {
          toast.error('PPE Issue Rejected', {
            icon: <XCircle className="text-red-500"/>,
            description: 'Please contact admin',
            action: {
              label: 'Open',
              onClick: () => goTo('/my-requests'),
            },
          })
          playNotificationSound()
          showBrowserNotification('PPE Issue Rejected', 'Please contact admin for details.')
          window.dispatchEvent(new Event('new-notification'))
        }
      }).subscribe()

    return () => {
      supabase.removeChannel(requestChannel)
    }
  }, [])
  return null
}
