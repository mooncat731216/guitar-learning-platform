'use client'

import { useState } from 'react'
import { ChevronLeft, ChevronRight, Play, Check, Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

interface Chapter {
  id: string
  title: string
  description: string
  duration: number
  isCompleted: boolean
  materials: any[]
}

interface Course {
  id: string
  title: string
  chapters: Chapter[]
}

interface ChapterSidebarProps {
  course: Course
  currentChapterIndex: number
  onSelectChapter: (index: number) => void
  collapsed: boolean
  onToggleCollapse: () => void
}

export function ChapterSidebar({
  course,
  currentChapterIndex,
  onSelectChapter,
  collapsed,
  onToggleCollapse
}: ChapterSidebarProps) {
  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    return `${mins}m`
  }

  const getTotalDuration = () => {
    const total = course.chapters.reduce((sum, chapter) => sum + chapter.duration, 0)
    const hours = Math.floor(total / 3600)
    const minutes = Math.floor((total % 3600) / 60)
    return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`
  }

  const getCompletedCount = () => {
    return course.chapters.filter(chapter => chapter.isCompleted).length
  }

  if (collapsed) {
    return (
      <div className="w-12 bg-gray-900 border-r border-gray-800 flex flex-col">
        <Button
          variant="ghost"
          size="sm"
          onClick={onToggleCollapse}
          className="m-2 text-gray-400 hover:text-white"
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
        
        <div className="flex-1 flex flex-col items-center space-y-2 p-2">
          {course.chapters.map((chapter, index) => (
            <Button
              key={chapter.id}
              variant="ghost"
              size="sm"
              onClick={() => onSelectChapter(index)}
              className={cn(
                "w-8 h-8 p-0 rounded-full",
                index === currentChapterIndex
                  ? "bg-green-500 text-white"
                  : chapter.isCompleted
                  ? "bg-gray-700 text-green-400"
                  : "bg-gray-800 text-gray-400 hover:bg-gray-700"
              )}
            >
              {chapter.isCompleted ? (
                <Check className="h-3 w-3" />
              ) : (
                <span className="text-xs">{index + 1}</span>
              )}
            </Button>
          ))}
        </div>
      </div>
    )
  }

  return (
    <div className="w-80 bg-gray-900 border-r border-gray-800 flex flex-col">
      {/* Header */}
      <div className="p-4 border-b border-gray-800">
        <div className="flex items-center justify-between mb-2">
          <h2 className="font-semibold text-white truncate">{course.title}</h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={onToggleCollapse}
            className="text-gray-400 hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
        </div>
        
        <div className="flex items-center justify-between text-sm text-gray-400">
          <span>{getCompletedCount()}/{course.chapters.length} 章節</span>
          <span>{getTotalDuration()}</span>
        </div>
        
        {/* Progress Bar */}
        <div className="mt-2 w-full bg-gray-800 rounded-full h-2">
          <div 
            className="bg-green-500 h-2 rounded-full transition-all duration-300"
            style={{ 
              width: `${(getCompletedCount() / course.chapters.length) * 100}%` 
            }}
          />
        </div>
      </div>

      {/* Chapter List */}
      <div className="flex-1 overflow-y-auto">
        {course.chapters.map((chapter, index) => (
          <div
            key={chapter.id}
            className={cn(
              "border-b border-gray-800 cursor-pointer transition-colors",
              index === currentChapterIndex
                ? "bg-gray-800 border-l-4 border-l-green-500"
                : "hover:bg-gray-800"
            )}
            onClick={() => onSelectChapter(index)}
          >
            <div className="p-4">
              <div className="flex items-start space-x-3">
                {/* Chapter Number/Status */}
                <div className={cn(
                  "flex-shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium",
                  chapter.isCompleted
                    ? "bg-green-500 text-white"
                    : index === currentChapterIndex
                    ? "bg-green-500 text-white"
                    : "bg-gray-700 text-gray-400"
                )}>
                  {chapter.isCompleted ? (
                    <Check className="h-4 w-4" />
                  ) : index === currentChapterIndex ? (
                    <Play className="h-3 w-3 ml-0.5" />
                  ) : (
                    index + 1
                  )}
                </div>

                {/* Chapter Info */}
                <div className="flex-1 min-w-0">
                  <h3 className={cn(
                    "font-medium mb-1 line-clamp-2",
                    index === currentChapterIndex ? "text-white" : "text-gray-300"
                  )}>
                    {chapter.title}
                  </h3>
                  
                  <p className="text-sm text-gray-400 line-clamp-2 mb-2">
                    {chapter.description}
                  </p>
                  
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-gray-500">
                      {formatDuration(chapter.duration)}
                    </span>
                    
                    <div className="flex items-center space-x-1">
                      {chapter.materials.length > 0 && (
                        <Badge variant="secondary" className="text-xs bg-gray-700 text-gray-300">
                          {chapter.materials.length} 教材
                        </Badge>
                      )}
                      
                      {chapter.isCompleted && (
                        <Badge variant="secondary" className="text-xs bg-green-500/20 text-green-400">
                          已完成
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-gray-800">
        <div className="text-center">
          <p className="text-sm text-gray-400 mb-2">
            課程進度：{Math.round((getCompletedCount() / course.chapters.length) * 100)}%
          </p>
          <Button 
            variant="outline" 
            size="sm" 
            className="w-full border-gray-600 text-gray-300 hover:bg-gray-700"
          >
            查看證書
          </Button>
        </div>
      </div>
    </div>
  )
}
