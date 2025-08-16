// PWA 工具庫
// 處理 Service Worker、推播、安裝等 PWA 功能

export interface PWAInstallPrompt {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export interface MediaSessionMetadata {
  title: string
  artist: string
  album: string
  artwork: Array<{
    src: string
    sizes: string
    type: string
  }>
}

export interface MediaSessionActionHandlers {
  play?: () => void
  pause?: () => void
  seekbackward?: (details: { seekOffset?: number }) => void
  seekforward?: (details: { seekOffset?: number }) => void
  previoustrack?: () => void
  nexttrack?: () => void
}

class PWAManager {
  private deferredPrompt: PWAInstallPrompt | null = null
  private isInstalled = false
  private swRegistration: ServiceWorkerRegistration | null = null

  constructor() {
    if (typeof window !== 'undefined') {
      this.init()
    }
  }

  private async init() {
    // 檢查是否已安裝
    this.checkInstallStatus()
    
    // 註冊 Service Worker
    await this.registerServiceWorker()
    
    // 監聽安裝提示
    this.setupInstallPrompt()
    
    // 設定 Media Session
    this.setupMediaSession()
  }

  // 註冊 Service Worker
  async registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
    if ('serviceWorker' in navigator) {
      try {
        const registration = await navigator.serviceWorker.register('/sw.js', {
          scope: '/'
        })
        
        this.swRegistration = registration
        
        console.log('[PWA] Service Worker registered:', registration.scope)
        
        // 監聽更新
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                // 有新版本可用
                this.notifyUpdate()
              }
            })
          }
        })
        
        return registration
      } catch (error) {
        console.error('[PWA] Service Worker registration failed:', error)
        return null
      }
    }
    return null
  }

  // 檢查安裝狀態
  private checkInstallStatus() {
    // 檢查是否在 PWA 模式下運行
    this.isInstalled = window.matchMedia('(display-mode: standalone)').matches ||
                      (window.navigator as any).standalone === true ||
                      document.referrer.includes('android-app://')
  }

  // 設定安裝提示
  private setupInstallPrompt() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault()
      this.deferredPrompt = e as any
      console.log('[PWA] Install prompt available')
    })

    window.addEventListener('appinstalled', () => {
      this.isInstalled = true
      this.deferredPrompt = null
      console.log('[PWA] App installed')
      
      // 追蹤安裝事件
      if (typeof window !== 'undefined' && (window as any).analytics) {
        (window as any).analytics.track('pwa_installed')
      }
    })
  }

  // 設定 Media Session
  private setupMediaSession() {
    if ('mediaSession' in navigator) {
      // 預設 metadata
      navigator.mediaSession.metadata = new MediaMetadata({
        title: 'MAGE Guitar',
        artist: '專業吉他學習平台',
        album: '線上課程',
        artwork: [
          { src: '/icons/icon-96x96.png', sizes: '96x96', type: 'image/png' },
          { src: '/icons/icon-128x128.png', sizes: '128x128', type: 'image/png' },
          { src: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-256x256.png', sizes: '256x256', type: 'image/png' },
          { src: '/icons/icon-384x384.png', sizes: '384x384', type: 'image/png' },
          { src: '/icons/icon-512x512.png', sizes: '512x512', type: 'image/png' }
        ]
      })
    }
  }

  // 顯示安裝提示
  async showInstallPrompt(): Promise<boolean> {
    if (!this.deferredPrompt) {
      return false
    }

    try {
      await this.deferredPrompt.prompt()
      const choiceResult = await this.deferredPrompt.userChoice
      
      if (choiceResult.outcome === 'accepted') {
        console.log('[PWA] User accepted install prompt')
        return true
      } else {
        console.log('[PWA] User dismissed install prompt')
        return false
      }
    } catch (error) {
      console.error('[PWA] Install prompt failed:', error)
      return false
    } finally {
      this.deferredPrompt = null
    }
  }

  // 檢查是否可以安裝
  canInstall(): boolean {
    return !!this.deferredPrompt && !this.isInstalled
  }

  // 檢查是否已安裝
  isAppInstalled(): boolean {
    return this.isInstalled
  }

  // 更新 Media Session metadata
  updateMediaSession(metadata: MediaSessionMetadata) {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: metadata.title,
        artist: metadata.artist,
        album: metadata.album,
        artwork: metadata.artwork
      })
    }
  }

  // 設定 Media Session 動作處理器
  setMediaSessionHandlers(handlers: MediaSessionActionHandlers) {
    if ('mediaSession' in navigator) {
      const actions: Array<keyof MediaSessionActionHandlers> = [
        'play', 'pause', 'seekbackward', 'seekforward', 'previoustrack', 'nexttrack'
      ]

      actions.forEach(action => {
        if (handlers[action]) {
          try {
            navigator.mediaSession.setActionHandler(action, handlers[action] as any)
          } catch (error) {
            console.warn(`[PWA] Media Session action ${action} not supported:`, error)
          }
        }
      })
    }
  }

  // 啟用 Picture-in-Picture
  async enablePictureInPicture(videoElement: HTMLVideoElement): Promise<boolean> {
    if ('pictureInPictureEnabled' in document && !videoElement.disablePictureInPicture) {
      try {
        await videoElement.requestPictureInPicture()
        
        // 追蹤 PiP 事件
        if (typeof window !== 'undefined' && (window as any).analytics) {
          (window as any).analytics.track('pip_enter')
        }
        
        return true
      } catch (error) {
        console.error('[PWA] Picture-in-Picture failed:', error)
        return false
      }
    }
    return false
  }

  // 退出 Picture-in-Picture
  async exitPictureInPicture(): Promise<boolean> {
    if (document.pictureInPictureElement) {
      try {
        await document.exitPictureInPicture()
        return true
      } catch (error) {
        console.error('[PWA] Exit Picture-in-Picture failed:', error)
        return false
      }
    }
    return false
  }

  // 檢查是否支援 Picture-in-Picture
  supportsPictureInPicture(): boolean {
    return 'pictureInPictureEnabled' in document
  }

  // 快取教材
  async cacheMaterial(url: string): Promise<boolean> {
    if (!this.swRegistration) {
      return false
    }

    try {
      const messageChannel = new MessageChannel()
      
      return new Promise((resolve) => {
        messageChannel.port1.onmessage = (event) => {
          resolve(event.data.success)
        }
        
        this.swRegistration?.active?.postMessage({
          type: 'CACHE_MATERIAL',
          url
        }, [messageChannel.port2])
      })
    } catch (error) {
      console.error('[PWA] Cache material failed:', error)
      return false
    }
  }

  // 獲取快取大小
  async getCacheSize(): Promise<number> {
    if ('storage' in navigator && 'estimate' in navigator.storage) {
      try {
        const estimate = await navigator.storage.estimate()
        return estimate.usage || 0
      } catch (error) {
        console.error('[PWA] Get cache size failed:', error)
        return 0
      }
    }
    return 0
  }

  // 清理快取
  async clearCache(): Promise<boolean> {
    try {
      if ('caches' in window) {
        const cacheNames = await caches.keys()
        await Promise.all(
          cacheNames
            .filter(name => name.includes('mage-guitar'))
            .map(name => caches.delete(name))
        )
        return true
      }
      return false
    } catch (error) {
      console.error('[PWA] Clear cache failed:', error)
      return false
    }
  }

  // 通知有更新
  private notifyUpdate() {
    // 可以顯示更新通知
    console.log('[PWA] New version available')
    
    // 發送自定義事件
    window.dispatchEvent(new CustomEvent('pwa-update-available'))
  }

  // 應用更新
  async applyUpdate(): Promise<boolean> {
    if (!this.swRegistration) {
      return false
    }

    try {
      const waitingWorker = this.swRegistration.waiting
      if (waitingWorker) {
        waitingWorker.postMessage({ type: 'SKIP_WAITING' })
        window.location.reload()
        return true
      }
      return false
    } catch (error) {
      console.error('[PWA] Apply update failed:', error)
      return false
    }
  }

  // 獲取 Service Worker 版本
  async getVersion(): Promise<string> {
    if (!this.swRegistration?.active) {
      return 'unknown'
    }

    try {
      const messageChannel = new MessageChannel()
      
      return new Promise((resolve) => {
        messageChannel.port1.onmessage = (event) => {
          resolve(event.data.version || 'unknown')
        }
        
        this.swRegistration?.active?.postMessage({
          type: 'GET_VERSION'
        }, [messageChannel.port2])
      })
    } catch (error) {
      console.error('[PWA] Get version failed:', error)
      return 'unknown'
    }
  }
}

// 單例模式
export const pwaManager = new PWAManager()

// 工具函數
export const isPWAInstalled = () => pwaManager.isAppInstalled()
export const canInstallPWA = () => pwaManager.canInstall()
export const installPWA = () => pwaManager.showInstallPrompt()
export const updateMediaSession = (metadata: MediaSessionMetadata) => 
  pwaManager.updateMediaSession(metadata)
export const setMediaSessionHandlers = (handlers: MediaSessionActionHandlers) => 
  pwaManager.setMediaSessionHandlers(handlers)
export const enablePiP = (video: HTMLVideoElement) => 
  pwaManager.enablePictureInPicture(video)
export const exitPiP = () => pwaManager.exitPictureInPicture()
export const supportsPiP = () => pwaManager.supportsPictureInPicture()
export const cacheMaterial = (url: string) => pwaManager.cacheMaterial(url)
export const getCacheSize = () => pwaManager.getCacheSize()
export const clearCache = () => pwaManager.clearCache()

export default pwaManager
