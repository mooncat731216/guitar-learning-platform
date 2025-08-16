import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface UserWeeklyStats {
  user_id: string
  email: string
  username: string | null
  full_name: string | null
  study_minutes: number
  completed_chapters: number
  new_achievements: number
  new_bookmarks: number
  completed_tasks: number
  last_course_id: string | null
  last_course_title: string | null
}

interface Achievement {
  name: string
  icon: string
  description: string
}

serve(async (req) => {
  // Handle CORS
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // 建立 Supabase 客戶端 (service role)
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const resendApiKey = Deno.env.get('RESEND_API_KEY')!

    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // 檢查是否為週一或手動觸發
    const today = new Date()
    const isMonday = today.getDay() === 1
    const { manual } = await req.json().catch(() => ({ manual: false }))

    if (!isMonday && !manual) {
      return new Response(
        JSON.stringify({ message: 'Not Monday, skipping digest' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 獲取活躍用戶的週統計
    const { data: userStats, error: statsError } = await supabase
      .from('user_weekly_stats')
      .select('*')

    if (statsError) {
      throw new Error(`Failed to fetch user stats: ${statsError.message}`)
    }

    if (!userStats || userStats.length === 0) {
      return new Response(
        JSON.stringify({ message: 'No active users found' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    let emailsSent = 0
    let emailsFailed = 0

    // 為每個用戶發送週報
    for (const user of userStats as UserWeeklyStats[]) {
      try {
        // 檢查是否已發送過本週的週報
        const weekStart = new Date(today)
        weekStart.setDate(today.getDate() - today.getDay() + 1) // 本週一
        weekStart.setHours(0, 0, 0, 0)

        const { data: lastDigest } = await supabase
          .from('profiles')
          .select('last_digest_sent')
          .eq('id', user.user_id)
          .single()

        if (lastDigest?.last_digest_sent) {
          const lastSent = new Date(lastDigest.last_digest_sent)
          if (lastSent >= weekStart) {
            console.log(`Digest already sent to ${user.email} this week`)
            continue
          }
        }

        // 獲取用戶本週獲得的成就
        const { data: achievements } = await supabase
          .from('user_achievements')
          .select(`
            achievement:achievements(name, icon, description)
          `)
          .eq('user_id', user.user_id)
          .gte('awarded_at', weekStart.toISOString())

        const newAchievements = achievements?.map(a => a.achievement) || []

        // 生成推薦下一課程
        let nextCourseRecommendation = null
        if (user.last_course_id) {
          const { data: nextChapter } = await supabase
            .from('chapters')
            .select('id, title, course:courses(title)')
            .eq('course_id', user.last_course_id)
            .eq('is_published', true)
            .order('order_index', { ascending: true })
            .limit(1)

          if (nextChapter && nextChapter.length > 0) {
            nextCourseRecommendation = {
              chapter_id: nextChapter[0].id,
              chapter_title: nextChapter[0].title,
              course_title: nextChapter[0].course.title,
              deep_link: `${Deno.env.get('SITE_URL')}/courses/${user.last_course_id}/learn?chapter=${nextChapter[0].id}`
            }
          }
        }

        // 生成 Email HTML
        const emailHtml = generateEmailHtml({
          user,
          achievements: newAchievements,
          nextCourse: nextCourseRecommendation
        })

        // 發送 Email
        const emailResponse = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${resendApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: 'GuitarLearn <noreply@guitarlearn.com>',
            to: [user.email],
            subject: `🎸 你的本週學習回顧 - ${user.username || user.full_name || '學員'}`,
            html: emailHtml,
          }),
        })

        if (emailResponse.ok) {
          emailsSent++
          
          // 更新最後發送時間
          await supabase
            .from('profiles')
            .update({ last_digest_sent: new Date().toISOString() })
            .eq('id', user.user_id)

          console.log(`Digest sent to ${user.email}`)
        } else {
          emailsFailed++
          console.error(`Failed to send digest to ${user.email}:`, await emailResponse.text())
        }

        // 避免 rate limiting
        await new Promise(resolve => setTimeout(resolve, 100))

      } catch (error) {
        emailsFailed++
        console.error(`Error sending digest to ${user.email}:`, error)
      }
    }

    return new Response(
      JSON.stringify({
        message: 'Weekly digest completed',
        emails_sent: emailsSent,
        emails_failed: emailsFailed,
        total_users: userStats.length
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('Weekly digest error:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )
  }
})

function generateEmailHtml({ user, achievements, nextCourse }: {
  user: UserWeeklyStats
  achievements: Achievement[]
  nextCourse: any
}): string {
  const displayName = user.username || user.full_name || '學員'
  
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>GuitarLearn 週報</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 0; background-color: #0f0f0f; color: #ffffff; }
    .container { max-width: 600px; margin: 0 auto; background-color: #1a1a1a; }
    .header { background: linear-gradient(135deg, #10b981, #3b82f6); padding: 30px 20px; text-align: center; }
    .header h1 { margin: 0; font-size: 28px; font-weight: bold; }
    .content { padding: 30px 20px; }
    .stat-card { background-color: #2d2d2d; border-radius: 8px; padding: 20px; margin: 15px 0; border-left: 4px solid #10b981; }
    .stat-number { font-size: 32px; font-weight: bold; color: #10b981; margin: 0; }
    .stat-label { color: #9ca3af; margin: 5px 0 0 0; }
    .achievement { background-color: #2d2d2d; border-radius: 8px; padding: 15px; margin: 10px 0; display: flex; align-items: center; }
    .achievement-icon { font-size: 24px; margin-right: 15px; }
    .cta-button { display: inline-block; background: linear-gradient(135deg, #10b981, #3b82f6); color: white; text-decoration: none; padding: 15px 30px; border-radius: 8px; font-weight: bold; margin: 20px 0; }
    .footer { background-color: #0f0f0f; padding: 20px; text-align: center; color: #6b7280; font-size: 14px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🎸 GuitarLearn</h1>
      <p style="margin: 10px 0 0 0; font-size: 18px;">你的本週學習回顧</p>
    </div>
    
    <div class="content">
      <h2>嗨 ${displayName}！</h2>
      <p>這是你本週的學習成果總結：</p>
      
      <div class="stat-card">
        <p class="stat-number">${user.study_minutes}</p>
        <p class="stat-label">學習分鐘數</p>
      </div>
      
      <div class="stat-card">
        <p class="stat-number">${user.completed_chapters}</p>
        <p class="stat-label">完成章節</p>
      </div>
      
      <div class="stat-card">
        <p class="stat-number">${user.completed_tasks}</p>
        <p class="stat-label">完成任務</p>
      </div>
      
      <div class="stat-card">
        <p class="stat-number">${user.new_bookmarks}</p>
        <p class="stat-label">新增書籤</p>
      </div>
      
      ${achievements.length > 0 ? `
      <h3>🏆 本週獲得的成就</h3>
      ${achievements.map(achievement => `
      <div class="achievement">
        <div class="achievement-icon">${achievement.icon}</div>
        <div>
          <strong>${achievement.name}</strong>
          <p style="margin: 5px 0 0 0; color: #9ca3af; font-size: 14px;">${achievement.description}</p>
        </div>
      </div>
      `).join('')}
      ` : ''}
      
      ${nextCourse ? `
      <h3>📚 接下來學習</h3>
      <p>繼續你在「${nextCourse.course_title}」的學習旅程：</p>
      <p><strong>${nextCourse.chapter_title}</strong></p>
      <a href="${nextCourse.deep_link}" class="cta-button">接著練習 →</a>
      ` : `
      <h3>🎯 繼續學習</h3>
      <p>探索更多課程，持續提升你的吉他技巧！</p>
      <a href="${Deno.env.get('SITE_URL')}/courses" class="cta-button">瀏覽課程 →</a>
      `}
      
      <p style="margin-top: 30px; color: #9ca3af;">
        保持練習，每一次的進步都值得慶祝！🎉
      </p>
    </div>
    
    <div class="footer">
      <p>© 2025 GuitarLearn. 如不想收到週報，請到個人設定中關閉。</p>
      <p><a href="${Deno.env.get('SITE_URL')}/profile" style="color: #10b981;">管理偏好設定</a></p>
    </div>
  </div>
</body>
</html>
  `
}
