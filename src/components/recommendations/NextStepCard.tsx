'use client'

import { useState, useEffect } from 'react'
import { ArrowRight, BookOpen, User, TrendingUp, Star } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import Link from 'next/link'
import Image from 'next/image'
import { toast } from 'sonner'

interface NextStepRecommendation {
  course_id: number
  title: string
  difficulty_level: number
  category: string
  instructor_name: string
  thumbnail_url: string
  recommendation_reason: string
  next_step_score: number
}

interface NextStepCardProps {
  currentCourseId?: number
  limit?: number
  showInSidebar?: boolean
  className?: string
}

export function NextStepCard({ 
  currentCourseId, 
  limit = 3, 
  showInSidebar = false,
  className = '' 
}: NextStepCardProps) {
  const [recommendations, setRecommendations] = useState<NextStepRecommendation[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadNextStepRecommendations()
  }, [currentCourseId, limit])

  const loadNextStepRecommendations = async () => {
    try {
      const params = new URLSearchParams({
        type: 'next_step',
        limit: limit.toString()
      })
      
      if (currentCourseId) {
        params.append('course_id', currentCourseId.toString())
      }

      const response = await fetch(`/api/recommendations?${params}`)
      
      if (!response.ok) {
        throw new Error('Failed to load next step recommendations')
      }

      const data = await response.json()
      setRecommendations(data.recommendations || [])
    } catch (error) {
      console.error('Error loading next step recommendations:', error)
      toast.error('載入學習建議失敗')
    } finally {
      setLoading(false)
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
      case 'next_level':
        return <TrendingUp className="h-4 w-4" />
      case 'same_level':
        return <BookOpen className="h-4 w-4" />
      case 'same_instructor':
        return <User className="h-4 w-4" />
      case 'similar_topic':
        return <Star className="h-4 w-4" />
      default:
        return <ArrowRight className="h-4 w-4" />
    }
  }

  const getReasonText = (reason: string) => {
    switch (reason) {
      case 'next_level':
        return '下一個難度'
      case 'same_level':
        return '同等難度'
      case 'same_instructor':
        return '同一講師'
      case 'similar_topic':
        return '相關主題'
      default:
        return '推薦學習'
    }
  }

  const getReasonColor = (reason: string) => {
    switch (reason) {
      case 'next_level':
        return 'text-green-400 bg-green-400/10 border-green-400/20'
      case 'same_level':
        return 'text-blue-400 bg-blue-400/10 border-blue-400/20'
      case 'same_instructor':
        return 'text-purple-400 bg-purple-400/10 border-purple-400/20'
      case 'similar_topic':
        return 'text-yellow-400 bg-yellow-400/10 border-yellow-400/20'
      default:
        return 'text-gray-400 bg-gray-400/10 border-gray-400/20'
    }
  }

  if (loading) {
    return (
      <Card className={`bg-gray-900 border-gray-700 ${className}`}>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Skeleton className="h-5 w-5" />
            <Skeleton className="h-6 w-24" />
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {Array.from({ length: limit }).map((_, i) => (
            <div key={i} className="flex space-x-3">
              <Skeleton className="w-16 h-12 rounded" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    )
  }

  if (recommendations.length === 0) {
    return (
      <Card className={`bg-gray-900 border-gray-700 ${className}`}>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <ArrowRight className="h-5 w-5 text-green-400" />
            <span>下一步學習</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-6">
            <BookOpen className="h-8 w-8 mx-auto mb-3 text-gray-500" />
            <p className="text-gray-400 text-sm">
              繼續學習更多課程，我們會為您推薦下一步！
            </p>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className={`bg-gray-900 border-gray-700 ${className}`}>
      <CardHeader>
        <CardTitle className="flex items-center space-x-2">
          <ArrowRight className="h-5 w-5 text-green-400" />
          <span>下一步學習</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {recommendations.map((course, index) => (
          <Link key={course.course_id} href={`/courses/${course.course_id}`}>
            <div className="flex space-x-3 p-3 rounded-lg hover:bg-gray-800 transition-colors group cursor-pointer">
              {/* 課程縮圖 */}
              <div className="relative flex-shrink-0">
                <Image
                  src={course.thumbnail_url || '/placeholder-course.jpg'}
                  alt={course.title}
                  width={64}
                  height={48}
                  className="w-16 h-12 object-cover rounded"
                />
                <div className="absolute -top-1 -right-1">
                  <Badge className={`text-xs px-1 py-0 ${getDifficultyColor(course.difficulty_level)}`}>
                    {course.difficulty_level}
                  </Badge>
                </div>
              </div>

              {/* 課程資訊 */}
              <div className="flex-1 min-w-0">
                <h4 className="font-medium text-sm line-clamp-2 group-hover:text-green-400 transition-colors mb-1">
                  {course.title}
                </h4>
                
                <p className="text-xs text-gray-400 mb-2">
                  {course.instructor_name}
                </p>

                <div className="flex items-center justify-between">
                  <Badge 
                    variant="outline" 
                    className={`text-xs ${getReasonColor(course.recommendation_reason)} border`}
                  >
                    <div className="flex items-center space-x-1">
                      {getReasonIcon(course.recommendation_reason)}
                      <span>{getReasonText(course.recommendation_reason)}</span>
                    </div>
                  </Badge>

                  {!showInSidebar && (
                    <div className="text-xs text-gray-500">
                      匹配度 {course.next_step_score}/10
                    </div>
                  )}
                </div>
              </div>

              {/* 箭頭指示 */}
              <div className="flex-shrink-0 flex items-center">
                <ArrowRight className="h-4 w-4 text-gray-500 group-hover:text-green-400 transition-colors" />
              </div>
            </div>
          </Link>
        ))}

        {/* 查看更多 */}
        {recommendations.length >= limit && !showInSidebar && (
          <div className="pt-2 border-t border-gray-700">
            <Link href="/recommendations?type=next_step">
              <Button variant="ghost" size="sm" className="w-full">
                查看更多建議
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// 大卡片版本（用於首頁或專門頁面）
export function NextStepSection({ 
  currentCourseId, 
  limit = 6, 
  className = '' 
}: NextStepCardProps) {
  const [recommendations, setRecommendations] = useState<NextStepRecommendation[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadNextStepRecommendations()
  }, [currentCourseId, limit])

  const loadNextStepRecommendations = async () => {
    try {
      const params = new URLSearchParams({
        type: 'next_step',
        limit: limit.toString()
      })
      
      if (currentCourseId) {
        params.append('course_id', currentCourseId.toString())
      }

      const response = await fetch(`/api/recommendations?${params}`)
      
      if (!response.ok) {
        throw new Error('Failed to load next step recommendations')
      }

      const data = await response.json()
      setRecommendations(data.recommendations || [])
    } catch (error) {
      console.error('Error loading next step recommendations:', error)
      toast.error('載入學習建議失敗')
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className={className}>
        <div className="flex items-center space-x-3 mb-6">
          <Skeleton className="h-6 w-6" />
          <Skeleton className="h-8 w-32" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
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
    return null
  }

  return (
    <div className={className}>
      <div className="flex items-center space-x-3 mb-6">
        <ArrowRight className="h-6 w-6 text-green-400" />
        <h2 className="text-2xl font-bold">下一步學習</h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {recommendations.map((course) => (
          <Link key={course.course_id} href={`/courses/${course.course_id}`}>
            <Card className="bg-gray-900 border-gray-700 hover:border-gray-600 transition-all duration-200 hover:scale-105 group">
              <CardContent className="p-0">
                <div className="relative">
                  <Image
                    src={course.thumbnail_url || '/placeholder-course.jpg'}
                    alt={course.title}
                    width={400}
                    height={225}
                    className="w-full h-48 object-cover rounded-t-lg"
                  />
                  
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

                  <div className="absolute top-3 right-3">
                    <Badge className={`text-xs ${getDifficultyColor(course.difficulty_level)}`}>
                      {getDifficultyLabel(course.difficulty_level)}
                    </Badge>
                  </div>
                </div>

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
                      <TrendingUp className="h-3 w-3" />
                      <span>匹配度 {course.next_step_score}/10</span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  )
}
