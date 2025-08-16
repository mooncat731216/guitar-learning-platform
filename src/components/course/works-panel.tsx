'use client'

import { useState } from 'react'
import { Plus, Heart, MessageCircle, Play, ExternalLink, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'

interface StudentWork {
  id: string
  title: string
  description: string
  youtubeUrl: string
  thumbnailUrl: string
  author: {
    name: string
    avatar?: string
  }
  status: 'pending' | 'approved' | 'rejected'
  likesCount: number
  commentsCount: number
  isLiked: boolean
  createdAt: string
}

interface WorksPanelProps {
  chapterId: string
}

// 模擬作品資料
const mockWorks: StudentWork[] = [
  {
    id: '1',
    title: '我的第一首吉他彈唱 - 小星星',
    description: '剛學會基礎和弦，嘗試彈唱小星星。雖然還不太熟練，但很開心能完整彈完！',
    youtubeUrl: 'https://youtube.com/watch?v=example1',
    thumbnailUrl: '/works/work1-thumb.jpg',
    author: {
      name: '小明',
      avatar: '/avatars/xiaoming.jpg'
    },
    status: 'approved',
    likesCount: 12,
    commentsCount: 3,
    isLiked: false,
    createdAt: '2024-01-15'
  },
  {
    id: '2',
    title: 'C-G-Am-F 和弦練習',
    description: '練習基礎四和弦的轉換，希望大家給點建議！',
    youtubeUrl: 'https://youtube.com/watch?v=example2',
    thumbnailUrl: '/works/work2-thumb.jpg',
    author: {
      name: '小華',
      avatar: '/avatars/xiaohua.jpg'
    },
    status: 'approved',
    likesCount: 8,
    commentsCount: 5,
    isLiked: true,
    createdAt: '2024-01-14'
  },
  {
    id: '3',
    title: '節拍器練習記錄',
    description: '跟著節拍器練習，感覺節奏感有進步了',
    youtubeUrl: 'https://youtube.com/watch?v=example3',
    thumbnailUrl: '/works/work3-thumb.jpg',
    author: {
      name: '小美',
      avatar: '/avatars/xiaomei.jpg'
    },
    status: 'pending',
    likesCount: 5,
    commentsCount: 1,
    isLiked: false,
    createdAt: '2024-01-13'
  }
]

export function WorksPanel({ chapterId }: WorksPanelProps) {
  const [works, setWorks] = useState<StudentWork[]>(mockWorks)
  const [showUploadForm, setShowUploadForm] = useState(false)

  const handleLike = (workId: string) => {
    setWorks(works.map(work => 
      work.id === workId 
        ? { 
            ...work, 
            isLiked: !work.isLiked,
            likesCount: work.isLiked ? work.likesCount - 1 : work.likesCount + 1
          }
        : work
    ))
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    const now = new Date()
    const diffTime = Math.abs(now.getTime() - date.getTime())
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
    
    if (diffDays === 1) return '1 天前'
    if (diffDays < 7) return `${diffDays} 天前`
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} 週前`
    return `${Math.floor(diffDays / 30)} 個月前`
  }

  const getStatusBadge = (status: StudentWork['status']) => {
    switch (status) {
      case 'approved':
        return <Badge className="bg-green-500/20 text-green-400 border-0">已通過</Badge>
      case 'pending':
        return <Badge className="bg-yellow-500/20 text-yellow-400 border-0">審核中</Badge>
      case 'rejected':
        return <Badge className="bg-red-500/20 text-red-400 border-0">未通過</Badge>
    }
  }

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="p-4 border-b border-gray-800">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-semibold text-white">學員作品牆</h3>
            <p className="text-sm text-gray-400">分享你的練習成果，與其他學員交流</p>
          </div>
          <Button
            onClick={() => setShowUploadForm(true)}
            className="bg-green-500 hover:bg-green-600 text-white"
          >
            <Plus className="h-4 w-4 mr-2" />
            上傳作品
          </Button>
        </div>
      </div>

      {/* Works List */}
      <div className="flex-1 overflow-y-auto p-4">
        {showUploadForm && (
          <Card className="bg-gray-800 border-gray-700 mb-4">
            <CardContent className="p-4">
              <h4 className="font-medium text-white mb-3">上傳新作品</h4>
              <div className="space-y-3">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">
                    作品標題
                  </label>
                  <input
                    type="text"
                    placeholder="為你的作品取個好名字..."
                    className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">
                    YouTube 連結
                  </label>
                  <input
                    type="url"
                    placeholder="https://youtube.com/watch?v=..."
                    className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1">
                    作品描述
                  </label>
                  <textarea
                    rows={3}
                    placeholder="分享你的練習心得或想說的話..."
                    className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-md text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-green-500 resize-none"
                  />
                </div>
                <div className="flex space-x-2">
                  <Button className="bg-green-500 hover:bg-green-600 text-white">
                    提交作品
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setShowUploadForm(false)}
                    className="border-gray-600 text-gray-300 hover:bg-gray-700"
                  >
                    取消
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="space-y-4">
          {works.map((work) => (
            <Card key={work.id} className="bg-gray-800 border-gray-700">
              <CardContent className="p-4">
                <div className="flex space-x-4">
                  {/* Thumbnail */}
                  <div className="relative w-32 h-20 flex-shrink-0 bg-gray-700 rounded-lg overflow-hidden group cursor-pointer">
                    {work.thumbnailUrl ? (
                      <img
                        src={work.thumbnailUrl}
                        alt={work.title}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          const target = e.target as HTMLImageElement
                          target.style.display = 'none'
                        }}
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-green-500 to-blue-600 flex items-center justify-center">
                        <Play className="h-6 w-6 text-white" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <Play className="h-6 w-6 text-white" />
                    </div>
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center space-x-2">
                        <h4 className="font-medium text-white line-clamp-1">
                          {work.title}
                        </h4>
                        {getStatusBadge(work.status)}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => window.open(work.youtubeUrl, '_blank')}
                        className="text-gray-400 hover:text-white"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </Button>
                    </div>

                    <p className="text-sm text-gray-400 line-clamp-2 mb-3">
                      {work.description}
                    </p>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-3">
                        <div className="flex items-center space-x-2">
                          <Avatar className="h-6 w-6">
                            <AvatarImage src={work.author.avatar} />
                            <AvatarFallback className="bg-green-500 text-white text-xs">
                              {work.author.name.charAt(0)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-sm text-gray-400">{work.author.name}</span>
                        </div>
                        <div className="flex items-center space-x-1 text-gray-500">
                          <Clock className="h-3 w-3" />
                          <span className="text-xs">{formatDate(work.createdAt)}</span>
                        </div>
                      </div>

                      <div className="flex items-center space-x-3">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleLike(work.id)}
                          className={`text-gray-400 hover:text-white ${
                            work.isLiked ? 'text-red-400' : ''
                          }`}
                        >
                          <Heart className={`h-4 w-4 mr-1 ${work.isLiked ? 'fill-current' : ''}`} />
                          <span className="text-sm">{work.likesCount}</span>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-gray-400 hover:text-white"
                        >
                          <MessageCircle className="h-4 w-4 mr-1" />
                          <span className="text-sm">{work.commentsCount}</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {works.length === 0 && (
          <div className="flex flex-col items-center justify-center h-64 text-gray-500">
            <Trophy className="h-12 w-12 mb-4" />
            <p className="text-lg font-medium mb-2">還沒有作品</p>
            <p className="text-sm mb-4">成為第一個分享作品的學員吧！</p>
            <Button
              onClick={() => setShowUploadForm(true)}
              className="bg-green-500 hover:bg-green-600 text-white"
            >
              <Plus className="h-4 w-4 mr-2" />
              上傳作品
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
