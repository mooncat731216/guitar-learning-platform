import { redirect } from 'next/navigation'
import { supabase } from '@/lib/supabase'

interface ShortLinkPageProps {
  params: { slug: string }
  searchParams: { [key: string]: string | string[] | undefined }
}

export default async function ShortLinkPage({ 
  params, 
  searchParams 
}: ShortLinkPageProps) {
  const { slug } = params

  try {
    // 獲取短鏈資訊
    const { data: shortLink, error } = await supabase
      .from('short_links')
      .select('*')
      .eq('slug', slug)
      .eq('is_active', true)
      .single()

    if (error || !shortLink) {
      redirect('/404')
    }

    // 檢查是否過期
    if (shortLink.expires_at && new Date(shortLink.expires_at) < new Date()) {
      redirect('/404')
    }

    // 構建目標 URL，保留查詢參數
    const targetUrl = new URL(shortLink.url)
    
    // 添加 UTM 參數
    Object.entries(searchParams).forEach(([key, value]) => {
      if (typeof value === 'string') {
        targetUrl.searchParams.set(key, value)
      }
    })

    // 如果沒有 UTM 參數，添加預設的
    if (!targetUrl.searchParams.has('utm_source')) {
      targetUrl.searchParams.set('utm_source', 'short_link')
      targetUrl.searchParams.set('utm_medium', 'link')
      targetUrl.searchParams.set('utm_campaign', 'share')
    }

    // 記錄點擊（在客戶端進行，避免阻塞重定向）
    // 這裡我們直接重定向，點擊記錄將在客戶端 JavaScript 中處理

    redirect(targetUrl.toString())

  } catch (error) {
    console.error('Short link redirect error:', error)
    redirect('/404')
  }
}

// 生成元數據
export async function generateMetadata({ params }: { params: { slug: string } }) {
  try {
    const { data: shortLink } = await supabase
      .from('short_links')
      .select('title, description, url')
      .eq('slug', params.slug)
      .eq('is_active', true)
      .single()

    if (!shortLink) {
      return {
        title: '頁面不存在',
        description: '您訪問的短鏈不存在或已失效'
      }
    }

    return {
      title: shortLink.title || 'MAGE Guitar',
      description: shortLink.description || '專業吉他線上學習平台',
      robots: {
        index: false,
        follow: false,
      },
    }
  } catch {
    return {
      title: '頁面不存在',
      description: '您訪問的短鏈不存在或已失效'
    }
  }
}
