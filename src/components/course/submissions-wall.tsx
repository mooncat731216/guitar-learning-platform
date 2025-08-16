'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Heart, MessageCircle, ExternalLink, TrendingUp, Clock, Upload, Play } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { supabase } from '@/lib/supabase'
import { useLikesRealtime, useCommentsRealtime } from '@/hooks/useRealtime'

interface Submission {
  id: string
  title: string
  description: string | null
  youtube_url: string
  youtube_video_id: string
  thumbnail_url: string | null
  like_count: number
  comment_count: number
  created_at: string
  author: {
    id: string
    username: string | null
    full_name: string | null
    avatar_url: string | null
  }
  user_liked?: boolean
}

interface SubmissionsWallProps {
  courseId: string
  lessonId?: string
}

type SortOption = 'hot' | 'recent'

export function SubmissionsWall({ courseId, lessonId }: SubmissionsWallProps) {
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [sortBy, setSortBy] = useState<SortOption>('hot')
  const [currentUser, setCurrentUser] = useState<any>(null)

  useEffect(() => {
    getCurrentUser()
    loadSubmissions()
  }, [courseId, lessonId, sortBy])

  // Realtime 監聽點讚變化
  useLikesRealtime(
    'submission',
    submissions.map(s => s.id),
    (targetId, change) => {
      setSubmissions(prev => prev.map(s =>
        s.id === targetId
          ? { ...s, like_count: Math.max(0, s.like_count + change) }
          : s
      ))
    }
  )

  // Realtime 監聽評論變化
  useCommentsRealtime(
    'submission',
    submissions.map(s => s.id),
    (targetId, change) => {
      setSubmissions(prev => prev.map(s =>
        s.id === targetId
          ? { ...s, comment_count: Math.max(0, s.comment_count + change) }
          : s
      ))
    }
  )

  const getCurrentUser = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    setCurrentUser(user)
  }

  const loadSubmissions = async () => {
    setIsLoading(true)
    try {
      let query = supabase
        .from(sortBy === 'hot' ? 'submissions_hot' : 'submissions')
        .select(`
          id,
          title,
          description,
          youtube_url,
          youtube_video_id,
          thumbnail_url,
          like_count,
          comment_count,
          created_at,
          author:profiles!submissions_author_id_fkey(
            id,
            username,
            full_name,
            avatar_url
          )
        `)
        .eq('course_id', courseId)
        .eq('status', 'approved')

      if (lessonId) {
        query = query.eq('lesson_id', lessonId)
      }

      if (sortBy === 'hot') {
        query = query.order('hot_score', { ascending: false })
      } else {
        query = query.order('created_at', { ascending: false })
      }

      const { data, error } = await query.limit(20)

      if (error) throw error

      // 檢查當前用戶是否已點讚
      if (currentUser && data) {
        const submissionIds = data.map(s => s.id)
        const { data: likes } = await supabase
          .from('likes')
          .select('target_id')
          .eq('user_id', currentUser.id)
          .eq('target_type', 'submission')
          .in('target_id', submissionIds)

        const likedIds = new Set(likes?.map(l => l.target_id) || [])
        
        const submissionsWithLikes = data.map(submission => ({
          ...submission,
          user_liked: likedIds.has(submission.id)
        }))

        setSubmissions(submissionsWithLikes)
      } else {
        setSubmissions(data || [])
      }
    } catch (error) {
      console.error('Failed to load submissions:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleLike = async (submissionId: string) => {
    if (!currentUser) return

    const submission = submissions.find(s => s.id === submissionId)
    if (!submission) return

    try {
      if (submission.user_liked) {
        // 取消點讚
        await supabase
          .from('likes')
          .delete()
          .eq('user_id', currentUser.id)
          .eq('target_type', 'submission')
          .eq('target_id', submissionId)

        setSubmissions(prev => prev.map(s => 
          s.id === submissionId 
            ? { ...s, user_liked: false, like_count: s.like_count - 1 }
            : s
        ))
      } else {
        // 點讚
        await supabase
          .from('likes')
          .insert({
            user_id: currentUser.id,
            target_type: 'submission',
            target_id: submissionId
          })

        setSubmissions(prev => prev.map(s => 
          s.id === submissionId 
            ? { ...s, user_liked: true, like_count: s.like_count + 1 }
            : s
        ))
      }
    } catch (error) {
      console.error('Failed to toggle like:', error)
    }
  }

  const formatTimeAgo = (dateString: string) => {
    const date = new Date(dateString)
    const now = new Date()
    const diffTime = Math.abs(now.getTime() - date.getTime())
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24))
    
    if (diffDays === 1) return '1 天前'
    if (diffDays < 7) return `${diffDays} 天前`
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} 週前`
    return `${Math.floor(diffDays / 30)} 個月前`
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-500"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-semibold text-white">學員作品</h3>
        <div className="flex items-center space-x-2">
          <Button
            variant={sortBy === 'hot' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setSortBy('hot')}
            className={sortBy === 'hot' ? 'bg-green-500 text-white' : 'text-gray-400 hover:text-white'}
          >
            <TrendingUp className="h-4 w-4 mr-1" />
            本週熱門
          </Button>
          <Button
            variant={sortBy === 'recent' ? 'default' : 'ghost'}
            size="sm"
            onClick={() => setSortBy('recent')}
            className={sortBy === 'recent' ? 'bg-green-500 text-white' : 'text-gray-400 hover:text-white'}
          >
            <Clock className="h-4 w-4 mr-1" />
            最新
          </Button>
        </div>
      </div>

      {/* Upload CTA */}
      <Card className="bg-gradient-to-r from-green-500/10 to-blue-500/10 border-green-500/20">
        <CardContent className="p-6 text-center">
          <Upload className="h-12 w-12 text-green-500 mx-auto mb-3" />
          <h4 className="text-lg font-semibold text-white mb-2">分享你的練習成果</h4>
          <p className="text-gray-400 mb-4">上傳你的演奏影片，與其他學員交流學習心得</p>
          <Link href="/upload">
            <Button className="bg-green-500 hover:bg-green-600 text-white">
              <Upload className="h-4 w-4 mr-2" />
              上傳作品
            </Button>
          </Link>
        </CardContent>
      </Card>

      {/* Submissions Grid */}
      {submissions.length > 0 ? (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {submissions.map((submission) => (
            <Card key={submission.id} className="bg-gray-900 border-gray-700 overflow-hidden group hover:border-gray-600 transition-colors">
              <div className="relative aspect-video bg-gray-800">
                {submission.thumbnail_url ? (
                  <img
                    src={submission.thumbnail_url}
                    alt={submission.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-green-500 to-blue-600 flex items-center justify-center">
                    <Play className="h-12 w-12 text-white" />
                  </div>
                )}
                
                {/* Play Overlay */}
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <Button
                    size="lg"
                    onClick={() => window.open(submission.youtube_url, '_blank')}
                    className="bg-red-600 hover:bg-red-700 text-white rounded-full"
                  >
                    <Play className="h-6 w-6 ml-1" />
                  </Button>
                </div>

                {/* External Link */}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => window.open(submission.youtube_url, '_blank')}
                  className="absolute top-2 right-2 bg-black/50 hover:bg-black/70 text-white"
                >
                  <ExternalLink className="h-4 w-4" />
                </Button>
              </div>

              <CardContent className="p-4">
                <h4 className="font-semibold text-white line-clamp-2 mb-2">
                  {submission.title}
                </h4>
                
                {submission.description && (
                  <p className="text-gray-400 text-sm line-clamp-2 mb-3">
                    {submission.description}
                  </p>
                )}

                {/* Author Info */}
                <div className="flex items-center space-x-2 mb-3">
                  <Avatar className="h-6 w-6">
                    <AvatarImage src={submission.author.avatar_url || undefined} />
                    <AvatarFallback className="bg-green-500 text-white text-xs">
                      {(submission.author.username || submission.author.full_name || 'U').charAt(0).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="text-sm text-gray-400">
                    {submission.author.username || submission.author.full_name || '匿名用戶'}
                  </span>
                  <span className="text-xs text-gray-500">
                    {formatTimeAgo(submission.created_at)}
                  </span>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-4">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleLike(submission.id)}
                      disabled={!currentUser}
                      className={`text-gray-400 hover:text-white ${
                        submission.user_liked ? 'text-red-400' : ''
                      }`}
                    >
                      <Heart className={`h-4 w-4 mr-1 ${submission.user_liked ? 'fill-current' : ''}`} />
                      <span className="text-sm">{submission.like_count}</span>
                    </Button>
                    
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-gray-400 hover:text-white"
                    >
                      <MessageCircle className="h-4 w-4 mr-1" />
                      <span className="text-sm">{submission.comment_count}</span>
                    </Button>
                  </div>

                  <Badge variant="secondary" className="bg-red-500/20 text-red-400 border-0">
                    YouTube
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="bg-gray-900 border-gray-700">
          <CardContent className="p-12 text-center">
            <Upload className="h-16 w-16 text-gray-500 mx-auto mb-4" />
            <h4 className="text-lg font-semibold text-white mb-2">還沒有作品</h4>
            <p className="text-gray-400 mb-6">
              成為第一個分享練習成果的學員吧！
            </p>
            <Link href="/upload">
              <Button className="bg-green-500 hover:bg-green-600 text-white">
                <Upload className="h-4 w-4 mr-2" />
                上傳第一個作品
              </Button>
            </Link>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
