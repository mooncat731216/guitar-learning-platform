import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface EmailTemplate {
  subject: string
  html: string
  type: 'welcome' | 'activation' | 'trial_reminder' | 'winback'
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const resendApiKey = Deno.env.get('RESEND_API_KEY')!
    const siteUrl = Deno.env.get('SITE_URL') || 'https://guitarlearn.com'

    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // 獲取需要發送 Email 的用戶
    const now = new Date()
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000)
    const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000)
    const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000)

    let emailsSent = 0
    let emailsFailed = 0

    // 1. 歡迎 Email（註冊後立即發送）
    const { data: newUsers } = await supabase
      .from('profiles')
      .select(`
        id,
        email_opt_in,
        created_at,
        user:auth.users!profiles_id_fkey(email)
      `)
      .eq('email_opt_in', true)
      .gte('created_at', oneDayAgo.toISOString())
      .is('welcome_email_sent', null)

    for (const user of newUsers || []) {
      try {
        const template = generateWelcomeEmail(user, siteUrl)
        await sendEmail(user.user.email, template, resendApiKey)
        
        await supabase
          .from('profiles')
          .update({ welcome_email_sent: now.toISOString() })
          .eq('id', user.id)

        emailsSent++
      } catch (error) {
        console.error(`Failed to send welcome email to ${user.user.email}:`, error)
        emailsFailed++
      }
    }

    // 2. 激活提醒（註冊24小時後未開始學習）
    const { data: inactiveUsers } = await supabase
      .from('profiles')
      .select(`
        id,
        email_opt_in,
        created_at,
        user:auth.users!profiles_id_fkey(email)
      `)
      .eq('email_opt_in', true)
      .lte('created_at', oneDayAgo.toISOString())
      .gte('created_at', threeDaysAgo.toISOString())
      .is('activation_email_sent', null)

    for (const user of inactiveUsers || []) {
      // 檢查是否有學習活動
      const { data: hasActivity } = await supabase
        .from('events')
        .select('id')
        .eq('user_id', user.id)
        .in('event_type', ['course_view', 'video_play'])
        .limit(1)

      if (!hasActivity || hasActivity.length === 0) {
        try {
          const template = generateActivationEmail(user, siteUrl)
          await sendEmail(user.user.email, template, resendApiKey)
          
          await supabase
            .from('profiles')
            .update({ activation_email_sent: now.toISOString() })
            .eq('id', user.id)

          emailsSent++
        } catch (error) {
          console.error(`Failed to send activation email to ${user.user.email}:`, error)
          emailsFailed++
        }
      }
    }

    // 3. 訂閱提醒（有學習活動但未訂閱）
    const { data: trialUsers } = await supabase
      .from('profiles')
      .select(`
        id,
        email_opt_in,
        created_at,
        user:auth.users!profiles_id_fkey(email)
      `)
      .eq('email_opt_in', true)
      .lte('created_at', threeDaysAgo.toISOString())
      .is('trial_reminder_sent', null)

    for (const user of trialUsers || []) {
      // 檢查是否有學習活動但無訂閱
      const { data: hasActivity } = await supabase
        .from('events')
        .select('id')
        .eq('user_id', user.id)
        .in('event_type', ['course_view', 'video_play'])
        .limit(1)

      const { data: hasSubscription } = await supabase
        .from('subscriptions')
        .select('id')
        .eq('user_id', user.id)
        .eq('status', 'active')
        .limit(1)

      if (hasActivity && hasActivity.length > 0 && (!hasSubscription || hasSubscription.length === 0)) {
        try {
          const template = generateTrialReminderEmail(user, siteUrl)
          await sendEmail(user.user.email, template, resendApiKey)
          
          await supabase
            .from('profiles')
            .update({ trial_reminder_sent: now.toISOString() })
            .eq('id', user.id)

          emailsSent++
        } catch (error) {
          console.error(`Failed to send trial reminder to ${user.user.email}:`, error)
          emailsFailed++
        }
      }
    }

    // 4. Winback Email（取消訂閱14天後）
    const { data: cancelledUsers } = await supabase
      .from('subscriptions')
      .select(`
        user_id,
        cancelled_at,
        user:auth.users!subscriptions_user_id_fkey(
          email,
          profiles(email_opt_in, winback_email_sent)
        )
      `)
      .eq('status', 'cancelled')
      .lte('cancelled_at', fourteenDaysAgo.toISOString())
      .eq('user.profiles.email_opt_in', true)
      .is('user.profiles.winback_email_sent', null)

    for (const subscription of cancelledUsers || []) {
      try {
        const template = generateWinbackEmail(subscription, siteUrl)
        await sendEmail(subscription.user.email, template, resendApiKey)
        
        await supabase
          .from('profiles')
          .update({ winback_email_sent: now.toISOString() })
          .eq('id', subscription.user_id)

        emailsSent++
      } catch (error) {
        console.error(`Failed to send winback email to ${subscription.user.email}:`, error)
        emailsFailed++
      }
    }

    return new Response(
      JSON.stringify({
        message: 'Onboarding emails processed',
        emails_sent: emailsSent,
        emails_failed: emailsFailed,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('Onboarding emails error:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )
  }
})

async function sendEmail(to: string, template: EmailTemplate, apiKey: string) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'MAGE Guitar <noreply@guitarlearn.com>',
      to: [to],
      subject: template.subject,
      html: template.html,
    }),
  })

  if (!response.ok) {
    throw new Error(`Email send failed: ${await response.text()}`)
  }

  return response.json()
}

function generateWelcomeEmail(user: any, siteUrl: string): EmailTemplate {
  return {
    subject: '🎸 歡迎加入 MAGE Guitar！開始你的吉他學習之旅',
    type: 'welcome',
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>歡迎加入 MAGE Guitar</title>
</head>
<body style="font-family: Arial, sans-serif; background-color: #0f0f0f; color: #ffffff; margin: 0; padding: 20px;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #1a1a1a; border-radius: 8px; overflow: hidden;">
    <div style="background: linear-gradient(135deg, #10b981, #3b82f6); padding: 30px; text-align: center;">
      <h1 style="margin: 0; font-size: 28px;">🎸 歡迎加入 MAGE Guitar！</h1>
    </div>
    
    <div style="padding: 30px;">
      <h2 style="color: #10b981;">開始你的吉他學習之旅</h2>
      <p>感謝你加入 MAGE Guitar 大家庭！我們很興奮能陪伴你踏上吉他學習的旅程。</p>
      
      <h3>接下來你可以：</h3>
      <ul>
        <li>🎯 瀏覽我們的免費課程</li>
        <li>📚 查看學習路徑規劃</li>
        <li>🎵 觀看其他學員的精彩作品</li>
        <li>💡 使用我們的練習工具</li>
      </ul>
      
      <div style="text-align: center; margin: 30px 0;">
        <a href="${siteUrl}/courses" style="display: inline-block; background: linear-gradient(135deg, #10b981, #3b82f6); color: white; text-decoration: none; padding: 15px 30px; border-radius: 8px; font-weight: bold;">
          開始學習 →
        </a>
      </div>
      
      <p style="color: #9ca3af; font-size: 14px;">
        有任何問題嗎？隨時聯繫我們的客服團隊，我們很樂意幫助你！
      </p>
    </div>
  </div>
</body>
</html>
    `
  }
}

function generateActivationEmail(user: any, siteUrl: string): EmailTemplate {
  return {
    subject: '🎸 還沒開始學習嗎？你的吉他正在等你！',
    type: 'activation',
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>開始你的吉他學習</title>
</head>
<body style="font-family: Arial, sans-serif; background-color: #0f0f0f; color: #ffffff; margin: 0; padding: 20px;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #1a1a1a; border-radius: 8px; overflow: hidden;">
    <div style="background: linear-gradient(135deg, #f59e0b, #ef4444); padding: 30px; text-align: center;">
      <h1 style="margin: 0; font-size: 28px;">🎸 你的吉他正在等你！</h1>
    </div>
    
    <div style="padding: 30px;">
      <p>我們注意到你還沒有開始學習課程。別擔心，每個人都有自己的節奏！</p>
      
      <h3>為什麼現在是開始的好時機：</h3>
      <ul>
        <li>🎯 只需要每天15分鐘</li>
        <li>📱 隨時隨地都能學習</li>
        <li>🎵 從零基礎到進階都有課程</li>
        <li>👥 加入活躍的學習社群</li>
      </ul>
      
      <div style="text-align: center; margin: 30px 0;">
        <a href="${siteUrl}/courses?utm_source=activation_email" style="display: inline-block; background: linear-gradient(135deg, #f59e0b, #ef4444); color: white; text-decoration: none; padding: 15px 30px; border-radius: 8px; font-weight: bold;">
          立即開始學習 →
        </a>
      </div>
      
      <p style="color: #9ca3af; font-size: 14px;">
        記住：最好的學習時間就是現在！
      </p>
    </div>
  </div>
</body>
</html>
    `
  }
}

function generateTrialReminderEmail(user: any, siteUrl: string): EmailTemplate {
  return {
    subject: '🎸 升級訂閱，解鎖完整學習體驗！',
    type: 'trial_reminder',
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>升級你的學習體驗</title>
</head>
<body style="font-family: Arial, sans-serif; background-color: #0f0f0f; color: #ffffff; margin: 0; padding: 20px;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #1a1a1a; border-radius: 8px; overflow: hidden;">
    <div style="background: linear-gradient(135deg, #8b5cf6, #06b6d4); padding: 30px; text-align: center;">
      <h1 style="margin: 0; font-size: 28px;">🎸 準備好進階了嗎？</h1>
    </div>
    
    <div style="padding: 30px;">
      <p>我們看到你已經開始學習了，太棒了！現在是時候解鎖完整的學習體驗。</p>
      
      <h3>訂閱會員專享：</h3>
      <ul>
        <li>🎯 完整課程內容無限制觀看</li>
        <li>📚 下載教材和樂譜</li>
        <li>🎵 上傳作品獲得老師指導</li>
        <li>🏆 解鎖成就系統和學習統計</li>
        <li>💬 專屬會員社群</li>
      </ul>
      
      <div style="background-color: #10b981; padding: 20px; border-radius: 8px; margin: 20px 0; text-align: center;">
        <h3 style="margin: 0 0 10px 0;">限時優惠</h3>
        <p style="margin: 0; font-size: 18px;">首月享 8 折優惠！</p>
      </div>
      
      <div style="text-align: center; margin: 30px 0;">
        <a href="${siteUrl}/pricing?utm_source=trial_reminder" style="display: inline-block; background: linear-gradient(135deg, #8b5cf6, #06b6d4); color: white; text-decoration: none; padding: 15px 30px; border-radius: 8px; font-weight: bold;">
          立即升級 →
        </a>
      </div>
    </div>
  </div>
</body>
</html>
    `
  }
}

function generateWinbackEmail(subscription: any, siteUrl: string): EmailTemplate {
  return {
    subject: '🎸 我們想念你！回來繼續你的吉他之旅',
    type: 'winback',
    html: `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>回來繼續學習</title>
</head>
<body style="font-family: Arial, sans-serif; background-color: #0f0f0f; color: #ffffff; margin: 0; padding: 20px;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #1a1a1a; border-radius: 8px; overflow: hidden;">
    <div style="background: linear-gradient(135deg, #ec4899, #8b5cf6); padding: 30px; text-align: center;">
      <h1 style="margin: 0; font-size: 28px;">🎸 我們想念你！</h1>
    </div>
    
    <div style="padding: 30px;">
      <p>你的吉他學習之旅暫停了一段時間，但永遠不會太遲重新開始！</p>
      
      <h3>最近我們新增了：</h3>
      <ul>
        <li>🎯 全新的進階課程</li>
        <li>📚 AI 練習助手</li>
        <li>🎵 更多學員作品分享</li>
        <li>🏆 改進的成就系統</li>
      </ul>
      
      <div style="background-color: #ef4444; padding: 20px; border-radius: 8px; margin: 20px 0; text-align: center;">
        <h3 style="margin: 0 0 10px 0;">特別回歸優惠</h3>
        <p style="margin: 0; font-size: 18px;">前3個月享 5 折優惠！</p>
        <p style="margin: 5px 0 0 0; font-size: 14px; opacity: 0.8;">使用優惠碼：WELCOME_BACK</p>
      </div>
      
      <div style="text-align: center; margin: 30px 0;">
        <a href="${siteUrl}/pricing?utm_source=winback_email&promo=WELCOME_BACK" style="display: inline-block; background: linear-gradient(135deg, #ec4899, #8b5cf6); color: white; text-decoration: none; padding: 15px 30px; border-radius: 8px; font-weight: bold;">
          重新開始學習 →
        </a>
      </div>
      
      <p style="color: #9ca3af; font-size: 14px;">
        你的學習進度都還在，隨時可以從上次停下的地方繼續！
      </p>
    </div>
  </div>
</body>
</html>
    `
  }
}
