'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { 
  WifiOff, RefreshCw, Home, BookOpen, Play, 
  Download, Clock, CheckCircle, AlertCircle 
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

interface CachedContent {
  type: 'course' | 'chapter' | 'material'
  id: string
  title: string
  url: string
  cachedAt: string
  size?: number
}

export default function OfflinePage() {
  const router = useRouter()
  const [isOnline, setIsOnline] = useState(true)
  const [cachedContent, setCachedContent] = useState<CachedContent[]>([])
  const [retryCount, setRetryCount] = useState(0)

  useEffect(() => {
    // 檢查網路狀態
    setIsOnline(navigator.onLine)

    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    // 載入快取內容
    loadCachedContent()

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  const loadCachedContent = async () => {
    try {
      if ('caches' in window) {
        const cacheNames = await caches.keys()
        const content: CachedContent[] = []

        for (const cacheName of cacheNames) {
          if (cacheName.includes('mage-guitar')) {
            const cache = await caches.open(cacheName)
            const requests = await cache.keys()

            for (const request of requests) {
              const url = new URL(request.url)
              
              // 解析快取內容類型
              if (url.pathname.startsWith('/courses/')) {
                content.push({
                  type: 'course',
                  id: url.pathname.split('/')[2],
                  title: '課程頁面',
                  url: request.url,
                  cachedAt: new Date().toISOString()
                })
              } else if (url.pathname.startsWith('/chapters/')) {
                content.push({
                  type: 'chapter',
                  id: url.pathname.split('/')[2],
                  title: '章節內容',
                  url: request.url,
                  cachedAt: new Date().toISOString()
                })
              } else if (url.pathname.startsWith('/materials/')) {
                content.push({
                  type: 'material',
                  id: url.pathname.split('/')[2],
                  title: '教學教材',
                  url: request.url,
                  cachedAt: new Date().toISOString()
                })
              }
            }
          }
        }

        setCachedContent(content)
      }
    } catch (error) {
      console.error('Failed to load cached content:', error)
    }
  }

  const handleRetry = async () => {
    setRetryCount(prev => prev + 1)
    
    try {
      // 嘗試重新連線
      const response = await fetch('/', { 
        method: 'HEAD',
        cache: 'no-cache'
      })
      
      if (response.ok) {
        // 連線成功，重新載入頁面
        window.location.reload()
      }
    } catch (error) {
      console.log('Still offline')
    }
  }

  const handleGoHome = () => {
    router.push('/')
  }

  const handleOpenCached = (content: CachedContent) => {
    const path = new URL(content.url).pathname
    router.push(path)
  }

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '未知'
    
    const sizes = ['B', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(1024))
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`
  }

  const getContentIcon = (type: string) => {
    switch (type) {
      case 'course':
        return <BookOpen className="h-4 w-4" />
      case 'chapter':
        return <Play className="h-4 w-4" />
      case 'material':
        return <Download className="h-4 w-4" />
      default:
        return <CheckCircle className="h-4 w-4" />
    }
  }

  const getContentTypeLabel = (type: string) => {
    switch (type) {
      case 'course':
        return '課程'
      case 'chapter':
        return '章節'
      case 'material':
        return '教材'
      default:
        return '內容'
    }
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="container mx-auto px-4 py-16">
        <div className="max-w-2xl mx-auto text-center">
          {/* 離線狀態指示 */}
          <div className="mb-8">
            <div className="bg-gray-800 rounded-full w-24 h-24 flex items-center justify-center mx-auto mb-6">
              {isOnline ? (
                <CheckCircle className="h-12 w-12 text-green-400" />
              ) : (
                <WifiOff className="h-12 w-12 text-red-400" />
              )}
            </div>
            
            <h1 className="text-4xl font-bold mb-4">
              {isOnline ? '連線已恢復' : '目前離線'}
            </h1>
            
            <p className="text-xl text-gray-400 mb-6">
              {isOnline 
                ? '網路連線已恢復，您可以正常使用所有功能'
                : '無法連接到網路，但您仍可以使用已下載的內容'
              }
            </p>

            {/* 網路狀態指示器 */}
            <div className="flex items-center justify-center space-x-2 mb-6">
              <div className={`w-3 h-3 rounded-full ${isOnline ? 'bg-green-400' : 'bg-red-400'}`}></div>
              <span className="text-sm text-gray-400">
                {isOnline ? '已連線' : '離線模式'}
              </span>
            </div>
          </div>

          {/* 操作按鈕 */}
          <div className="flex flex-col sm:flex-row gap-4 justify-center mb-12">
            {isOnline ? (
              <Button
                onClick={() => window.location.reload()}
                className="bg-green-500 hover:bg-green-600 text-white px-6 py-3"
                size="lg"
              >
                <RefreshCw className="h-5 w-5 mr-2" />
                重新載入頁面
              </Button>
            ) : (
              <>
                <Button
                  onClick={handleRetry}
                  className="bg-blue-500 hover:bg-blue-600 text-white px-6 py-3"
                  size="lg"
                >
                  <RefreshCw className="h-5 w-5 mr-2" />
                  重試連線 {retryCount > 0 && `(${retryCount})`}
                </Button>
                
                <Button
                  onClick={handleGoHome}
                  variant="outline"
                  className="border-gray-600 text-gray-300 hover:bg-gray-800 px-6 py-3"
                  size="lg"
                >
                  <Home className="h-5 w-5 mr-2" />
                  返回首頁
                </Button>
              </>
            )}
          </div>

          {/* 快取內容列表 */}
          {cachedContent.length > 0 && (
            <Card className="bg-gray-900 border-gray-700 text-left">
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Download className="h-5 w-5 mr-2" />
                  離線可用內容 ({cachedContent.length})
                </CardTitle>
                <p className="text-gray-400 text-sm">
                  以下內容已下載到您的裝置，離線時也能使用
                </p>
              </CardHeader>
              <CardContent>
                <div className="space-y-3 max-h-64 overflow-y-auto">
                  {cachedContent.map((content, index) => (
                    <div 
                      key={index}
                      className="flex items-center justify-between p-3 bg-gray-800 rounded-lg cursor-pointer hover:bg-gray-700 transition-colors"
                      onClick={() => handleOpenCached(content)}
                    >
                      <div className="flex items-center space-x-3">
                        {getContentIcon(content.type)}
                        <div>
                          <p className="font-medium">{content.title}</p>
                          <div className="flex items-center space-x-2 text-sm text-gray-400">
                            <Badge variant="outline" className="text-xs">
                              {getContentTypeLabel(content.type)}
                            </Badge>
                            <span>•</span>
                            <Clock className="h-3 w-3" />
                            <span>{new Date(content.cachedAt).toLocaleDateString('zh-TW')}</span>
                            {content.size && (
                              <>
                                <span>•</span>
                                <span>{formatFileSize(content.size)}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <Button variant="ghost" size="sm">
                        開啟
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* 離線使用提示 */}
          {!isOnline && (
            <div className="mt-8 p-6 bg-blue-500/20 border border-blue-500 rounded-lg">
              <div className="flex items-start space-x-3">
                <AlertCircle className="h-5 w-5 text-blue-400 mt-0.5 flex-shrink-0" />
                <div className="text-left">
                  <h3 className="font-semibold text-blue-400 mb-2">離線使用說明</h3>
                  <ul className="text-sm text-gray-300 space-y-1">
                    <li>• 您可以瀏覽已快取的課程和教材</li>
                    <li>• 學習進度會在重新連線時自動同步</li>
                    <li>• 影片播放僅限於已下載的預覽內容</li>
                    <li>• 社群功能需要網路連線才能使用</li>
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* 快取管理提示 */}
          <div className="mt-8 text-center">
            <p className="text-sm text-gray-500">
              想要更多離線內容？在有網路時開啟課程頁面即可自動下載
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
