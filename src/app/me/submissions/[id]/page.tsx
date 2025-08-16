'use client'

import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { 
  Play, Pause, SkipBack, SkipForward, Star, ArrowLeft, 
  Clock, User, Calendar, MessageCircle, TrendingUp, 
  AlertCircle, CheckCircle, Upload, Target
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'

interface TimeComment {
  id: number
  t_sec: number
  content: string
  created_at: string
  author: {
    profiles: {
      username: string | null
      full_name: string | null
    }
  }
}

interface Score {
  total_score: number
  max_score: number
  percentage: number
  feedback: string | null
  strengths: string[]
  improvements: string[]
  graded_at: string
  grader: {
    profiles: {
      username: string | null
      full_name: string | null
    }
  }
  rubric: {
    title: string
    items: Array<{
      key: string
      label: string
      max: number
    }>
  } | null
  scores: Record<string, number>
}

interface Revision {
  id: number
  reason: string
  detailed_feedback: string | null
  focus_areas: string[]
  a_sec: number | null
  b_sec: number | null
  due_date: string | null
  priority: string
  status: string
  created_at: string
  teacher: {
    profiles: {
      username: string | null
      full_name: string | null
    }
  }
}

export default function StudentSubmissionPage() {
  const params = useParams()
  const router = useRouter()
  const submissionId = parseInt(params.id as string)
  
  const videoRef = useRef<HTMLVideoElement>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  
  const [submission, setSubmission] = useState<any>(null)
  const [score, setScore] = useState<Score | null>(null)
  const [timeComments, setTimeComments] = useState<TimeComment[]>([])
  const [revisions, setRevisions] = useState<Revision[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    loadSubmissionData()
  }, [submissionId])

  const loadSubmissionData = async () => {
    try {
      // 載入作品基本資訊
      const { data: submissionData, error: submissionError } = await supabase
        .from('submissions')
        .select(`
          *,
          course:courses!submissions_course_id_fkey(
            title,
            slug
          )
        `)
        .eq('id', submissionId)
        .single()

      if (submissionError) throw submissionError
      setSubmission(submissionData)

      // 載入評分
      const { data: scoreData } = await supabase
        .from('submission_scores')
        .select(`
          *,
          grader:auth.users!submission_scores_graded_by_fkey(
            profiles(username, full_name)
          ),
          rubric:rubric_templates!submission_scores_rubric_id_fkey(
            title,
            items
          )
        `)
        .eq('submission_id', submissionId)
        .single()

      if (scoreData) {
        setScore(scoreData)
      }

      // 載入時間戳評論
      const { data: commentsData } = await supabase
        .from('submission_time_comments')
        .select(`
          *,
          author:auth.users!submission_time_comments_author_id_fkey(
            profiles(username, full_name)
          )
        `)
        .eq('submission_id', submissionId)
        .order('t_sec', { ascending: true })

      if (commentsData) {
        setTimeComments(commentsData)
      }

      // 載入重交請求
      const { data: revisionsData } = await supabase
        .from('submission_revisions')
        .select(`
          *,
          teacher:auth.users!submission_revisions_requested_by_fkey(
            profiles(username, full_name)
          )
        `)
        .eq('submission_id', submissionId)
        .order('created_at', { ascending: false })

      if (revisionsData) {
        setRevisions(revisionsData)
      }

    } catch (error) {
      console.error('Failed to load submission data:', error)
      toast.error('載入作品資料失敗')
    } finally {
      setIsLoading(false)
    }
  }

  const togglePlay = () => {
    if (!videoRef.current) return
    
    if (isPlaying) {
      videoRef.current.pause()
    } else {
      videoRef.current.play()
    }
    setIsPlaying(!isPlaying)
  }

  const seekTo = (time: number) => {
    if (!videoRef.current) return
    videoRef.current.currentTime = time
    setCurrentTime(time)
  }

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  const getScoreColor = (percentage: number) => {
    if (percentage >= 90) return 'text-green-400'
    if (percentage >= 80) return 'text-blue-400'
    if (percentage >= 70) return 'text-yellow-400'
    if (percentage >= 60) return 'text-orange-400'
    return 'text-red-400'
  }

  const getRevisionStatusBadge = (status: string) => {
    switch (status) {
      case 'requested':
        return <Badge className="bg-yellow-500">待處理</Badge>
      case 'in_progress':
        return <Badge className="bg-blue-500">進行中</Badge>
      case 'resubmitted':
        return <Badge className="bg-purple-500">已重交</Badge>
      case 'completed':
        return <Badge className="bg-green-500">已完成</Badge>
      case 'cancelled':
        return <Badge className="bg-gray-500">已取消</Badge>
      default:
        return <Badge>{status}</Badge>
    }
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'text-red-400'
      case 'medium':
        return 'text-yellow-400'
      case 'low':
        return 'text-green-400'
      default:
        return 'text-gray-400'
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-500"></div>
      </div>
    )
  }

  if (!submission) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-white mb-4">作品不存在</h1>
          <Button onClick={() => router.back()}>返回</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center space-x-4">
            <Button
              variant="ghost"
              onClick={() => router.back()}
              className="text-gray-400 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              返回
            </Button>
            <div>
              <h1 className="text-2xl font-bold">{submission.title}</h1>
              <div className="flex items-center space-x-4 text-sm text-gray-400">
                <div className="flex items-center">
                  <Calendar className="h-4 w-4 mr-1" />
                  {new Date(submission.created_at).toLocaleDateString('zh-TW')}
                </div>
                <Badge className={`${
                  submission.status === 'approved' ? 'bg-green-500' :
                  submission.status === 'rejected' ? 'bg-red-500' :
                  'bg-yellow-500'
                }`}>
                  {submission.status === 'approved' ? '已通過' :
                   submission.status === 'rejected' ? '已拒絕' : '待審核'}
                </Badge>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* 左側：影片和評論 */}
          <div className="lg:col-span-2 space-y-6">
            {/* 影片播放器 */}
            <Card className="bg-gray-900 border-gray-700">
              <CardContent className="p-0">
                <div className="relative">
                  <video
                    ref={videoRef}
                    src={submission.youtube_url}
                    className="w-full aspect-video bg-black"
                    onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
                    onDurationChange={(e) => setDuration(e.currentTarget.duration)}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                  />
                  
                  {/* 播放控制 */}
                  <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-4">
                    <div className="flex items-center space-x-4">
                      <Button
                        size="sm"
                        onClick={() => seekTo(Math.max(0, currentTime - 10))}
                        className="bg-black/50 hover:bg-black/70"
                      >
                        <SkipBack className="h-4 w-4" />
                      </Button>
                      
                      <Button
                        size="sm"
                        onClick={togglePlay}
                        className="bg-black/50 hover:bg-black/70"
                      >
                        {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                      </Button>
                      
                      <Button
                        size="sm"
                        onClick={() => seekTo(Math.min(duration, currentTime + 10))}
                        className="bg-black/50 hover:bg-black/70"
                      >
                        <SkipForward className="h-4 w-4" />
                      </Button>
                      
                      <div className="flex-1 flex items-center space-x-2">
                        <span className="text-sm">{formatTime(currentTime)}</span>
                        <input
                          type="range"
                          min="0"
                          max={duration || 0}
                          value={currentTime}
                          onChange={(e) => seekTo(parseFloat(e.target.value))}
                          className="flex-1"
                        />
                        <span className="text-sm">{formatTime(duration)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 老師評論 */}
            {timeComments.length > 0 && (
              <Card className="bg-gray-900 border-gray-700">
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <MessageCircle className="h-5 w-5 mr-2" />
                    老師評論
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-96 overflow-y-auto">
                    {timeComments.map((comment) => (
                      <div
                        key={comment.id}
                        className="p-3 bg-gray-800 rounded-lg cursor-pointer hover:bg-gray-750 transition-colors"
                        onClick={() => seekTo(comment.t_sec)}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-green-400 font-medium">
                            {formatTime(comment.t_sec)}
                          </span>
                          <span className="text-xs text-gray-500">
                            {comment.author?.profiles?.username || comment.author?.profiles?.full_name || '老師'}
                          </span>
                        </div>
                        <p className="text-gray-300 text-sm">{comment.content}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 作品描述 */}
            {submission.description && (
              <Card className="bg-gray-900 border-gray-700">
                <CardHeader>
                  <CardTitle>作品說明</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-gray-300 whitespace-pre-wrap">{submission.description}</p>
                </CardContent>
              </Card>
            )}
          </div>

          {/* 右側：評分和重交 */}
          <div className="space-y-6">
            {/* 評分結果 */}
            {score && (
              <Card className="bg-gray-900 border-gray-700">
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <Star className="h-5 w-5 mr-2 text-yellow-400" />
                    評分結果
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* 總分 */}
                  <div className="text-center p-4 bg-gray-800 rounded-lg">
                    <div className={`text-3xl font-bold ${getScoreColor(score.percentage)}`}>
                      {score.percentage.toFixed(1)}%
                    </div>
                    <div className="text-gray-400 text-sm">
                      {score.total_score} / {score.max_score} 分
                    </div>
                    <div className="text-xs text-gray-500 mt-1">
                      評分時間: {new Date(score.graded_at).toLocaleDateString('zh-TW')}
                    </div>
                  </div>

                  {/* 各項分數 */}
                  {score.rubric && (
                    <div className="space-y-3">
                      <h4 className="font-medium text-gray-300">各項分數</h4>
                      {score.rubric.items.map((item) => {
                        const itemScore = score.scores[item.key] || 0
                        const percentage = (itemScore / item.max) * 100
                        return (
                          <div key={item.key} className="space-y-1">
                            <div className="flex justify-between text-sm">
                              <span>{item.label}</span>
                              <span>{itemScore} / {item.max}</span>
                            </div>
                            <Progress value={percentage} className="h-2" />
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {/* 老師回饋 */}
                  {score.feedback && (
                    <div>
                      <h4 className="font-medium text-gray-300 mb-2">老師回饋</h4>
                      <p className="text-gray-400 text-sm bg-gray-800 p-3 rounded">
                        {score.feedback}
                      </p>
                    </div>
                  )}

                  {/* 優點 */}
                  {score.strengths && score.strengths.length > 0 && (
                    <div>
                      <h4 className="font-medium text-green-400 mb-2">👍 優點</h4>
                      <ul className="space-y-1">
                        {score.strengths.map((strength, index) => (
                          <li key={index} className="text-sm text-gray-400 flex items-start">
                            <CheckCircle className="h-3 w-3 text-green-400 mr-2 mt-0.5 flex-shrink-0" />
                            {strength}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* 改進建議 */}
                  {score.improvements && score.improvements.length > 0 && (
                    <div>
                      <h4 className="font-medium text-yellow-400 mb-2">💡 改進建議</h4>
                      <ul className="space-y-1">
                        {score.improvements.map((improvement, index) => (
                          <li key={index} className="text-sm text-gray-400 flex items-start">
                            <TrendingUp className="h-3 w-3 text-yellow-400 mr-2 mt-0.5 flex-shrink-0" />
                            {improvement}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="text-xs text-gray-500 text-center">
                    評分老師: {score.grader?.profiles?.username || score.grader?.profiles?.full_name || '老師'}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 重交請求 */}
            {revisions.length > 0 && (
              <Card className="bg-gray-900 border-gray-700">
                <CardHeader>
                  <CardTitle className="flex items-center">
                    <AlertCircle className="h-5 w-5 mr-2 text-yellow-400" />
                    重交請求
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {revisions.map((revision) => (
                    <div key={revision.id} className="p-4 bg-gray-800 rounded-lg border-l-4 border-yellow-500">
                      <div className="flex items-center justify-between mb-2">
                        {getRevisionStatusBadge(revision.status)}
                        <span className={`text-xs ${getPriorityColor(revision.priority)}`}>
                          {revision.priority === 'high' ? '高優先級' :
                           revision.priority === 'medium' ? '中優先級' : '低優先級'}
                        </span>
                      </div>

                      <h4 className="font-medium text-white mb-2">原因</h4>
                      <p className="text-gray-400 text-sm mb-3">{revision.reason}</p>

                      {revision.detailed_feedback && (
                        <>
                          <h4 className="font-medium text-white mb-2">詳細建議</h4>
                          <p className="text-gray-400 text-sm mb-3">{revision.detailed_feedback}</p>
                        </>
                      )}

                      {revision.focus_areas && revision.focus_areas.length > 0 && (
                        <>
                          <h4 className="font-medium text-white mb-2">重點改進領域</h4>
                          <ul className="space-y-1 mb-3">
                            {revision.focus_areas.map((area, index) => (
                              <li key={index} className="text-sm text-gray-400 flex items-start">
                                <Target className="h-3 w-3 text-blue-400 mr-2 mt-0.5 flex-shrink-0" />
                                {area}
                              </li>
                            ))}
                          </ul>
                        </>
                      )}

                      {revision.a_sec !== null && revision.b_sec !== null && (
                        <div className="mb-3">
                          <h4 className="font-medium text-white mb-2">建議重練時間段</h4>
                          <div className="flex items-center space-x-2">
                            <Button
                              size="sm"
                              onClick={() => seekTo(revision.a_sec!)}
                              className="bg-blue-500 hover:bg-blue-600"
                            >
                              {formatTime(revision.a_sec)}
                            </Button>
                            <span className="text-gray-400">-</span>
                            <Button
                              size="sm"
                              onClick={() => seekTo(revision.b_sec!)}
                              className="bg-blue-500 hover:bg-blue-600"
                            >
                              {formatTime(revision.b_sec)}
                            </Button>
                          </div>
                        </div>
                      )}

                      {revision.due_date && (
                        <div className="mb-3">
                          <h4 className="font-medium text-white mb-1">建議完成日期</h4>
                          <p className="text-sm text-gray-400">
                            {new Date(revision.due_date).toLocaleDateString('zh-TW')}
                          </p>
                        </div>
                      )}

                      <div className="flex items-center justify-between text-xs text-gray-500">
                        <span>
                          {revision.teacher?.profiles?.username || revision.teacher?.profiles?.full_name || '老師'}
                        </span>
                        <span>
                          {new Date(revision.created_at).toLocaleDateString('zh-TW')}
                        </span>
                      </div>

                      {revision.status === 'requested' && (
                        <div className="mt-3 pt-3 border-t border-gray-700">
                          <Button
                            onClick={() => router.push(`/courses/${submission.course.slug}/submit?revision=${revision.id}`)}
                            className="w-full bg-green-500 hover:bg-green-600"
                          >
                            <Upload className="h-4 w-4 mr-2" />
                            重新提交作品
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* 如果沒有評分 */}
            {!score && (
              <Card className="bg-gray-900 border-gray-700">
                <CardContent className="p-8 text-center">
                  <Clock className="h-12 w-12 text-gray-500 mx-auto mb-4" />
                  <h3 className="text-lg font-semibold text-white mb-2">等待老師評分</h3>
                  <p className="text-gray-400">
                    你的作品正在等待老師評分，請耐心等候
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
