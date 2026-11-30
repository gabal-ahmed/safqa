import { useEffect } from 'react'
import type { OutbidNotificationDto } from '../api/types/realtime'
import { useAuth } from '../auth/useAuth'
import { useStomp } from './useStomp'

/** The backend's /user/queue variant is broken (numeric id vs email principal). */
export function useOutbidNotifications(
  onOutbid: (notification: OutbidNotificationDto) => void,
) {
  const { user } = useAuth()
  const { subscribe } = useStomp()

  useEffect(() => {
    if (!user) return
    return subscribe(`/topic/users/${user.userId}/outbid`, onOutbid)
  }, [user, subscribe, onOutbid])
}
