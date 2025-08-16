'use client'

import { useState, useEffect } from 'react'
import { X, Download, WifiOff, CheckCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { offlineCacheManager } from '@/lib/offline-cache'

interface OfflinePromptProps {
  materialUrls: string[]
  materialId?: string
  chapterId?: string
  title?: string
  onDownload?: () => void
  onDismiss?: () => void
}

export function OfflinePrompt({
  materialUrls,
  materialId,
  chapterId,
  title = '教材',
  onDownload,
  onDismiss
}: OfflinePromptProps) {
  const [isVisible, setIsVisible] = useState(false)
  const [isDownloading, setIsDownloading] = useState(false)
  const [isDownloaded, setIsDownloaded] = useState(false)
  const [isDismissed, setIsDismissed] = useState(false)

  useEffect(() => {
    checkAndShowPrompt()
  }, [materialUrls, materialId])

  const checkAndShowPrompt = async () => {
    // 檢查是否已經被關閉
    const dismissKey = `offline-prompt-dismissed-${materialId || 'default'}`
    if (localStorage.getItem(dismissKey)) {
      setIsDismissed(true)
      return
    }

    // 檢查是否已經下載
    if (materialUrls.length > 0) {
      let cachedCount = 0
      for (const url of materialUrls) {
        const isCached = await offlineCacheManager.isCached(url)
        if (isCached) cachedCount++
      }

      if (cachedCount === materialUrls.length) {
        setIsDownloaded(true)
        return
      }

      // 延遲顯示提示
      setTimeout(() => {
        setIsVisible(true)
      }, 2000)
    }
  }

  const handleDownload = async () => {
    setIsDownloading(true)
    
    try {
      let successCount = 0
      
      for (const url of materialUrls) {
        try {
          const success = await offlineCacheManager.cacheMaterial(url, materialId, chapterId)
          if (success) successCount++
        } catch (error) {
          console.error('Failed to cache material:', url, error)
        }
      }

      if (successCount === materialUrls.length) {
        setIsDownloaded(true)
        setIsVisible(false)
        
        // 追蹤事件
        if (typeof window !== 'undefined' && (window as any).analytics) {
          (window as any).analytics.track('offline_download', {
            material_id: materialId,
            chapter_id: chapterId,
            file_count: successCount,
            source: 'prompt'
          })
        }
      }

      onDownload?.()
    } catch (error) {
      console.error('Download failed:', error)
    } finally {
      setIsDownloading(false)
    }
  }

  const handleDismiss = () => {
    setIsVisible(false)
    onDismiss?.()
  }

  const handleDismissForever = () => {
    const dismissKey = `offline-prompt-dismissed-${materialId || 'default'}`
    localStorage.setItem(dismissKey, 'true')
    setIsVisible(false)
    setIsDismissed(true)
    onDismiss?.()
  }

  if (!isVisible || isDismissed || isDownloaded || materialUrls.length === 0) {
    return null
  }

  return (
    <div className="fixed bottom-4 right-4 z-40 max-w-sm">
      <Card className="bg-blue-50 border-blue-200 shadow-lg">
        <CardContent className="p-4">
          <div className="flex items-start space-x-3">
            <div className="bg-blue-100 rounded-full p-2 flex-shrink-0">
              <WifiOff className="h-4 w-4 text-blue-600" />
            </div>
            
            <div className="flex-1 min-w-0">
              <h4 className="font-semibold text-blue-900 mb-1">
                可離線使用
              </h4>
              <p className="text-blue-700 text-sm mb-3">
                下載{title}到您的裝置，即使沒有網路也能學習
              </p>
              
              {/* 檔案資訊 */}
              <div className="flex items-center space-x-2 mb-3">
                <Badge variant="outline" className="text-xs border-blue-300 text-blue-700">
                  {materialUrls.length} 個檔案
                </Badge>
                <span className="text-xs text-blue-600">
                  約 {Math.round(materialUrls.length * 0.5)} MB
                </span>
              </div>
              
              {/* 操作按鈕 */}
              <div className="flex items-center space-x-2">
                <Button
                  onClick={handleDownload}
                  disabled={isDownloading}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-sm px-3 py-1.5"
                  size="sm"
                >
                  {isDownloading ? (
                    <>
                      <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-white mr-1"></div>
                      下載中...
                    </>
                  ) : (
                    <>
                      <Download className="h-3 w-3 mr-1" />
                      下載
                    </>
                  )}
                </Button>
                
                <Button
                  onClick={handleDismiss}
                  variant="ghost"
                  className="text-blue-600 hover:bg-blue-100 text-sm px-2 py-1.5"
                  size="sm"
                >
                  稍後
                </Button>
                
                <Button
                  onClick={handleDismissForever}
                  variant="ghost"
                  className="text-blue-500 hover:bg-blue-100 text-xs px-2 py-1.5"
                  size="sm"
                >
                  不再提醒
                </Button>
              </div>
            </div>
            
            <Button
              onClick={handleDismiss}
              variant="ghost"
              size="sm"
              className="text-blue-500 hover:bg-blue-100 p-1 flex-shrink-0"
            >
              <X className="h-3 w-3" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// 離線成功提示
export function OfflineSuccessToast({ 
  fileCount, 
  onViewOffline 
}: { 
  fileCount: number
  onViewOffline?: () => void 
}) {
  return (
    <div className="flex items-center space-x-3">
      <CheckCircle className="h-5 w-5 text-green-500 flex-shrink-0" />
      <div className="flex-1">
        <p className="font-medium">離線下載完成</p>
        <p className="text-sm text-gray-600">
          已下載 {fileCount} 個檔案，現在可以離線學習
        </p>
      </div>
      {onViewOffline && (
        <Button
          onClick={onViewOffline}
          variant="outline"
          size="sm"
          className="text-xs"
        >
          查看
        </Button>
      )}
    </div>
  )
}

// 離線狀態橫幅
export function OfflineBanner({ 
  isOnline, 
  cachedItemsCount 
}: { 
  isOnline: boolean
  cachedItemsCount: number 
}) {
  if (isOnline) return null

  return (
    <div className="bg-orange-100 border-l-4 border-orange-500 p-4 mb-4">
      <div className="flex items-center">
        <WifiOff className="h-5 w-5 text-orange-500 mr-3" />
        <div className="flex-1">
          <h4 className="font-medium text-orange-800">目前離線</h4>
          <p className="text-orange-700 text-sm">
            {cachedItemsCount > 0 
              ? `您有 ${cachedItemsCount} 個已下載的教材可以使用`
              : '部分功能可能無法使用，建議連接網路以獲得完整體驗'
            }
          </p>
        </div>
      </div>
    </div>
  )
}

// 快取管理面板
export function CacheManagementPanel({ 
  onClearCache, 
  className 
}: { 
  onClearCache?: () => void
  className?: string 
}) {
  const [cacheStats, setCacheStats] = useState({
    totalSize: 0,
    totalItems: 0,
    itemsByType: {} as Record<string, number>
  })

  useEffect(() => {
    loadCacheStats()
  }, [])

  const loadCacheStats = async () => {
    try {
      const stats = await offlineCacheManager.getCacheStats()
      setCacheStats(stats)
    } catch (error) {
      console.error('Failed to load cache stats:', error)
    }
  }

  const handleClearCache = async () => {
    try {
      await offlineCacheManager.clearAllCache()
      setCacheStats({
        totalSize: 0,
        totalItems: 0,
        itemsByType: {}
      })
      onClearCache?.()
    } catch (error) {
      console.error('Failed to clear cache:', error)
    }
  }

  const formatSize = (bytes: number) => {
    const sizes = ['B', 'KB', 'MB', 'GB']
    if (bytes === 0) return '0 B'
    const i = Math.floor(Math.log(bytes) / Math.log(1024))
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`
  }

  return (
    <Card className={className}>
      <CardContent className="p-4">
        <h4 className="font-semibold mb-3">離線快取管理</h4>
        
        <div className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span>總大小:</span>
            <span>{formatSize(cacheStats.totalSize)}</span>
          </div>
          <div className="flex justify-between">
            <span>檔案數量:</span>
            <span>{cacheStats.totalItems}</span>
          </div>
          {Object.entries(cacheStats.itemsByType).map(([type, count]) => (
            <div key={type} className="flex justify-between">
              <span>{type}:</span>
              <span>{count}</span>
            </div>
          ))}
        </div>
        
        {cacheStats.totalItems > 0 && (
          <Button
            onClick={handleClearCache}
            variant="outline"
            size="sm"
            className="w-full mt-4 text-red-600 border-red-600 hover:bg-red-50"
          >
            清除所有快取
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
