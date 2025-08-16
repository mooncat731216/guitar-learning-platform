import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface SubmitRequest {
  courseId: string
  lessonId?: string
  youtubeUrl: string
  title?: string
  note?: string
}

interface YouTubeVideoInfo {
  videoId: string
  title?: string
  thumbnail?: string
}

// Rate limiting storage (in-memory for simplicity)
const rateLimitStore = new Map<string, { count: number; resetTime: number }>()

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

    // Rate limiting
    const clientIp = req.headers.get('x-forwarded-for') || 'unknown'
    const rateLimitKey = `${user.id}:${clientIp}`
    const now = Date.now()
    const rateLimitPerMinute = parseInt(Deno.env.get('RATE_LIMIT_PER_MINUTE') || '10')
    
    const currentLimit = rateLimitStore.get(rateLimitKey)
    if (currentLimit) {
      if (now < currentLimit.resetTime) {
        if (currentLimit.count >= rateLimitPerMinute) {
          return new Response(
            JSON.stringify({ error: 'Rate limit exceeded. Please try again later.' }),
            {
              status: 429,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            }
          )
        }
        currentLimit.count++
      } else {
        // Reset counter
        rateLimitStore.set(rateLimitKey, { count: 1, resetTime: now + 60000 })
      }
    } else {
      rateLimitStore.set(rateLimitKey, { count: 1, resetTime: now + 60000 })
    }

    // 解析請求體
    const { courseId, lessonId, youtubeUrl, title, note }: SubmitRequest = await req.json()

    if (!courseId || !youtubeUrl) {
      return new Response(
        JSON.stringify({ error: 'Missing required parameters' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    // 驗證和解析 YouTube URL
    const videoInfo = await parseAndValidateYouTubeUrl(youtubeUrl)
    if (!videoInfo) {
      return new Response(
        JSON.stringify({ error: 'Invalid YouTube URL' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    // 驗證文字內容
    const finalTitle = title || videoInfo.title || `YouTube Video ${videoInfo.videoId}`
    const titleValidation = validateText(finalTitle, 200)
    if (!titleValidation.isValid) {
      return new Response(
        JSON.stringify({ error: `Title validation failed: ${titleValidation.error}` }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    let finalNote = ''
    if (note) {
      const noteValidation = validateText(note, 1000)
      if (!noteValidation.isValid) {
        return new Response(
          JSON.stringify({ error: `Note validation failed: ${noteValidation.error}` }),
          {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          }
        )
      }
      finalNote = noteValidation.cleanText
    }

    // 檢查重複投稿（同一用戶 + 課程/章節 + 影片ID）
    const duplicateCheck = await supabaseClient
      .from('submissions')
      .select('id')
      .eq('author_id', user.id)
      .eq('course_id', courseId)
      .eq('youtube_video_id', videoInfo.videoId)

    if (lessonId) {
      duplicateCheck.eq('lesson_id', lessonId)
    }

    const { data: existingSubmission } = await duplicateCheck.single()

    if (existingSubmission) {
      return new Response(
        JSON.stringify({ error: 'You have already submitted this video for this lesson' }),
        {
          status: 409,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    // 檢查用戶是否被冷卻中（連續被退回3次）
    const { data: recentRejections } = await supabaseClient
      .from('submissions')
      .select('id, created_at')
      .eq('author_id', user.id)
      .eq('status', 'rejected')
      .gte('created_at', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()) // 7天內
      .order('created_at', { ascending: false })
      .limit(3)

    if (recentRejections && recentRejections.length >= 3) {
      const lastRejection = new Date(recentRejections[0].created_at)
      const cooldownEnd = new Date(lastRejection.getTime() + 24 * 60 * 60 * 1000) // 24小時冷卻
      
      if (new Date() < cooldownEnd) {
        return new Response(
          JSON.stringify({ 
            error: 'You are in cooldown period due to recent rejections. Please try again later.',
            cooldownEnd: cooldownEnd.toISOString()
          }),
          {
            status: 429,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          }
        )
      }
    }

    // 建立投稿記錄
    const { data: submission, error: insertError } = await supabaseClient
      .from('submissions')
      .insert({
        author_id: user.id,
        course_id: courseId,
        lesson_id: lessonId || null,
        youtube_url: youtubeUrl,
        youtube_video_id: videoInfo.videoId,
        title: titleValidation.cleanText,
        description: finalNote,
        thumbnail_url: videoInfo.thumbnail,
        status: 'pending'
      })
      .select('id')
      .single()

    if (insertError) {
      console.error('Failed to create submission:', insertError)
      return new Response(
        JSON.stringify({ error: 'Failed to create submission' }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    return new Response(
      JSON.stringify({ id: submission.id }),
      {
        status: 201,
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

// Helper functions
async function parseAndValidateYouTubeUrl(url: string): Promise<YouTubeVideoInfo | null> {
  try {
    const u = new URL(url)
    let videoId: string | null = null
    
    // youtube.com 格式
    if (u.hostname.includes('youtube.com')) {
      videoId = u.searchParams.get('v')
    }
    // youtu.be 格式
    else if (u.hostname === 'youtu.be') {
      videoId = u.pathname.slice(1)
    }
    
    if (!videoId || videoId.length !== 11) {
      return null
    }

    // 嘗試獲取影片資訊
    try {
      const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`
      const response = await fetch(oembedUrl)
      
      if (response.ok) {
        const data = await response.json()
        return {
          videoId,
          title: data.title,
          thumbnail: data.thumbnail_url || `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`
        }
      }
    } catch (e) {
      console.warn('Failed to fetch oEmbed data:', e)
    }

    // 回退到基本資訊
    return {
      videoId,
      title: `YouTube Video ${videoId}`,
      thumbnail: `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`
    }
  } catch {
    return null
  }
}

function validateText(text: string, maxLength: number): { isValid: boolean; cleanText: string; error?: string } {
  const cleanText = text.trim().replace(/\s+/g, ' ')
  
  if (cleanText.length === 0) {
    return { isValid: false, cleanText: '', error: 'Content cannot be empty' }
  }
  
  if (cleanText.length > maxLength) {
    return { isValid: false, cleanText, error: `Content too long (max ${maxLength} characters)` }
  }
  
  // 基本髒話檢查
  const blockedWords = ['幹', '靠', '操', '屌', '婊', '賤', 'fuck', 'shit', 'damn', 'bitch']
  const lowerText = cleanText.toLowerCase()
  
  if (blockedWords.some(word => lowerText.includes(word.toLowerCase()))) {
    return { isValid: false, cleanText, error: 'Content contains inappropriate language' }
  }
  
  return { isValid: true, cleanText }
}
