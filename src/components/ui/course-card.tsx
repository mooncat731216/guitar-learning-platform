'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { Play, Clock, Star, Users, Lock } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { UpgradeModal } from '@/components/ui/upgrade-modal'
import { canAccessCourse, getUpgradeMessage, type UserSubscription } from '@/lib/access'

interface CourseCardProps {
  id: string
  title: string
  description?: string
  coverImage?: string
  instructor: string
  difficulty: 'beginner' | 'intermediate' | 'advanced'
  duration: number // in minutes
  rating: number
  studentCount: number
  price: number
  isEnrolled?: boolean
  tags?: string[]
  userSubscription?: UserSubscription | null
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

export function CourseCard({
  id,
  title,
  description,
  coverImage,
  instructor,
  difficulty,
  duration,
  rating,
  studentCount,
  price,
  isEnrolled = false,
  tags = [],
  userSubscription = null
}: CourseCardProps) {
  const [showUpgradeModal, setShowUpgradeModal] = useState(false)
  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`
  }

  // 檢查存取權限
  const accessInfo = canAccessCourse(userSubscription, tags)
  const canAccess = accessInfo.canAccess
  const upgradeMessage = getUpgradeMessage(userSubscription, tags)

  const handleCardClick = () => {
    if (!canAccess) {
      setShowUpgradeModal(true)
    }
  }

  return (
    <Card className="group overflow-hidden bg-gray-900 border-gray-800 hover:bg-gray-800 transition-all duration-300">
      <div className="relative aspect-video overflow-hidden">
        {coverImage ? (
          <Image
            src={coverImage}
            alt={title}
            fill
            className="object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-gradient-to-br from-green-500 to-blue-600">
            <Play className="h-12 w-12 text-white" />
          </div>
        )}
        
        {/* Overlay with play button or lock */}
        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
          {canAccess ? (
            <Button size="lg" className="bg-green-500 hover:bg-green-600 text-white rounded-full">
              <Play className="h-6 w-6 ml-1" />
            </Button>
          ) : (
            <Button
              size="lg"
              onClick={handleCardClick}
              className="bg-yellow-500 hover:bg-yellow-600 text-black rounded-full"
            >
              <Lock className="h-6 w-6 mr-2" />
              解鎖
            </Button>
          )}
        </div>

        {/* Lock indicator for restricted content */}
        {!canAccess && (
          <div className="absolute top-2 right-2 bg-black/70 rounded-full p-2">
            <Lock className="h-4 w-4 text-yellow-400" />
          </div>
        )}

        {/* Difficulty badge */}
        <Badge 
          className={`absolute top-2 left-2 ${difficultyColors[difficulty]} text-white border-0`}
        >
          {difficultyLabels[difficulty]}
        </Badge>

        {/* Price badge */}
        {!isEnrolled && (
          <Badge 
            variant="secondary" 
            className="absolute top-2 right-2 bg-black/70 text-white border-0"
          >
            {price === 0 ? '免費' : `NT$ ${price}`}
          </Badge>
        )}
      </div>

      <CardContent className="p-4">
        <div className="space-y-2">
          <Link href={`/courses/${id}`}>
            <h3 className="font-semibold text-white line-clamp-2 hover:text-green-400 transition-colors">
              {title}
            </h3>
          </Link>
          
          <p className="text-sm text-gray-400 line-clamp-2">
            {description}
          </p>

          <div className="flex items-center justify-between text-sm text-gray-400">
            <span>講師：{instructor}</span>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4 text-sm text-gray-400">
              <div className="flex items-center space-x-1">
                <Clock className="h-4 w-4" />
                <span>{formatDuration(duration)}</span>
              </div>
              
              <div className="flex items-center space-x-1">
                <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
                <span>{rating.toFixed(1)}</span>
              </div>
              
              <div className="flex items-center space-x-1">
                <Users className="h-4 w-4" />
                <span>{studentCount}</span>
              </div>
            </div>
          </div>

          {isEnrolled && canAccess && (
            <div className="pt-2">
              <Link href={`/courses/${id}/learn`}>
                <Button className="w-full bg-green-500 hover:bg-green-600 text-white">
                  繼續學習
                </Button>
              </Link>
            </div>
          )}

          {!canAccess && (
            <div className="pt-2">
              <Button
                onClick={handleCardClick}
                className="w-full bg-yellow-500 hover:bg-yellow-600 text-black"
              >
                <Lock className="h-4 w-4 mr-2" />
                需要訂閱
              </Button>
            </div>
          )}
        </div>
      </CardContent>

      {/* Upgrade Modal */}
      <UpgradeModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        requiredPlan={accessInfo.requiredPlan}
        message={upgradeMessage}
      />
    </Card>
  )
}
