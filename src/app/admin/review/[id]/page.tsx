'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { 
  Play, Pause, SkipBack, SkipForward, MessageCircle, 
  Save, Send, Star, ArrowLeft, Clock, User, Calendar,
  Plus, Minus, RotateCcw, Check, X, AlertCircle
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Slider } from '@/components/ui/slider'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'

interface TimeComment {
  id?: number
  t_sec: number
  content: string
  author_id: string
  created_at?: string
  author?: {
    username: string | null
    full_name: string | null
  }
}

interface RubricItem {
  key: string
  label: string
  max: number
  description?: string
}

interface RubricTemplate {
  id: number
  title: string
  items: RubricItem[]
  total_points: number
}

export default function TeacherReviewPage() {
  const params = useParams()
  const router = useRouter()
  const submissionId = parseInt(params.id as string)
  
  const videoRef = useRef<HTMLVideoElement>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(1)
  
  // 作品資料
  const [submission, setSubmission] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  
  // 時間戳評論
  const [timeComments, setTimeComments] = useState<TimeComment[]>([])
  const [newComment, setNewComment] = useState('')
  const [commentTime, setCommentTime] = useState(0)
  const [isAddingComment, setIsAddingComment] = useState(false)
  
  // Rubric 評分
  const [rubricTemplates, setRubricTemplates] = useState<RubricTemplate[]>([])
  const [selectedRubric, setSelectedRubric] = useState<RubricTemplate | null>(null)
  const [scores, setScores] = useState<Record<string, number>>({})
  const [feedback, setFeedback] = useState('')
  const [strengths, setStrengths] = useState<string[]>([''])
  const [improvements, setImprovements] = useState<string[]>([''])
  
  // 請重交
  const [requestRevision, setRequestRevision] = useState(false)
  const [revisionReason, setRevisionReason] = useState('')
  const [revisionFeedback, setRevisionFeedback] = useState('')
  const [revisionFocusAreas, setRevisionFocusAreas] = useState<string[]>([''])
  const [revisionTimeRange, setRevisionTimeRange] = useState({ start: 0, end: 0 })
  const [revisionDueDate, setRevisionDueDate] = useState('')
  const [revisionPriority, setRevisionPriority] = useState<'low' | 'medium' | 'high'>('medium')
  
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    loadSubmission()
    loadRubricTemplates()
  }, [submissionId])

  useEffect(() => {
    if (submission) {
      loadTimeComments()
      loadExistingScore()
    }
  }, [submission])

  // 鍵盤快捷鍵
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return
      }

      switch (e.key.toLowerCase()) {
        case ' ':
          e.preventDefault()
          togglePlay()
          break
        case 'c':
          e.preventDefault()
          startAddingComment()
          break
        case 'arrowleft':
          e.preventDefault()
          seekRelative(-5)
          break
        case 'arrowright':
          e.preventDefault()
          seekRelative(5)
          break
        case 's':
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault()
            handleSaveScore()
          }
          break
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  const loadSubmission = async () => {
    try {
      const { data, error } = await supabase
        .from('submissions')
        .select(`
          *,
          author:profiles!submissions_author_id_fkey(
            username,
            full_name,
            avatar_url
          ),
          course:courses!submissions_course_id_fkey(
            title,
            slug
          )
        `)
        .eq('id', submissionId)
        .single()

      if (error) throw error
      setSubmission(data)
    } catch (error) {
      console.error('Failed to load submission:', error)
      toast.error('載入作品失敗')
    } finally {
      setIsLoading(false)
    }
  }

  const loadTimeComments = async () => {
    try {
      const { data, error } = await supabase
        .from('submission_time_comments')
        .select(`
          *,
          author:auth.users!submission_time_comments_author_id_fkey(
            profiles(username, full_name)
          )
        `)
        .eq('submission_id', submissionId)
        .order('t_sec', { ascending: true })

      if (error) throw error
      setTimeComments(data || [])
    } catch (error) {
      console.error('Failed to load time comments:', error)
    }
  }

  const loadRubricTemplates = async () => {
    try {
      const { data, error } = await supabase
        .from('rubric_templates')
        .select('*')
        .order('is_default', { ascending: false })

      if (error) throw error
      setRubricTemplates(data || [])
      
      // 選擇預設模板
      const defaultTemplate = data?.find(t => t.is_default)
      if (defaultTemplate) {
        setSelectedRubric(defaultTemplate)
        initializeScores(defaultTemplate)
      }
    } catch (error) {
      console.error('Failed to load rubric templates:', error)
    }
  }

  const loadExistingScore = async () => {
    try {
      const { data, error } = await supabase
        .from('submission_scores')
        .select('*')
        .eq('submission_id', submissionId)
        .single()

      if (data && !error) {
        setScores(data.scores || {})
        setFeedback(data.feedback || '')
        setStrengths(data.strengths || [''])
        setImprovements(data.improvements || [''])
        
        // 載入對應的 rubric
        if (data.rubric_id) {
          const rubric = rubricTemplates.find(r => r.id === data.rubric_id)
          if (rubric) {
            setSelectedRubric(rubric)
          }
        }
      }
    } catch (error) {
      console.error('Failed to load existing score:', error)
    }
  }

  const initializeScores = (rubric: RubricTemplate) => {
    const initialScores: Record<string, number> = {}
    rubric.items.forEach(item => {
      initialScores[item.key] = Math.floor(item.max / 2) // 預設為中間值
    })
    setScores(initialScores)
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

  const seekRelative = (seconds: number) => {
    if (!videoRef.current) return
    const newTime = Math.max(0, Math.min(duration, currentTime + seconds))
    seekTo(newTime)
  }

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  const startAddingComment = () => {
    setCommentTime(currentTime)
    setIsAddingComment(true)
    setNewComment('')
  }

  const handleAddComment = async () => {
    if (!newComment.trim()) return

    try {
      const { data, error } = await supabase
        .from('submission_time_comments')
        .insert({
          submission_id: submissionId,
          t_sec: Math.floor(commentTime),
          content: newComment.trim(),
          author_id: (await supabase.auth.getUser()).data.user?.id,
        })
        .select(`
          *,
          author:auth.users!submission_time_comments_author_id_fkey(
            profiles(username, full_name)
          )
        `)
        .single()

      if (error) throw error

      setTimeComments(prev => [...prev, data].sort((a, b) => a.t_sec - b.t_sec))
      setNewComment('')
      setIsAddingComment(false)
      toast.success('評論已添加')
    } catch (error) {
      console.error('Failed to add comment:', error)
      toast.error('添加評論失敗')
    }
  }

  const handleScoreChange = (key: string, value: number) => {
    setScores(prev => ({ ...prev, [key]: value }))
  }

  const calculateTotalScore = () => {
    return Object.values(scores).reduce((sum, score) => sum + score, 0)
  }

  const calculateMaxScore = () => {
    if (!selectedRubric) return 100
    return selectedRubric.items.reduce((sum, item) => sum + item.max, 0)
  }

  const handleSaveScore = async () => {
    if (!selectedRubric) {
      toast.error('請選擇評分模板')
      return
    }

    setIsSaving(true)
    try {
      const totalScore = calculateTotalScore()
      const maxScore = calculateMaxScore()

      // 準備評分資料
      const scoreData = {
        submissionId,
        rubricId: selectedRubric.id,
        scores,
        feedback: feedback.trim() || undefined,
        strengths: strengths.filter(s => s.trim()),
        improvements: improvements.filter(i => i.trim()),
      }

      // 準備重交資料（如果需要）
      let revisionData = undefined
      if (requestRevision) {
        revisionData = {
          reason: revisionReason.trim(),
          detailedFeedback: revisionFeedback.trim() || undefined,
          focusAreas: revisionFocusAreas.filter(a => a.trim()),
          aSec: revisionTimeRange.start > 0 ? Math.floor(revisionTimeRange.start) : undefined,
          bSec: revisionTimeRange.end > 0 ? Math.floor(revisionTimeRange.end) : undefined,
          dueDate: revisionDueDate || undefined,
          priority: revisionPriority,
        }
      }

      // 調用 Edge Function
      const { data, error } = await supabase.functions.invoke('grade-submission', {
        body: {
          ...scoreData,
          requestRevision: revisionData,
        },
      })

      if (error) throw error

      toast.success(requestRevision ? '評分完成並已請求重交' : '評分完成')
      
      // 可選：返回作品列表或刷新頁面
      // router.push('/admin/submissions')
    } catch (error) {
      console.error('Failed to save score:', error)
      toast.error('保存評分失敗')
    } finally {
      setIsSaving(false)
    }
  }

  const addStrengthField = () => {
    setStrengths(prev => [...prev, ''])
  }

  const addImprovementField = () => {
    setImprovements(prev => [...prev, ''])
  }

  const addFocusAreaField = () => {
    setRevisionFocusAreas(prev => [...prev, ''])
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
                  <User className="h-4 w-4 mr-1" />
                  {submission.author?.username || submission.author?.full_name}
                </div>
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
          
          <div className="text-sm text-gray-400">
            <div>快捷鍵：C-評論 | ←/→-跳轉 | 空格-播放 | Ctrl+S-保存</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* 左側：影片播放器和時間軸評論 */}
          <div className="lg:col-span-2 space-y-6">
            {/* 影片播放器 */}
            <Card className="bg-gray-900 border-gray-700">
              <CardContent className="p-0">
                <div className="relative">
                  <video
                    ref={videoRef}
                    src={submission.youtube_url} // 這裡需要實際的影片 URL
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
                        onClick={() => seekRelative(-10)}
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
                        onClick={() => seekRelative(10)}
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
                      
                      <Button
                        size="sm"
                        onClick={startAddingComment}
                        className="bg-green-500 hover:bg-green-600"
                      >
                        <MessageCircle className="h-4 w-4 mr-1" />
                        評論
                      </Button>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 時間軸評論 */}
            <Card className="bg-gray-900 border-gray-700">
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Clock className="h-5 w-5 mr-2" />
                  時間軸評論
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* 新增評論 */}
                {isAddingComment && (
                  <div className="p-4 bg-gray-800 rounded-lg border border-green-500">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-green-400 font-medium">
                        {formatTime(commentTime)}
                      </span>
                      <div className="flex space-x-2">
                        <Button
                          size="sm"
                          onClick={() => setCommentTime(currentTime)}
                          className="bg-blue-500 hover:bg-blue-600"
                        >
                          使用當前時間
                        </Button>
                      </div>
                    </div>
                    <Textarea
                      value={newComment}
                      onChange={(e) => setNewComment(e.target.value)}
                      placeholder="輸入評論內容..."
                      className="mb-2 bg-gray-700 border-gray-600"
                      rows={3}
                    />
                    <div className="flex space-x-2">
                      <Button
                        size="sm"
                        onClick={handleAddComment}
                        disabled={!newComment.trim()}
                        className="bg-green-500 hover:bg-green-600"
                      >
                        <Check className="h-4 w-4 mr-1" />
                        添加
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setIsAddingComment(false)}
                        className="border-gray-600"
                      >
                        <X className="h-4 w-4 mr-1" />
                        取消
                      </Button>
                    </div>
                  </div>
                )}

                {/* 評論列表 */}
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
                  
                  {timeComments.length === 0 && !isAddingComment && (
                    <div className="text-center py-8 text-gray-500">
                      <MessageCircle className="h-8 w-8 mx-auto mb-2 opacity-50" />
                      <p>還沒有時間軸評論</p>
                      <p className="text-sm">按 C 鍵或點擊「評論」按鈕添加</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 右側：評分面板 */}
          <div className="space-y-6">
            {/* Rubric 選擇 */}
            <Card className="bg-gray-900 border-gray-700">
              <CardHeader>
                <CardTitle>評分模板</CardTitle>
              </CardHeader>
              <CardContent>
                <select
                  value={selectedRubric?.id || ''}
                  onChange={(e) => {
                    const rubric = rubricTemplates.find(r => r.id === parseInt(e.target.value))
                    if (rubric) {
                      setSelectedRubric(rubric)
                      initializeScores(rubric)
                    }
                  }}
                  className="w-full p-2 bg-gray-800 border border-gray-600 rounded text-white"
                >
                  <option value="">選擇評分模板</option>
                  {rubricTemplates.map((template) => (
                    <option key={template.id} value={template.id}>
                      {template.title}
                    </option>
                  ))}
                </select>
              </CardContent>
            </Card>

            {/* 評分項目 */}
            {selectedRubric && (
              <Card className="bg-gray-900 border-gray-700">
                <CardHeader>
                  <CardTitle className="flex items-center justify-between">
                    <span>評分項目</span>
                    <span className="text-lg font-bold text-green-400">
                      {calculateTotalScore()} / {calculateMaxScore()}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {selectedRubric.items.map((item) => (
                    <div key={item.key} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="font-medium">{item.label}</label>
                        <span className="text-sm text-gray-400">
                          {scores[item.key] || 0} / {item.max}
                        </span>
                      </div>
                      
                      <Slider
                        value={[scores[item.key] || 0]}
                        onValueChange={(value) => handleScoreChange(item.key, value[0])}
                        max={item.max}
                        step={1}
                        className="w-full"
                      />
                      
                      {item.description && (
                        <p className="text-xs text-gray-500">{item.description}</p>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* 總體回饋 */}
            <Card className="bg-gray-900 border-gray-700">
              <CardHeader>
                <CardTitle>總體回饋</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Textarea
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="整體評價和建議..."
                  className="bg-gray-800 border-gray-600"
                  rows={4}
                />

                {/* 優點 */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="font-medium text-green-400">優點</label>
                    <Button size="sm" onClick={addStrengthField} className="bg-green-500 hover:bg-green-600">
                      <Plus className="h-3 w-3" />
                    </Button>
                  </div>
                  {strengths.map((strength, index) => (
                    <Input
                      key={index}
                      value={strength}
                      onChange={(e) => {
                        const newStrengths = [...strengths]
                        newStrengths[index] = e.target.value
                        setStrengths(newStrengths)
                      }}
                      placeholder={`優點 ${index + 1}`}
                      className="mb-2 bg-gray-800 border-gray-600"
                    />
                  ))}
                </div>

                {/* 改進建議 */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="font-medium text-yellow-400">改進建議</label>
                    <Button size="sm" onClick={addImprovementField} className="bg-yellow-500 hover:bg-yellow-600">
                      <Plus className="h-3 w-3" />
                    </Button>
                  </div>
                  {improvements.map((improvement, index) => (
                    <Input
                      key={index}
                      value={improvement}
                      onChange={(e) => {
                        const newImprovements = [...improvements]
                        newImprovements[index] = e.target.value
                        setImprovements(newImprovements)
                      }}
                      placeholder={`改進建議 ${index + 1}`}
                      className="mb-2 bg-gray-800 border-gray-600"
                    />
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* 請重交選項 */}
            <Card className="bg-gray-900 border-gray-700">
              <CardHeader>
                <CardTitle className="flex items-center">
                  <input
                    type="checkbox"
                    checked={requestRevision}
                    onChange={(e) => setRequestRevision(e.target.checked)}
                    className="mr-2"
                  />
                  請重交
                </CardTitle>
              </CardHeader>
              {requestRevision && (
                <CardContent className="space-y-4">
                  <Input
                    value={revisionReason}
                    onChange={(e) => setRevisionReason(e.target.value)}
                    placeholder="重交原因（必填）"
                    className="bg-gray-800 border-gray-600"
                  />
                  
                  <Textarea
                    value={revisionFeedback}
                    onChange={(e) => setRevisionFeedback(e.target.value)}
                    placeholder="詳細建議..."
                    className="bg-gray-800 border-gray-600"
                    rows={3}
                  />

                  {/* 重點改進領域 */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="font-medium">重點改進領域</label>
                      <Button size="sm" onClick={addFocusAreaField} className="bg-blue-500 hover:bg-blue-600">
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>
                    {revisionFocusAreas.map((area, index) => (
                      <Input
                        key={index}
                        value={area}
                        onChange={(e) => {
                          const newAreas = [...revisionFocusAreas]
                          newAreas[index] = e.target.value
                          setRevisionFocusAreas(newAreas)
                        }}
                        placeholder={`改進領域 ${index + 1}`}
                        className="mb-2 bg-gray-800 border-gray-600"
                      />
                    ))}
                  </div>

                  {/* 時間範圍 */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-sm text-gray-400">起始時間</label>
                      <Input
                        type="number"
                        value={revisionTimeRange.start}
                        onChange={(e) => setRevisionTimeRange(prev => ({ ...prev, start: parseFloat(e.target.value) || 0 }))}
                        placeholder="秒"
                        className="bg-gray-800 border-gray-600"
                      />
                    </div>
                    <div>
                      <label className="text-sm text-gray-400">結束時間</label>
                      <Input
                        type="number"
                        value={revisionTimeRange.end}
                        onChange={(e) => setRevisionTimeRange(prev => ({ ...prev, end: parseFloat(e.target.value) || 0 }))}
                        placeholder="秒"
                        className="bg-gray-800 border-gray-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-sm text-gray-400">截止日期</label>
                      <Input
                        type="date"
                        value={revisionDueDate}
                        onChange={(e) => setRevisionDueDate(e.target.value)}
                        className="bg-gray-800 border-gray-600"
                      />
                    </div>
                    <div>
                      <label className="text-sm text-gray-400">優先級</label>
                      <select
                        value={revisionPriority}
                        onChange={(e) => setRevisionPriority(e.target.value as 'low' | 'medium' | 'high')}
                        className="w-full p-2 bg-gray-800 border border-gray-600 rounded text-white"
                      >
                        <option value="low">低</option>
                        <option value="medium">中</option>
                        <option value="high">高</option>
                      </select>
                    </div>
                  </div>
                </CardContent>
              )}
            </Card>

            {/* 保存按鈕 */}
            <Button
              onClick={handleSaveScore}
              disabled={isSaving || !selectedRubric}
              className="w-full bg-green-500 hover:bg-green-600 text-white"
              size="lg"
            >
              {isSaving ? (
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              {requestRevision ? '保存評分並請重交' : '保存評分'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
