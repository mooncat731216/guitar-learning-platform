'use client'

import { useState, useEffect } from 'react'
import { X, Download, Smartphone, Monitor, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { usePWA } from './PWAProvider'

interface InstallPromptProps {
  onDismiss?: () => void
  className?: string
}

export function InstallPrompt({ onDismiss, className }: InstallPromptProps) {
  const { canInstall, installApp, isInstalled } = usePWA()
  const [isVisible, setIsVisible] = useState(false)
  const [isDismissed, setIsDismissed] = useState(false)

  useEffect(() => {
    // 檢查是否已經被用戶永久關閉
    const dismissed = localStorage.getItem('pwa-install-dismissed')
    if (dismissed) {
      setIsDismissed(true)
      return
    }

    // 延遲顯示安裝提示
    const timer = setTimeout(() => {
      if (canInstall && !isInstalled && !isDismissed) {
        setIsVisible(true)
      }
    }, 3000) // 3秒後顯示

    return () => clearTimeout(timer)
  }, [canInstall, isInstalled, isDismissed])

  const handleInstall = async () => {
    const success = await installApp()
    if (success) {
      setIsVisible(false)
    }
  }

  const handleDismiss = () => {
    setIsVisible(false)
    onDismiss?.()
  }

  const handleDismissForever = () => {
    localStorage.setItem('pwa-install-dismissed', 'true')
    setIsVisible(false)
    setIsDismissed(true)
    onDismiss?.()
  }

  if (!isVisible || !canInstall || isInstalled || isDismissed) {
    return null
  }

  return (
    <div className={`fixed bottom-4 left-4 right-4 z-50 ${className}`}>
      <Card className="bg-gradient-to-r from-green-500 to-blue-500 border-0 text-white shadow-lg">
        <CardContent className="p-4">
          <div className="flex items-start space-x-3">
            <div className="bg-white/20 rounded-full p-2 flex-shrink-0">
              <Download className="h-5 w-5" />
            </div>
            
            <div className="flex-1 min-w-0">
              <h3 className="font-semibold text-lg mb-1">
                安裝 MAGE Guitar 應用程式
              </h3>
              <p className="text-white/90 text-sm mb-3">
                安裝到您的裝置，享受更快速、更流暢的學習體驗
              </p>
              
              {/* 功能亮點 */}
              <div className="grid grid-cols-2 gap-2 mb-4 text-xs">
                <div className="flex items-center space-x-1">
                  <Zap className="h-3 w-3" />
                  <span>離線學習</span>
                </div>
                <div className="flex items-center space-x-1">
                  <Smartphone className="h-3 w-3" />
                  <span>推播提醒</span>
                </div>
                <div className="flex items-center space-x-1">
                  <Monitor className="h-3 w-3" />
                  <span>全螢幕體驗</span>
                </div>
                <div className="flex items-center space-x-1">
                  <Download className="h-3 w-3" />
                  <span>快速啟動</span>
                </div>
              </div>
              
              {/* 操作按鈕 */}
              <div className="flex items-center space-x-2">
                <Button
                  onClick={handleInstall}
                  className="bg-white text-green-600 hover:bg-white/90 font-semibold px-4 py-2 text-sm"
                >
                  立即安裝
                </Button>
                <Button
                  onClick={handleDismiss}
                  variant="ghost"
                  className="text-white hover:bg-white/20 px-3 py-2 text-sm"
                >
                  稍後
                </Button>
                <Button
                  onClick={handleDismissForever}
                  variant="ghost"
                  className="text-white/70 hover:bg-white/20 px-2 py-2 text-xs"
                >
                  不再顯示
                </Button>
              </div>
            </div>
            
            <Button
              onClick={handleDismiss}
              variant="ghost"
              size="sm"
              className="text-white hover:bg-white/20 p-1 flex-shrink-0"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// 簡化版安裝按鈕
export function InstallButton({ className }: { className?: string }) {
  const { canInstall, installApp, isInstalled } = usePWA()

  if (!canInstall || isInstalled) {
    return null
  }

  return (
    <Button
      onClick={installApp}
      className={`bg-green-500 hover:bg-green-600 text-white ${className}`}
    >
      <Download className="h-4 w-4 mr-2" />
      安裝應用程式
    </Button>
  )
}

// iOS 安裝指引
export function IOSInstallGuide({ isVisible, onClose }: { 
  isVisible: boolean
  onClose: () => void 
}) {
  if (!isVisible) return null

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <Card className="bg-white max-w-sm w-full">
        <CardContent className="p-6">
          <div className="text-center">
            <h3 className="font-bold text-lg mb-4 text-gray-900">
              在 iOS 上安裝 MAGE Guitar
            </h3>
            
            <div className="space-y-4 text-left text-sm text-gray-700">
              <div className="flex items-start space-x-3">
                <div className="bg-blue-100 rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <span className="text-blue-600 font-bold text-xs">1</span>
                </div>
                <p>點擊 Safari 底部的<strong>分享按鈕</strong> 📤</p>
              </div>
              
              <div className="flex items-start space-x-3">
                <div className="bg-blue-100 rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <span className="text-blue-600 font-bold text-xs">2</span>
                </div>
                <p>選擇<strong>「加入主畫面」</strong> ➕</p>
              </div>
              
              <div className="flex items-start space-x-3">
                <div className="bg-blue-100 rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <span className="text-blue-600 font-bold text-xs">3</span>
                </div>
                <p>點擊<strong>「新增」</strong>完成安裝</p>
              </div>
            </div>
            
            <Button
              onClick={onClose}
              className="w-full mt-6 bg-blue-500 hover:bg-blue-600 text-white"
            >
              我知道了
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
