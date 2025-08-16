// MAGE Guitar Service Worker
// 版本號用於快取更新
const CACHE_VERSION = 'v1.0.0'
const CACHE_NAME = `mage-guitar-${CACHE_VERSION}`

// App Shell 快取資源
const APP_SHELL = [
  '/',
  '/offline',
  '/manifest.webmanifest',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png'
]

// 快取策略配置
const CACHE_CONFIG = {
  // 圖片和教材快取配置
  materials: {
    maxEntries: 50,
    maxAgeSeconds: 30 * 24 * 60 * 60, // 30 天
    maxSizeBytes: 150 * 1024 * 1024   // 150MB
  },
  // API 快取配置
  api: {
    maxEntries: 100,
    maxAgeSeconds: 24 * 60 * 60,      // 24 小時
    networkTimeoutSeconds: 3
  }
}

// 不快取的 URL 模式
const NO_CACHE_PATTERNS = [
  // Bunny CDN 簽名 URL（除了 teaser）
  /bunnycdn\.com.*[?&]token=/,
  // 需要認證的 API
  /\/api\/auth\//,
  /\/api\/user\//,
  /\/api\/admin\//,
  // 即時功能
  /\/api\/realtime\//,
  /\/api\/websocket\//
]

// 允許快取的 teaser 影片模式
const TEASER_PATTERNS = [
  /teaser/i,
  /preview/i,
  /sample/i
]

// 安裝事件 - 預快取 App Shell
self.addEventListener('install', event => {
  console.log('[SW] Installing...')
  
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        console.log('[SW] Caching app shell')
        return cache.addAll(APP_SHELL)
      })
      .then(() => {
        console.log('[SW] App shell cached')
        return self.skipWaiting()
      })
      .catch(error => {
        console.error('[SW] Failed to cache app shell:', error)
      })
  )
})

// 啟動事件 - 清理舊快取
self.addEventListener('activate', event => {
  console.log('[SW] Activating...')
  
  event.waitUntil(
    caches.keys()
      .then(cacheNames => {
        return Promise.all(
          cacheNames
            .filter(cacheName => 
              cacheName.startsWith('mage-guitar-') && 
              cacheName !== CACHE_NAME
            )
            .map(cacheName => {
              console.log('[SW] Deleting old cache:', cacheName)
              return caches.delete(cacheName)
            })
        )
      })
      .then(() => {
        console.log('[SW] Old caches cleaned')
        return self.clients.claim()
      })
  )
})

// Fetch 事件 - 處理網路請求
self.addEventListener('fetch', event => {
  const { request } = event
  const url = new URL(request.url)
  
  // 只處理 GET 請求
  if (request.method !== 'GET') {
    return
  }
  
  // 檢查是否為不快取的 URL
  if (shouldNotCache(url.href)) {
    return
  }
  
  // 根據資源類型選擇快取策略
  if (isStaticAsset(url)) {
    event.respondWith(cacheFirst(request))
  } else if (isApiRequest(url)) {
    event.respondWith(networkFirst(request))
  } else if (isMaterialRequest(url)) {
    event.respondWith(staleWhileRevalidate(request))
  } else if (isNavigationRequest(request)) {
    event.respondWith(navigationHandler(request))
  }
})

// 檢查是否不應該快取
function shouldNotCache(url) {
  // 檢查 Bunny CDN 簽名 URL（除了 teaser）
  if (url.includes('bunnycdn.com') && url.includes('token=')) {
    // 允許 teaser 影片快取
    return !TEASER_PATTERNS.some(pattern => pattern.test(url))
  }
  
  // 檢查其他不快取模式
  return NO_CACHE_PATTERNS.some(pattern => pattern.test(url))
}

// 檢查是否為靜態資源
function isStaticAsset(url) {
  return url.pathname.startsWith('/_next/static/') ||
         url.pathname.startsWith('/icons/') ||
         url.pathname.startsWith('/fonts/') ||
         url.pathname.match(/\.(css|js|woff2?|ttf|eot)$/)
}

// 檢查是否為 API 請求
function isApiRequest(url) {
  return url.pathname.startsWith('/api/')
}

// 檢查是否為教材請求
function isMaterialRequest(url) {
  return url.pathname.startsWith('/materials/') ||
         url.pathname.match(/\.(jpg|jpeg|png|gif|webp|pdf|svg)$/)
}

// 檢查是否為導航請求
function isNavigationRequest(request) {
  return request.mode === 'navigate'
}

// Cache First 策略 - 靜態資源
async function cacheFirst(request) {
  try {
    const cache = await caches.open(CACHE_NAME)
    const cachedResponse = await cache.match(request)
    
    if (cachedResponse) {
      return cachedResponse
    }
    
    const networkResponse = await fetch(request)
    
    if (networkResponse.ok) {
      cache.put(request, networkResponse.clone())
    }
    
    return networkResponse
  } catch (error) {
    console.error('[SW] Cache first failed:', error)
    return new Response('Network error', { status: 503 })
  }
}

// Network First 策略 - API 請求
async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME)
  
  try {
    // 設定網路超時
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), CACHE_CONFIG.api.networkTimeoutSeconds * 1000)
    
    const networkResponse = await fetch(request, {
      signal: controller.signal
    })
    
    clearTimeout(timeoutId)
    
    if (networkResponse.ok) {
      // 只快取公開的 API 回應
      const responseHeaders = networkResponse.headers
      const cacheControl = responseHeaders.get('cache-control')
      
      if (!cacheControl || !cacheControl.includes('private')) {
        cache.put(request, networkResponse.clone())
      }
    }
    
    return networkResponse
  } catch (error) {
    console.log('[SW] Network failed, trying cache:', error.message)
    
    const cachedResponse = await cache.match(request)
    if (cachedResponse) {
      return cachedResponse
    }
    
    // 返回離線頁面或錯誤回應
    if (request.url.includes('/api/')) {
      return new Response(JSON.stringify({ 
        error: 'Offline', 
        message: '目前離線，請稍後再試' 
      }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' }
      })
    }
    
    return caches.match('/offline')
  }
}

// Stale While Revalidate 策略 - 教材資源
async function staleWhileRevalidate(request) {
  const cache = await caches.open(CACHE_NAME)
  const cachedResponse = await cache.match(request)
  
  // 背景更新
  const fetchPromise = fetch(request).then(networkResponse => {
    if (networkResponse.ok) {
      // 檢查檔案大小限制
      const contentLength = networkResponse.headers.get('content-length')
      if (!contentLength || parseInt(contentLength) < 5 * 1024 * 1024) { // 5MB
        cache.put(request, networkResponse.clone())
      }
    }
    return networkResponse
  }).catch(error => {
    console.log('[SW] Background fetch failed:', error)
    return cachedResponse
  })
  
  // 立即返回快取版本，如果有的話
  return cachedResponse || fetchPromise
}

// 導航處理器
async function navigationHandler(request) {
  try {
    const networkResponse = await fetch(request)
    return networkResponse
  } catch (error) {
    console.log('[SW] Navigation failed, showing offline page')
    return caches.match('/offline')
  }
}

// 快取清理
async function cleanupCache() {
  const cache = await caches.open(CACHE_NAME)
  const requests = await cache.keys()
  
  // 清理過期的教材快取
  const now = Date.now()
  const maxAge = CACHE_CONFIG.materials.maxAgeSeconds * 1000
  
  for (const request of requests) {
    if (isMaterialRequest(new URL(request.url))) {
      const response = await cache.match(request)
      if (response) {
        const dateHeader = response.headers.get('date')
        if (dateHeader) {
          const responseDate = new Date(dateHeader).getTime()
          if (now - responseDate > maxAge) {
            await cache.delete(request)
            console.log('[SW] Deleted expired cache:', request.url)
          }
        }
      }
    }
  }
}

// 定期清理快取
setInterval(cleanupCache, 60 * 60 * 1000) // 每小時清理一次

// 推播事件處理
self.addEventListener('push', event => {
  console.log('[SW] Push received:', event)
  
  let data = {}
  if (event.data) {
    try {
      data = event.data.json()
    } catch (error) {
      data = { title: 'MAGE Guitar', body: event.data.text() }
    }
  }
  
  const options = {
    title: data.title || 'MAGE Guitar',
    body: data.body || '有新的內容等你來學習！',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/badge-72x72.png',
    image: data.image,
    data: data.data || {},
    actions: [
      {
        action: 'open',
        title: '立即查看',
        icon: '/icons/action-open.png'
      },
      {
        action: 'dismiss',
        title: '稍後提醒',
        icon: '/icons/action-dismiss.png'
      }
    ],
    requireInteraction: data.requireInteraction || false,
    silent: data.silent || false,
    vibrate: data.vibrate || [200, 100, 200],
    tag: data.tag || 'default'
  }
  
  event.waitUntil(
    self.registration.showNotification(options.title, options)
  )
})

// 推播點擊事件
self.addEventListener('notificationclick', event => {
  console.log('[SW] Notification clicked:', event)
  
  event.notification.close()
  
  const action = event.action
  const data = event.notification.data
  
  if (action === 'dismiss') {
    return
  }
  
  // 決定要開啟的 URL
  let url = '/'
  if (data.url) {
    url = data.url
  } else if (data.courseId) {
    url = `/courses/${data.courseId}`
  } else if (data.chapterId) {
    url = `/chapters/${data.chapterId}`
  }
  
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then(clientList => {
        // 嘗試聚焦現有視窗
        for (const client of clientList) {
          if (client.url.includes(url) && 'focus' in client) {
            return client.focus()
          }
        }
        
        // 開啟新視窗
        if (clients.openWindow) {
          return clients.openWindow(url)
        }
      })
  )
})

// 背景同步
self.addEventListener('sync', event => {
  console.log('[SW] Background sync:', event.tag)
  
  if (event.tag === 'background-sync') {
    event.waitUntil(doBackgroundSync())
  }
})

async function doBackgroundSync() {
  try {
    // 同步離線時的學習進度
    const cache = await caches.open(CACHE_NAME)
    const offlineData = await cache.match('/offline-data')
    
    if (offlineData) {
      const data = await offlineData.json()
      
      // 發送到伺服器
      await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      })
      
      // 清理離線資料
      await cache.delete('/offline-data')
      console.log('[SW] Background sync completed')
    }
  } catch (error) {
    console.error('[SW] Background sync failed:', error)
  }
}

// 訊息處理
self.addEventListener('message', event => {
  console.log('[SW] Message received:', event.data)
  
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
  
  if (event.data && event.data.type === 'GET_VERSION') {
    event.ports[0].postMessage({ version: CACHE_VERSION })
  }
  
  if (event.data && event.data.type === 'CACHE_MATERIAL') {
    const { url } = event.data
    caches.open(CACHE_NAME).then(cache => {
      return cache.add(url)
    }).then(() => {
      event.ports[0].postMessage({ success: true })
    }).catch(error => {
      event.ports[0].postMessage({ success: false, error: error.message })
    })
  }
})
