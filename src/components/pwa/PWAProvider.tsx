'use client'

import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { pwaManager, PWAInstallPrompt } from '@/lib/pwa'
import { toast } from 'sonner'

interface PWAContextType {
  isInstalled: boolean
  canInstall: boolean
  isOnline: boolean
  cacheSize: number
  version: string
  installApp: () => Promise<boolean>
  clearCache: () => Promise<boolean>
  updateApp: () => Promise<boolean>
}

const PWAContext = createContext<PWAContextType | null>(null)

interface PWAProviderProps {
  children: ReactNode
}

export function PWAProvider({ children }: PWAProviderProps) {
  const [isInstalled, setIsInstalled] = useState(false)
  const [canInstall, setCanInstall] = useState(false)
  const [isOnline, setIsOnline] = useState(true)
  const [cacheSize, setCacheSize] = useState(0)
  const [version, setVersion] = useState('unknown')

  useEffect(() => {
    // 初始化 PWA 狀態
    initializePWA()
    
    // 監聽網路狀態
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)
    
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    
    // 監聽安裝提示
    const handleBeforeInstallPrompt = () => {
      setCanInstall(true)
    }
    
    const handleAppInstalled = () => {
      setIsInstalled(true)
      setCanInstall(false)
      toast.success('應用程式已安裝到您的裝置！')
    }
    
    // 監聽更新
    const handleUpdateAvailable = () => {
      toast.info('有新版本可用', {
        action: {
          label: '更新',
          onClick: updateApp
        },
        duration: 10000
      })
    }
    
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
    window.addEventListener('appinstalled', handleAppInstalled)
    window.addEventListener('pwa-update-available', handleUpdateAvailable)
    
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt)
      window.removeEventListener('appinstalled', handleAppInstalled)
      window.removeEventListener('pwa-update-available', handleUpdateAvailable)
    }
  }, [])

  const initializePWA = async () => {
    try {
      // 檢查安裝狀態
      setIsInstalled(pwaManager.isAppInstalled())
      setCanInstall(pwaManager.canInstall())
      
      // 檢查網路狀態
      setIsOnline(navigator.onLine)
      
      // 獲取快取大小
      const size = await pwaManager.getCacheSize()
      setCacheSize(size)
      
      // 獲取版本
      const ver = await pwaManager.getVersion()
      setVersion(ver)
      
      console.log('[PWA] Initialized:', {
        isInstalled: pwaManager.isAppInstalled(),
        canInstall: pwaManager.canInstall(),
        isOnline: navigator.onLine,
        cacheSize: size,
        version: ver
      })
    } catch (error) {
      console.error('[PWA] Initialization failed:', error)
    }
  }

  const installApp = async (): Promise<boolean> => {
    try {
      const result = await pwaManager.showInstallPrompt()
      if (result) {
        setIsInstalled(true)
        setCanInstall(false)
        
        // 追蹤安裝事件
        if (typeof window !== 'undefined' && (window as any).analytics) {
          (window as any).analytics.track('pwa_installed')
        }
      }
      return result
    } catch (error) {
      console.error('[PWA] Install failed:', error)
      toast.error('安裝失敗，請稍後再試')
      return false
    }
  }

  const clearCache = async (): Promise<boolean> => {
    try {
      const result = await pwaManager.clearCache()
      if (result) {
        setCacheSize(0)
        toast.success('快取已清除')
      } else {
        toast.error('清除快取失敗')
      }
      return result
    } catch (error) {
      console.error('[PWA] Clear cache failed:', error)
      toast.error('清除快取失敗')
      return false
    }
  }

  const updateApp = async (): Promise<boolean> => {
    try {
      const result = await pwaManager.applyUpdate()
      if (result) {
        toast.success('應用程式已更新')
      } else {
        toast.error('更新失敗')
      }
      return result
    } catch (error) {
      console.error('[PWA] Update failed:', error)
      toast.error('更新失敗')
      return false
    }
  }

  const value: PWAContextType = {
    isInstalled,
    canInstall,
    isOnline,
    cacheSize,
    version,
    installApp,
    clearCache,
    updateApp
  }

  return (
    <PWAContext.Provider value={value}>
      {children}
    </PWAContext.Provider>
  )
}

export function usePWA() {
  const context = useContext(PWAContext)
  if (!context) {
    throw new Error('usePWA must be used within a PWAProvider')
  }
  return context
}

// Service Worker 註冊組件
export function ServiceWorkerRegistration() {
  useEffect(() => {
    // 註冊 Service Worker
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch((error) => {
        console.error('[PWA] Service Worker registration failed:', error)
      })
    }
  }, [])

  return null
}
