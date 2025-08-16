// 離線快取管理器
// 處理教材的離線快取，包含 LRU 清理和大小限制

export interface CacheItem {
  url: string
  type: 'image' | 'pdf' | 'thumbnail'
  size: number
  lastAccessed: number
  cachedAt: number
  materialId?: string
  chapterId?: string
}

export interface CacheConfig {
  maxSizeBytes: number      // 最大快取大小 (150MB)
  maxAgeMs: number         // 最大快取時間 (30天)
  maxFileSizeBytes: number // 單檔最大大小 (5MB)
  enableWatermark: boolean // 是否啟用浮水印
}

class OfflineCacheManager {
  private cacheName = 'mage-guitar-materials'
  private config: CacheConfig = {
    maxSizeBytes: 150 * 1024 * 1024,  // 150MB
    maxAgeMs: 30 * 24 * 60 * 60 * 1000, // 30天
    maxFileSizeBytes: 5 * 1024 * 1024,   // 5MB
    enableWatermark: true
  }

  constructor(config?: Partial<CacheConfig>) {
    if (config) {
      this.config = { ...this.config, ...config }
    }
  }

  // 檢查是否可以快取
  private canCache(url: string, size?: number): boolean {
    // 檢查檔案類型
    const supportedTypes = /\.(jpg|jpeg|png|gif|webp|pdf|svg)$/i
    if (!supportedTypes.test(url)) {
      return false
    }

    // 檢查檔案大小
    if (size && size > this.config.maxFileSizeBytes) {
      console.warn('[Cache] File too large:', url, size)
      return false
    }

    // 檢查是否為 Bunny CDN 簽名 URL（不快取）
    if (url.includes('bunnycdn.com') && url.includes('token=')) {
      return false
    }

    return true
  }

  // 快取教材
  async cacheMaterial(url: string, materialId?: string, chapterId?: string): Promise<boolean> {
    if (!('caches' in window)) {
      return false
    }

    try {
      // 檢查是否已快取
      const cache = await caches.open(this.cacheName)
      const existing = await cache.match(url)
      if (existing) {
        // 更新存取時間
        await this.updateAccessTime(url)
        return true
      }

      // 獲取檔案
      const response = await fetch(url)
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }

      // 檢查檔案大小
      const contentLength = response.headers.get('content-length')
      const size = contentLength ? parseInt(contentLength) : 0

      if (!this.canCache(url, size)) {
        return false
      }

      // 檢查快取空間
      await this.ensureCacheSpace(size)

      // 快取檔案
      await cache.put(url, response.clone())

      // 記錄快取資訊
      await this.recordCacheItem({
        url,
        type: this.getFileType(url),
        size,
        lastAccessed: Date.now(),
        cachedAt: Date.now(),
        materialId,
        chapterId
      })

      console.log('[Cache] Material cached:', url)
      return true

    } catch (error) {
      console.error('[Cache] Failed to cache material:', error)
      return false
    }
  }

  // 獲取快取的教材
  async getCachedMaterial(url: string): Promise<Response | null> {
    if (!('caches' in window)) {
      return null
    }

    try {
      const cache = await caches.open(this.cacheName)
      const response = await cache.match(url)

      if (response) {
        // 更新存取時間
        await this.updateAccessTime(url)
        return response
      }

      return null
    } catch (error) {
      console.error('[Cache] Failed to get cached material:', error)
      return null
    }
  }

  // 檢查是否已快取
  async isCached(url: string): Promise<boolean> {
    if (!('caches' in window)) {
      return false
    }

    try {
      const cache = await caches.open(this.cacheName)
      const response = await cache.match(url)
      return !!response
    } catch (error) {
      return false
    }
  }

  // 獲取快取大小
  async getCacheSize(): Promise<number> {
    try {
      const items = await this.getCacheItems()
      return items.reduce((total, item) => total + item.size, 0)
    } catch (error) {
      console.error('[Cache] Failed to get cache size:', error)
      return 0
    }
  }

  // 獲取快取項目列表
  async getCacheItems(): Promise<CacheItem[]> {
    try {
      const stored = localStorage.getItem(`${this.cacheName}-items`)
      return stored ? JSON.parse(stored) : []
    } catch (error) {
      console.error('[Cache] Failed to get cache items:', error)
      return []
    }
  }

  // 記錄快取項目
  private async recordCacheItem(item: CacheItem): Promise<void> {
    try {
      const items = await this.getCacheItems()
      const existingIndex = items.findIndex(i => i.url === item.url)

      if (existingIndex >= 0) {
        items[existingIndex] = item
      } else {
        items.push(item)
      }

      localStorage.setItem(`${this.cacheName}-items`, JSON.stringify(items))
    } catch (error) {
      console.error('[Cache] Failed to record cache item:', error)
    }
  }

  // 更新存取時間
  private async updateAccessTime(url: string): Promise<void> {
    try {
      const items = await this.getCacheItems()
      const item = items.find(i => i.url === url)

      if (item) {
        item.lastAccessed = Date.now()
        localStorage.setItem(`${this.cacheName}-items`, JSON.stringify(items))
      }
    } catch (error) {
      console.error('[Cache] Failed to update access time:', error)
    }
  }

  // 確保快取空間
  private async ensureCacheSpace(requiredSize: number): Promise<void> {
    const currentSize = await this.getCacheSize()
    const availableSpace = this.config.maxSizeBytes - currentSize

    if (availableSpace >= requiredSize) {
      return
    }

    // 需要清理空間
    const needToFree = requiredSize - availableSpace
    await this.cleanupCache(needToFree)
  }

  // 清理快取 (LRU + 過期)
  async cleanupCache(targetSize?: number): Promise<number> {
    if (!('caches' in window)) {
      return 0
    }

    try {
      const cache = await caches.open(this.cacheName)
      const items = await this.getCacheItems()
      let freedSize = 0

      // 1. 清理過期項目
      const now = Date.now()
      const expiredItems = items.filter(item => 
        now - item.cachedAt > this.config.maxAgeMs
      )

      for (const item of expiredItems) {
        await cache.delete(item.url)
        freedSize += item.size
        console.log('[Cache] Deleted expired item:', item.url)
      }

      // 2. 如果還需要更多空間，使用 LRU 清理
      if (targetSize && freedSize < targetSize) {
        const remainingItems = items.filter(item => 
          now - item.cachedAt <= this.config.maxAgeMs
        )

        // 按最後存取時間排序 (最久未存取的在前)
        remainingItems.sort((a, b) => a.lastAccessed - b.lastAccessed)

        const needToFree = targetSize - freedSize
        let currentFreed = 0

        for (const item of remainingItems) {
          if (currentFreed >= needToFree) {
            break
          }

          await cache.delete(item.url)
          currentFreed += item.size
          freedSize += item.size
          console.log('[Cache] Deleted LRU item:', item.url)
        }
      }

      // 3. 更新快取項目記錄
      const validItems = items.filter(item => {
        const isExpired = now - item.cachedAt > this.config.maxAgeMs
        const isDeleted = expiredItems.some(expired => expired.url === item.url)
        return !isExpired && !isDeleted
      })

      localStorage.setItem(`${this.cacheName}-items`, JSON.stringify(validItems))

      console.log(`[Cache] Cleanup completed, freed ${freedSize} bytes`)
      return freedSize

    } catch (error) {
      console.error('[Cache] Cleanup failed:', error)
      return 0
    }
  }

  // 清除所有快取
  async clearAllCache(): Promise<boolean> {
    if (!('caches' in window)) {
      return false
    }

    try {
      await caches.delete(this.cacheName)
      localStorage.removeItem(`${this.cacheName}-items`)
      console.log('[Cache] All cache cleared')
      return true
    } catch (error) {
      console.error('[Cache] Failed to clear cache:', error)
      return false
    }
  }

  // 刪除特定教材快取
  async deleteMaterialCache(materialId: string): Promise<boolean> {
    if (!('caches' in window)) {
      return false
    }

    try {
      const cache = await caches.open(this.cacheName)
      const items = await this.getCacheItems()
      const materialItems = items.filter(item => item.materialId === materialId)

      for (const item of materialItems) {
        await cache.delete(item.url)
      }

      // 更新記錄
      const remainingItems = items.filter(item => item.materialId !== materialId)
      localStorage.setItem(`${this.cacheName}-items`, JSON.stringify(remainingItems))

      console.log(`[Cache] Deleted cache for material: ${materialId}`)
      return true

    } catch (error) {
      console.error('[Cache] Failed to delete material cache:', error)
      return false
    }
  }

  // 獲取檔案類型
  private getFileType(url: string): 'image' | 'pdf' | 'thumbnail' {
    if (url.includes('thumbnail') || url.includes('thumb')) {
      return 'thumbnail'
    }
    if (url.match(/\.pdf$/i)) {
      return 'pdf'
    }
    return 'image'
  }

  // 獲取快取統計
  async getCacheStats(): Promise<{
    totalSize: number
    totalItems: number
    itemsByType: Record<string, number>
    oldestItem: number
    newestItem: number
  }> {
    try {
      const items = await this.getCacheItems()
      const totalSize = items.reduce((sum, item) => sum + item.size, 0)
      const itemsByType = items.reduce((acc, item) => {
        acc[item.type] = (acc[item.type] || 0) + 1
        return acc
      }, {} as Record<string, number>)

      const timestamps = items.map(item => item.cachedAt)
      const oldestItem = timestamps.length > 0 ? Math.min(...timestamps) : 0
      const newestItem = timestamps.length > 0 ? Math.max(...timestamps) : 0

      return {
        totalSize,
        totalItems: items.length,
        itemsByType,
        oldestItem,
        newestItem
      }
    } catch (error) {
      console.error('[Cache] Failed to get cache stats:', error)
      return {
        totalSize: 0,
        totalItems: 0,
        itemsByType: {},
        oldestItem: 0,
        newestItem: 0
      }
    }
  }

  // 預載入教材
  async preloadMaterials(urls: string[], materialId?: string, chapterId?: string): Promise<number> {
    let successCount = 0

    for (const url of urls) {
      try {
        const success = await this.cacheMaterial(url, materialId, chapterId)
        if (success) {
          successCount++
        }
      } catch (error) {
        console.error('[Cache] Failed to preload material:', url, error)
      }
    }

    console.log(`[Cache] Preloaded ${successCount}/${urls.length} materials`)
    return successCount
  }
}

// 單例模式
export const offlineCacheManager = new OfflineCacheManager()

// 工具函數
export const cacheMaterial = (url: string, materialId?: string, chapterId?: string) =>
  offlineCacheManager.cacheMaterial(url, materialId, chapterId)

export const getCachedMaterial = (url: string) =>
  offlineCacheManager.getCachedMaterial(url)

export const isMaterialCached = (url: string) =>
  offlineCacheManager.isCached(url)

export const getCacheSize = () =>
  offlineCacheManager.getCacheSize()

export const cleanupCache = (targetSize?: number) =>
  offlineCacheManager.cleanupCache(targetSize)

export const clearAllCache = () =>
  offlineCacheManager.clearAllCache()

export const getCacheStats = () =>
  offlineCacheManager.getCacheStats()

export const preloadMaterials = (urls: string[], materialId?: string, chapterId?: string) =>
  offlineCacheManager.preloadMaterials(urls, materialId, chapterId)

export default offlineCacheManager
