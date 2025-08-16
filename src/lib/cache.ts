// 快取策略和資料預載入工具庫

interface CacheOptions {
  revalidate?: number // 秒數
  tags?: string[]
}

// 快取配置常數
export const CACHE_TIMES = {
  STATIC: 3600, // 1 小時 - 靜態內容
  DYNAMIC: 300, // 5 分鐘 - 動態內容
  REALTIME: 60, // 1 分鐘 - 即時內容
  USER_SPECIFIC: 0, // 不快取 - 用戶特定內容
} as const

export const CACHE_TAGS = {
  COURSES: 'courses',
  LESSONS: 'lessons',
  USERS: 'users',
  SUBMISSIONS: 'submissions',
  RANKINGS: 'rankings',
  RECOMMENDATIONS: 'recommendations',
  BUNDLES: 'bundles',
  PRACTICE: 'practice',
} as const

// 快取包裝函數
export async function cachedFetch<T>(
  url: string,
  options: RequestInit & { cache?: CacheOptions } = {}
): Promise<T> {
  const { cache, ...fetchOptions } = options
  
  const cacheConfig: RequestInit = {
    ...fetchOptions,
    next: {
      revalidate: cache?.revalidate || CACHE_TIMES.DYNAMIC,
      tags: cache?.tags || [],
    },
  }

  const response = await fetch(url, cacheConfig)
  
  if (!response.ok) {
    throw new Error(`HTTP error! status: ${response.status}`)
  }
  
  return response.json()
}

// Supabase 查詢快取包裝
export function createCachedQuery<T>(
  queryFn: () => Promise<T>,
  cacheKey: string,
  revalidate: number = CACHE_TIMES.DYNAMIC
) {
  return async (): Promise<T> => {
    // 使用 React Cache (實驗性功能)
    if (typeof window === 'undefined') {
      // 服務端快取
      return queryFn()
    }
    
    // 客戶端快取
    const cached = sessionStorage.getItem(cacheKey)
    if (cached) {
      const { data, timestamp } = JSON.parse(cached)
      if (Date.now() - timestamp < revalidate * 1000) {
        return data
      }
    }
    
    const result = await queryFn()
    sessionStorage.setItem(cacheKey, JSON.stringify({
      data: result,
      timestamp: Date.now()
    }))
    
    return result
  }
}

// 課程列表快取
export const getCachedCourses = createCachedQuery(
  async () => {
    const response = await fetch('/api/courses')
    return response.json()
  },
  'courses-list',
  CACHE_TIMES.STATIC
)

// 排行榜快取
export const getCachedRankings = createCachedQuery(
  async () => {
    const response = await fetch('/api/rankings')
    return response.json()
  },
  'rankings',
  CACHE_TIMES.DYNAMIC
)

// 推薦內容快取
export const getCachedRecommendations = createCachedQuery(
  async (userId: string) => {
    const response = await fetch(`/api/recommendations?user_id=${userId}`)
    return response.json()
  },
  'recommendations',
  CACHE_TIMES.REALTIME
)

// 預載入工具
export class Preloader {
  private static instance: Preloader
  private preloadedData = new Map<string, any>()
  private preloadPromises = new Map<string, Promise<any>>()

  static getInstance(): Preloader {
    if (!Preloader.instance) {
      Preloader.instance = new Preloader()
    }
    return Preloader.instance
  }

  // 預載入資料
  async preload<T>(key: string, loader: () => Promise<T>): Promise<void> {
    if (this.preloadedData.has(key) || this.preloadPromises.has(key)) {
      return
    }

    const promise = loader().then(data => {
      this.preloadedData.set(key, data)
      this.preloadPromises.delete(key)
      return data
    }).catch(error => {
      console.error(`Preload failed for ${key}:`, error)
      this.preloadPromises.delete(key)
      throw error
    })

    this.preloadPromises.set(key, promise)
  }

  // 獲取預載入的資料
  async get<T>(key: string, fallbackLoader?: () => Promise<T>): Promise<T | null> {
    // 如果已經載入完成
    if (this.preloadedData.has(key)) {
      return this.preloadedData.get(key)
    }

    // 如果正在載入中
    if (this.preloadPromises.has(key)) {
      return this.preloadPromises.get(key)
    }

    // 如果有 fallback loader
    if (fallbackLoader) {
      return fallbackLoader()
    }

    return null
  }

  // 清除快取
  clear(key?: string): void {
    if (key) {
      this.preloadedData.delete(key)
      this.preloadPromises.delete(key)
    } else {
      this.preloadedData.clear()
      this.preloadPromises.clear()
    }
  }
}

// 課程資料預載入
export async function preloadCourseData(courseId: string): Promise<void> {
  const preloader = Preloader.getInstance()
  
  // 預載入課程基本資訊
  await preloader.preload(`course-${courseId}`, async () => {
    const response = await fetch(`/api/courses/${courseId}`)
    return response.json()
  })

  // 預載入課程章節
  await preloader.preload(`course-${courseId}-lessons`, async () => {
    const response = await fetch(`/api/courses/${courseId}/lessons`)
    return response.json()
  })

  // 預載入相關推薦
  await preloader.preload(`course-${courseId}-similar`, async () => {
    const response = await fetch(`/api/recommendations?type=similar&course_id=${courseId}`)
    return response.json()
  })
}

// 用戶資料預載入
export async function preloadUserData(userId: string): Promise<void> {
  const preloader = Preloader.getInstance()
  
  // 預載入用戶資料
  await preloader.preload(`user-${userId}`, async () => {
    const response = await fetch(`/api/users/${userId}`)
    return response.json()
  })

  // 預載入用戶進度
  await preloader.preload(`user-${userId}-progress`, async () => {
    const response = await fetch(`/api/users/${userId}/progress`)
    return response.json()
  })

  // 預載入推薦內容
  await preloader.preload(`user-${userId}-recommendations`, async () => {
    const response = await fetch(`/api/recommendations?type=for_you`)
    return response.json()
  })
}

// 圖片預載入
export function preloadImages(urls: string[]): Promise<void[]> {
  return Promise.all(
    urls.map(url => 
      new Promise<void>((resolve, reject) => {
        const img = new Image()
        img.onload = () => resolve()
        img.onerror = reject
        img.src = url
      })
    )
  )
}

// 關鍵資源預載入
export function preloadCriticalResources(): void {
  if (typeof window === 'undefined') return

  // 預載入關鍵字體
  const fontUrls = [
    'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap'
  ]

  fontUrls.forEach(url => {
    const link = document.createElement('link')
    link.rel = 'preload'
    link.as = 'style'
    link.href = url
    document.head.appendChild(link)
  })

  // 預載入關鍵 API
  const criticalApis = ['/api/auth/session', '/api/courses?featured=true']
  
  criticalApis.forEach(url => {
    fetch(url, { 
      method: 'GET',
      priority: 'high' as any // 實驗性功能
    }).catch(() => {
      // 忽略錯誤，這只是預載入
    })
  })
}

// 快取失效工具
export async function invalidateCache(tags: string[]): Promise<void> {
  if (typeof window === 'undefined') {
    // 服務端快取失效 (Next.js)
    const { revalidateTag } = await import('next/cache')
    tags.forEach(tag => revalidateTag(tag))
  } else {
    // 客戶端快取失效
    tags.forEach(tag => {
      const keys = Object.keys(sessionStorage).filter(key => key.includes(tag))
      keys.forEach(key => sessionStorage.removeItem(key))
    })
  }
}

// 智能預載入 Hook
export function useSmartPreload() {
  const preloader = Preloader.getInstance()

  const preloadOnHover = (key: string, loader: () => Promise<any>) => {
    return {
      onMouseEnter: () => preloader.preload(key, loader),
      onFocus: () => preloader.preload(key, loader),
    }
  }

  const preloadOnVisible = (key: string, loader: () => Promise<any>) => {
    return {
      onIntersect: () => preloader.preload(key, loader),
    }
  }

  return {
    preloadOnHover,
    preloadOnVisible,
    preloader,
  }
}
