'use client'

import { useState, useEffect } from 'react'
import { Trophy, Star, Award, Calendar, Target, Users, Zap, Moon, Sun } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabase'

interface Achievement {
  id: number
  code: string
  name: string
  description: string | null
  icon: string
  category: string
  points: number
  awarded_at?: string
  meta?: any
}

interface AchievementsDisplayProps {
  userId?: string
  showAll?: boolean
  compact?: boolean
}

export function AchievementsDisplay({ 
  userId, 
  showAll = false, 
  compact = false 
}: AchievementsDisplayProps) {
  const [achievements, setAchievements] = useState<Achievement[]>([])
  const [userAchievements, setUserAchievements] = useState<Achievement[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [showAllAchievements, setShowAllAchievements] = useState(showAll)

  useEffect(() => {
    loadAchievements()
  }, [userId])

  const loadAchievements = async () => {
    try {
      // 載入所有成就定義
      const { data: allAchievements, error: achievementsError } = await supabase
        .from('achievements')
        .select('*')
        .eq('is_active', true)
        .order('category', { ascending: true })

      if (achievementsError) throw achievementsError

      // 載入用戶已獲得的成就
      const targetUserId = userId || (await supabase.auth.getUser()).data.user?.id
      if (targetUserId) {
        const { data: userAchievementsData, error: userError } = await supabase
          .from('user_achievements')
          .select(`
            awarded_at,
            meta,
            achievement:achievements(*)
          `)
          .eq('user_id', targetUserId)
          .order('awarded_at', { ascending: false })

        if (userError) throw userError

        const formattedUserAchievements = userAchievementsData?.map(ua => ({
          ...ua.achievement,
          awarded_at: ua.awarded_at,
          meta: ua.meta
        })) || []

        setUserAchievements(formattedUserAchievements)
      }

      setAchievements(allAchievements || [])
    } catch (error) {
      console.error('Failed to load achievements:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const getAchievementIcon = (iconString: string, category: string) => {
    // 如果是 emoji，直接返回
    if (iconString && /[\u{1F600}-\u{1F64F}]|[\u{1F300}-\u{1F5FF}]|[\u{1F680}-\u{1F6FF}]|[\u{1F1E0}-\u{1F1FF}]/u.test(iconString)) {
      return <span className="text-2xl">{iconString}</span>
    }

    // 根據類別返回對應圖標
    switch (category) {
      case 'milestone':
        return <Trophy className="h-6 w-6" />
      case 'learning':
        return <Target className="h-6 w-6" />
      case 'social':
        return <Users className="h-6 w-6" />
      case 'general':
        return <Star className="h-6 w-6" />
      default:
        return <Award className="h-6 w-6" />
    }
  }

  const getCategoryName = (category: string) => {
    switch (category) {
      case 'milestone':
        return '里程碑'
      case 'learning':
        return '學習成就'
      case 'social':
        return '社交成就'
      case 'general':
        return '一般成就'
      default:
        return '其他'
    }
  }

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'milestone':
        return 'from-yellow-500 to-orange-500'
      case 'learning':
        return 'from-green-500 to-blue-500'
      case 'social':
        return 'from-pink-500 to-purple-500'
      case 'general':
        return 'from-gray-500 to-gray-600'
      default:
        return 'from-blue-500 to-purple-500'
    }
  }

  const formatAwardedDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('zh-TW', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  }

  const totalPoints = userAchievements.reduce((sum, achievement) => sum + achievement.points, 0)
  const achievementsByCategory = achievements.reduce((acc, achievement) => {
    if (!acc[achievement.category]) {
      acc[achievement.category] = []
    }
    acc[achievement.category].push(achievement)
    return acc
  }, {} as Record<string, Achievement[]>)

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-500"></div>
      </div>
    )
  }

  if (compact) {
    return (
      <div className="space-y-4">
        {/* Compact Stats */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <div className="flex items-center text-yellow-400">
              <Trophy className="h-5 w-5 mr-1" />
              <span className="font-semibold">{userAchievements.length}</span>
              <span className="text-sm ml-1">個徽章</span>
            </div>
            <div className="flex items-center text-blue-400">
              <Star className="h-5 w-5 mr-1" />
              <span className="font-semibold">{totalPoints}</span>
              <span className="text-sm ml-1">分</span>
            </div>
          </div>
        </div>

        {/* Recent Achievements */}
        <div className="flex flex-wrap gap-2">
          {userAchievements.slice(0, 6).map((achievement) => (
            <div
              key={achievement.id}
              className={`relative p-3 rounded-lg bg-gradient-to-br ${getCategoryColor(achievement.category)} text-white`}
              title={`${achievement.name} - ${achievement.description}`}
            >
              {getAchievementIcon(achievement.icon, achievement.category)}
            </div>
          ))}
          {userAchievements.length > 6 && (
            <div className="p-3 rounded-lg bg-gray-700 text-gray-300 flex items-center justify-center">
              <span className="text-sm">+{userAchievements.length - 6}</span>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Stats Header */}
      <Card className="bg-gradient-to-r from-yellow-500/10 to-orange-500/10 border-yellow-500/20">
        <CardContent className="p-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-xl font-bold text-white mb-2">成就統計</h3>
              <p className="text-gray-400">
                已獲得 {userAchievements.length} / {achievements.length} 個成就
              </p>
            </div>
            <div className="text-right">
              <div className="flex items-center text-yellow-400 mb-1">
                <Trophy className="h-6 w-6 mr-2" />
                <span className="text-2xl font-bold">{totalPoints}</span>
                <span className="text-sm ml-1">分</span>
              </div>
              <div className="text-xs text-gray-500">
                成就點數
              </div>
            </div>
          </div>
          
          {/* Progress Bar */}
          <div className="mt-4 bg-gray-700 rounded-full h-2">
            <div 
              className="bg-gradient-to-r from-yellow-500 to-orange-500 h-2 rounded-full transition-all duration-300"
              style={{ width: `${(userAchievements.length / achievements.length) * 100}%` }}
            />
          </div>
        </CardContent>
      </Card>

      {/* Toggle Button */}
      <div className="flex justify-center">
        <Button
          variant="outline"
          onClick={() => setShowAllAchievements(!showAllAchievements)}
          className="border-gray-600 text-gray-300 hover:bg-gray-700"
        >
          {showAllAchievements ? '只顯示已獲得' : '顯示全部成就'}
        </Button>
      </div>

      {/* Achievements by Category */}
      {Object.entries(achievementsByCategory).map(([category, categoryAchievements]) => {
        const userCategoryAchievements = userAchievements.filter(ua => ua.category === category)
        const displayAchievements = showAllAchievements 
          ? categoryAchievements 
          : userCategoryAchievements

        if (displayAchievements.length === 0) return null

        return (
          <Card key={category} className="bg-gray-900 border-gray-700">
            <CardHeader>
              <CardTitle className="text-white flex items-center justify-between">
                <span>{getCategoryName(category)}</span>
                <Badge variant="secondary">
                  {userCategoryAchievements.length} / {categoryAchievements.length}
                </Badge>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {displayAchievements.map((achievement) => {
                  const isEarned = userAchievements.some(ua => ua.id === achievement.id)
                  const earnedAchievement = userAchievements.find(ua => ua.id === achievement.id)
                  
                  return (
                    <div
                      key={achievement.id}
                      className={`relative p-4 rounded-lg border transition-all ${
                        isEarned
                          ? `bg-gradient-to-br ${getCategoryColor(achievement.category)} text-white border-transparent`
                          : 'bg-gray-800 border-gray-600 text-gray-400'
                      }`}
                    >
                      {/* Achievement Icon */}
                      <div className={`mb-3 ${isEarned ? 'text-white' : 'text-gray-500'}`}>
                        {getAchievementIcon(achievement.icon, achievement.category)}
                      </div>

                      {/* Achievement Info */}
                      <h4 className={`font-semibold mb-1 ${
                        isEarned ? 'text-white' : 'text-gray-300'
                      }`}>
                        {achievement.name}
                      </h4>
                      
                      {achievement.description && (
                        <p className={`text-sm mb-2 ${
                          isEarned ? 'text-white/80' : 'text-gray-500'
                        }`}>
                          {achievement.description}
                        </p>
                      )}

                      {/* Points */}
                      <div className={`flex items-center text-sm ${
                        isEarned ? 'text-yellow-200' : 'text-gray-600'
                      }`}>
                        <Star className="h-3 w-3 mr-1" />
                        {achievement.points} 分
                      </div>

                      {/* Earned Date */}
                      {isEarned && earnedAchievement?.awarded_at && (
                        <div className="mt-2 text-xs text-white/60 flex items-center">
                          <Calendar className="h-3 w-3 mr-1" />
                          {formatAwardedDate(earnedAchievement.awarded_at)}
                        </div>
                      )}

                      {/* Lock Overlay for Unearned */}
                      {!isEarned && (
                        <div className="absolute inset-0 bg-gray-900/50 rounded-lg flex items-center justify-center">
                          <div className="text-gray-600">
                            <Award className="h-8 w-8 mx-auto mb-1 opacity-50" />
                            <div className="text-xs">未解鎖</div>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        )
      })}

      {/* Empty State */}
      {userAchievements.length === 0 && (
        <Card className="bg-gray-900 border-gray-700">
          <CardContent className="p-8 text-center">
            <Trophy className="h-16 w-16 text-gray-500 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-white mb-2">還沒有成就</h3>
            <p className="text-gray-400 mb-4">
              開始學習和互動來解鎖你的第一個成就吧！
            </p>
            <div className="text-sm text-gray-500">
              完成任務、投稿作品、與其他學員互動都能獲得成就
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
