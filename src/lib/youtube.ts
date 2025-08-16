/**
 * YouTube 相關工具函數
 */

export interface YouTubeVideoInfo {
  videoId: string
  title?: string
  thumbnail?: string
  duration?: number
  description?: string
}

/**
 * 從 YouTube URL 解析 Video ID
 */
export function parseYouTubeId(url: string): string | null {
  try {
    const u = new URL(url)
    
    // youtube.com 格式
    if (u.hostname.includes('youtube.com')) {
      return u.searchParams.get('v')
    }
    
    // youtu.be 格式
    if (u.hostname === 'youtu.be') {
      return u.pathname.slice(1)
    }
    
    return null
  } catch {
    return null
  }
}

/**
 * 驗證是否為有效的 YouTube URL
 */
export function isValidYouTubeUrl(url: string): boolean {
  const videoId = parseYouTubeId(url)
  return videoId !== null && videoId.length === 11
}

/**
 * 生成 YouTube 縮圖 URL
 */
export function getYouTubeThumbnail(videoId: string, quality: 'default' | 'medium' | 'high' | 'maxres' = 'medium'): string {
  const qualityMap = {
    default: 'default',
    medium: 'mqdefault',
    high: 'hqdefault',
    maxres: 'maxresdefault'
  }
  
  return `https://img.youtube.com/vi/${videoId}/${qualityMap[quality]}.jpg`
}

/**
 * 使用 oEmbed API 獲取 YouTube 影片資訊
 */
export async function fetchYouTubeInfo(url: string): Promise<YouTubeVideoInfo | null> {
  const videoId = parseYouTubeId(url)
  if (!videoId) return null

  try {
    // 使用 YouTube oEmbed API
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`
    const response = await fetch(oembedUrl)
    
    if (!response.ok) {
      throw new Error(`oEmbed API error: ${response.status}`)
    }
    
    const data = await response.json()
    
    return {
      videoId,
      title: data.title || `YouTube Video ${videoId}`,
      thumbnail: data.thumbnail_url || getYouTubeThumbnail(videoId),
      description: data.author_name ? `由 ${data.author_name} 上傳` : undefined
    }
  } catch (error) {
    console.warn('Failed to fetch YouTube info via oEmbed:', error)
    
    // 回退到基本資訊
    return {
      videoId,
      title: `YouTube Video ${videoId}`,
      thumbnail: getYouTubeThumbnail(videoId)
    }
  }
}

/**
 * 生成 YouTube 嵌入 URL
 */
export function getYouTubeEmbedUrl(videoId: string, options?: {
  autoplay?: boolean
  start?: number
  end?: number
  loop?: boolean
  controls?: boolean
}): string {
  const params = new URLSearchParams()
  
  if (options?.autoplay) params.set('autoplay', '1')
  if (options?.start) params.set('start', options.start.toString())
  if (options?.end) params.set('end', options.end.toString())
  if (options?.loop) params.set('loop', '1')
  if (options?.controls === false) params.set('controls', '0')
  
  const queryString = params.toString()
  return `https://www.youtube.com/embed/${videoId}${queryString ? `?${queryString}` : ''}`
}

/**
 * 生成 YouTube 觀看 URL
 */
export function getYouTubeWatchUrl(videoId: string, startTime?: number): string {
  const url = `https://www.youtube.com/watch?v=${videoId}`
  return startTime ? `${url}&t=${startTime}s` : url
}

/**
 * 內容過濾 - 基本髒話檢查
 */
const BLOCKED_WORDS = [
  // 基本髒話列表（可擴展）
  '幹', '靠', '操', '屌', '婊', '賤', '垃圾', '白痴', '智障', '腦殘',
  'fuck', 'shit', 'damn', 'bitch', 'asshole', 'stupid', 'idiot'
]

/**
 * 檢查文字是否包含不當內容
 */
export function containsInappropriateContent(text: string): boolean {
  const lowerText = text.toLowerCase()
  return BLOCKED_WORDS.some(word => lowerText.includes(word.toLowerCase()))
}

/**
 * 清理和驗證文字內容
 */
export function validateAndCleanText(text: string, maxLength: number = 500): {
  isValid: boolean
  cleanText: string
  error?: string
} {
  // 移除多餘空白
  const cleanText = text.trim().replace(/\s+/g, ' ')
  
  // 檢查長度
  if (cleanText.length === 0) {
    return {
      isValid: false,
      cleanText: '',
      error: '內容不能為空'
    }
  }
  
  if (cleanText.length > maxLength) {
    return {
      isValid: false,
      cleanText,
      error: `內容長度不能超過 ${maxLength} 字元`
    }
  }
  
  // 檢查不當內容
  if (containsInappropriateContent(cleanText)) {
    return {
      isValid: false,
      cleanText,
      error: '內容包含不當詞彙'
    }
  }
  
  return {
    isValid: true,
    cleanText
  }
}
