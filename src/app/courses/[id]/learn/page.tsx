'use client'

import { useState, useRef, useEffect } from 'react'
import { 
  Play, 
  Pause, 
  SkipBack, 
  SkipForward, 
  Volume2, 
  Settings,
  FileText,
  MessageSquare,
  Trophy,
  ChevronLeft,
  ChevronRight
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { VideoPlayer } from '@/components/video/video-player'
import { ChapterSidebar } from '@/components/course/chapter-sidebar'
import { MaterialsPanel } from '@/components/course/materials-panel'
import { WorksPanel } from '@/components/course/works-panel'
import { TasksPanel } from '@/components/course/tasks-panel'
import { MaterialsViewer } from '@/components/course/materials-viewer'
import { AchievementsDisplay } from '@/components/user/achievements-display'
import { useAchievementNotification } from '@/components/ui/achievement-toast'

// 模擬課程資料
const courseData = {
  id: '1',
  title: '吉他入門完整教程',
  chapters: [
    {
      id: '1',
      title: '第一章：吉他基礎知識',
      description: '認識吉他的構造、持琴姿勢和基本調音',
      videoUrl: '/videos/chapter1.mp4',
      duration: 2700, // 45 minutes in seconds
      isCompleted: true,
      materials: [
        { id: '1', title: '吉他構造圖解', type: 'pdf', url: '/materials/guitar-parts.pdf' },
        { id: '2', title: '調音器使用指南', type: 'pdf', url: '/materials/tuning-guide.pdf' }
      ]
    },
    {
      id: '2',
      title: '第二章：基礎和弦練習',
      description: '學習 C、G、Am、F 等基礎和弦',
      videoUrl: '/videos/chapter2.mp4',
      duration: 3600, // 60 minutes
      isCompleted: false,
      materials: [
        { id: '3', title: 'C大調和弦圖', type: 'image', url: '/materials/c-chord.jpg' },
        { id: '4', title: 'G大調和弦圖', type: 'image', url: '/materials/g-chord.jpg' },
        { id: '5', title: '和弦轉換練習', type: 'pdf', url: '/materials/chord-transitions.pdf' }
      ]
    },
    {
      id: '3',
      title: '第三章：節奏練習',
      description: '掌握基本的彈奏節奏和拍子',
      videoUrl: '/videos/chapter3.mp4',
      duration: 3000, // 50 minutes
      isCompleted: false,
      materials: []
    }
  ]
}

export default function LearnPage({ params }: { params: { id: string } }) {
  const [currentChapterIndex, setCurrentChapterIndex] = useState(0)
  const [activePanel, setActivePanel] = useState<'materials' | 'works' | 'tasks' | 'achievements' | null>('materials')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)

  // 成就通知
  const { AchievementToast } = useAchievementNotification()

  const currentChapter = courseData.chapters[currentChapterIndex]

  const goToNextChapter = () => {
    if (currentChapterIndex < courseData.chapters.length - 1) {
      setCurrentChapterIndex(currentChapterIndex + 1)
    }
  }

  const goToPreviousChapter = () => {
    if (currentChapterIndex > 0) {
      setCurrentChapterIndex(currentChapterIndex - 1)
    }
  }

  const selectChapter = (index: number) => {
    setCurrentChapterIndex(index)
  }

  return (
    <div className="h-screen bg-black flex">
      {/* Chapter Sidebar */}
      <ChapterSidebar
        course={courseData}
        currentChapterIndex={currentChapterIndex}
        onSelectChapter={selectChapter}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
      />

      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        {/* Video Player */}
        <div className="flex-1 bg-black">
          <VideoPlayer
            videoUrl={currentChapter.videoUrl}
            title={currentChapter.title}
            onNext={goToNextChapter}
            onPrevious={goToPreviousChapter}
            hasNext={currentChapterIndex < courseData.chapters.length - 1}
            hasPrevious={currentChapterIndex > 0}
          />
        </div>

        {/* Bottom Panel */}
        <div className="h-80 bg-gray-900 border-t border-gray-800 flex">
          {/* Panel Tabs */}
          <div className="w-64 border-r border-gray-800">
            <div className="flex flex-col h-full">
              <div className="flex border-b border-gray-800">
                <Button
                  variant={activePanel === 'materials' ? 'default' : 'ghost'}
                  className={`flex-1 rounded-none ${
                    activePanel === 'materials' 
                      ? 'bg-green-500 text-white' 
                      : 'text-gray-400 hover:text-white hover:bg-gray-800'
                  }`}
                  onClick={() => setActivePanel(activePanel === 'materials' ? null : 'materials')}
                >
                  <FileText className="mr-2 h-4 w-4" />
                  教材
                </Button>
                <Button
                  variant={activePanel === 'works' ? 'default' : 'ghost'}
                  className={`flex-1 rounded-none ${
                    activePanel === 'works'
                      ? 'bg-green-500 text-white'
                      : 'text-gray-400 hover:text-white hover:bg-gray-800'
                  }`}
                  onClick={() => setActivePanel(activePanel === 'works' ? null : 'works')}
                >
                  <Trophy className="mr-2 h-4 w-4" />
                  作品牆
                </Button>
              </div>

              {/* Additional Tabs */}
              <div className="flex border-t border-gray-700">
                <Button
                  variant={activePanel === 'tasks' ? 'default' : 'ghost'}
                  className={`flex-1 rounded-none ${
                    activePanel === 'tasks'
                      ? 'bg-blue-500 text-white'
                      : 'text-gray-400 hover:text-white hover:bg-gray-800'
                  }`}
                  onClick={() => setActivePanel(activePanel === 'tasks' ? null : 'tasks')}
                >
                  <MessageSquare className="mr-2 h-4 w-4" />
                  任務
                </Button>
                <Button
                  variant={activePanel === 'achievements' ? 'default' : 'ghost'}
                  className={`flex-1 rounded-none ${
                    activePanel === 'achievements'
                      ? 'bg-yellow-500 text-white'
                      : 'text-gray-400 hover:text-white hover:bg-gray-800'
                  }`}
                  onClick={() => setActivePanel(activePanel === 'achievements' ? null : 'achievements')}
                >
                  <Trophy className="mr-2 h-4 w-4" />
                  成就
                </Button>
              </div>

              {/* Chapter Info */}
              <div className="p-4 flex-1">
                <h3 className="font-semibold text-white mb-2">
                  {currentChapter.title}
                </h3>
                <p className="text-sm text-gray-400 mb-4">
                  {currentChapter.description}
                </p>
                
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-400">進度</span>
                    <Badge variant={currentChapter.isCompleted ? 'default' : 'secondary'}>
                      {currentChapter.isCompleted ? '已完成' : '進行中'}
                    </Badge>
                  </div>
                  
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-gray-400">時長</span>
                    <span className="text-sm text-white">
                      {Math.floor(currentChapter.duration / 60)} 分鐘
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Panel Content */}
          <div className="flex-1 overflow-y-auto">
            {activePanel === 'materials' && (
              <MaterialsViewer
                lessonId={currentChapter.id}
                courseId={params.id}
                courseTags={['basic']}
                userSubscription={null}
              />
            )}
            {activePanel === 'works' && (
              <WorksPanel chapterId={currentChapter.id} />
            )}
            {activePanel === 'tasks' && (
              <TasksPanel
                lessonId={currentChapter.id}
                courseId={params.id}
              />
            )}
            {activePanel === 'achievements' && (
              <AchievementsDisplay compact={true} />
            )}
            {!activePanel && (
              <div className="flex items-center justify-center h-full text-gray-500">
                選擇上方標籤查看內容
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Achievement Toast */}
      <AchievementToast />
    </div>
  )
}
