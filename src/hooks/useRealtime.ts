'use client'

import { useEffect, useRef } from 'react'
import { supabase } from '@/lib/supabase'
import type { RealtimeChannel } from '@supabase/supabase-js'

interface RealtimePayload {
  eventType: 'INSERT' | 'UPDATE' | 'DELETE'
  new?: any
  old?: any
}

interface UseRealtimeOptions {
  table: 'likes' | 'comments' | 'submissions'
  filter?: string
  onInsert?: (payload: RealtimePayload) => void
  onUpdate?: (payload: RealtimePayload) => void
  onDelete?: (payload: RealtimePayload) => void
}

export function useRealtime({
  table,
  filter,
  onInsert,
  onUpdate,
  onDelete
}: UseRealtimeOptions) {
  const channelRef = useRef<RealtimeChannel | null>(null)

  useEffect(() => {
    // 建立 Realtime 頻道
    const channelName = `realtime:${table}${filter ? `:${filter}` : ''}`
    const channel = supabase.channel(channelName)

    // 設定監聽器
    let subscription = channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: table,
        ...(filter && { filter })
      },
      (payload) => {
        console.log(`Realtime ${table} event:`, payload)
        
        switch (payload.eventType) {
          case 'INSERT':
            onInsert?.(payload)
            break
          case 'UPDATE':
            onUpdate?.(payload)
            break
          case 'DELETE':
            onDelete?.(payload)
            break
        }
      }
    )

    // 訂閱頻道
    subscription.subscribe((status) => {
      console.log(`Realtime ${table} subscription status:`, status)
    })

    channelRef.current = channel

    // 清理函數
    return () => {
      if (channelRef.current) {
        supabase.removeChannel(channelRef.current)
        channelRef.current = null
      }
    }
  }, [table, filter, onInsert, onUpdate, onDelete])

  return {
    channel: channelRef.current
  }
}

// 專門用於點讚的 Hook
export function useLikesRealtime(
  targetType: string,
  targetIds: string[],
  onLikeChange: (targetId: string, change: number) => void
) {
  return useRealtime({
    table: 'likes',
    filter: `target_type=eq.${targetType}`,
    onInsert: (payload) => {
      const { target_id } = payload.new
      if (targetIds.includes(target_id)) {
        onLikeChange(target_id, 1)
      }
    },
    onDelete: (payload) => {
      const { target_id } = payload.old
      if (targetIds.includes(target_id)) {
        onLikeChange(target_id, -1)
      }
    }
  })
}

// 專門用於評論的 Hook
export function useCommentsRealtime(
  targetType: string,
  targetIds: string[],
  onCommentChange: (targetId: string, change: number) => void
) {
  return useRealtime({
    table: 'comments',
    filter: `target_type=eq.${targetType}`,
    onInsert: (payload) => {
      const { target_id } = payload.new
      if (targetIds.includes(target_id)) {
        onCommentChange(target_id, 1)
      }
    },
    onDelete: (payload) => {
      const { target_id } = payload.old
      if (targetIds.includes(target_id)) {
        onCommentChange(target_id, -1)
      }
    }
  })
}

// 專門用於投稿狀態的 Hook
export function useSubmissionsRealtime(
  onSubmissionUpdate: (submission: any) => void
) {
  return useRealtime({
    table: 'submissions',
    onUpdate: (payload) => {
      onSubmissionUpdate(payload.new)
    }
  })
}
