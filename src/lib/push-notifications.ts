// Web Push 推播工具庫
// 處理推播訂閱、發送和管理

export interface PushSubscriptionData {
  endpoint: string
  keys: {
    p256dh: string
    auth: string
  }
}

export interface PushNotificationOptions {
  title: string
  body: string
  icon?: string
  image?: string
  badge?: string
  data?: any
  tag?: string
  requireInteraction?: boolean
  silent?: boolean
  vibrate?: number[]
  actions?: Array<{
    action: string
    title: string
    icon?: string
  }>
}

export interface PushPreferences {
  pushEnabled: boolean
  quietHoursStart?: string
  quietHoursEnd?: string
  timezone: string
  learningReminders: boolean
  teacherFeedback: boolean
  newContent: boolean
  systemNotifications: boolean
  marketing: boolean
  maxDailyNotifications: number
}

class PushNotificationManager {
  private vapidPublicKey: string
  private isSupported: boolean = false
  private registration: ServiceWorkerRegistration | null = null

  constructor() {
    this.vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || ''
    this.isSupported = this.checkSupport()
  }

  // 檢查瀏覽器支援
  private checkSupport(): boolean {
    if (typeof window === 'undefined') return false
    
    return 'serviceWorker' in navigator &&
           'PushManager' in window &&
           'Notification' in window
  }

  // 檢查是否支援推播
  isSupported(): boolean {
    return this.isSupported
  }

  // 檢查推播權限
  async getPermission(): Promise<NotificationPermission> {
    if (!this.isSupported) {
      return 'denied'
    }
    return Notification.permission
  }

  // 請求推播權限
  async requestPermission(): Promise<NotificationPermission> {
    if (!this.isSupported) {
      throw new Error('Push notifications not supported')
    }

    // iOS 需要在用戶手勢中請求權限
    const permission = await Notification.requestPermission()
    
    if (permission === 'granted') {
      // 追蹤權限授予事件
      if (typeof window !== 'undefined' && (window as any).analytics) {
        (window as any).analytics.track('push_permission_granted')
      }
    }

    return permission
  }

  // 獲取 Service Worker 註冊
  private async getServiceWorkerRegistration(): Promise<ServiceWorkerRegistration> {
    if (this.registration) {
      return this.registration
    }

    if ('serviceWorker' in navigator) {
      this.registration = await navigator.serviceWorker.ready
      return this.registration
    }

    throw new Error('Service Worker not available')
  }

  // 訂閱推播
  async subscribe(): Promise<PushSubscriptionData | null> {
    if (!this.isSupported) {
      throw new Error('Push notifications not supported')
    }

    const permission = await this.getPermission()
    if (permission !== 'granted') {
      throw new Error('Push permission not granted')
    }

    try {
      const registration = await this.getServiceWorkerRegistration()
      
      // 檢查是否已有訂閱
      const existingSubscription = await registration.pushManager.getSubscription()
      if (existingSubscription) {
        return this.subscriptionToData(existingSubscription)
      }

      // 創建新訂閱
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: this.urlBase64ToUint8Array(this.vapidPublicKey)
      })

      return this.subscriptionToData(subscription)

    } catch (error) {
      console.error('Failed to subscribe to push notifications:', error)
      throw error
    }
  }

  // 取消訂閱
  async unsubscribe(): Promise<boolean> {
    if (!this.isSupported) {
      return false
    }

    try {
      const registration = await this.getServiceWorkerRegistration()
      const subscription = await registration.pushManager.getSubscription()
      
      if (subscription) {
        const success = await subscription.unsubscribe()
        if (success) {
          console.log('Push subscription cancelled')
        }
        return success
      }

      return true
    } catch (error) {
      console.error('Failed to unsubscribe from push notifications:', error)
      return false
    }
  }

  // 獲取當前訂閱
  async getCurrentSubscription(): Promise<PushSubscriptionData | null> {
    if (!this.isSupported) {
      return null
    }

    try {
      const registration = await this.getServiceWorkerRegistration()
      const subscription = await registration.pushManager.getSubscription()
      
      return subscription ? this.subscriptionToData(subscription) : null
    } catch (error) {
      console.error('Failed to get current subscription:', error)
      return null
    }
  }

  // 發送訂閱到伺服器
  async sendSubscriptionToServer(subscription: PushSubscriptionData): Promise<boolean> {
    try {
      const response = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          endpoint: subscription.endpoint,
          keys: subscription.keys,
          userAgent: navigator.userAgent,
          platform: this.getPlatform()
        })
      })

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }

      const result = await response.json()
      return result.success

    } catch (error) {
      console.error('Failed to send subscription to server:', error)
      return false
    }
  }

  // 從伺服器移除訂閱
  async removeSubscriptionFromServer(endpoint: string): Promise<boolean> {
    try {
      const response = await fetch(`/api/push/subscribe?endpoint=${encodeURIComponent(endpoint)}`, {
        method: 'DELETE'
      })

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }

      const result = await response.json()
      return result.success

    } catch (error) {
      console.error('Failed to remove subscription from server:', error)
      return false
    }
  }

  // 完整的訂閱流程
  async enablePushNotifications(): Promise<boolean> {
    try {
      // 1. 檢查支援
      if (!this.isSupported) {
        throw new Error('Push notifications not supported')
      }

      // 2. 請求權限
      const permission = await this.requestPermission()
      if (permission !== 'granted') {
        throw new Error('Push permission denied')
      }

      // 3. 訂閱推播
      const subscription = await this.subscribe()
      if (!subscription) {
        throw new Error('Failed to create subscription')
      }

      // 4. 發送到伺服器
      const success = await this.sendSubscriptionToServer(subscription)
      if (!success) {
        throw new Error('Failed to register subscription on server')
      }

      console.log('Push notifications enabled successfully')
      return true

    } catch (error) {
      console.error('Failed to enable push notifications:', error)
      return false
    }
  }

  // 完整的取消訂閱流程
  async disablePushNotifications(): Promise<boolean> {
    try {
      const subscription = await this.getCurrentSubscription()
      
      if (subscription) {
        // 從伺服器移除
        await this.removeSubscriptionFromServer(subscription.endpoint)
        
        // 取消瀏覽器訂閱
        await this.unsubscribe()
      }

      console.log('Push notifications disabled successfully')
      return true

    } catch (error) {
      console.error('Failed to disable push notifications:', error)
      return false
    }
  }

  // 獲取推播偏好
  async getPreferences(): Promise<PushPreferences | null> {
    try {
      const response = await fetch('/api/push/preferences')
      
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }

      const result = await response.json()
      return result.preferences

    } catch (error) {
      console.error('Failed to get push preferences:', error)
      return null
    }
  }

  // 更新推播偏好
  async updatePreferences(preferences: Partial<PushPreferences>): Promise<boolean> {
    try {
      const response = await fetch('/api/push/preferences', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(preferences)
      })

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }

      const result = await response.json()
      return result.success

    } catch (error) {
      console.error('Failed to update push preferences:', error)
      return false
    }
  }

  // 顯示本地通知（測試用）
  async showLocalNotification(options: PushNotificationOptions): Promise<void> {
    if (!this.isSupported) {
      throw new Error('Notifications not supported')
    }

    const permission = await this.getPermission()
    if (permission !== 'granted') {
      throw new Error('Notification permission not granted')
    }

    const registration = await this.getServiceWorkerRegistration()
    
    await registration.showNotification(options.title, {
      body: options.body,
      icon: options.icon || '/icons/icon-192x192.png',
      image: options.image,
      badge: options.badge || '/icons/badge-72x72.png',
      data: options.data || {},
      tag: options.tag,
      requireInteraction: options.requireInteraction || false,
      silent: options.silent || false,
      vibrate: options.vibrate || [200, 100, 200],
      actions: options.actions || []
    })
  }

  // 工具函數：轉換訂閱格式
  private subscriptionToData(subscription: PushSubscription): PushSubscriptionData {
    const key = subscription.getKey('p256dh')
    const auth = subscription.getKey('auth')

    return {
      endpoint: subscription.endpoint,
      keys: {
        p256dh: key ? this.arrayBufferToBase64(key) : '',
        auth: auth ? this.arrayBufferToBase64(auth) : ''
      }
    }
  }

  // 工具函數：Base64 URL 轉 Uint8Array
  private urlBase64ToUint8Array(base64String: string): Uint8Array {
    const padding = '='.repeat((4 - base64String.length % 4) % 4)
    const base64 = (base64String + padding)
      .replace(/-/g, '+')
      .replace(/_/g, '/')

    const rawData = window.atob(base64)
    const outputArray = new Uint8Array(rawData.length)

    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i)
    }
    return outputArray
  }

  // 工具函數：ArrayBuffer 轉 Base64
  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer)
    let binary = ''
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i])
    }
    return window.btoa(binary)
  }

  // 獲取平台資訊
  private getPlatform(): string {
    const userAgent = navigator.userAgent.toLowerCase()
    
    if (userAgent.includes('android')) return 'android'
    if (userAgent.includes('iphone') || userAgent.includes('ipad')) return 'ios'
    return 'web'
  }
}

// 單例模式
export const pushNotificationManager = new PushNotificationManager()

// 工具函數
export const isPushSupported = () => pushNotificationManager.isSupported()
export const getPushPermission = () => pushNotificationManager.getPermission()
export const requestPushPermission = () => pushNotificationManager.requestPermission()
export const enablePushNotifications = () => pushNotificationManager.enablePushNotifications()
export const disablePushNotifications = () => pushNotificationManager.disablePushNotifications()
export const getPushPreferences = () => pushNotificationManager.getPreferences()
export const updatePushPreferences = (preferences: Partial<PushPreferences>) => 
  pushNotificationManager.updatePreferences(preferences)
export const showLocalNotification = (options: PushNotificationOptions) =>
  pushNotificationManager.showLocalNotification(options)

export default pushNotificationManager
