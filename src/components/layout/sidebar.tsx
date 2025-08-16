'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { 
  Home, 
  Search, 
  BookOpen, 
  Music, 
  Trophy, 
  User, 
  Settings,
  Heart,
  Clock
} from 'lucide-react'

const navigation = [
  { name: '首頁', href: '/', icon: Home },
  { name: '搜尋', href: '/search', icon: Search },
  { name: '我的課程', href: '/my-courses', icon: BookOpen },
]

const library = [
  { name: '最近播放', href: '/recent', icon: Clock },
  { name: '我的最愛', href: '/favorites', icon: Heart },
  { name: '我的作品', href: '/my-works', icon: Trophy },
]

export function Sidebar() {
  const pathname = usePathname()

  return (
    <div className="flex h-full w-64 flex-col bg-black">
      {/* Logo */}
      <div className="flex h-16 items-center px-6">
        <Music className="h-8 w-8 text-green-500" />
        <span className="ml-2 text-xl font-bold text-white">GuitarLearn</span>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 px-3 py-4">
        <div className="space-y-1">
          {navigation.map((item) => {
            const isActive = pathname === item.href
            return (
              <Link
                key={item.name}
                href={item.href}
                className={cn(
                  'group flex items-center rounded-md px-3 py-2 text-sm font-medium transition-colors',
                  isActive
                    ? 'bg-gray-800 text-white'
                    : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                )}
              >
                <item.icon
                  className={cn(
                    'mr-3 h-5 w-5 flex-shrink-0',
                    isActive ? 'text-white' : 'text-gray-400 group-hover:text-white'
                  )}
                />
                {item.name}
              </Link>
            )
          })}
        </div>

        {/* Library Section */}
        <div className="pt-6">
          <h3 className="px-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
            我的音樂庫
          </h3>
          <div className="mt-2 space-y-1">
            {library.map((item) => {
              const isActive = pathname === item.href
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={cn(
                    'group flex items-center rounded-md px-3 py-2 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-gray-800 text-white'
                      : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                  )}
                >
                  <item.icon
                    className={cn(
                      'mr-3 h-5 w-5 flex-shrink-0',
                      isActive ? 'text-white' : 'text-gray-400 group-hover:text-white'
                    )}
                  />
                  {item.name}
                </Link>
              )
            })}
          </div>
        </div>
      </nav>

      {/* User Profile */}
      <div className="border-t border-gray-800 p-4">
        <Link
          href="/profile"
          className="group flex items-center rounded-md px-3 py-2 text-sm font-medium text-gray-300 transition-colors hover:bg-gray-800 hover:text-white"
        >
          <User className="mr-3 h-5 w-5 flex-shrink-0 text-gray-400 group-hover:text-white" />
          個人資料
        </Link>
        <Link
          href="/settings"
          className="group flex items-center rounded-md px-3 py-2 text-sm font-medium text-gray-300 transition-colors hover:bg-gray-800 hover:text-white"
        >
          <Settings className="mr-3 h-5 w-5 flex-shrink-0 text-gray-400 group-hover:text-white" />
          設定
        </Link>
      </div>
    </div>
  )
}
