'use client'

import { useCallback, useEffect, useState } from 'react'
import { Activity, BookOpen, Boxes, ClipboardCheck, Clock, FileText, PackageCheck, ShipWheel, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import type { CurrentUser } from '@/lib/currentUser'
import { type CrewActionItem } from '@/lib/navbarNotifications'

export type { CrewActionItem } from '@/lib/navbarNotifications'

export type AdminActionItem = {
  id: string
  href: string
  title: string
  description: string
  meta: string
  countLabel?: string
  tone: 'amber' | 'red' | 'violet' | 'sky' | 'emerald'
  icon: typeof Clock
  isUnread?: boolean
}

export type NavbarNotificationData = {
  pending: number
  lowStock: number
  expiredCerts: number
  ppeSizeActions: CrewActionItem[]
  pendingActions?: AdminActionItem[]
  shipCertActions: CrewActionItem[]
  adminActions: AdminActionItem[]
  personalUpdates: CrewActionItem[]
  personalCertActions: CrewActionItem[]
  updates: CrewActionItem[]
  approvedCount: number
  personalApprovedCount: number
  personalCertAlertCount: number
  ppeSizeAlertCount: number
  shipCertAlertCount: number
}

type PpeSizeWindow = {
  id?: string
  title?: string | null
  deadline_at?: string | null
}

const emptyNotifications: NavbarNotificationData = {
  pending: 0,
  lowStock: 0,
  expiredCerts: 0,
  ppeSizeActions: [],
  shipCertActions: [],
  adminActions: [],
  personalUpdates: [],
  personalCertActions: [],
  updates: [],
  approvedCount: 0,
  personalApprovedCount: 0,
  personalCertAlertCount: 0,
  ppeSizeAlertCount: 0,
  shipCertAlertCount: 0,
}

function buildPpeSizeActions(windowRow: PpeSizeWindow | null, user: CurrentUser | null): CrewActionItem[] {
  if (!windowRow?.id || !user?.id) return []
  if (String((user as any).ppe_size_confirmed_window_id || '') === String(windowRow.id)) return []

  const deadline = windowRow.deadline_at ? `Deadline ${new Date(windowRow.deadline_at).toLocaleString('en-GB')}` : 'Boiler suit and safety boots survey'
  return [{
    id: `ppe-size-${windowRow.id}`,
    status: 'ppe-size',
    title: windowRow.title || 'Confirm PPE sizes',
    description: deadline,
    href: '/dashboard?ppe=size#ppe-size-update',
  }]
}

export function useNavbarNotifications({
  user,
  isAdmin,
  pathname,
  setShowNotif,
  setShowProfile,
}: {
  user: CurrentUser | null
  isAdmin: boolean
  pathname: string
  setShowNotif: (value: boolean | ((previous: boolean) => boolean)) => void
  setShowProfile: (value: boolean) => void
}) {
  const [notifData, setNotifData] = useState<NavbarNotificationData>(emptyNotifications)
  const [unreadCount, setUnreadCount] = useState(0)
  const [activityReadThrough, setActivityReadThrough] = useState('')

  const activityIcon = (icon: string) => ({
    ship: ShipWheel,
    inventory: Boxes,
    cv: UserRound,
    sms: BookOpen,
    report: FileText,
    ppe: PackageCheck,
    file: ClipboardCheck,
  }[icon] || Activity)

  useEffect(() => {
    if (!user?.id) return
    let fetchInFlight = false
    let refreshPending = false
    let refreshTimer: number | undefined
    let initialFeedLoaded = false

    const fetchNotifications = async (showActivityToast = false) => {
      if (fetchInFlight) {
        refreshPending = refreshPending || showActivityToast
        return
      }
      fetchInFlight = true
      try {
        let currentTotal = 0
        let activityUnread = 0
        const params = new URLSearchParams({
          userId: String(user.id || ''),
          fullName: String(user.full_name || ''),
          isAdmin: isAdmin ? 'true' : 'false',
        })
        const response = await fetch(`/api/navbar-notifications?${params.toString()}`, {
          cache: 'no-store',
          headers: {
            'x-kmt-user-id': String(user.id || ''),
            'x-kmt-pin': String(user.pin || ''),
          },
        })
        const payload = await response.json()
        if (!response.ok) return

        const activityItems = (payload.adminActions || []) as AdminActionItem[]
        const activityToastStorageKey = `kmt:activity-toast:v1:${user.id}`
        let seenActivityIds = new Set<string>()
        try {
          const storedActivityIds = localStorage.getItem(activityToastStorageKey)
          seenActivityIds = new Set<string>(storedActivityIds ? JSON.parse(storedActivityIds) : [])
        } catch {
          // Notification refresh remains usable if browser storage is unavailable.
        }
        const newActivityItems = initialFeedLoaded && showActivityToast
          ? activityItems.filter((item) => !seenActivityIds.has(String(item.id)))
          : []
        for (const item of activityItems) seenActivityIds.add(String(item.id))
        try {
          localStorage.setItem(activityToastStorageKey, JSON.stringify(Array.from(seenActivityIds).slice(-60)))
        } catch {
          // Do not block notification rendering when browser storage is unavailable.
        }
        initialFeedLoaded = true
        if (newActivityItems.length > 0) {
          const latest = newActivityItems[0]
          toast(latest.title, {
            description: `${latest.description}${newActivityItems.length > 1 ? ` · +${newActivityItems.length - 1} more` : ''}`,
            duration: 8000,
            action: {
              label: 'Open',
              onClick: () => window.location.assign(latest.href || '/'),
            },
          })
        }

        if (isAdmin) {
          const pendingActions: AdminActionItem[] = (payload.pendingActions || []).map((item: any) => ({
            ...item,
            icon: Clock,
          }))
          const personalUpdates: CrewActionItem[] = payload.personalUpdates || []
          const personalApprovedCount = payload.personalApprovedCount || 0
          const ppeSizeActions: CrewActionItem[] = payload.ppeSizeActions || []
          const ppeSizeAlertCount = payload.ppeSizeAlertCount || 0
          const adminActions: AdminActionItem[] = activityItems.map((item) => ({
            ...item,
            icon: activityIcon(String(item.icon)),
          }))
          setActivityReadThrough(payload.activityReadThrough || '')
          activityUnread = payload.activityUnreadCount || 0

          setNotifData({
            pending: payload.pending || 0,
            lowStock: 0,
            expiredCerts: 0,
            ppeSizeActions,
            pendingActions,
            shipCertActions: [],
            adminActions,
            personalUpdates,
            personalCertActions: [],
            updates: [],
            approvedCount: 0,
            personalApprovedCount,
            personalCertAlertCount: 0,
            ppeSizeAlertCount,
            shipCertAlertCount: 0,
          })
          currentTotal = ppeSizeAlertCount
        } else {
          const rows = payload.updates || []
          const actionItems: CrewActionItem[] = rows

          const approvedCount = rows.filter((req: any) => req.status === 'approved').length
          const ppeSizeActions: CrewActionItem[] = payload.ppeSizeActions || []
          const ppeSizeAlertCount = payload.ppeSizeAlertCount || 0

          const activityActions: AdminActionItem[] = activityItems.map((item) => ({
            ...item,
            icon: activityIcon(String(item.icon)),
          }))
          setActivityReadThrough(payload.activityReadThrough || '')
          activityUnread = payload.activityUnreadCount || 0
          setNotifData({
            pending: payload.pending || 0,
            lowStock: 0,
            expiredCerts: 0,
            ppeSizeActions,
            personalCertActions: [],
            shipCertActions: [],
            updates: actionItems,
            approvedCount,
            personalCertAlertCount: 0,
            ppeSizeAlertCount,
            adminActions: activityActions,
            personalUpdates: [],
            personalApprovedCount: 0,
            shipCertAlertCount: 0,
          })
          currentTotal = (payload.pending || 0) + ppeSizeAlertCount
        }

        const lastSeenTotal = parseInt(localStorage.getItem('kmt_notif_seen') || '0')
        const unread = currentTotal > lastSeenTotal ? currentTotal - lastSeenTotal : 0
        setUnreadCount(unread + activityUnread)
      } catch {
        // Keep the current notification state if a refresh temporarily fails.
      } finally {
        fetchInFlight = false
        if (refreshPending) {
          refreshPending = false
          window.setTimeout(() => fetchNotifications(true), 0)
        }
      }
    }

    fetchNotifications()
    const handleNewNotif = () => {
      window.clearTimeout(refreshTimer)
      refreshTimer = window.setTimeout(() => fetchNotifications(true), 250)
    }
    const handleFocus = () => fetchNotifications()
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchNotifications()
      }
    }
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') fetchNotifications()
    }, 30000)
    window.addEventListener('new-notification', handleNewNotif)
    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      window.clearInterval(interval)
      window.clearTimeout(refreshTimer)
      window.removeEventListener('new-notification', handleNewNotif)
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [user, isAdmin, pathname])

  const handleOpenNotif = useCallback(() => {
    setShowProfile(false)
    setShowNotif((previous) => {
      const isOpening = !previous

      if (isOpening) {
        const total =
          notifData.pending +
          notifData.lowStock +
          notifData.expiredCerts +
          (notifData.personalUpdates || []).length +
          (notifData.ppeSizeAlertCount || 0)
        localStorage.setItem('kmt_notif_seen', total.toString())
        setUnreadCount(0)
        void fetch('/api/navbar-notifications', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-kmt-user-id': String(user?.id || ''),
            'x-kmt-pin': String(user?.pin || ''),
          },
          body: JSON.stringify({ action: 'mark-read', readThrough: activityReadThrough || new Date().toISOString() }),
        })
      }

      return isOpening
    })
  }, [activityReadThrough, notifData, setShowNotif, setShowProfile, user])

  const clearReadNotifications = useCallback(async () => {
    if (!user?.id) return
    const request = (action: 'mark-read' | 'clear-read') => fetch('/api/navbar-notifications', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-kmt-user-id': String(user.id),
        'x-kmt-pin': String(user.pin || ''),
      },
      body: JSON.stringify({ action, readThrough: activityReadThrough || new Date().toISOString() }),
    })
    await request('mark-read')
    const response = await request('clear-read')
    if (!response.ok) return
    setNotifData((previous) => ({ ...previous, adminActions: [] }))
    setUnreadCount(0)
  }, [activityReadThrough, user])

  return { notifData, unreadCount, handleOpenNotif, clearReadNotifications }
}
