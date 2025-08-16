'use client'

import { useState, useEffect, useRef } from 'react'
import { Download, Eye, FileText, Image as ImageIcon, Music, Lock, Shield } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { supabase } from '@/lib/supabase'
import { canAccessCourse, type UserSubscription } from '@/lib/access'

interface Material {
  id: string
  title: string
  description: string | null
  file_url: string
  file_type: 'pdf' | 'image' | 'audio' | 'other'
  file_size: number
  is_downloadable: boolean
  order_index: number
  created_at: string
}

interface MaterialsViewerProps {
  lessonId: string
  courseId: string
  courseTags: string[]
  userSubscription: UserSubscription | null
}

export function MaterialsViewer({ 
  lessonId, 
  courseId, 
  courseTags, 
  userSubscription 
}: MaterialsViewerProps) {
  const [materials, setMaterials] = useState<Material[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [selectedMaterial, setSelectedMaterial] = useState<Material | null>(null)
  const [currentUser, setCurrentUser] = useState<any>(null)
  const viewerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    getCurrentUser()
    loadMaterials()
  }, [lessonId])

  const getCurrentUser = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    setCurrentUser(user)
  }

  const loadMaterials = async () => {
    try {
      const { data, error } = await supabase
        .from('materials')
        .select('*')
        .eq('lesson_id', lessonId)
        .order('order_index', { ascending: true })

      if (error) throw error
      setMaterials(data || [])
    } catch (error) {
      console.error('Failed to load materials:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const getFileIcon = (fileType: string) => {
    switch (fileType) {
      case 'pdf':
        return <FileText className="h-5 w-5" />
      case 'image':
        return <ImageIcon className="h-5 w-5" />
      case 'audio':
        return <Music className="h-5 w-5" />
      default:
        return <FileText className="h-5 w-5" />
    }
  }

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  const canDownload = (material: Material) => {
    if (!material.is_downloadable) return false
    
    // 檢查用戶權限
    const accessInfo = canAccessCourse(userSubscription, courseTags)
    if (!accessInfo.canAccess) return false
    
    // 年度訂閱可以下載，月度訂閱只能線上查看
    return userSubscription?.plan_id === 'yearly'
  }

  const generateWatermark = () => {
    if (!currentUser) return ''
    
    const username = currentUser.user_metadata?.username || 
                    currentUser.user_metadata?.full_name || 
                    currentUser.email?.split('@')[0] || 
                    'User'
    
    const timestamp = new Date().toLocaleDateString('zh-TW')
    const randomId = Math.random().toString(36).substring(2, 8).toUpperCase()
    
    return `${username} • ${timestamp} • ${randomId}`
  }

  const handleMaterialView = (material: Material) => {
    setSelectedMaterial(material)
  }

  const handleDownload = async (material: Material) => {
    if (!canDownload(material)) return
    
    try {
      // 這裡可以添加下載日誌記錄
      const link = document.createElement('a')
      link.href = material.file_url
      link.download = material.title
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    } catch (error) {
      console.error('Download failed:', error)
    }
  }

  // 防止右鍵和選取
  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      if (viewerRef.current?.contains(e.target as Node)) {
        e.preventDefault()
      }
    }

    const handleSelectStart = (e: Event) => {
      if (viewerRef.current?.contains(e.target as Node)) {
        e.preventDefault()
      }
    }

    const handleDragStart = (e: DragEvent) => {
      if (viewerRef.current?.contains(e.target as Node)) {
        e.preventDefault()
      }
    }

    document.addEventListener('contextmenu', handleContextMenu)
    document.addEventListener('selectstart', handleSelectStart)
    document.addEventListener('dragstart', handleDragStart)

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu)
      document.removeEventListener('selectstart', handleSelectStart)
      document.removeEventListener('dragstart', handleDragStart)
    }
  }, [])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-500"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Materials List */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {materials.map((material) => (
          <Card key={material.id} className="bg-gray-900 border-gray-700 hover:border-gray-600 transition-colors">
            <CardContent className="p-4">
              <div className="flex items-start space-x-3">
                <div className="flex-shrink-0 p-2 bg-gray-800 rounded">
                  {getFileIcon(material.file_type)}
                </div>
                
                <div className="flex-1 min-w-0">
                  <h4 className="font-medium text-white truncate">
                    {material.title}
                  </h4>
                  
                  {material.description && (
                    <p className="text-gray-400 text-sm mt-1 line-clamp-2">
                      {material.description}
                    </p>
                  )}
                  
                  <div className="flex items-center justify-between mt-3">
                    <div className="flex items-center space-x-2">
                      <Badge variant="secondary" className="text-xs">
                        {material.file_type.toUpperCase()}
                      </Badge>
                      <span className="text-xs text-gray-500">
                        {formatFileSize(material.file_size)}
                      </span>
                    </div>
                    
                    <div className="flex items-center space-x-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleMaterialView(material)}
                        className="text-gray-400 hover:text-white"
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                      
                      {material.is_downloadable && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDownload(material)}
                          disabled={!canDownload(material)}
                          className={`${
                            canDownload(material)
                              ? 'text-green-400 hover:text-green-300'
                              : 'text-gray-600 cursor-not-allowed'
                          }`}
                          title={
                            canDownload(material)
                              ? '下載檔案'
                              : '需要年度訂閱才能下載'
                          }
                        >
                          {canDownload(material) ? (
                            <Download className="h-4 w-4" />
                          ) : (
                            <Lock className="h-4 w-4" />
                          )}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {materials.length === 0 && (
        <Card className="bg-gray-900 border-gray-700">
          <CardContent className="p-8 text-center">
            <FileText className="h-12 w-12 text-gray-500 mx-auto mb-3" />
            <h3 className="text-lg font-semibold text-white mb-2">暫無教材</h3>
            <p className="text-gray-400">
              這個章節還沒有上傳教學教材
            </p>
          </CardContent>
        </Card>
      )}

      {/* Material Viewer Modal */}
      {selectedMaterial && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-900 rounded-lg max-w-4xl w-full max-h-[90vh] overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-gray-700">
              <div className="flex items-center space-x-3">
                <div className="p-2 bg-gray-800 rounded">
                  {getFileIcon(selectedMaterial.file_type)}
                </div>
                <div>
                  <h3 className="font-semibold text-white">
                    {selectedMaterial.title}
                  </h3>
                  <div className="flex items-center space-x-2 text-sm text-gray-400">
                    <Badge variant="secondary" className="text-xs">
                      {selectedMaterial.file_type.toUpperCase()}
                    </Badge>
                    <span>{formatFileSize(selectedMaterial.file_size)}</span>
                    <Shield className="h-3 w-3" />
                    <span>受保護內容</span>
                  </div>
                </div>
              </div>
              
              <div className="flex items-center space-x-2">
                {selectedMaterial.is_downloadable && canDownload(selectedMaterial) && (
                  <Button
                    size="sm"
                    onClick={() => handleDownload(selectedMaterial)}
                    className="bg-green-500 hover:bg-green-600 text-white"
                  >
                    <Download className="h-4 w-4 mr-1" />
                    下載
                  </Button>
                )}
                
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setSelectedMaterial(null)}
                  className="text-gray-400 hover:text-white"
                >
                  ✕
                </Button>
              </div>
            </div>
            
            {/* Content */}
            <div 
              ref={viewerRef}
              className="relative overflow-auto max-h-[calc(90vh-80px)]"
              style={{
                userSelect: 'none',
                WebkitUserSelect: 'none',
                MozUserSelect: 'none',
                msUserSelect: 'none'
              }}
            >
              {/* Watermark Overlay */}
              <div 
                className="absolute inset-0 pointer-events-none z-10"
                style={{
                  backgroundImage: `url("data:image/svg+xml,${encodeURIComponent(`
                    <svg xmlns="http://www.w3.org/2000/svg" width="300" height="100" viewBox="0 0 300 100">
                      <text x="150" y="50" text-anchor="middle" fill="rgba(255,255,255,0.1)" font-size="12" font-family="Arial">
                        ${generateWatermark()}
                      </text>
                    </svg>
                  `)}")`,
                  backgroundRepeat: 'repeat',
                  backgroundSize: '300px 100px'
                }}
              />
              
              {/* File Content */}
              {selectedMaterial.file_type === 'pdf' && (
                <iframe
                  src={selectedMaterial.file_url}
                  className="w-full h-full min-h-[600px]"
                  title={selectedMaterial.title}
                />
              )}
              
              {selectedMaterial.file_type === 'image' && (
                <div className="p-4">
                  <img
                    src={selectedMaterial.file_url}
                    alt={selectedMaterial.title}
                    className="max-w-full h-auto mx-auto"
                    draggable={false}
                  />
                </div>
              )}
              
              {selectedMaterial.file_type === 'audio' && (
                <div className="p-8">
                  <audio
                    controls
                    className="w-full"
                    controlsList="nodownload"
                  >
                    <source src={selectedMaterial.file_url} />
                    您的瀏覽器不支援音頻播放
                  </audio>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
