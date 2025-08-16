import { supabase } from './supabase'

export interface ShareOptions {
  url: string
  title: string
  description?: string
  image?: string
  utmSource?: string
  utmMedium?: string
  utmCampaign?: string
  utmContent?: string
}

export interface SharePlatform {
  name: string
  icon: string
  color: string
  getShareUrl: (options: ShareOptions) => string
}

// 分享平台配置
export const sharePlatforms: SharePlatform[] = [
  {
    name: 'Facebook',
    icon: '📘',
    color: '#1877f2',
    getShareUrl: ({ url, title, description }) => {
      const params = new URLSearchParams({
        u: url,
        quote: `${title}${description ? ` - ${description}` : ''}`,
      })
      return `https://www.facebook.com/sharer/sharer.php?${params}`
    },
  },
  {
    name: 'Twitter',
    icon: '🐦',
    color: '#1da1f2',
    getShareUrl: ({ url, title, description }) => {
      const text = `${title}${description ? ` - ${description}` : ''}`
      const params = new URLSearchParams({
        url,
        text,
        hashtags: 'guitar,music,learning',
      })
      return `https://twitter.com/intent/tweet?${params}`
    },
  },
  {
    name: 'LINE',
    icon: '💬',
    color: '#00b900',
    getShareUrl: ({ url, title }) => {
      const params = new URLSearchParams({
        url,
        text: title,
      })
      return `https://social-plugins.line.me/lineit/share?${params}`
    },
  },
  {
    name: 'WhatsApp',
    icon: '📱',
    color: '#25d366',
    getShareUrl: ({ url, title, description }) => {
      const text = `${title}${description ? ` - ${description}` : ''} ${url}`
      const params = new URLSearchParams({ text })
      return `https://wa.me/?${params}`
    },
  },
  {
    name: 'Telegram',
    icon: '✈️',
    color: '#0088cc',
    getShareUrl: ({ url, title, description }) => {
      const text = `${title}${description ? ` - ${description}` : ''}`
      const params = new URLSearchParams({ url, text })
      return `https://t.me/share/url?${params}`
    },
  },
  {
    name: 'Email',
    icon: '📧',
    color: '#ea4335',
    getShareUrl: ({ url, title, description }) => {
      const params = new URLSearchParams({
        subject: title,
        body: `${description || title}\n\n${url}`,
      })
      return `mailto:?${params}`
    },
  },
]

// 添加 UTM 參數到 URL
export function addUTMParams(url: string, options: {
  source?: string
  medium?: string
  campaign?: string
  content?: string
  term?: string
}): string {
  const urlObj = new URL(url)
  
  if (options.source) urlObj.searchParams.set('utm_source', options.source)
  if (options.medium) urlObj.searchParams.set('utm_medium', options.medium)
  if (options.campaign) urlObj.searchParams.set('utm_campaign', options.campaign)
  if (options.content) urlObj.searchParams.set('utm_content', options.content)
  if (options.term) urlObj.searchParams.set('utm_term', options.term)
  
  return urlObj.toString()
}

// 創建短鏈
export async function createShortLink(options: {
  url: string
  title?: string
  description?: string
  customSlug?: string
}): Promise<{ shortUrl: string; slug: string } | null> {
  try {
    const response = await fetch('/api/short-links', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(options),
    })

    if (!response.ok) {
      throw new Error('Failed to create short link')
    }

    const data = await response.json()
    return {
      shortUrl: data.shortUrl,
      slug: data.slug,
    }
  } catch (error) {
    console.error('Failed to create short link:', error)
    return null
  }
}

// 記錄分享事件
export async function trackShareEvent(options: {
  platform: string
  url: string
  title: string
  utmSource?: string
  utmMedium?: string
  utmCampaign?: string
}) {
  try {
    await supabase.from('events').insert({
      event_type: 'share_click',
      target_type: 'url',
      target_id: options.url,
      metadata: {
        platform: options.platform,
        title: options.title,
        utm_source: options.utmSource,
        utm_medium: options.utmMedium,
        utm_campaign: options.utmCampaign,
      },
    })
  } catch (error) {
    console.error('Failed to track share event:', error)
  }
}

// 生成分享 URL（帶 UTM 參數）
export function generateShareUrl(
  baseUrl: string,
  platform: string,
  campaign: string = 'share'
): string {
  return addUTMParams(baseUrl, {
    source: platform.toLowerCase(),
    medium: 'social',
    campaign,
    content: 'share_button',
  })
}

// 複製到剪貼板
export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    } else {
      // Fallback for older browsers
      const textArea = document.createElement('textarea')
      textArea.value = text
      textArea.style.position = 'fixed'
      textArea.style.left = '-999999px'
      textArea.style.top = '-999999px'
      document.body.appendChild(textArea)
      textArea.focus()
      textArea.select()
      const success = document.execCommand('copy')
      textArea.remove()
      return success
    }
  } catch (error) {
    console.error('Failed to copy to clipboard:', error)
    return false
  }
}

// 檢測是否為移動設備
export function isMobileDevice(): boolean {
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  )
}

// 原生分享 API（移動設備）
export async function nativeShare(options: ShareOptions): Promise<boolean> {
  if (!navigator.share || !isMobileDevice()) {
    return false
  }

  try {
    await navigator.share({
      title: options.title,
      text: options.description,
      url: options.url,
    })
    return true
  } catch (error) {
    // 用戶取消分享或不支持
    return false
  }
}

// 獲取分享統計
export async function getShareStats(targetId: string, targetType: string = 'url') {
  try {
    const { data, error } = await supabase
      .from('events')
      .select('metadata, created_at')
      .eq('event_type', 'share_click')
      .eq('target_type', targetType)
      .eq('target_id', targetId)
      .order('created_at', { ascending: false })

    if (error) throw error

    const stats = {
      total: data?.length || 0,
      platforms: {} as Record<string, number>,
      recent: data?.slice(0, 10) || [],
    }

    data?.forEach((event) => {
      const platform = event.metadata?.platform || 'unknown'
      stats.platforms[platform] = (stats.platforms[platform] || 0) + 1
    })

    return stats
  } catch (error) {
    console.error('Failed to get share stats:', error)
    return {
      total: 0,
      platforms: {},
      recent: [],
    }
  }
}

// 預設分享選項
export function getDefaultShareOptions(
  type: 'course' | 'chapter' | 'submission',
  data: any
): ShareOptions {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://guitarlearn.com'
  
  switch (type) {
    case 'course':
      return {
        url: `${baseUrl}/courses/${data.slug || data.id}`,
        title: `${data.title} - MAGE Guitar`,
        description: data.description || '專業吉他線上課程',
        image: data.thumbnail_url,
        utmSource: 'course_share',
        utmMedium: 'social',
        utmCampaign: 'course_promotion',
      }
    
    case 'chapter':
      return {
        url: `${baseUrl}/courses/${data.course?.slug}/chapters/${data.slug || data.id}`,
        title: `${data.title} - ${data.course?.title || 'MAGE Guitar'}`,
        description: data.description || '吉他教學章節',
        image: data.thumbnail_url || data.course?.thumbnail_url,
        utmSource: 'chapter_share',
        utmMedium: 'social',
        utmCampaign: 'content_sharing',
      }
    
    case 'submission':
      return {
        url: `${baseUrl}/courses/${data.course?.slug}/works/${data.id}`,
        title: `${data.title} - 學員作品分享`,
        description: `來看看這個精彩的吉他演奏作品！`,
        image: data.thumbnail_url,
        utmSource: 'submission_share',
        utmMedium: 'social',
        utmCampaign: 'community_sharing',
      }
    
    default:
      return {
        url: baseUrl,
        title: 'MAGE Guitar - 專業吉他線上學習平台',
        description: '最專業的吉他線上學習平台',
        utmSource: 'general_share',
        utmMedium: 'social',
        utmCampaign: 'brand_awareness',
      }
  }
}
