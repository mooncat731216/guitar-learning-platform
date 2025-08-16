'use client'

import { useState, useEffect } from 'react'
import { Check, X, Eye, ExternalLink, Filter, Search, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { supabase } from '@/lib/supabase'

interface Submission {
  id: string
  title: string
  description: string | null
  youtube_url: string
  youtube_video_id: string
  thumbnail_url: string | null
  status: 'pending' | 'approved' | 'rejected'
  moderation_notes: string | null
  created_at: string
  author: {
    id: string
    username: string | null
    full_name: string | null
    avatar_url: string | null
  }
  course: {
    id: string
    title: string
  }
  lesson?: {
    id: string
    title: string
  }
}

type StatusFilter = 'all' | 'pending' | 'approved' | 'rejected'

export default function AdminSubmissionsPage() {
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('pending')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedSubmissions, setSelectedSubmissions] = useState<Set<string>>(new Set())
  const [moderationNotes, setModerationNotes] = useState<Record<string, string>>({})
  const [isProcessing, setIsProcessing] = useState<Set<string>>(new Set())

  useEffect(() => {
    loadSubmissions()
  }, [statusFilter, searchQuery])

  const loadSubmissions = async () => {
    setIsLoading(true)
    try {
      let query = supabase
        .from('submissions')
        .select(`
          id,
          title,
          description,
          youtube_url,
          youtube_video_id,
          thumbnail_url,
          status,
          moderation_notes,
          created_at,
          author:profiles!submissions_author_id_fkey(
            id,
            username,
            full_name,
            avatar_url
          ),
          course:courses!submissions_course_id_fkey(
            id,
            title
          ),
          lesson:chapters!submissions_lesson_id_fkey(
            id,
            title
          )
        `)
        .order('created_at', { ascending: false })

      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter)
      }

      if (searchQuery.trim()) {
        query = query.or(`title.ilike.%${searchQuery}%,description.ilike.%${searchQuery}%`)
      }

      const { data, error } = await query.limit(50)

      if (error) throw error

      setSubmissions(data || [])
    } catch (error) {
      console.error('Failed to load submissions:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleModerate = async (submissionId: string, action: 'approve' | 'reject') => {
    setIsProcessing(prev => new Set(prev).add(submissionId))

    try {
      const notes = moderationNotes[submissionId] || ''
      
      const { data, error } = await supabase.functions.invoke('moderate-submission', {
        body: {
          id: submissionId,
          action,
          notes: notes.trim() || null
        }
      })

      if (error) throw error

      // 更新本地狀態
      setSubmissions(prev => prev.map(sub => 
        sub.id === submissionId 
          ? { 
              ...sub, 
              status: action === 'approve' ? 'approved' : 'rejected',
              moderation_notes: notes.trim() || null
            }
          : sub
      ))

      // 清除選擇和備註
      setSelectedSubmissions(prev => {
        const newSet = new Set(prev)
        newSet.delete(submissionId)
        return newSet
      })
      setModerationNotes(prev => {
        const newNotes = { ...prev }
        delete newNotes[submissionId]
        return newNotes
      })

    } catch (error: any) {
      console.error('Moderation failed:', error)
      alert(`審核失敗: ${error.message || '未知錯誤'}`)
    } finally {
      setIsProcessing(prev => {
        const newSet = new Set(prev)
        newSet.delete(submissionId)
        return newSet
      })
    }
  }

  const handleBatchModerate = async (action: 'approve' | 'reject') => {
    if (selectedSubmissions.size === 0) return

    const confirmMessage = `確定要${action === 'approve' ? '批准' : '拒絕'} ${selectedSubmissions.size} 個投稿嗎？`
    if (!confirm(confirmMessage)) return

    const promises = Array.from(selectedSubmissions).map(id => 
      handleModerate(id, action)
    )

    await Promise.all(promises)
    setSelectedSubmissions(new Set())
  }

  const toggleSelection = (submissionId: string) => {
    setSelectedSubmissions(prev => {
      const newSet = new Set(prev)
      if (newSet.has(submissionId)) {
        newSet.delete(submissionId)
      } else {
        newSet.add(submissionId)
      }
      return newSet
    })
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString('zh-TW')
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending':
        return <Badge className="bg-yellow-500/20 text-yellow-400 border-0">待審核</Badge>
      case 'approved':
        return <Badge className="bg-green-500/20 text-green-400 border-0">已通過</Badge>
      case 'rejected':
        return <Badge className="bg-red-500/20 text-red-400 border-0">已拒絕</Badge>
      default:
        return <Badge variant="secondary">{status}</Badge>
    }
  }

  return (
    <div className="container mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-2">投稿審核管理</h1>
        <p className="text-gray-400">管理學員提交的練習作品</p>
      </div>

      {/* Filters and Actions */}
      <Card className="bg-gray-900 border-gray-700 mb-6">
        <CardContent className="p-4">
          <div className="flex flex-wrap items-center gap-4">
            {/* Status Filter */}
            <div className="flex items-center space-x-2">
              <Filter className="h-4 w-4 text-gray-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                className="px-3 py-1 bg-gray-800 border border-gray-600 rounded text-white text-sm"
              >
                <option value="all">全部狀態</option>
                <option value="pending">待審核</option>
                <option value="approved">已通過</option>
                <option value="rejected">已拒絕</option>
              </select>
            </div>

            {/* Search */}
            <div className="flex-1 max-w-md">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  type="text"
                  placeholder="搜尋標題或描述..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 bg-gray-800 border-gray-600 text-white"
                />
              </div>
            </div>

            {/* Batch Actions */}
            {selectedSubmissions.size > 0 && (
              <div className="flex items-center space-x-2">
                <span className="text-sm text-gray-400">
                  已選擇 {selectedSubmissions.size} 項
                </span>
                <Button
                  size="sm"
                  onClick={() => handleBatchModerate('approve')}
                  className="bg-green-500 hover:bg-green-600 text-white"
                >
                  <Check className="h-4 w-4 mr-1" />
                  批准
                </Button>
                <Button
                  size="sm"
                  onClick={() => handleBatchModerate('reject')}
                  className="bg-red-500 hover:bg-red-600 text-white"
                >
                  <X className="h-4 w-4 mr-1" />
                  拒絕
                </Button>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Submissions List */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-green-500" />
        </div>
      ) : submissions.length > 0 ? (
        <div className="space-y-4">
          {submissions.map((submission) => (
            <Card key={submission.id} className="bg-gray-900 border-gray-700">
              <CardContent className="p-6">
                <div className="flex items-start space-x-4">
                  {/* Selection Checkbox */}
                  <input
                    type="checkbox"
                    checked={selectedSubmissions.has(submission.id)}
                    onChange={() => toggleSelection(submission.id)}
                    className="mt-1 h-4 w-4 text-green-500 bg-gray-800 border-gray-600 rounded focus:ring-green-500"
                  />

                  {/* Thumbnail */}
                  <div className="relative w-32 h-20 bg-gray-800 rounded overflow-hidden flex-shrink-0">
                    {submission.thumbnail_url ? (
                      <img
                        src={submission.thumbnail_url}
                        alt={submission.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-green-500 to-blue-600 flex items-center justify-center">
                        <Eye className="h-6 w-6 text-white" />
                      </div>
                    )}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <h3 className="font-semibold text-white line-clamp-1">
                          {submission.title}
                        </h3>
                        <p className="text-sm text-gray-400">
                          {submission.course.title}
                          {submission.lesson && ` - ${submission.lesson.title}`}
                        </p>
                      </div>
                      <div className="flex items-center space-x-2">
                        {getStatusBadge(submission.status)}
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => window.open(submission.youtube_url, '_blank')}
                          className="text-gray-400 hover:text-white"
                        >
                          <ExternalLink className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    {submission.description && (
                      <p className="text-gray-300 text-sm mb-3 line-clamp-2">
                        {submission.description}
                      </p>
                    )}

                    <div className="flex items-center space-x-4 mb-3">
                      <div className="flex items-center space-x-2">
                        <Avatar className="h-6 w-6">
                          <AvatarImage src={submission.author.avatar_url || undefined} />
                          <AvatarFallback className="bg-green-500 text-white text-xs">
                            {(submission.author.username || submission.author.full_name || 'U').charAt(0).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-sm text-gray-400">
                          {submission.author.username || submission.author.full_name || '匿名用戶'}
                        </span>
                      </div>
                      <span className="text-xs text-gray-500">
                        {formatDate(submission.created_at)}
                      </span>
                    </div>

                    {/* Moderation Section */}
                    {submission.status === 'pending' && (
                      <div className="space-y-3 pt-3 border-t border-gray-700">
                        <Textarea
                          placeholder="審核備註（可選）..."
                          value={moderationNotes[submission.id] || ''}
                          onChange={(e) => setModerationNotes(prev => ({
                            ...prev,
                            [submission.id]: e.target.value
                          }))}
                          className="bg-gray-800 border-gray-600 text-white text-sm"
                          rows={2}
                        />
                        <div className="flex items-center space-x-2">
                          <Button
                            size="sm"
                            onClick={() => handleModerate(submission.id, 'approve')}
                            disabled={isProcessing.has(submission.id)}
                            className="bg-green-500 hover:bg-green-600 text-white"
                          >
                            {isProcessing.has(submission.id) ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Check className="h-4 w-4" />
                            )}
                            批准
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => handleModerate(submission.id, 'reject')}
                            disabled={isProcessing.has(submission.id)}
                            className="bg-red-500 hover:bg-red-600 text-white"
                          >
                            {isProcessing.has(submission.id) ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <X className="h-4 w-4" />
                            )}
                            拒絕
                          </Button>
                        </div>
                      </div>
                    )}

                    {/* Show moderation notes for processed submissions */}
                    {submission.moderation_notes && submission.status !== 'pending' && (
                      <div className="pt-3 border-t border-gray-700">
                        <p className="text-sm text-gray-400">
                          <strong>審核備註：</strong> {submission.moderation_notes}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="bg-gray-900 border-gray-700">
          <CardContent className="p-12 text-center">
            <Eye className="h-16 w-16 text-gray-500 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-white mb-2">沒有找到投稿</h3>
            <p className="text-gray-400">
              {statusFilter === 'pending' ? '目前沒有待審核的投稿' : '沒有符合條件的投稿'}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
