'use client'

import { useState, useEffect } from 'react'
import { Heart, TrendingUp, Users, Sparkles, RefreshCw } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import Link from 'next/link'
import Image from 'next/image'
import { toast } from 'sonner'

interface Recommendation {
  course_id: number
  title: string
  difficulty_level: number
  category: string
  instructor_name: string
  thumbnail_url: string
  recommendation_score: number
  recommendation_reason: string
}

interface ForYouSectionProps {
  limit?: number
  showHeader?: boolean
  className?: string
}

export function ForYouSection({ 
  limit = 12, 
  showHeader = true, 
  className = '' 
}: ForYouSectionProps) {
  const [recommendations, setRecommendations] = useState<Recommendation[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    loadRecommendations()
  }, [limit])

  const loadRecommendations = async () => {
    try {
      const response = await fetch(`/api/recommendations?type=for_you&limit=${limit}`)
      
      if (!response.ok) {
        throw new Error('Failed to load recommendations')
      }

      const data = await response.json()
      setRecommendations(data.recommendations || [])
    } catch (error) {
      console.error('Error loading recommendations:', error)
      toast.error('載入推薦內容失敗')
    } finally {
      setLoading(false)
    }
  }

  const refreshRecommendations = async () => {
    setRefreshing(true)
    try {
      // 刷新推薦緩存
      await fetch('/api/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'refresh_cache' })
      })

      // 重新載入推薦
      await loadRecommendations()
      toast.success('推薦內容已更新')
    } catch (error) {
      console.error('Error refreshing recommendations:', error)
      toast.error('更新推薦內容失敗')
    } finally {
      setRefreshing(false)
    }
  }

  const getDifficultyLabel = (level: number) => {
    switch (level) {
      case 1: return '入門'
      case 2: return '初級'
      case 3: return '中級'
      case 4: return '進階'
      case 5: return '專業'
      default: return '未知'
    }
  }

  const getDifficultyColor = (level: number) => {
    switch (level) {
      case 1: return 'bg-green-500'
      case 2: return 'bg-blue-500'
      case 3: return 'bg-yellow-500'
      case 4: return 'bg-orange-500'
      case 5: return 'bg-red-500'
      default: return 'bg-gray-500'
    }
  }

  const getReasonIcon = (reason: string) => {
    switch (reason) {
      case 'users_also_liked':
        return <Users className="h-3 w-3" />
      case 'similar_content':
        return <Heart className="h-3 w-3" />
      case 'trending':
        return <TrendingUp className="h-3 w-3" />
      case 'popular':
        return <Sparkles className="h-3 w-3" />
      default:
        return <Sparkles className="h-3 w-3" />
    }
  }

  const getReasonText = (reason: string) => {
    switch (reason) {
      case 'users_also_liked':
        return '其他用戶也喜歡'
      case 'similar_content':
        return '相似內容'
      case 'trending':
        return '熱門趨勢'
      case 'popular':
        return '廣受歡迎'
      default:
        return '為您推薦'
    }
  }

  const getReasonColor = (reason: string) => {
    switch (reason) {
      case 'users_also_liked':
        return 'text-blue-400 bg-blue-400/10 border-blue-400/20'
      case 'similar_content':
        return 'text-pink-400 bg-pink-400/10 border-pink-400/20'
      case 'trending':
        return 'text-green-400 bg-green-400/10 border-green-400/20'
      case 'popular':
        return 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20'
      default:
        return 'text-gray-400 bg-gray-400/10 border-gray-400/20'
    }
  }

  if (loading) {
    return (
      <div className={className}>
        {showHeader && (
          <div className="flex items-center justify-between mb-6">
            <Skeleton className="h-8 w-32" />
            <Skeleton className="h-9 w-20" />
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} className="bg-gray-900 border-gray-700">
              <CardContent className="p-0">
                <Skeleton className="w-full h-48 rounded-t-lg" />
                <div className="p-4 space-y-3">
                  <Skeleton className="h-5 w-full" />
                  <Skeleton className="h-4 w-3/4" />
                  <div className="flex items-center justify-between">
                    <Skeleton className="h-5 w-16" />
                    <Skeleton className="h-5 w-20" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    )
  }

  if (recommendations.length === 0) {
    return (
      <div className={className}>
        {showHeader && (
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-bold">為您推薦</h2>
            <Button
              variant="outline"
              size="sm"
              onClick={refreshRecommendations}
              disabled={refreshing}
            >
              <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
              更新
            </Button>
          </div>
        )}
        <div className="text-center py-12">
          <Sparkles className="h-12 w-12 mx-auto mb-4 text-gray-500" />
          <h3 className="text-lg font-semibold mb-2">暫無推薦內容</h3>
          <p className="text-gray-400 mb-4">
            開始學習課程，我們會為您提供個人化推薦！
          </p>
          <Link href="/courses">
            <Button>瀏覽所有課程</Button>
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className={className}>
      {showHeader && (
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-3">
            <Sparkles className="h-6 w-6 text-yellow-400" />
            <h2 className="text-2xl font-bold">為您推薦</h2>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={refreshRecommendations}
            disabled={refreshing}
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
            更新
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {recommendations.map((course) => (
          <Link key={course.course_id} href={`/courses/${course.course_id}`}>
            <Card className="bg-gray-900 border-gray-700 hover:border-gray-600 transition-all duration-200 hover:scale-105 group">
              <CardContent className="p-0">
                {/* 課程縮圖 */}
                <div className="relative">
                  <Image
                    src={course.thumbnail_url || '/placeholder-course.jpg'}
                    alt={course.title}
                    width={400}
                    height={225}
                    className="w-full h-48 object-cover rounded-t-lg"
                  />
                  
                  {/* 推薦原因標籤 */}
                  <div className="absolute top-3 left-3">
                    <Badge 
                      variant="outline" 
                      className={`text-xs ${getReasonColor(course.recommendation_reason)} border`}
                    >
                      <div className="flex items-center space-x-1">
                        {getReasonIcon(course.recommendation_reason)}
                        <span>{getReasonText(course.recommendation_reason)}</span>
                      </div>
                    </Badge>
                  </div>

                  {/* 難度標籤 */}
                  <div className="absolute top-3 right-3">
                    <Badge className={`text-xs ${getDifficultyColor(course.difficulty_level)}`}>
                      {getDifficultyLabel(course.difficulty_level)}
                    </Badge>
                  </div>
                </div>

                {/* 課程資訊 */}
                <div className="p-4">
                  <h3 className="font-semibold text-lg mb-2 line-clamp-2 group-hover:text-green-400 transition-colors">
                    {course.title}
                  </h3>
                  
                  <p className="text-gray-400 text-sm mb-3">
                    {course.instructor_name}
                  </p>

                  <div className="flex items-center justify-between">
                    <Badge variant="outline" className="text-xs">
                      {course.category}
                    </Badge>
                    
                    <div className="flex items-center space-x-1 text-xs text-gray-500">
                      <Sparkles className="h-3 w-3" />
                      <span>{Math.round(course.recommendation_score * 100)}% 匹配</span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      {/* 查看更多 */}
      {recommendations.length >= limit && (
        <div className="text-center mt-8">
          <Link href="/recommendations">
            <Button variant="outline">
              查看更多推薦
            </Button>
          </Link>
        </div>
      )}
    </div>
  )
}
