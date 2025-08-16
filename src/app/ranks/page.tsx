'use client'

import { useState, useEffect } from 'react'
import { TrendingUp, Trophy, Play, Heart, MessageCircle, Eye, Calendar, Crown, Medal, Award } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import Link from 'next/link'

interface CourseRank {
  id: string
  title: string
  thumbnail_url: string | null
  instructor_name: string | null
  tags: string[]
  views: number
  likes: number
  comments: number
  enrollments: number
  score: number
  created_at: string
}

interface SubmissionRank {
  id: string
  title: string
  youtube_url: string
  thumbnail_url: string | null
  created_at: string
  author_id: string
  course_id: string
  views: number
  like_count: number
  comment_count: number
  score: number
  author: {
    username: string | null
    full_name: string | null
    avatar_url: string | null
  }
  course: {
    title: string
  }
}

type RankType = 'courses' | 'submissions'
type RankPeriod = 'weekly' | 'all'

export default function RanksPage() {
  const [activeType, setActiveType] = useState<RankType>('courses')
  const [activePeriod, setActivePeriod] = useState<RankPeriod>('weekly')
  const [courseRanks, setCourseRanks] = useState<CourseRank[]>([])
  const [submissionRanks, setSubmissionRanks] = useState<SubmissionRank[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    loadRanks()
  }, [activeType, activePeriod])

  const loadRanks = async () => {
    setIsLoading(true)
    try {
      const response = await fetch(`/api/ranks?type=${activeType}&period=${activePeriod}&limit=20`)
      const data = await response.json()

      if (response.ok) {
        if (activeType === 'courses') {
          setCourseRanks(data.data || [])
        } else {
          setSubmissionRanks(data.data || [])
        }
      } else {
        console.error('Failed to load ranks:', data.error)
      }
    } catch (error) {
      console.error('Ranks loading error:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const getRankIcon = (rank: number) => {
    if (rank === 1) return <Crown className="h-5 w-5 text-yellow-400" />
    if (rank === 2) return <Medal className="h-5 w-5 text-gray-400" />
    if (rank === 3) return <Award className="h-5 w-5 text-orange-400" />
    return <span className="text-lg font-bold text-gray-400">#{rank}</span>
  }

  const getRankBadgeColor = (rank: number) => {
    if (rank === 1) return 'bg-gradient-to-r from-yellow-400 to-yellow-600'
    if (rank === 2) return 'bg-gradient-to-r from-gray-400 to-gray-600'
    if (rank === 3) return 'bg-gradient-to-r from-orange-400 to-orange-600'
    return 'bg-gray-700'
  }

  const formatNumber = (num: number) => {
    if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K'
    }
    return num.toString()
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('zh-TW')
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2 flex items-center">
            <TrendingUp className="h-8 w-8 mr-3 text-green-500" />
            熱門排行榜
          </h1>
          <p className="text-gray-400">
            發現最受歡迎的課程和學員作品
          </p>
        </div>

        {/* Tabs */}
        <div className="mb-6">
          <div className="flex space-x-1 bg-gray-800 p-1 rounded-lg w-fit">
            <Button
              variant={activeType === 'courses' ? 'default' : 'ghost'}
              onClick={() => setActiveType('courses')}
              className={`${
                activeType === 'courses' 
                  ? 'bg-green-500 text-white' 
                  : 'text-gray-400 hover:text-white hover:bg-gray-700'
              }`}
            >
              <Play className="h-4 w-4 mr-2" />
              課程排行
            </Button>
            <Button
              variant={activeType === 'submissions' ? 'default' : 'ghost'}
              onClick={() => setActiveType('submissions')}
              className={`${
                activeType === 'submissions' 
                  ? 'bg-green-500 text-white' 
                  : 'text-gray-400 hover:text-white hover:bg-gray-700'
              }`}
            >
              <Trophy className="h-4 w-4 mr-2" />
              作品排行
            </Button>
          </div>
        </div>

        {/* Period Filter */}
        <div className="mb-6">
          <div className="flex items-center space-x-4">
            <span className="text-sm text-gray-400">時間範圍:</span>
            <div className="flex space-x-2">
              <Button
                size="sm"
                variant={activePeriod === 'weekly' ? 'default' : 'outline'}
                onClick={() => setActivePeriod('weekly')}
                className={activePeriod === 'weekly' ? 'bg-blue-500 text-white' : 'border-gray-600 text-gray-400'}
              >
                <Calendar className="h-3 w-3 mr-1" />
                本週
              </Button>
              <Button
                size="sm"
                variant={activePeriod === 'all' ? 'default' : 'outline'}
                onClick={() => setActivePeriod('all')}
                className={activePeriod === 'all' ? 'bg-blue-500 text-white' : 'border-gray-600 text-gray-400'}
              >
                全時間
              </Button>
            </div>
          </div>
        </div>

        {/* Loading */}
        {isLoading && (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-500"></div>
          </div>
        )}

        {/* Course Rankings */}
        {!isLoading && activeType === 'courses' && (
          <div className="space-y-4">
            {courseRanks.map((course, index) => {
              const rank = index + 1
              return (
                <Card key={course.id} className={`bg-gray-900 border-gray-700 hover:border-gray-600 transition-all ${
                  rank <= 3 ? 'ring-1 ring-yellow-500/20' : ''
                }`}>
                  <CardContent className="p-4">
                    <Link href={`/courses/${course.id}`} className="block">
                      <div className="flex items-center space-x-4">
                        {/* Rank */}
                        <div className={`flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center ${getRankBadgeColor(rank)}`}>
                          {getRankIcon(rank)}
                        </div>

                        {/* Thumbnail */}
                        <div className="flex-shrink-0 w-20 h-14 bg-gray-800 rounded overflow-hidden">
                          {course.thumbnail_url ? (
                            <img
                              src={course.thumbnail_url}
                              alt={course.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center">
                              <Play className="h-6 w-6 text-gray-500" />
                            </div>
                          )}
                        </div>

                        {/* Content */}
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold text-white mb-1 line-clamp-1">
                            {course.title}
                          </h3>
                          
                          <div className="flex items-center space-x-4 text-sm text-gray-400 mb-2">
                            {course.instructor_name && (
                              <span>講師: {course.instructor_name}</span>
                            )}
                            <span>{formatDate(course.created_at)}</span>
                          </div>

                          {/* Stats */}
                          <div className="flex items-center space-x-4 text-sm">
                            <div className="flex items-center text-blue-400">
                              <Eye className="h-3 w-3 mr-1" />
                              {formatNumber(course.views)}
                            </div>
                            <div className="flex items-center text-red-400">
                              <Heart className="h-3 w-3 mr-1" />
                              {formatNumber(course.likes)}
                            </div>
                            <div className="flex items-center text-green-400">
                              <MessageCircle className="h-3 w-3 mr-1" />
                              {formatNumber(course.comments)}
                            </div>
                            <div className="flex items-center text-purple-400">
                              <Trophy className="h-3 w-3 mr-1" />
                              {course.score.toFixed(1)} 分
                            </div>
                          </div>

                          {/* Tags */}
                          {course.tags && course.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-2">
                              {course.tags.slice(0, 3).map((tag) => (
                                <Badge key={tag} variant="outline" className="text-xs border-gray-600 text-gray-400">
                                  {tag}
                                </Badge>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </Link>
                  </CardContent>
                </Card>
              )
            })}

            {courseRanks.length === 0 && (
              <Card className="bg-gray-900 border-gray-700">
                <CardContent className="p-8 text-center">
                  <TrendingUp className="h-12 w-12 text-gray-500 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-white mb-2">暫無排行資料</h3>
                  <p className="text-gray-400">
                    {activePeriod === 'weekly' ? '本週還沒有足夠的活動資料' : '還沒有課程資料'}
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {/* Submission Rankings */}
        {!isLoading && activeType === 'submissions' && (
          <div className="space-y-4">
            {submissionRanks.map((submission, index) => {
              const rank = index + 1
              return (
                <Card key={submission.id} className={`bg-gray-900 border-gray-700 hover:border-gray-600 transition-all ${
                  rank <= 3 ? 'ring-1 ring-yellow-500/20' : ''
                }`}>
                  <CardContent className="p-4">
                    <div className="flex items-center space-x-4">
                      {/* Rank */}
                      <div className={`flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center ${getRankBadgeColor(rank)}`}>
                        {getRankIcon(rank)}
                      </div>

                      {/* Thumbnail */}
                      <div className="flex-shrink-0 w-20 h-14 bg-gray-800 rounded overflow-hidden">
                        {submission.thumbnail_url ? (
                          <img
                            src={submission.thumbnail_url}
                            alt={submission.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <Play className="h-6 w-6 text-gray-500" />
                          </div>
                        )}
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold text-white mb-1 line-clamp-1">
                          {submission.title}
                        </h3>
                        
                        <div className="flex items-center space-x-2 text-sm text-gray-400 mb-2">
                          <Avatar className="h-5 w-5">
                            <AvatarImage src={submission.author.avatar_url || undefined} />
                            <AvatarFallback className="bg-green-500 text-white text-xs">
                              {(submission.author.username || submission.author.full_name || 'U').charAt(0).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <span>{submission.author.username || submission.author.full_name || '匿名用戶'}</span>
                          <span>•</span>
                          <span>{submission.course.title}</span>
                          <span>•</span>
                          <span>{formatDate(submission.created_at)}</span>
                        </div>

                        {/* Stats */}
                        <div className="flex items-center space-x-4 text-sm">
                          <div className="flex items-center text-blue-400">
                            <Eye className="h-3 w-3 mr-1" />
                            {formatNumber(submission.views)}
                          </div>
                          <div className="flex items-center text-red-400">
                            <Heart className="h-3 w-3 mr-1" />
                            {formatNumber(submission.like_count)}
                          </div>
                          <div className="flex items-center text-green-400">
                            <MessageCircle className="h-3 w-3 mr-1" />
                            {formatNumber(submission.comment_count)}
                          </div>
                          <div className="flex items-center text-purple-400">
                            <Trophy className="h-3 w-3 mr-1" />
                            {submission.score.toFixed(1)} 分
                          </div>
                        </div>
                      </div>

                      {/* YouTube Link */}
                      <div className="flex-shrink-0">
                        <Button
                          size="sm"
                          onClick={(e) => {
                            e.preventDefault()
                            window.open(submission.youtube_url, '_blank')
                          }}
                          className="bg-red-600 hover:bg-red-700 text-white"
                        >
                          <Play className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )
            })}

            {submissionRanks.length === 0 && (
              <Card className="bg-gray-900 border-gray-700">
                <CardContent className="p-8 text-center">
                  <Trophy className="h-12 w-12 text-gray-500 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-white mb-2">暫無作品排行</h3>
                  <p className="text-gray-400">
                    {activePeriod === 'weekly' ? '本週還沒有熱門作品' : '還沒有作品資料'}
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
