'use client'

import { useState, useEffect } from 'react'
import { Download, Check, Loader2, Trash2, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { 
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { offlineCacheManager } from '@/lib/offline-cache'
import { toast } from 'sonner'

interface OfflineCacheButtonProps {
  materialUrls: string[]
  materialId?: string
  chapterId?: string
  title?: string
  className?: string
  showProgress?: boolean
  variant?: 'default' | 'outline' | 'ghost'
  size?: 'sm' | 'default' | 'lg'
}

export function OfflineCacheButton({
  materialUrls,
  materialId,
  chapterId,
  title = '離線下載',
  className,
  showProgress = true,
  variant = 'outline',
  size = 'default'
}: OfflineCacheButtonProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [isCached, setIsCached] = useState(false)
  const [progress, setProgress] = useState(0)
  const [cachedCount, setCachedCount] = useState(0)

  useEffect(() => {
    checkCacheStatus()
  }, [materialUrls])

  const checkCacheStatus = async () => {
    try {
      let cached = 0
      for (const url of materialUrls) {
        const isCachedItem = await offlineCacheManager.isCached(url)
        if (isCachedItem) {
          cached++
        }
      }
      
      setCachedCount(cached)
      setIsCached(cached === materialUrls.length && materialUrls.length > 0)
      setProgress((cached / materialUrls.length) * 100)
    } catch (error) {
      console.error('Failed to check cache status:', error)
    }
  }

  const handleDownload = async () => {
    if (materialUrls.length === 0) {
      toast.error('沒有可下載的教材')
      return
    }

    setIsLoading(true)
    setProgress(0)

    try {
      let successCount = 0
      
      for (let i = 0; i < materialUrls.length; i++) {
        const url = materialUrls[i]
        
        try {
          const success = await offlineCacheManager.cacheMaterial(url, materialId, chapterId)
          if (success) {
            successCount++
          }
          
          // 更新進度
          const currentProgress = ((i + 1) / materialUrls.length) * 100
          setProgress(currentProgress)
          setCachedCount(successCount)
          
        } catch (error) {
          console.error('Failed to cache material:', url, error)
        }
      }

      if (successCount === materialUrls.length) {
        setIsCached(true)
        toast.success(`已下載 ${successCount} 個教材，可離線使用`)
        
        // 追蹤事件
        if (typeof window !== 'undefined' && (window as any).analytics) {
          (window as any).analytics.track('offline_download', {
            material_id: materialId,
            chapter_id: chapterId,
            file_count: successCount
          })
        }
      } else if (successCount > 0) {
        toast.warning(`已下載 ${successCount}/${materialUrls.length} 個教材`)
      } else {
        toast.error('下載失敗，請檢查網路連線')
      }

    } catch (error) {
      console.error('Download failed:', error)
      toast.error('下載失敗，請稍後再試')
    } finally {
      setIsLoading(false)
    }
  }

  const handleRemove = async () => {
    if (!materialId) {
      toast.error('無法刪除快取')
      return
    }

    try {
      const success = await offlineCacheManager.deleteMaterialCache(materialId)
      if (success) {
        setIsCached(false)
        setCachedCount(0)
        setProgress(0)
        toast.success('已刪除離線快取')
      } else {
        toast.error('刪除快取失敗')
      }
    } catch (error) {
      console.error('Failed to remove cache:', error)
      toast.error('刪除快取失敗')
    }
  }

  const formatFileCount = () => {
    if (materialUrls.length === 0) return '無教材'
    if (cachedCount === materialUrls.length) return '已下載'
    if (cachedCount > 0) return `${cachedCount}/${materialUrls.length}`
    return `${materialUrls.length} 個檔案`
  }

  const getButtonContent = () => {
    if (isLoading) {
      return (
        <>
          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          下載中...
        </>
      )
    }

    if (isCached) {
      return (
        <>
          <Check className="h-4 w-4 mr-2 text-green-500" />
          已下載
        </>
      )
    }

    return (
      <>
        <Download className="h-4 w-4 mr-2" />
        {title}
      </>
    )
  }

  const getTooltipContent = () => {
    if (isCached) {
      return `已下載 ${materialUrls.length} 個教材，可離線使用`
    }
    if (cachedCount > 0) {
      return `已下載 ${cachedCount}/${materialUrls.length} 個教材`
    }
    return `下載 ${materialUrls.length} 個教材供離線使用`
  }

  return (
    <TooltipProvider>
      <div className={`flex items-center space-x-2 ${className}`}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              onClick={isCached ? handleRemove : handleDownload}
              disabled={isLoading || materialUrls.length === 0}
              variant={variant}
              size={size}
              className={isCached ? 'text-green-600 border-green-600' : ''}
            >
              {getButtonContent()}
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>{getTooltipContent()}</p>
          </TooltipContent>
        </Tooltip>

        {/* 檔案數量標籤 */}
        <Badge variant="outline" className="text-xs">
          <WifiOff className="h-3 w-3 mr-1" />
          {formatFileCount()}
        </Badge>

        {/* 刪除按鈕 */}
        {isCached && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                onClick={handleRemove}
                variant="ghost"
                size="sm"
                className="text-red-500 hover:text-red-600 hover:bg-red-50 p-1"
              >
                <Trash2 className="h-3 w-3" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>刪除離線快取</p>
            </TooltipContent>
          </Tooltip>
        )}
      </div>

      {/* 進度條 */}
      {showProgress && isLoading && (
        <div className="mt-2">
          <Progress value={progress} className="h-2" />
          <p className="text-xs text-gray-500 mt-1">
            下載進度: {Math.round(progress)}%
          </p>
        </div>
      )}
    </TooltipProvider>
  )
}

// 簡化版離線指示器
export function OfflineIndicator({ 
  isOfflineAvailable, 
  className 
}: { 
  isOfflineAvailable: boolean
  className?: string 
}) {
  if (!isOfflineAvailable) return null

  return (
    <Badge variant="outline" className={`text-green-600 border-green-600 ${className}`}>
      <WifiOff className="h-3 w-3 mr-1" />
      離線可用
    </Badge>
  )
}

// 快取狀態組件
export function CacheStatus({ className }: { className?: string }) {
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

  const formatSize = (bytes: number) => {
    const sizes = ['B', 'KB', 'MB', 'GB']
    if (bytes === 0) return '0 B'
    const i = Math.floor(Math.log(bytes) / Math.log(1024))
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`
  }

  return (
    <div className={`text-sm text-gray-500 ${className}`}>
      <div className="flex items-center space-x-4">
        <span>快取: {formatSize(cacheStats.totalSize)}</span>
        <span>檔案: {cacheStats.totalItems}</span>
        {cacheStats.itemsByType.image && (
          <span>圖片: {cacheStats.itemsByType.image}</span>
        )}
        {cacheStats.itemsByType.pdf && (
          <span>PDF: {cacheStats.itemsByType.pdf}</span>
        )}
      </div>
    </div>
  )
}
