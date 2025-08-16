'use client'

import { useState, useEffect } from 'react'
import { Trophy, X, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface Achievement {
  id: number
  code: string
  name: string
  description: string | null
  icon: string
  category: string
  points: number
}

interface AchievementToastProps {
  achievement: Achievement | null
  isVisible: boolean
  onClose: () => void
  autoClose?: boolean
  duration?: number
}

export function AchievementToast({ 
  achievement, 
  isVisible, 
  onClose, 
  autoClose = true, 
  duration = 5000 
}: AchievementToastProps) {
  const [isAnimating, setIsAnimating] = useState(false)

  useEffect(() => {
    if (isVisible && achievement) {
      setIsAnimating(true)
      
      if (autoClose) {
        const timer = setTimeout(() => {
          handleClose()
        }, duration)
        
        return () => clearTimeout(timer)
      }
    }
  }, [isVisible, achievement, autoClose, duration])

  const handleClose = () => {
    setIsAnimating(false)
    setTimeout(() => {
      onClose()
    }, 300) // 等待動畫完成
  }

  const getAchievementIcon = (iconString: string) => {
    // 如果是 emoji，直接返回
    if (iconString && /[\u{1F600}-\u{1F64F}]|[\u{1F300}-\u{1F5FF}]|[\u{1F680}-\u{1F6FF}]|[\u{1F1E0}-\u{1F1FF}]/u.test(iconString)) {
      return <span className="text-3xl">{iconString}</span>
    }
    
    // 預設圖標
    return <Trophy className="h-8 w-8" />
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

  if (!isVisible || !achievement) {
    return null
  }

  return (
    <>
      {/* Backdrop */}
      <div 
        className={`fixed inset-0 bg-black/50 z-50 transition-opacity duration-300 ${
          isAnimating ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={handleClose}
      />
      
      {/* Toast */}
      <div 
        className={`fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-50 transition-all duration-300 ${
          isAnimating 
            ? 'opacity-100 scale-100 translate-y-0' 
            : 'opacity-0 scale-95 translate-y-4'
        }`}
      >
        <div className={`relative bg-gradient-to-br ${getCategoryColor(achievement.category)} p-1 rounded-2xl shadow-2xl max-w-sm w-full mx-4`}>
          {/* Glow Effect */}
          <div className={`absolute inset-0 bg-gradient-to-br ${getCategoryColor(achievement.category)} rounded-2xl blur-xl opacity-50 -z-10`} />
          
          {/* Content */}
          <div className="bg-gray-900 rounded-xl p-6 relative">
            {/* Close Button */}
            <Button
              variant="ghost"
              size="sm"
              onClick={handleClose}
              className="absolute top-2 right-2 text-gray-400 hover:text-white p-1 h-auto"
            >
              <X className="h-4 w-4" />
            </Button>
            
            {/* Header */}
            <div className="text-center mb-4">
              <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-yellow-400 to-orange-500 rounded-full mb-3">
                <div className="text-white">
                  {getAchievementIcon(achievement.icon)}
                </div>
              </div>
              
              <div className="text-yellow-400 font-bold text-lg mb-1">
                🎉 成就解鎖！
              </div>
            </div>
            
            {/* Achievement Info */}
            <div className="text-center">
              <h3 className="text-xl font-bold text-white mb-2">
                {achievement.name}
              </h3>
              
              {achievement.description && (
                <p className="text-gray-300 text-sm mb-4">
                  {achievement.description}
                </p>
              )}
              
              {/* Points */}
              <div className="flex items-center justify-center text-yellow-400 mb-4">
                <Star className="h-4 w-4 mr-1" />
                <span className="font-semibold">+{achievement.points} 分</span>
              </div>
              
              {/* Action Button */}
              <Button
                onClick={handleClose}
                className="bg-gradient-to-r from-green-500 to-blue-500 hover:from-green-600 hover:to-blue-600 text-white font-medium px-6"
              >
                太棒了！
              </Button>
            </div>
            
            {/* Sparkle Animation */}
            <div className="absolute inset-0 pointer-events-none">
              {[...Array(6)].map((_, i) => (
                <div
                  key={i}
                  className={`absolute w-1 h-1 bg-yellow-400 rounded-full animate-ping`}
                  style={{
                    top: `${20 + Math.random() * 60}%`,
                    left: `${20 + Math.random() * 60}%`,
                    animationDelay: `${i * 0.2}s`,
                    animationDuration: '1.5s'
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

// Hook for managing achievement notifications
export function useAchievementNotification() {
  const [currentAchievement, setCurrentAchievement] = useState<Achievement | null>(null)
  const [isVisible, setIsVisible] = useState(false)
  const [queue, setQueue] = useState<Achievement[]>([])

  const showAchievement = (achievement: Achievement) => {
    if (isVisible) {
      // 如果已經在顯示，加入隊列
      setQueue(prev => [...prev, achievement])
    } else {
      // 直接顯示
      setCurrentAchievement(achievement)
      setIsVisible(true)
    }
  }

  const hideAchievement = () => {
    setIsVisible(false)
    setCurrentAchievement(null)
    
    // 檢查隊列中是否還有其他成就
    setTimeout(() => {
      if (queue.length > 0) {
        const nextAchievement = queue[0]
        setQueue(prev => prev.slice(1))
        setCurrentAchievement(nextAchievement)
        setIsVisible(true)
      }
    }, 500) // 給一點間隔時間
  }

  return {
    currentAchievement,
    isVisible,
    showAchievement,
    hideAchievement,
    AchievementToast: (props: Omit<AchievementToastProps, 'achievement' | 'isVisible' | 'onClose'>) => (
      <AchievementToast
        {...props}
        achievement={currentAchievement}
        isVisible={isVisible}
        onClose={hideAchievement}
      />
    )
  }
}
