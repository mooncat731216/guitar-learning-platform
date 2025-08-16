import { CourseCard } from '@/components/ui/course-card'
import { Button } from '@/components/ui/button'
import { Play, TrendingUp, Clock, Star } from 'lucide-react'

// 模擬課程資料
const featuredCourses = [
  {
    id: '1',
    title: '吉他入門完整教程',
    description: '從零開始學習吉他，包含基礎和弦、節奏練習和簡單歌曲演奏',
    coverImage: '/course-covers/beginner.jpg',
    instructor: '張老師',
    difficulty: 'beginner' as const,
    duration: 480, // 8 hours
    rating: 4.8,
    studentCount: 1250,
    price: 0,
    isEnrolled: false
  },
  {
    id: '2',
    title: '流行歌曲彈唱技巧',
    description: '學習流行歌曲的彈唱技巧，包含指法、節奏和演唱技巧',
    coverImage: '/course-covers/pop.jpg',
    instructor: '李老師',
    difficulty: 'intermediate' as const,
    duration: 360,
    rating: 4.9,
    studentCount: 890,
    price: 1200,
    isEnrolled: true
  },
  {
    id: '3',
    title: '古典吉他演奏技法',
    description: '深入學習古典吉他的演奏技法和經典曲目',
    coverImage: '/course-covers/classical.jpg',
    instructor: '王老師',
    difficulty: 'advanced' as const,
    duration: 720,
    rating: 4.7,
    studentCount: 456,
    price: 2500,
    isEnrolled: false
  }
]

const popularCourses = [
  {
    id: '4',
    title: 'Fingerstyle 指彈入門',
    description: '學習指彈吉他的基礎技巧和經典曲目',
    instructor: '陳老師',
    difficulty: 'intermediate' as const,
    duration: 420,
    rating: 4.6,
    studentCount: 678,
    price: 1500,
    isEnrolled: false
  },
  {
    id: '5',
    title: '搖滾吉他 Solo 技巧',
    description: '掌握搖滾吉他的 Solo 演奏技巧和經典 Riff',
    instructor: '劉老師',
    difficulty: 'advanced' as const,
    duration: 540,
    rating: 4.8,
    studentCount: 523,
    price: 1800,
    isEnrolled: false
  }
]

export default function Home() {
  return (
    <div className="p-6 space-y-8">
      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-lg bg-gradient-to-r from-green-600 to-blue-600 p-8 text-white">
        <div className="relative z-10">
          <h1 className="text-4xl font-bold mb-4">
            歡迎來到 GuitarLearn
          </h1>
          <p className="text-xl mb-6 max-w-2xl">
            專業的線上吉他教學平台，提供從入門到進階的完整課程，讓你在家就能學會彈吉他
          </p>
          <div className="flex space-x-4">
            <Button size="lg" className="bg-white text-green-600 hover:bg-gray-100">
              <Play className="mr-2 h-5 w-5" />
              開始學習
            </Button>
            <Button size="lg" variant="outline" className="border-white text-white hover:bg-white hover:text-green-600">
              瀏覽課程
            </Button>
          </div>
        </div>
      </section>

      {/* Stats Section */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-gray-800 rounded-lg p-6 text-center">
          <TrendingUp className="h-8 w-8 text-green-500 mx-auto mb-2" />
          <h3 className="text-2xl font-bold text-white">10,000+</h3>
          <p className="text-gray-400">活躍學員</p>
        </div>
        <div className="bg-gray-800 rounded-lg p-6 text-center">
          <Clock className="h-8 w-8 text-blue-500 mx-auto mb-2" />
          <h3 className="text-2xl font-bold text-white">500+</h3>
          <p className="text-gray-400">小時課程</p>
        </div>
        <div className="bg-gray-800 rounded-lg p-6 text-center">
          <Star className="h-8 w-8 text-yellow-500 mx-auto mb-2" />
          <h3 className="text-2xl font-bold text-white">4.8</h3>
          <p className="text-gray-400">平均評分</p>
        </div>
      </section>

      {/* Featured Courses */}
      <section>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-white">精選課程</h2>
          <Button variant="ghost" className="text-gray-400 hover:text-white">
            查看全部
          </Button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {featuredCourses.map((course) => (
            <CourseCard key={course.id} {...course} />
          ))}
        </div>
      </section>

      {/* Popular Courses */}
      <section>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-white">熱門課程</h2>
          <Button variant="ghost" className="text-gray-400 hover:text-white">
            查看全部
          </Button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {popularCourses.map((course) => (
            <CourseCard key={course.id} {...course} />
          ))}
        </div>
      </section>
    </div>
  )
}
