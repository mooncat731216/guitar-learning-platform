'use client'

import { useState } from 'react'
import Image from 'next/image'
import { Play, Clock, Star, Users, BookOpen, Award, Heart, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { SubmissionsWall } from '@/components/course/submissions-wall'

// 模擬課程資料
const courseData = {
  id: '1',
  title: '吉他入門完整教程',
  description: '這是一個專為初學者設計的完整吉他課程。從最基礎的持琴姿勢開始，逐步學習和弦、節奏、指法等技巧。課程包含豐富的練習曲目和實戰演練，讓你能夠在短時間內掌握吉他演奏的基本技能。',
  coverImage: '/course-covers/beginner.jpg',
  instructor: {
    name: '張老師',
    avatar: '/instructors/zhang.jpg',
    bio: '擁有15年吉他教學經驗，曾任多家音樂學院講師'
  },
  difficulty: 'beginner' as const,
  duration: 480, // 8 hours
  rating: 4.8,
  studentCount: 1250,
  price: 0,
  isEnrolled: false,
  chapters: [
    {
      id: '1',
      title: '第一章：吉他基礎知識',
      description: '認識吉他的構造、持琴姿勢和基本調音',
      duration: 45,
      isLocked: false,
      isFree: true
    },
    {
      id: '2',
      title: '第二章：基礎和弦練習',
      description: '學習 C、G、Am、F 等基礎和弦',
      duration: 60,
      isLocked: false,
      isFree: true
    },
    {
      id: '3',
      title: '第三章：節奏練習',
      description: '掌握基本的彈奏節奏和拍子',
      duration: 50,
      isLocked: true,
      isFree: false
    },
    {
      id: '4',
      title: '第四章：簡單歌曲練習',
      description: '運用學過的和弦彈奏簡單歌曲',
      duration: 75,
      isLocked: true,
      isFree: false
    }
  ]
}

const difficultyColors = {
  beginner: 'bg-green-500',
  intermediate: 'bg-yellow-500',
  advanced: 'bg-red-500'
}

const difficultyLabels = {
  beginner: '初級',
  intermediate: '中級',
  advanced: '高級'
}

export default function CoursePage({ params }: { params: { id: string } }) {
  const [isLiked, setIsLiked] = useState(false)
  const [activeTab, setActiveTab] = useState<'overview' | 'submissions'>('overview')

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Tabs */}
          <div className="flex space-x-1 bg-gray-800 p-1 rounded-lg">
            <Button
              variant={activeTab === 'overview' ? 'default' : 'ghost'}
              onClick={() => setActiveTab('overview')}
              className={`flex-1 ${
                activeTab === 'overview'
                  ? 'bg-green-500 text-white'
                  : 'text-gray-400 hover:text-white hover:bg-gray-700'
              }`}
            >
              <BookOpen className="h-4 w-4 mr-2" />
              課程內容
            </Button>
            <Button
              variant={activeTab === 'submissions' ? 'default' : 'ghost'}
              onClick={() => setActiveTab('submissions')}
              className={`flex-1 ${
                activeTab === 'submissions'
                  ? 'bg-green-500 text-white'
                  : 'text-gray-400 hover:text-white hover:bg-gray-700'
              }`}
            >
              <Upload className="h-4 w-4 mr-2" />
              學員作品
            </Button>
          </div>
          {/* Course Header */}
          <div className="space-y-4">
            <div className="flex items-center space-x-2">
              <Badge className={`${difficultyColors[courseData.difficulty]} text-white border-0`}>
                {difficultyLabels[courseData.difficulty]}
              </Badge>
              <span className="text-gray-400">•</span>
              <span className="text-gray-400">{courseData.instructor.name}</span>
            </div>
            
            <h1 className="text-3xl font-bold text-white">
              {courseData.title}
            </h1>
            
            <div className="flex items-center space-x-6 text-sm text-gray-400">
              <div className="flex items-center space-x-1">
                <Clock className="h-4 w-4" />
                <span>{formatDuration(courseData.duration)}</span>
              </div>
              
              <div className="flex items-center space-x-1">
                <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
                <span>{courseData.rating.toFixed(1)}</span>
              </div>
              
              <div className="flex items-center space-x-1">
                <Users className="h-4 w-4" />
                <span>{courseData.studentCount} 位學員</span>
              </div>
            </div>
            
            <p className="text-gray-300 leading-relaxed">
              {courseData.description}
            </p>
          </div>

          {/* Tab Content */}
          {activeTab === 'overview' && (
            <Card className="bg-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white flex items-center">
                  <BookOpen className="mr-2 h-5 w-5" />
                  課程內容
                </CardTitle>
              </CardHeader>
            <CardContent className="space-y-3">
              {courseData.chapters.map((chapter, index) => (
                <div
                  key={chapter.id}
                  className={`flex items-center justify-between p-4 rounded-lg border transition-colors ${
                    chapter.isLocked
                      ? 'bg-gray-900 border-gray-600 opacity-60'
                      : 'bg-gray-700 border-gray-600 hover:bg-gray-600'
                  }`}
                >
                  <div className="flex items-center space-x-4">
                    <div className="flex-shrink-0 w-8 h-8 bg-green-500 rounded-full flex items-center justify-center text-white text-sm font-medium">
                      {index + 1}
                    </div>
                    <div>
                      <h3 className="font-medium text-white">{chapter.title}</h3>
                      <p className="text-sm text-gray-400">{chapter.description}</p>
                    </div>
                  </div>
                  
                  <div className="flex items-center space-x-3">
                    {chapter.isFree && (
                      <Badge variant="secondary" className="bg-green-500/20 text-green-400 border-0">
                        免費
                      </Badge>
                    )}
                    <span className="text-sm text-gray-400">
                      {formatDuration(chapter.duration)}
                    </span>
                    <Button
                      size="sm"
                      variant={chapter.isLocked ? "ghost" : "default"}
                      disabled={chapter.isLocked}
                      className={chapter.isLocked ? "text-gray-500" : "bg-green-500 hover:bg-green-600"}
                    >
                      <Play className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
            </Card>
          )}

          {activeTab === 'submissions' && (
            <SubmissionsWall courseId={courseData.id} />
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Course Preview */}
          <Card className="bg-gray-800 border-gray-700 overflow-hidden">
            <div className="relative aspect-video">
              {courseData.coverImage ? (
                <Image
                  src={courseData.coverImage}
                  alt={courseData.title}
                  fill
                  className="object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center bg-gradient-to-br from-green-500 to-blue-600">
                  <Play className="h-16 w-16 text-white" />
                </div>
              )}
              <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
                <Button size="lg" className="bg-white/20 hover:bg-white/30 text-white backdrop-blur-sm">
                  <Play className="h-6 w-6 mr-2" />
                  預覽課程
                </Button>
              </div>
            </div>
            
            <CardContent className="p-6 space-y-4">
              <div className="text-center">
                {courseData.price === 0 ? (
                  <div className="text-2xl font-bold text-green-400">免費</div>
                ) : (
                  <div className="text-2xl font-bold text-white">NT$ {courseData.price}</div>
                )}
              </div>
              
              <div className="space-y-3">
                <Button className="w-full bg-green-500 hover:bg-green-600 text-white">
                  {courseData.isEnrolled ? '繼續學習' : '立即報名'}
                </Button>
                
                <Button
                  variant="outline"
                  className="w-full border-gray-600 text-gray-300 hover:bg-gray-700"
                  onClick={() => setIsLiked(!isLiked)}
                >
                  <Heart className={`mr-2 h-4 w-4 ${isLiked ? 'fill-red-500 text-red-500' : ''}`} />
                  {isLiked ? '已收藏' : '加入收藏'}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Instructor Info */}
          <Card className="bg-gray-800 border-gray-700">
            <CardHeader>
              <CardTitle className="text-white">講師介紹</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 bg-green-500 rounded-full flex items-center justify-center text-white font-medium">
                  {courseData.instructor.name.charAt(0)}
                </div>
                <div>
                  <h3 className="font-medium text-white">{courseData.instructor.name}</h3>
                  <p className="text-sm text-gray-400">專業吉他講師</p>
                </div>
              </div>
              <p className="text-sm text-gray-300">
                {courseData.instructor.bio}
              </p>
            </CardContent>
          </Card>

          {/* Course Features */}
          <Card className="bg-gray-800 border-gray-700">
            <CardHeader>
              <CardTitle className="text-white">課程特色</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center space-x-3 text-gray-300">
                <Award className="h-5 w-5 text-green-500" />
                <span>完課證書</span>
              </div>
              <div className="flex items-center space-x-3 text-gray-300">
                <Clock className="h-5 w-5 text-blue-500" />
                <span>終身觀看</span>
              </div>
              <div className="flex items-center space-x-3 text-gray-300">
                <Users className="h-5 w-5 text-purple-500" />
                <span>社群討論</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
