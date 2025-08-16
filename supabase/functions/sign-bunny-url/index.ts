import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface RequestBody {
  courseId: string
  lessonId?: string
  videoPath: string
}

interface ResponseBody {
  url?: string
  error?: string
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // 建立 Supabase 客戶端
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        global: {
          headers: { Authorization: req.headers.get('Authorization')! },
        },
      }
    )

    // 驗證用戶身份
    const {
      data: { user },
      error: authError,
    } = await supabaseClient.auth.getUser()

    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    // 解析請求體
    const { courseId, lessonId, videoPath, deviceHash, deviceInfo }: RequestBody & {
      deviceHash?: string
      deviceInfo?: any
    } = await req.json()

    if (!courseId || !videoPath) {
      return new Response(
        JSON.stringify({ error: 'Missing required parameters' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    // 播放保護檢查
    if (deviceHash) {
      const clientIP = req.headers.get('x-forwarded-for') ||
                      req.headers.get('x-real-ip') ||
                      'unknown'
      const userAgent = req.headers.get('user-agent') || 'unknown'

      const { data: sessionCheck, error: sessionError } = await supabaseClient
        .rpc('check_playback_session', {
          p_device_hash: deviceHash,
          p_device_info: deviceInfo || {},
          p_ip_address: clientIP,
          p_user_agent: userAgent
        })

      if (sessionError) {
        console.error('Session check error:', sessionError)
      } else if (sessionCheck && !sessionCheck.allowed) {
        return new Response(
          JSON.stringify({
            error: 'Playback blocked',
            reason: sessionCheck.reason,
            message: sessionCheck.message || '播放被阻止',
            retry_after: sessionCheck.retry_after
          }),
          {
            status: 403,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          }
        )
      }
    }

    // 檢查用戶訂閱狀態和權限
    const { data: subscription } = await supabaseClient
      .from('user_subscriptions')
      .select('plan_id, status, current_period_end')
      .eq('user_id', user.id)
      .single()

    // 如果沒有有效訂閱，檢查是否為免費內容
    if (!subscription || 
        subscription.status !== 'active' || 
        (subscription.current_period_end && new Date(subscription.current_period_end) < new Date())) {
      
      // 檢查是否為免費課程/章節
      const { data: chapter } = await supabaseClient
        .from('chapters')
        .select('is_free')
        .eq('id', lessonId || '')
        .single()

      if (!chapter?.is_free) {
        return new Response(
          JSON.stringify({ error: 'Subscription required' }),
          {
            status: 403,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          }
        )
      }
    } else {
      // 有訂閱的情況下，檢查課程權限
      const { data: entitlements } = await supabaseClient
        .from('entitlements')
        .select('tag')
        .eq('plan_id', subscription.plan_id)

      const { data: courseTags } = await supabaseClient
        .from('course_tags')
        .select('tag')
        .eq('course_id', courseId)

      if (!entitlements || !courseTags) {
        return new Response(
          JSON.stringify({ error: 'Failed to check permissions' }),
          {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          }
        )
      }

      // 檢查是否有權限標籤匹配
      const userTags = entitlements.map(e => e.tag)
      const courseTagsList = courseTags.map(t => t.tag)
      const hasAccess = courseTagsList.some(tag => userTags.includes(tag))

      if (!hasAccess) {
        return new Response(
          JSON.stringify({ error: 'Insufficient permissions' }),
          {
            status: 403,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          }
        )
      }
    }

    // 生成 Bunny CDN 簽名 URL
    const signedUrl = await generateBunnySignedUrl(videoPath)

    return new Response(
      JSON.stringify({ url: signedUrl }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    )

  } catch (error) {
    console.error('Edge function error:', error)
    return new Response(
      JSON.stringify({ error: 'Internal server error' }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    )
  }
})

async function generateBunnySignedUrl(videoPath: string): Promise<string> {
  const signingKey = Deno.env.get('BUNNY_SIGNING_KEY')
  const baseUrl = Deno.env.get('BUNNY_BASE_URL')

  if (!signingKey || !baseUrl) {
    throw new Error('Bunny CDN configuration missing')
  }

  // 設定 URL 有效期（5分鐘）
  const expirationTime = Math.floor(Date.now() / 1000) + (5 * 60)

  // 建立要簽名的字串
  const stringToSign = `${signingKey}${videoPath}${expirationTime}`

  // 使用 SHA-256 生成簽名
  const encoder = new TextEncoder()
  const data = encoder.encode(stringToSign)

  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('')

  // 建構最終的簽名 URL
  const signedUrl = `${baseUrl}${videoPath}?token=${hashHex}&expires=${expirationTime}`
  return signedUrl
}

/* To invoke locally:

  1. Run `supabase start` (see: https://supabase.com/docs/reference/cli/supabase-start)
  2. Make an HTTP request:

  curl -i --location --request POST 'http://127.0.0.1:54321/functions/v1/sign-bunny-url' \
    --header 'Authorization: Bearer [YOUR_ANON_KEY]' \
    --header 'Content-Type: application/json' \
    --data '{"courseId":"uuid","videoPath":"/path/to/video.mp4"}'

*/
