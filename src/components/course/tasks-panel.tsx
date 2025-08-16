'use client'

import { useState, useEffect } from 'react'
import { CheckCircle, Circle, Upload, ExternalLink, Trophy, Target, Clock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { supabase } from '@/lib/supabase'

interface Task {
  id: number
  title: string
  description: string | null
  task_type: 'practice' | 'quiz' | 'submission' | 'reading'
  order_index: number
  is_required: boolean
  points: number
  completion?: {
    completed_at: string
    notes: string | null
    submission_id: string | null
  }
}

interface Submission {
  id: string
  title: string
  youtube_url: string
  thumbnail_url: string | null
  status: string
  created_at: string
}

interface TasksPanelProps {
  lessonId: string
  courseId: string
}

export function TasksPanel({ lessonId, courseId }: TasksPanelProps) {
  const [tasks, setTasks] = useState<Task[]>([])
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [completingTask, setCompletingTask] = useState<number | null>(null)
  const [taskNotes, setTaskNotes] = useState<Record<number, string>>({})
  const [selectedSubmission, setSelectedSubmission] = useState<Record<number, string>>({})

  useEffect(() => {
    loadTasks()
    loadUserSubmissions()
  }, [lessonId])

  const loadTasks = async () => {
    try {
      const { data: tasksData, error: tasksError } = await supabase
        .from('lesson_tasks')
        .select(`
          id,
          title,
          description,
          task_type,
          order_index,
          is_required,
          points,
          task_completions!inner(
            completed_at,
            notes,
            submission_id
          )
        `)
        .eq('lesson_id', lessonId)
        .order('order_index', { ascending: true })

      if (tasksError) throw tasksError

      // 轉換資料結構
      const formattedTasks = tasksData?.map(task => ({
        ...task,
        completion: task.task_completions?.[0] || null
      })) || []

      setTasks(formattedTasks)
    } catch (error) {
      console.error('Failed to load tasks:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const loadUserSubmissions = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data, error } = await supabase
        .from('submissions')
        .select('id, title, youtube_url, thumbnail_url, status, created_at')
        .eq('author_id', user.id)
        .eq('course_id', courseId)
        .eq('status', 'approved')
        .order('created_at', { ascending: false })

      if (error) throw error
      setSubmissions(data || [])
    } catch (error) {
      console.error('Failed to load submissions:', error)
    }
  }

  const completeTask = async (taskId: number) => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const notes = taskNotes[taskId] || ''
      const submissionId = selectedSubmission[taskId] || null

      const { error } = await supabase
        .from('task_completions')
        .upsert({
          user_id: user.id,
          task_id: taskId,
          lesson_id: lessonId,
          submission_id: submissionId,
          notes: notes.trim() || null
        })

      if (error) throw error

      // 更新本地狀態
      setTasks(prev => prev.map(task => 
        task.id === taskId 
          ? {
              ...task,
              completion: {
                completed_at: new Date().toISOString(),
                notes: notes.trim() || null,
                submission_id: submissionId
              }
            }
          : task
      ))

      // 清除輸入
      setTaskNotes(prev => ({ ...prev, [taskId]: '' }))
      setSelectedSubmission(prev => ({ ...prev, [taskId]: '' }))
      setCompletingTask(null)

    } catch (error) {
      console.error('Failed to complete task:', error)
    }
  }

  const uncompleteTask = async (taskId: number) => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { error } = await supabase
        .from('task_completions')
        .delete()
        .eq('user_id', user.id)
        .eq('task_id', taskId)

      if (error) throw error

      // 更新本地狀態
      setTasks(prev => prev.map(task => 
        task.id === taskId 
          ? { ...task, completion: null }
          : task
      ))

    } catch (error) {
      console.error('Failed to uncomplete task:', error)
    }
  }

  const getTaskTypeIcon = (type: string) => {
    switch (type) {
      case 'practice':
        return <Target className="h-4 w-4" />
      case 'submission':
        return <Upload className="h-4 w-4" />
      case 'quiz':
        return <CheckCircle className="h-4 w-4" />
      case 'reading':
        return <ExternalLink className="h-4 w-4" />
      default:
        return <Circle className="h-4 w-4" />
    }
  }

  const getTaskTypeName = (type: string) => {
    switch (type) {
      case 'practice':
        return '練習'
      case 'submission':
        return '作品提交'
      case 'quiz':
        return '測驗'
      case 'reading':
        return '閱讀'
      default:
        return '任務'
    }
  }

  const completedTasks = tasks.filter(task => task.completion).length
  const totalPoints = tasks.reduce((sum, task) => sum + (task.completion ? task.points : 0), 0)

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-500"></div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Progress Summary */}
      <Card className="bg-gradient-to-r from-green-500/10 to-blue-500/10 border-green-500/20">
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-lg font-semibold text-white mb-1">學習進度</h3>
              <p className="text-gray-400 text-sm">
                已完成 {completedTasks} / {tasks.length} 個任務
              </p>
            </div>
            <div className="text-right">
              <div className="flex items-center text-yellow-400 mb-1">
                <Trophy className="h-4 w-4 mr-1" />
                <span className="font-semibold">{totalPoints}</span>
                <span className="text-sm ml-1">分</span>
              </div>
              <div className="text-xs text-gray-500">
                {Math.round((completedTasks / tasks.length) * 100)}% 完成
              </div>
            </div>
          </div>
          
          {/* Progress Bar */}
          <div className="mt-3 bg-gray-700 rounded-full h-2">
            <div 
              className="bg-gradient-to-r from-green-500 to-blue-500 h-2 rounded-full transition-all duration-300"
              style={{ width: `${(completedTasks / tasks.length) * 100}%` }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Tasks List */}
      <div className="space-y-4">
        {tasks.map((task) => (
          <Card key={task.id} className={`bg-gray-900 border-gray-700 ${
            task.completion ? 'border-green-500/30' : ''
          }`}>
            <CardContent className="p-4">
              <div className="flex items-start space-x-3">
                {/* Completion Checkbox */}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => task.completion ? uncompleteTask(task.id) : setCompletingTask(task.id)}
                  className={`mt-1 p-1 ${
                    task.completion 
                      ? 'text-green-400 hover:text-green-300' 
                      : 'text-gray-400 hover:text-white'
                  }`}
                >
                  {task.completion ? (
                    <CheckCircle className="h-5 w-5 fill-current" />
                  ) : (
                    <Circle className="h-5 w-5" />
                  )}
                </Button>

                <div className="flex-1">
                  {/* Task Header */}
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center space-x-2">
                      <h4 className={`font-medium ${
                        task.completion ? 'text-green-400 line-through' : 'text-white'
                      }`}>
                        {task.title}
                      </h4>
                      <Badge variant="secondary" className="text-xs">
                        {getTaskTypeIcon(task.task_type)}
                        <span className="ml-1">{getTaskTypeName(task.task_type)}</span>
                      </Badge>
                      {task.is_required && (
                        <Badge className="bg-red-500/20 text-red-400 border-0 text-xs">
                          必修
                        </Badge>
                      )}
                    </div>
                    <div className="flex items-center text-yellow-400 text-sm">
                      <Trophy className="h-3 w-3 mr-1" />
                      {task.points}
                    </div>
                  </div>

                  {/* Task Description */}
                  {task.description && (
                    <p className="text-gray-400 text-sm mb-3">
                      {task.description}
                    </p>
                  )}

                  {/* Completion Details */}
                  {task.completion && (
                    <div className="bg-green-500/10 border border-green-500/20 rounded p-3 mb-3">
                      <div className="flex items-center text-green-400 text-sm mb-1">
                        <CheckCircle className="h-4 w-4 mr-1" />
                        已完成於 {new Date(task.completion.completed_at).toLocaleString('zh-TW')}
                      </div>
                      {task.completion.notes && (
                        <p className="text-gray-300 text-sm">
                          備註: {task.completion.notes}
                        </p>
                      )}
                      {task.completion.submission_id && (
                        <div className="mt-2">
                          <Badge className="bg-blue-500/20 text-blue-400 border-0">
                            已連結作品
                          </Badge>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Completion Form */}
                  {completingTask === task.id && !task.completion && (
                    <div className="bg-gray-800 border border-gray-600 rounded p-3 space-y-3">
                      {/* Notes Input */}
                      <div>
                        <label className="block text-sm font-medium text-gray-300 mb-1">
                          完成備註（可選）
                        </label>
                        <Textarea
                          value={taskNotes[task.id] || ''}
                          onChange={(e) => setTaskNotes(prev => ({
                            ...prev,
                            [task.id]: e.target.value
                          }))}
                          placeholder="記錄你的學習心得或遇到的問題..."
                          className="bg-gray-700 border-gray-600 text-white text-sm"
                          rows={2}
                        />
                      </div>

                      {/* Submission Selection */}
                      {task.task_type === 'submission' && submissions.length > 0 && (
                        <div>
                          <label className="block text-sm font-medium text-gray-300 mb-1">
                            連結作品（可選）
                          </label>
                          <select
                            value={selectedSubmission[task.id] || ''}
                            onChange={(e) => setSelectedSubmission(prev => ({
                              ...prev,
                              [task.id]: e.target.value
                            }))}
                            className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded text-white text-sm"
                          >
                            <option value="">選擇要連結的作品</option>
                            {submissions.map((submission) => (
                              <option key={submission.id} value={submission.id}>
                                {submission.title}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {/* Action Buttons */}
                      <div className="flex space-x-2">
                        <Button
                          size="sm"
                          onClick={() => completeTask(task.id)}
                          className="bg-green-500 hover:bg-green-600 text-white"
                        >
                          <CheckCircle className="h-4 w-4 mr-1" />
                          標記完成
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setCompletingTask(null)}
                          className="border-gray-600 text-gray-300 hover:bg-gray-700"
                        >
                          取消
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        ))}

        {tasks.length === 0 && (
          <Card className="bg-gray-900 border-gray-700">
            <CardContent className="p-8 text-center">
              <Target className="h-12 w-12 text-gray-500 mx-auto mb-3" />
              <h3 className="text-lg font-semibold text-white mb-2">暫無任務</h3>
              <p className="text-gray-400">
                這個章節還沒有設置學習任務
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
