'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Settings,
  Maximize,
  RotateCcw,
  Repeat,
  Bookmark,
  BookmarkPlus,
  Trash2,
  Edit3,
  ChevronLeft,
  ChevronRight
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

interface VideoPlayerProps {
  videoUrl: string
  title: string
  courseId: string
  chapterId: string
  onNext?: () => void
  onPrevious?: () => void
  hasNext?: boolean
  hasPrevious?: boolean
}

export function VideoPlayer({
  videoUrl,
  title,
  courseId,
  chapterId,
  onNext,
  onPrevious,
  hasNext = false,
  hasPrevious = false
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(80)
  const [isMuted, setIsMuted] = useState(false)
  const [playbackRate, setPlaybackRate] = useState(1)
  const [showControls, setShowControls] = useState(true)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [signedUrl, setSignedUrl] = useState<string | null>(null)
  const [isLoadingUrl, setIsLoadingUrl] = useState(false)
  const [urlError, setUrlError] = useState<string | null>(null)

  // A-B 書籤相關狀態
  const [bookmarks, setBookmarks] = useState<any[]>([])
  const [isCreatingBookmark, setIsCreatingBookmark] = useState(false)
  const [bookmarkStart, setBookmarkStart] = useState<number | null>(null)
  const [activeBookmark, setActiveBookmark] = useState<any | null>(null)
  const [isLoopMode, setIsLoopMode] = useState(false)
  const [showBookmarkPanel, setShowBookmarkPanel] = useState(false)
  
  // A-B Loop functionality
  const [loopA, setLoopA] = useState<number | null>(null)
  const [loopB, setLoopB] = useState<number | null>(null)
  const [isLooping, setIsLooping] = useState(false)

  const controlsTimeoutRef = useRef<NodeJS.Timeout>()

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = Math.floor(seconds % 60)
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  // 載入書籤
  const loadBookmarks = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('lesson_bookmarks')
        .select('*')
        .eq('lesson_id', chapterId)
        .order('t_start_sec', { ascending: true })

      if (error) throw error
      setBookmarks(data || [])
    } catch (error) {
      console.error('Failed to load bookmarks:', error)
    }
  }, [chapterId])

  // 獲取簽名 URL
  const getSignedUrl = async () => {
    if (isLoadingUrl) return

    setIsLoadingUrl(true)
    setUrlError(null)

    try {
      const { data, error } = await supabase.functions.invoke('sign-bunny-url', {
        body: {
          courseId,
          lessonId: chapterId,
          videoPath: videoUrl
        }
      })

      if (error) {
        throw error
      }

      if (data?.url) {
        setSignedUrl(data.url)
      } else {
        throw new Error('No signed URL returned')
      }
    } catch (error) {
      console.error('Failed to get signed URL:', error)
      setUrlError('無法載入影片，請檢查您的訂閱狀態')
    } finally {
      setIsLoadingUrl(false)
    }
  }

  // 書籤相關函數
  const handleBookmarkToggle = async () => {
    if (!videoRef.current) return

    const currentTime = Math.floor(videoRef.current.currentTime)

    if (!isCreatingBookmark) {
      // 開始建立書籤
      setBookmarkStart(currentTime)
      setIsCreatingBookmark(true)
    } else {
      // 完成書籤建立
      if (bookmarkStart !== null) {
        const startTime = Math.min(bookmarkStart, currentTime)
        const endTime = Math.max(bookmarkStart, currentTime)

        if (endTime - startTime < 1) {
          // 如果時間差太小，設為 5 秒片段
          await createBookmark(startTime, startTime + 5, `書籤 ${formatTime(startTime)}`)
        } else {
          await createBookmark(startTime, endTime, `書籤 ${formatTime(startTime)}-${formatTime(endTime)}`)
        }
      }
      setIsCreatingBookmark(false)
      setBookmarkStart(null)
    }
  }

  const createBookmark = async (startSec: number, endSec: number, label: string) => {
    try {
      const { data, error } = await supabase
        .from('lesson_bookmarks')
        .insert({
          lesson_id: chapterId,
          t_start_sec: startSec,
          t_end_sec: endSec,
          label
        })
        .select()
        .single()

      if (error) throw error

      setBookmarks(prev => [...prev, data].sort((a, b) => a.t_start_sec - b.t_start_sec))
    } catch (error) {
      console.error('Failed to create bookmark:', error)
    }
  }

  const deleteBookmark = async (bookmarkId: number) => {
    try {
      const { error } = await supabase
        .from('lesson_bookmarks')
        .delete()
        .eq('id', bookmarkId)

      if (error) throw error

      setBookmarks(prev => prev.filter(b => b.id !== bookmarkId))
      if (activeBookmark?.id === bookmarkId) {
        setActiveBookmark(null)
        setIsLoopMode(false)
      }
    } catch (error) {
      console.error('Failed to delete bookmark:', error)
    }
  }

  const jumpToBookmark = (bookmark: any) => {
    if (!videoRef.current) return

    videoRef.current.currentTime = bookmark.t_start_sec
    setActiveBookmark(bookmark)

    if (!isPlaying) {
      handlePlayPause()
    }
  }

  const toggleLoopMode = () => {
    setIsLoopMode(!isLoopMode)
  }

  const handlePlayPause = async () => {
    if (!signedUrl && !isLoadingUrl) {
      await getSignedUrl()
      return
    }

    if (videoRef.current && signedUrl) {
      if (isPlaying) {
        videoRef.current.pause()
      } else {
        videoRef.current.play()
      }
      setIsPlaying(!isPlaying)
    }
  }

  const handleTimeChange = (value: number[]) => {
    const newTime = value[0]
    setCurrentTime(newTime)
    if (videoRef.current) {
      videoRef.current.currentTime = newTime
    }
  }

  const handleVolumeChange = (value: number[]) => {
    const newVolume = value[0]
    setVolume(newVolume)
    if (videoRef.current) {
      videoRef.current.volume = newVolume / 100
    }
    setIsMuted(newVolume === 0)
  }

  const toggleMute = () => {
    if (videoRef.current) {
      if (isMuted) {
        videoRef.current.volume = volume / 100
        setIsMuted(false)
      } else {
        videoRef.current.volume = 0
        setIsMuted(true)
      }
    }
  }

  const changePlaybackRate = (rate: number) => {
    setPlaybackRate(rate)
    if (videoRef.current) {
      videoRef.current.playbackRate = rate
    }
  }

  const setLoopPoint = (point: 'A' | 'B') => {
    if (point === 'A') {
      setLoopA(currentTime)
      if (loopB !== null && currentTime >= loopB) {
        setLoopB(null)
      }
    } else {
      if (loopA !== null && currentTime > loopA) {
        setLoopB(currentTime)
        setIsLooping(true)
      }
    }
  }

  const clearLoop = () => {
    setLoopA(null)
    setLoopB(null)
    setIsLooping(false)
  }

  const skipTime = (seconds: number) => {
    if (videoRef.current) {
      const newTime = Math.max(0, Math.min(duration, currentTime + seconds))
      videoRef.current.currentTime = newTime
      setCurrentTime(newTime)
    }
  }

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      videoRef.current?.requestFullscreen()
      setIsFullscreen(true)
    } else {
      document.exitFullscreen()
      setIsFullscreen(false)
    }
  }

  const showControlsTemporarily = () => {
    setShowControls(true)
    if (controlsTimeoutRef.current) {
      clearTimeout(controlsTimeoutRef.current)
    }
    controlsTimeoutRef.current = setTimeout(() => {
      setShowControls(false)
    }, 3000)
  }

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    const updateTime = () => {
      const currentTime = video.currentTime
      setCurrentTime(currentTime)

      // A-B 書籤循環邏輯
      if (isLoopMode && activeBookmark) {
        if (currentTime >= activeBookmark.t_end_sec) {
          video.currentTime = activeBookmark.t_start_sec
        }
      }
    }
    
    const updateDuration = () => setDuration(video.duration)
    const handleEnded = () => setIsPlaying(false)
    const handlePlay = () => setIsPlaying(true)
    const handlePause = () => setIsPlaying(false)

    video.addEventListener('timeupdate', updateTime)
    video.addEventListener('loadedmetadata', updateDuration)
    video.addEventListener('ended', handleEnded)
    video.addEventListener('play', handlePlay)
    video.addEventListener('pause', handlePause)

    return () => {
      video.removeEventListener('timeupdate', updateTime)
      video.removeEventListener('loadedmetadata', updateDuration)
      video.removeEventListener('ended', handleEnded)
      video.removeEventListener('play', handlePlay)
      video.removeEventListener('pause', handlePause)
    }
  }, [isLoopMode, activeBookmark])

  // 載入書籤
  useEffect(() => {
    loadBookmarks()
  }, [loadBookmarks])

  // 鍵盤快捷鍵
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // 避免在輸入框中觸發
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return
      }

      switch (e.key.toLowerCase()) {
        case ' ':
          e.preventDefault()
          handlePlayPause()
          break
        case 'b':
          e.preventDefault()
          handleBookmarkToggle()
          break
        case '[':
          e.preventDefault()
          if (isCreatingBookmark && bookmarkStart !== null && videoRef.current) {
            const newStart = Math.max(0, bookmarkStart - 1)
            setBookmarkStart(newStart)
            videoRef.current.currentTime = newStart
          }
          break
        case ']':
          e.preventDefault()
          if (isCreatingBookmark && bookmarkStart !== null && videoRef.current) {
            const newStart = Math.min(duration - 1, bookmarkStart + 1)
            setBookmarkStart(newStart)
            videoRef.current.currentTime = newStart
          }
          break
        case 'enter':
          if (isCreatingBookmark) {
            e.preventDefault()
            handleBookmarkToggle()
          }
          break
        case 'l':
          e.preventDefault()
          if (activeBookmark) {
            toggleLoopMode()
          }
          break
        case 'arrowleft':
          e.preventDefault()
          if (videoRef.current) {
            videoRef.current.currentTime = Math.max(0, videoRef.current.currentTime - 10)
          }
          break
        case 'arrowright':
          e.preventDefault()
          if (videoRef.current) {
            videoRef.current.currentTime = Math.min(duration, videoRef.current.currentTime + 10)
          }
          break
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isCreatingBookmark, bookmarkStart, activeBookmark, isLoopMode, duration, handlePlayPause])

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement)
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange)
  }, [])

  return (
    <div 
      className="relative w-full h-full bg-black group"
      onMouseMove={showControlsTemporarily}
      onMouseLeave={() => setShowControls(false)}
    >
      <video
        ref={videoRef}
        src={signedUrl || undefined}
        className="w-full h-full object-contain"
        onClick={handlePlayPause}
      />

      {/* Loading or Error Overlay */}
      {(isLoadingUrl || urlError) && (
        <div className="absolute inset-0 bg-black/80 flex items-center justify-center">
          <div className="text-center text-white">
            {isLoadingUrl && (
              <>
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white mx-auto mb-4"></div>
                <p>載入影片中...</p>
              </>
            )}
            {urlError && (
              <>
                <p className="text-red-400 mb-4">{urlError}</p>
                <Button
                  onClick={getSignedUrl}
                  className="bg-green-500 hover:bg-green-600 text-white"
                >
                  重試
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Controls Overlay */}
      <div 
        className={`absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/30 transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {/* Top Controls */}
        <div className="absolute top-4 left-4 right-4 flex justify-between items-center">
          <h2 className="text-white text-lg font-medium">{title}</h2>
          <div className="flex items-center space-x-2">
            {/* A-B Loop Controls */}
            <Button
              size="sm"
              variant={loopA !== null ? "default" : "ghost"}
              onClick={() => setLoopPoint('A')}
              className="text-white bg-white/20 hover:bg-white/30"
            >
              A
            </Button>
            <Button
              size="sm"
              variant={loopB !== null ? "default" : "ghost"}
              onClick={() => setLoopPoint('B')}
              className="text-white bg-white/20 hover:bg-white/30"
            >
              B
            </Button>
            {(loopA !== null || loopB !== null) && (
              <Button
                size="sm"
                variant="ghost"
                onClick={clearLoop}
                className="text-white bg-white/20 hover:bg-white/30"
              >
                <RotateCcw className="h-4 w-4" />
              </Button>
            )}
            {isLooping && (
              <div className="text-green-400 text-sm flex items-center">
                <Repeat className="h-4 w-4 mr-1" />
                循環中
              </div>
            )}
          </div>
        </div>

        {/* Center Play Button */}
        {!isPlaying && (
          <div className="absolute inset-0 flex items-center justify-center">
            <Button
              size="lg"
              onClick={handlePlayPause}
              className="bg-white/20 hover:bg-white/30 text-white backdrop-blur-sm rounded-full h-16 w-16"
            >
              <Play className="h-8 w-8 ml-1" />
            </Button>
          </div>
        )}

        {/* Bottom Controls */}
        <div className="absolute bottom-0 left-0 right-0 p-4 space-y-3">
          {/* Progress Bar */}
          <div className="flex items-center space-x-3">
            <span className="text-white text-sm min-w-[40px]">
              {formatTime(currentTime)}
            </span>
            <div className="flex-1 relative">
              <Slider
                value={[currentTime]}
                max={duration}
                step={0.1}
                onValueChange={handleTimeChange}
                className="w-full"
              />
              {/* A-B Loop Markers */}
              {loopA !== null && (
                <div 
                  className="absolute top-0 w-1 h-full bg-green-400 rounded"
                  style={{ left: `${(loopA / duration) * 100}%` }}
                />
              )}
              {loopB !== null && (
                <div 
                  className="absolute top-0 w-1 h-full bg-red-400 rounded"
                  style={{ left: `${(loopB / duration) * 100}%` }}
                />
              )}
            </div>
            <span className="text-white text-sm min-w-[40px]">
              {formatTime(duration)}
            </span>
          </div>

          {/* Control Buttons */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              {/* Previous Chapter */}
              <Button
                size="sm"
                variant="ghost"
                onClick={onPrevious}
                disabled={!hasPrevious}
                className="text-white hover:bg-white/20"
              >
                <SkipBack className="h-5 w-5" />
              </Button>

              {/* Skip Backward */}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => skipTime(-10)}
                className="text-white hover:bg-white/20"
              >
                -10s
              </Button>

              {/* Play/Pause */}
              <Button
                size="sm"
                onClick={handlePlayPause}
                className="bg-white text-black hover:bg-gray-200"
              >
                {isPlaying ? (
                  <Pause className="h-5 w-5" />
                ) : (
                  <Play className="h-5 w-5 ml-0.5" />
                )}
              </Button>

              {/* Skip Forward */}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => skipTime(10)}
                className="text-white hover:bg-white/20"
              >
                +10s
              </Button>

              {/* Next Chapter */}
              <Button
                size="sm"
                variant="ghost"
                onClick={onNext}
                disabled={!hasNext}
                className="text-white hover:bg-white/20"
              >
                <SkipForward className="h-5 w-5" />
              </Button>

              {/* Bookmark Controls */}
              <div className="flex items-center space-x-1 ml-4 border-l border-white/20 pl-4">
                {/* Add Bookmark */}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={handleBookmarkToggle}
                  className={`text-white hover:bg-white/20 ${
                    isCreatingBookmark ? 'bg-yellow-500/30 text-yellow-300' : ''
                  }`}
                  title={isCreatingBookmark ? '按 B 或 Enter 完成書籤' : '按 B 新增書籤'}
                >
                  {isCreatingBookmark ? (
                    <BookmarkPlus className="h-4 w-4" />
                  ) : (
                    <Bookmark className="h-4 w-4" />
                  )}
                </Button>

                {/* Loop Mode */}
                {activeBookmark && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={toggleLoopMode}
                    className={`text-white hover:bg-white/20 ${
                      isLoopMode ? 'bg-green-500/30 text-green-300' : ''
                    }`}
                    title="按 L 切換循環模式"
                  >
                    <Repeat className="h-4 w-4" />
                  </Button>
                )}

                {/* Bookmark Panel Toggle */}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowBookmarkPanel(!showBookmarkPanel)}
                  className="text-white hover:bg-white/20"
                  title="顯示/隱藏書籤面板"
                >
                  <ChevronRight className={`h-4 w-4 transition-transform ${
                    showBookmarkPanel ? 'rotate-90' : ''
                  }`} />
                </Button>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              {/* Volume */}
              <div className="flex items-center space-x-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={toggleMute}
                  className="text-white hover:bg-white/20"
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="h-4 w-4" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </Button>
                <Slider
                  value={[isMuted ? 0 : volume]}
                  max={100}
                  step={1}
                  onValueChange={handleVolumeChange}
                  className="w-20"
                />
              </div>

              {/* Playback Speed */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-white hover:bg-white/20"
                  >
                    {playbackRate}x
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent className="bg-gray-800 border-gray-700">
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => (
                    <DropdownMenuItem
                      key={rate}
                      onClick={() => changePlaybackRate(rate)}
                      className="text-gray-300 hover:bg-gray-700 hover:text-white"
                    >
                      {rate}x
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>

              {/* Settings */}
              <Button
                size="sm"
                variant="ghost"
                className="text-white hover:bg-white/20"
              >
                <Settings className="h-4 w-4" />
              </Button>

              {/* Fullscreen */}
              <Button
                size="sm"
                variant="ghost"
                onClick={toggleFullscreen}
                className="text-white hover:bg-white/20"
              >
                <Maximize className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Bookmark Panel */}
      {showBookmarkPanel && (
        <div className="bg-gray-900 border-t border-gray-700 p-4">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-white font-medium">學習書籤</h4>
            <div className="text-xs text-gray-400">
              快捷鍵: B-新增 | L-循環 | [/]-調整 | Enter-確認
            </div>
          </div>

          {isCreatingBookmark && bookmarkStart !== null && (
            <div className="mb-3 p-2 bg-yellow-500/10 border border-yellow-500/20 rounded">
              <div className="text-yellow-300 text-sm">
                正在建立書籤... 起始時間: {formatTime(bookmarkStart)}
                <br />
                <span className="text-xs">再次按 B 或 Enter 設定結束時間</span>
              </div>
            </div>
          )}

          <div className="space-y-2 max-h-32 overflow-y-auto">
            {bookmarks.length > 0 ? (
              bookmarks.map((bookmark) => (
                <div
                  key={bookmark.id}
                  className={`flex items-center justify-between p-2 rounded cursor-pointer transition-colors ${
                    activeBookmark?.id === bookmark.id
                      ? 'bg-green-500/20 border border-green-500/30'
                      : 'bg-gray-800 hover:bg-gray-700'
                  }`}
                  onClick={() => jumpToBookmark(bookmark)}
                >
                  <div className="flex-1">
                    <div className="text-white text-sm font-medium">
                      {bookmark.label}
                    </div>
                    <div className="text-gray-400 text-xs">
                      {formatTime(bookmark.t_start_sec)} - {formatTime(bookmark.t_end_sec)}
                      {activeBookmark?.id === bookmark.id && isLoopMode && (
                        <span className="ml-2 text-green-400">循環中</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center space-x-1">
                    {activeBookmark?.id === bookmark.id && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={(e) => {
                          e.stopPropagation()
                          toggleLoopMode()
                        }}
                        className={`text-white hover:bg-white/20 ${
                          isLoopMode ? 'text-green-400' : ''
                        }`}
                      >
                        <Repeat className="h-3 w-3" />
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={(e) => {
                        e.stopPropagation()
                        deleteBookmark(bookmark.id)
                      }}
                      className="text-red-400 hover:bg-red-500/20"
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-4 text-gray-500">
                <Bookmark className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">還沒有書籤</p>
                <p className="text-xs">按 B 鍵新增第一個書籤</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
