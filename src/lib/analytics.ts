import { supabase } from './supabase'

// 事件類型定義
export type EventType = 
  | 'page_view'
  | 'signup_started'
  | 'signup_completed'
  | 'login_completed'
  | 'play_start'
  | 'play_pause'
  | 'play_resume'
  | 'play_seek'
  | 'play_complete'
  | 'lesson_started'
  | 'lesson_completed'
  | 'course_started'
  | 'course_completed'
  | 'subscribe_started'
  | 'subscribe_succeeded'
  | 'subscribe_cancelled'
  | 'submission_created'
  | 'submission_approved'
  | 'like_added'
  | 'like_removed'
  | 'comment_added'
  | 'achievement_earned'
  | 'bookmark_added'
  | 'bookmark_removed'
  | 'task_completed'
  | 'search_performed'
  | 'share_clicked'
  | 'referral_clicked'
  | 'experiment_exposure'
  | 'download_started'
  | 'error_occurred'
  // PWA 相關事件
  | 'pwa_installed'
  | 'pwa_install_prompt_shown'
  | 'pwa_install_prompt_dismissed'
  | 'push_subscribed'
  | 'push_unsubscribed'
  | 'push_permission_granted'
  | 'push_permission_denied'
  | 'offline_view'
  | 'offline_download'
  | 'offline_cache_cleared'
  | 'pip_enter'
  | 'pip_exit'
  | 'media_session_action'

export interface EventPayload {
  type: EventType
  courseId?: number
  lessonId?: number
  submissionId?: number
  value?: number
  meta?: Record<string, any>
}

export interface AnalyticsConfig {
  apiEndpoint?: string
  enableDebug?: boolean
  enableAutoTracking?: boolean
  sessionTimeout?: number // minutes
}

class Analytics {
  private sessionId: string | null = null
  private config: AnalyticsConfig
  private eventQueue: EventPayload[] = []
  private isOnline = true
  private lastActivity = Date.now()
  private sessionTimer: NodeJS.Timeout | null = null

  constructor(config: AnalyticsConfig = {}) {
    this.config = {
      apiEndpoint: '/api/track',
      enableDebug: false,
      enableAutoTracking: true,
      sessionTimeout: 30, // 30 minutes
      ...config
    }

    if (typeof window !== 'undefined') {
      this.initSession()
      this.setupEventListeners()
      this.startSessionTimer()
    }
  }

  // 初始化會話
  private initSession() {
    // 嘗試從 localStorage 獲取現有會話
    const stored = localStorage.getItem('analytics_session')
    const now = Date.now()

    if (stored) {
      try {
        const session = JSON.parse(stored)
        const sessionAge = now - session.timestamp
        const timeoutMs = this.config.sessionTimeout! * 60 * 1000

        if (sessionAge < timeoutMs) {
          this.sessionId = session.id
          this.lastActivity = session.timestamp
          this.log('Restored existing session:', this.sessionId)
        }
      } catch (error) {
        this.log('Failed to restore session:', error)
      }
    }

    // 創建新會話
    if (!this.sessionId) {
      this.sessionId = this.generateSessionId()
      this.saveSession()
      this.log('Created new session:', this.sessionId)
    }

    // 自動追蹤頁面瀏覽
    if (this.config.enableAutoTracking) {
      this.trackPageView()
    }
  }

  // 生成會話 ID
  private generateSessionId(): string {
    return 'sess_' + Math.random().toString(36).substring(2, 15) + 
           Math.random().toString(36).substring(2, 15) + 
           '_' + Date.now().toString(36)
  }

  // 保存會話到 localStorage
  private saveSession() {
    if (!this.sessionId) return

    const session = {
      id: this.sessionId,
      timestamp: Date.now()
    }

    try {
      localStorage.setItem('analytics_session', JSON.stringify(session))
    } catch (error) {
      this.log('Failed to save session:', error)
    }
  }

  // 設置事件監聽器
  private setupEventListeners() {
    // 在線狀態監聽
    window.addEventListener('online', () => {
      this.isOnline = true
      this.flushQueue()
    })

    window.addEventListener('offline', () => {
      this.isOnline = false
    })

    // 頁面卸載時發送剩餘事件
    window.addEventListener('beforeunload', () => {
      this.flushQueue(true)
    })

    // 頁面可見性變化
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.updateActivity()
      }
    })

    // 用戶活動監聽
    const activityEvents = ['click', 'scroll', 'keypress', 'mousemove']
    activityEvents.forEach(event => {
      document.addEventListener(event, this.throttle(() => {
        this.updateActivity()
      }, 5000)) // 5秒內最多更新一次
    })
  }

  // 啟動會話計時器
  private startSessionTimer() {
    if (this.sessionTimer) {
      clearInterval(this.sessionTimer)
    }

    this.sessionTimer = setInterval(() => {
      const now = Date.now()
      const inactiveTime = now - this.lastActivity
      const timeoutMs = this.config.sessionTimeout! * 60 * 1000

      if (inactiveTime > timeoutMs) {
        this.log('Session expired due to inactivity')
        this.renewSession()
      }
    }, 60000) // 每分鐘檢查一次
  }

  // 更新活動時間
  private updateActivity() {
    this.lastActivity = Date.now()
    this.saveSession()
  }

  // 續期會話
  private renewSession() {
    this.sessionId = this.generateSessionId()
    this.saveSession()
    this.log('Session renewed:', this.sessionId)
  }

  // 節流函數
  private throttle(func: Function, limit: number) {
    let inThrottle: boolean
    return function(this: any, ...args: any[]) {
      if (!inThrottle) {
        func.apply(this, args)
        inThrottle = true
        setTimeout(() => inThrottle = false, limit)
      }
    }
  }

  // 日誌輸出
  private log(...args: any[]) {
    if (this.config.enableDebug) {
      console.log('[Analytics]', ...args)
    }
  }

  // 獲取設備和環境資訊
  private getDeviceInfo() {
    if (typeof window === 'undefined') return {}

    return {
      screen_width: window.screen.width,
      screen_height: window.screen.height,
      viewport_width: window.innerWidth,
      viewport_height: window.innerHeight,
      user_agent: navigator.userAgent,
      language: navigator.language,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      referrer: document.referrer,
      url: window.location.href,
      path: window.location.pathname,
      search: window.location.search,
      hash: window.location.hash
    }
  }

  // 獲取 UTM 參數
  private getUTMParams() {
    if (typeof window === 'undefined') return {}

    const urlParams = new URLSearchParams(window.location.search)
    const utmParams: Record<string, string> = {}

    const utmKeys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']
    utmKeys.forEach(key => {
      const value = urlParams.get(key)
      if (value) {
        utmParams[key] = value
      }
    })

    return utmParams
  }

  // 主要追蹤方法
  async track(payload: EventPayload): Promise<void> {
    if (!this.sessionId) {
      this.log('No session ID, skipping event:', payload.type)
      return
    }

    const event = {
      ...payload,
      meta: {
        ...this.getDeviceInfo(),
        ...this.getUTMParams(),
        ...payload.meta,
        timestamp: Date.now(),
        session_id: this.sessionId
      }
    }

    this.log('Tracking event:', event)

    // 添加到隊列
    this.eventQueue.push(event)

    // 立即發送或加入隊列
    if (this.isOnline) {
      await this.flushQueue()
    }

    this.updateActivity()
  }

  // 發送事件隊列
  private async flushQueue(useBeacon = false): Promise<void> {
    if (this.eventQueue.length === 0) return

    const events = [...this.eventQueue]
    this.eventQueue = []

    try {
      if (useBeacon && navigator.sendBeacon) {
        // 使用 Beacon API（頁面卸載時）
        const success = navigator.sendBeacon(
          this.config.apiEndpoint!,
          JSON.stringify({ events })
        )
        if (success) {
          this.log('Events sent via beacon:', events.length)
        } else {
          // Beacon 失敗，重新加入隊列
          this.eventQueue.unshift(...events)
        }
      } else {
        // 使用 fetch API
        const response = await fetch(this.config.apiEndpoint!, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ events }),
          keepalive: true
        })

        if (response.ok) {
          this.log('Events sent via fetch:', events.length)
        } else {
          throw new Error(`HTTP ${response.status}`)
        }
      }
    } catch (error) {
      this.log('Failed to send events:', error)
      // 重新加入隊列（最多保留 100 個事件）
      this.eventQueue.unshift(...events.slice(-100))
    }
  }

  // 便捷方法
  async trackPageView(path?: string) {
    await this.track({
      type: 'page_view',
      meta: {
        path: path || (typeof window !== 'undefined' ? window.location.pathname : ''),
      }
    })
  }

  async trackPlay(courseId: number, lessonId: number, currentTime: number = 0) {
    await this.track({
      type: 'play_start',
      courseId,
      lessonId,
      value: currentTime
    })
  }

  async trackPause(courseId: number, lessonId: number, currentTime: number) {
    await this.track({
      type: 'play_pause',
      courseId,
      lessonId,
      value: currentTime
    })
  }

  async trackSeek(courseId: number, lessonId: number, fromTime: number, toTime: number) {
    await this.track({
      type: 'play_seek',
      courseId,
      lessonId,
      value: toTime,
      meta: { from_time: fromTime }
    })
  }

  async trackLessonComplete(courseId: number, lessonId: number, watchTime: number) {
    await this.track({
      type: 'lesson_completed',
      courseId,
      lessonId,
      value: watchTime
    })
  }

  async trackSubscription(planId: string, amount: number, currency = 'TWD') {
    await this.track({
      type: 'subscribe_succeeded',
      value: amount,
      meta: { plan_id: planId, currency }
    })
  }

  async trackSubmission(submissionId: number, courseId: number) {
    await this.track({
      type: 'submission_created',
      submissionId,
      courseId
    })
  }

  async trackSearch(query: string, resultsCount: number) {
    await this.track({
      type: 'search_performed',
      value: resultsCount,
      meta: { query }
    })
  }

  async trackShare(platform: string, url: string) {
    await this.track({
      type: 'share_clicked',
      meta: { platform, url }
    })
  }

  async trackError(error: string, context?: any) {
    await this.track({
      type: 'error_occurred',
      meta: { error, context }
    })
  }

  // PWA 相關追蹤方法
  async trackPWAInstalled() {
    await this.track({
      type: 'pwa_installed',
      meta: {
        platform: this.getPlatform(),
        install_source: 'browser_prompt'
      }
    })
  }

  async trackPWAInstallPrompt(action: 'shown' | 'dismissed' | 'accepted') {
    const eventType = action === 'shown' ? 'pwa_install_prompt_shown' : 'pwa_install_prompt_dismissed'
    await this.track({
      type: eventType,
      meta: {
        platform: this.getPlatform(),
        action
      }
    })
  }

  async trackPushSubscription(action: 'subscribed' | 'unsubscribed', endpoint?: string) {
    const eventType = action === 'subscribed' ? 'push_subscribed' : 'push_unsubscribed'
    await this.track({
      type: eventType,
      meta: {
        platform: this.getPlatform(),
        endpoint_hash: endpoint ? this.hashString(endpoint) : undefined
      }
    })
  }

  async trackPushPermission(granted: boolean) {
    const eventType = granted ? 'push_permission_granted' : 'push_permission_denied'
    await this.track({
      type: eventType,
      meta: {
        platform: this.getPlatform()
      }
    })
  }

  async trackOfflineView(path: string, materialId?: string) {
    await this.track({
      type: 'offline_view',
      meta: {
        path,
        material_id: materialId,
        is_offline: !navigator.onLine
      }
    })
  }

  async trackOfflineDownload(materialId: string, fileCount: number, totalSize?: number) {
    await this.track({
      type: 'offline_download',
      meta: {
        material_id: materialId,
        file_count: fileCount,
        total_size: totalSize,
        platform: this.getPlatform()
      }
    })
  }

  async trackOfflineCacheCleared(freedSize: number) {
    await this.track({
      type: 'offline_cache_cleared',
      meta: {
        freed_size: freedSize,
        platform: this.getPlatform()
      }
    })
  }

  async trackPictureInPicture(action: 'enter' | 'exit', videoId?: string) {
    const eventType = action === 'enter' ? 'pip_enter' : 'pip_exit'
    await this.track({
      type: eventType,
      meta: {
        video_id: videoId,
        platform: this.getPlatform()
      }
    })
  }

  async trackMediaSessionAction(action: string, videoId?: string) {
    await this.track({
      type: 'media_session_action',
      meta: {
        action,
        video_id: videoId,
        platform: this.getPlatform()
      }
    })
  }

  // 工具方法
  private getPlatform(): string {
    if (typeof window === 'undefined') return 'server'

    const userAgent = navigator.userAgent.toLowerCase()

    if (userAgent.includes('android')) return 'android'
    if (userAgent.includes('iphone') || userAgent.includes('ipad')) return 'ios'
    if (userAgent.includes('mac')) return 'macos'
    if (userAgent.includes('win')) return 'windows'
    if (userAgent.includes('linux')) return 'linux'

    return 'web'
  }

  private hashString(str: string): string {
    let hash = 0
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i)
      hash = ((hash << 5) - hash) + char
      hash = hash & hash // Convert to 32bit integer
    }
    return hash.toString(36)
  }

  // 獲取會話 ID
  getSessionId(): string | null {
    return this.sessionId
  }

  // 清理資源
  destroy() {
    if (this.sessionTimer) {
      clearInterval(this.sessionTimer)
      this.sessionTimer = null
    }
    this.flushQueue(true)
  }
}

// 全局實例
let analyticsInstance: Analytics | null = null

export function initAnalytics(config?: AnalyticsConfig): Analytics {
  if (!analyticsInstance) {
    analyticsInstance = new Analytics(config)
  }
  return analyticsInstance
}

export function getAnalytics(): Analytics | null {
  return analyticsInstance
}

// 便捷函數
export const track = (payload: EventPayload) => {
  return analyticsInstance?.track(payload)
}

export const trackPageView = (path?: string) => {
  return analyticsInstance?.trackPageView(path)
}

export const trackPlay = (courseId: number, lessonId: number, currentTime?: number) => {
  return analyticsInstance?.trackPlay(courseId, lessonId, currentTime)
}

export const trackPause = (courseId: number, lessonId: number, currentTime: number) => {
  return analyticsInstance?.trackPause(courseId, lessonId, currentTime)
}

export const trackLessonComplete = (courseId: number, lessonId: number, watchTime: number) => {
  return analyticsInstance?.trackLessonComplete(courseId, lessonId, watchTime)
}

export const trackSubscription = (planId: string, amount: number, currency?: string) => {
  return analyticsInstance?.trackSubscription(planId, amount, currency)
}

export const trackSubmission = (submissionId: number, courseId: number) => {
  return analyticsInstance?.trackSubmission(submissionId, courseId)
}

export const trackSearch = (query: string, resultsCount: number) => {
  return analyticsInstance?.trackSearch(query, resultsCount)
}

export const trackShare = (platform: string, url: string) => {
  return analyticsInstance?.trackShare(platform, url)
}

export const trackError = (error: string, context?: any) => {
  return analyticsInstance?.trackError(error, context)
}

// PWA 相關便捷函數
export const trackPWAInstalled = () => {
  return analyticsInstance?.trackPWAInstalled()
}

export const trackPWAInstallPrompt = (action: 'shown' | 'dismissed' | 'accepted') => {
  return analyticsInstance?.trackPWAInstallPrompt(action)
}

export const trackPushSubscription = (action: 'subscribed' | 'unsubscribed', endpoint?: string) => {
  return analyticsInstance?.trackPushSubscription(action, endpoint)
}

export const trackPushPermission = (granted: boolean) => {
  return analyticsInstance?.trackPushPermission(granted)
}

export const trackOfflineView = (path: string, materialId?: string) => {
  return analyticsInstance?.trackOfflineView(path, materialId)
}

export const trackOfflineDownload = (materialId: string, fileCount: number, totalSize?: number) => {
  return analyticsInstance?.trackOfflineDownload(materialId, fileCount, totalSize)
}

export const trackOfflineCacheCleared = (freedSize: number) => {
  return analyticsInstance?.trackOfflineCacheCleared(freedSize)
}

export const trackPictureInPicture = (action: 'enter' | 'exit', videoId?: string) => {
  return analyticsInstance?.trackPictureInPicture(action, videoId)
}

export const trackMediaSessionAction = (action: string, videoId?: string) => {
  return analyticsInstance?.trackMediaSessionAction(action, videoId)
}

export default Analytics
