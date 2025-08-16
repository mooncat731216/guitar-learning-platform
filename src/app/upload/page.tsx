'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Upload, Youtube, CheckCircle, AlertCircle, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { supabase } from '@/lib/supabase'
import { parseYouTubeId, fetchYouTubeInfo, isValidYouTubeUrl } from '@/lib/youtube'

interface Course {
  id: string
  title: string
  chapters: Chapter[]
}

interface Chapter {
  id: string
  title: string
  order_index: number
}

export default function UploadPage() {
  const router = useRouter()
  const [courses, setCourses] = useState<Course[]>([])
  const [selectedCourse, setSelectedCourse] = useState<string>('')
  const [selectedChapter, setSelectedChapter] = useState<string>('')
  const [youtubeUrl, setYoutubeUrl] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingInfo, setIsLoadingInfo] = useState(false)
  const [videoInfo, setVideoInfo] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  // 載入課程列表
  useEffect(() => {
    loadCourses()
  }, [])

  const loadCourses = async () => {
    try {
      const { data: coursesData, error } = await supabase
        .from('courses')
        .select(`
          id,
          title,
          chapters:chapters(
            id,
            title,
            order_index
          )
        `)
        .eq('is_published', true)
        .order('created_at', { ascending: false })

      if (error) throw error

      setCourses(coursesData || [])
    } catch (error) {
      console.error('Failed to load courses:', error)
      setError('無法載入課程列表')
    }
  }

  // 當 YouTube URL 改變時自動獲取影片資訊
  useEffect(() => {
    const timeoutId = setTimeout(() => {
      if (youtubeUrl && isValidYouTubeUrl(youtubeUrl)) {
        fetchVideoInfo()
      } else {
        setVideoInfo(null)
        setTitle('')
      }
    }, 500)

    return () => clearTimeout(timeoutId)
  }, [youtubeUrl])

  const fetchVideoInfo = async () => {
    setIsLoadingInfo(true)
    setError(null)

    try {
      const info = await fetchYouTubeInfo(youtubeUrl)
      if (info) {
        setVideoInfo(info)
        setTitle(info.title || '')
      } else {
        setError('無法獲取 YouTube 影片資訊')
      }
    } catch (error) {
      console.error('Failed to fetch video info:', error)
      setError('獲取影片資訊時發生錯誤')
    } finally {
      setIsLoadingInfo(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError(null)
    setSuccess(null)

    try {
      // 驗證必填欄位
      if (!selectedCourse || !youtubeUrl || !title.trim()) {
        throw new Error('請填寫所有必填欄位')
      }

      if (!isValidYouTubeUrl(youtubeUrl)) {
        throw new Error('請輸入有效的 YouTube 連結')
      }

      // 呼叫 Edge Function 提交作品
      const { data, error } = await supabase.functions.invoke('submit-youtube', {
        body: {
          courseId: selectedCourse,
          lessonId: selectedChapter || null,
          youtubeUrl,
          title: title.trim(),
          note: description.trim() || null
        }
      })

      if (error) {
        throw error
      }

      setSuccess('作品提交成功！正在等待審核...')
      
      // 清空表單
      setSelectedCourse('')
      setSelectedChapter('')
      setYoutubeUrl('')
      setTitle('')
      setDescription('')
      setVideoInfo(null)

      // 3秒後跳轉到課程頁面
      setTimeout(() => {
        router.push(`/courses/${selectedCourse}`)
      }, 3000)

    } catch (error: any) {
      console.error('Submission error:', error)
      setError(error.message || '提交失敗，請稍後再試')
    } finally {
      setIsLoading(false)
    }
  }

  const selectedCourseData = courses.find(c => c.id === selectedCourse)

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      {/* Header */}
      <div className="text-center mb-8">
        <div className="flex items-center justify-center mb-4">
          <Upload className="h-12 w-12 text-green-500 mr-3" />
          <h1 className="text-3xl font-bold text-white">上傳練習作品</h1>
        </div>
        <p className="text-gray-400">
          分享你的練習成果，與其他學員交流學習心得
        </p>
      </div>

      {/* Success Message */}
      {success && (
        <Card className="bg-green-500/10 border-green-500 mb-6">
          <CardContent className="p-4">
            <div className="flex items-center space-x-2 text-green-400">
              <CheckCircle className="h-5 w-5" />
              <span>{success}</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Error Message */}
      {error && (
        <Card className="bg-red-500/10 border-red-500 mb-6">
          <CardContent className="p-4">
            <div className="flex items-center space-x-2 text-red-400">
              <AlertCircle className="h-5 w-5" />
              <span>{error}</span>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid lg:grid-cols-2 gap-8">
        {/* Upload Form */}
        <Card className="bg-gray-900 border-gray-700">
          <CardHeader>
            <CardTitle className="text-white">作品資訊</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Course Selection */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  選擇課程 *
                </label>
                <select
                  value={selectedCourse}
                  onChange={(e) => {
                    setSelectedCourse(e.target.value)
                    setSelectedChapter('') // 重置章節選擇
                  }}
                  className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-green-500"
                  required
                >
                  <option value="">請選擇課程</option>
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* Chapter Selection */}
              {selectedCourseData && selectedCourseData.chapters.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    選擇章節（可選）
                  </label>
                  <select
                    value={selectedChapter}
                    onChange={(e) => setSelectedChapter(e.target.value)}
                    className="w-full px-3 py-2 bg-gray-800 border border-gray-600 rounded-md text-white focus:outline-none focus:ring-2 focus:ring-green-500"
                  >
                    <option value="">不指定章節</option>
                    {selectedCourseData.chapters
                      .sort((a, b) => a.order_index - b.order_index)
                      .map((chapter) => (
                        <option key={chapter.id} value={chapter.id}>
                          {chapter.title}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              {/* YouTube URL */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  YouTube 連結 *
                </label>
                <div className="relative">
                  <Youtube className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
                  <Input
                    type="url"
                    value={youtubeUrl}
                    onChange={(e) => setYoutubeUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="pl-10 bg-gray-800 border-gray-600 text-white"
                    required
                  />
                  {isLoadingInfo && (
                    <Loader2 className="absolute right-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400 animate-spin" />
                  )}
                </div>
              </div>

              {/* Title */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  作品標題 *
                </label>
                <Input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="為你的作品取個好名字..."
                  className="bg-gray-800 border-gray-600 text-white"
                  maxLength={200}
                  required
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  作品描述（可選）
                </label>
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="分享你的練習心得或想說的話..."
                  className="bg-gray-800 border-gray-600 text-white resize-none"
                  rows={4}
                  maxLength={1000}
                />
                <div className="text-right text-xs text-gray-500 mt-1">
                  {description.length}/1000
                </div>
              </div>

              {/* Submit Button */}
              <Button
                type="submit"
                disabled={isLoading || !selectedCourse || !youtubeUrl || !title.trim()}
                className="w-full bg-green-500 hover:bg-green-600 text-white"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    提交中...
                  </>
                ) : (
                  <>
                    <Upload className="mr-2 h-4 w-4" />
                    提交作品
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Video Preview */}
        <Card className="bg-gray-900 border-gray-700">
          <CardHeader>
            <CardTitle className="text-white">預覽</CardTitle>
          </CardHeader>
          <CardContent>
            {videoInfo ? (
              <div className="space-y-4">
                {/* Thumbnail */}
                <div className="relative aspect-video bg-gray-800 rounded-lg overflow-hidden">
                  <img
                    src={videoInfo.thumbnail}
                    alt={videoInfo.title}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                    <Youtube className="h-12 w-12 text-white" />
                  </div>
                </div>

                {/* Video Info */}
                <div>
                  <h3 className="font-semibold text-white mb-2">
                    {title || videoInfo.title}
                  </h3>
                  {description && (
                    <p className="text-gray-400 text-sm mb-3">
                      {description}
                    </p>
                  )}
                  <div className="flex items-center space-x-2">
                    <Badge variant="secondary" className="bg-red-500/20 text-red-400">
                      YouTube
                    </Badge>
                    <Badge variant="secondary" className="bg-yellow-500/20 text-yellow-400">
                      待審核
                    </Badge>
                  </div>
                </div>
              </div>
            ) : (
              <div className="aspect-video bg-gray-800 rounded-lg flex items-center justify-center">
                <div className="text-center text-gray-500">
                  <Youtube className="h-12 w-12 mx-auto mb-2" />
                  <p>輸入 YouTube 連結以預覽影片</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Guidelines */}
      <Card className="bg-gray-900 border-gray-700 mt-8">
        <CardHeader>
          <CardTitle className="text-white">投稿須知</CardTitle>
        </CardHeader>
        <CardContent className="text-gray-300 space-y-2">
          <p>• 請確保影片內容與所選課程相關</p>
          <p>• 影片必須是你本人的練習作品</p>
          <p>• 請使用適當的標題和描述</p>
          <p>• 所有作品都需要經過審核才會公開顯示</p>
          <p>• 不當內容將被拒絕並可能導致帳號限制</p>
        </CardContent>
      </Card>
    </div>
  )
}
