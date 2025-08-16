import { redirect } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { cookies } from 'next/headers'

interface ReferralPageProps {
  params: { code: string }
  searchParams: { [key: string]: string | string[] | undefined }
}

export default async function ReferralPage({ 
  params, 
  searchParams 
}: ReferralPageProps) {
  const { code } = params

  try {
    // 獲取推薦碼資訊
    const { data: referralCode, error } = await supabase
      .from('referral_codes')
      .select(`
        *,
        user:auth.users!referral_codes_user_id_fkey(
          id,
          profiles(username, full_name, avatar_url)
        )
      `)
      .eq('code', code)
      .eq('is_active', true)
      .single()

    if (error || !referralCode) {
      redirect('/')
    }

    // 記錄推薦訪問
    const cookieStore = cookies()
    const userAgent = cookieStore.get('user-agent')?.value || ''
    const ipAddress = cookieStore.get('x-forwarded-for')?.value || 
                     cookieStore.get('x-real-ip')?.value || 
                     'unknown'

    // 生成 IP 哈希（簡單版本）
    const ipHash = Buffer.from(ipAddress).toString('base64').slice(0, 16)

    // 記錄訪問（不阻塞重定向）
    supabase
      .from('referral_visits')
      .insert({
        ref_code: code,
        ip_hash: ipHash,
        user_agent: userAgent,
        referer: searchParams.ref as string || null,
      })
      .then(() => {
        console.log('Referral visit recorded')
      })
      .catch((error) => {
        console.error('Failed to record referral visit:', error)
      })

    // 設置推薦 cookie（30天有效）
    const cookieOptions = {
      maxAge: 30 * 24 * 60 * 60, // 30 days
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax' as const,
    }

    // 構建目標 URL
    const targetUrl = new URL('/pricing', process.env.NEXT_PUBLIC_APP_URL!)
    
    // 添加推薦參數
    targetUrl.searchParams.set('ref', code)
    targetUrl.searchParams.set('utm_source', 'referral')
    targetUrl.searchParams.set('utm_medium', 'link')
    targetUrl.searchParams.set('utm_campaign', 'friend_referral')
    targetUrl.searchParams.set('utm_content', code)

    // 保留其他查詢參數
    Object.entries(searchParams).forEach(([key, value]) => {
      if (typeof value === 'string' && key !== 'ref') {
        targetUrl.searchParams.set(key, value)
      }
    })

    // 重定向到訂閱頁面
    redirect(targetUrl.toString())

  } catch (error) {
    console.error('Referral redirect error:', error)
    redirect('/')
  }
}

// 生成元數據
export async function generateMetadata({ params }: { params: { code: string } }) {
  try {
    const { data: referralCode } = await supabase
      .from('referral_codes')
      .select(`
        *,
        user:auth.users!referral_codes_user_id_fkey(
          profiles(username, full_name)
        )
      `)
      .eq('code', params.code)
      .eq('is_active', true)
      .single()

    if (!referralCode) {
      return {
        title: 'MAGE Guitar - 專業吉他線上學習平台',
        description: '最專業的吉他線上學習平台'
      }
    }

    const referrerName = referralCode.user?.profiles?.username || 
                        referralCode.user?.profiles?.full_name || 
                        '朋友'

    return {
      title: `${referrerName} 邀請你加入 MAGE Guitar`,
      description: `${referrerName} 推薦你使用 MAGE Guitar 學習吉他，立即享受新用戶優惠！`,
      openGraph: {
        title: `${referrerName} 邀請你加入 MAGE Guitar`,
        description: `${referrerName} 推薦你使用 MAGE Guitar 學習吉他，立即享受新用戶優惠！`,
        images: [
          {
            url: '/og-referral.jpg',
            width: 1200,
            height: 630,
            alt: 'MAGE Guitar 推薦邀請',
          },
        ],
      },
    }
  } catch {
    return {
      title: 'MAGE Guitar - 專業吉他線上學習平台',
      description: '最專業的吉他線上學習平台'
    }
  }
}
