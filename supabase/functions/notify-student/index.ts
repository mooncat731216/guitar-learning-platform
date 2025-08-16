import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface NotifyStudentRequest {
  type: 'grade_summary' | 'revision_reminder' | 'custom'
  submissionId?: number
  revisionId?: number
  customMessage?: {
    title: string
    content: string
    studentId: string
  }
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

    const requestData: NotifyStudentRequest = await req.json()
    const { type, submissionId, revisionId, customMessage } = requestData

    let emailsSent = 0

    if (type === 'grade_summary' && submissionId) {
      // 發送評分摘要 Email
      const { data: submissionData } = await supabase
        .from('submissions')
        .select(`
          id,
          title,
          author_id,
          course_id,
          author:profiles!submissions_author_id_fkey(
            username,
            full_name
          ),
          course:courses!submissions_course_id_fkey(
            title,
            slug
          ),
          score:submission_scores(
            total_score,
            max_score,
            percentage,
            feedback,
            strengths,
            improvements,
            graded_at,
            grader:auth.users!submission_scores_graded_by_fkey(
              profiles(username, full_name)
            )
          ),
          comments:submission_time_comments(
            t_sec,
            content,
            created_at,
            author:auth.users!submission_time_comments_author_id_fkey(
              profiles(username, full_name)
            )
          )
        `)
        .eq('id', submissionId)
        .single()

      if (submissionData && submissionData.score) {
        const { data: userEmail } = await supabase
          .from('auth.users')
          .select('email')
          .eq('id', submissionData.author_id)
          .single()

        if (userEmail) {
          const emailHtml = generateGradeSummaryEmail(submissionData, siteUrl)
          await sendEmail(userEmail.email, {
            subject: `🎸 你的作品「${submissionData.title}」評分結果`,
            html: emailHtml,
          }, resendApiKey)
          emailsSent++
        }
      }
    }

    if (type === 'revision_reminder' && revisionId) {
      // 發送重交提醒 Email
      const { data: revisionData } = await supabase
        .from('submission_revisions')
        .select(`
          id,
          reason,
          detailed_feedback,
          focus_areas,
          a_sec,
          b_sec,
          due_date,
          priority,
          submission:submissions!submission_revisions_submission_id_fkey(
            id,
            title,
            author_id,
            course:courses!submissions_course_id_fkey(
              title,
              slug
            ),
            author:profiles!submissions_author_id_fkey(
              username,
              full_name
            )
          ),
          teacher:auth.users!submission_revisions_requested_by_fkey(
            profiles(username, full_name)
          )
        `)
        .eq('id', revisionId)
        .single()

      if (revisionData && revisionData.submission) {
        const { data: userEmail } = await supabase
          .from('auth.users')
          .select('email')
          .eq('id', revisionData.submission.author_id)
          .single()

        if (userEmail) {
          const emailHtml = generateRevisionReminderEmail(revisionData, siteUrl)
          await sendEmail(userEmail.email, {
            subject: `🎸 老師建議重新練習：${revisionData.submission.title}`,
            html: emailHtml,
          }, resendApiKey)
          emailsSent++
        }
      }
    }

    if (type === 'custom' && customMessage) {
      // 發送自定義訊息
      const { data: userEmail } = await supabase
        .from('auth.users')
        .select('email')
        .eq('id', customMessage.studentId)
        .single()

      if (userEmail) {
        const emailHtml = generateCustomEmail(customMessage, siteUrl)
        await sendEmail(userEmail.email, {
          subject: customMessage.title,
          html: emailHtml,
        }, resendApiKey)
        emailsSent++
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        emails_sent: emailsSent,
        message: `Successfully sent ${emailsSent} notification email(s)`,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('Notify student error:', error)
    return new Response(
      JSON.stringify({ error: 'Internal server error', details: error.message }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )
  }
})

async function sendEmail(to: string, template: { subject: string; html: string }, apiKey: string) {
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

function generateGradeSummaryEmail(submission: any, siteUrl: string): string {
  const score = submission.score[0]
  const graderName = score.grader?.profiles?.username || score.grader?.profiles?.full_name || '老師'
  const studentName = submission.author?.username || submission.author?.full_name || '同學'
  
  const timeComments = submission.comments
    .sort((a: any, b: any) => a.t_sec - b.t_sec)
    .map((comment: any) => {
      const minutes = Math.floor(comment.t_sec / 60)
      const seconds = comment.t_sec % 60
      const timeStr = `${minutes}:${seconds.toString().padStart(2, '0')}`
      const authorName = comment.author?.profiles?.username || comment.author?.profiles?.full_name || '老師'
      
      return `
        <div style="margin: 10px 0; padding: 10px; background-color: #2d2d2d; border-radius: 6px;">
          <div style="color: #10b981; font-weight: bold; margin-bottom: 5px;">
            ${timeStr} - ${authorName}
          </div>
          <div style="color: #e5e7eb;">${comment.content}</div>
        </div>
      `
    }).join('')

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>作品評分結果</title>
</head>
<body style="font-family: Arial, sans-serif; background-color: #0f0f0f; color: #ffffff; margin: 0; padding: 20px;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #1a1a1a; border-radius: 8px; overflow: hidden;">
    <div style="background: linear-gradient(135deg, #10b981, #3b82f6); padding: 30px; text-align: center;">
      <h1 style="margin: 0; font-size: 28px;">🎸 作品評分結果</h1>
    </div>
    
    <div style="padding: 30px;">
      <h2 style="color: #10b981;">嗨 ${studentName}！</h2>
      <p>你的作品「<strong>${submission.title}</strong>」已經收到 ${graderName} 的詳細評分。</p>
      
      <div style="background-color: #10b981; padding: 20px; border-radius: 8px; margin: 20px 0; text-align: center;">
        <h3 style="margin: 0 0 10px 0; color: #000;">總分</h3>
        <div style="font-size: 36px; font-weight: bold; color: #000;">
          ${score.percentage.toFixed(1)}%
        </div>
        <div style="color: #000; opacity: 0.8;">
          ${score.total_score} / ${score.max_score} 分
        </div>
      </div>
      
      ${score.feedback ? `
      <h3>老師回饋</h3>
      <div style="background-color: #2d2d2d; padding: 15px; border-radius: 6px; margin: 15px 0;">
        <p style="margin: 0; line-height: 1.6;">${score.feedback}</p>
      </div>
      ` : ''}
      
      ${score.strengths && score.strengths.length > 0 ? `
      <h3 style="color: #10b981;">👍 優點</h3>
      <ul style="color: #e5e7eb;">
        ${score.strengths.map((strength: string) => `<li>${strength}</li>`).join('')}
      </ul>
      ` : ''}
      
      ${score.improvements && score.improvements.length > 0 ? `
      <h3 style="color: #f59e0b;">💡 改進建議</h3>
      <ul style="color: #e5e7eb;">
        ${score.improvements.map((improvement: string) => `<li>${improvement}</li>`).join('')}
      </ul>
      ` : ''}
      
      ${timeComments ? `
      <h3>時間點評論</h3>
      <div style="margin: 15px 0;">
        ${timeComments}
      </div>
      ` : ''}
      
      <div style="text-align: center; margin: 30px 0;">
        <a href="${siteUrl}/courses/${submission.course.slug}/works/${submission.id}" 
           style="display: inline-block; background: linear-gradient(135deg, #10b981, #3b82f6); color: white; text-decoration: none; padding: 15px 30px; border-radius: 8px; font-weight: bold;">
          查看完整評分 →
        </a>
      </div>
      
      <p style="color: #9ca3af; font-size: 14px;">
        繼續努力練習，你的進步讓我們很驚喜！🎉
      </p>
    </div>
  </div>
</body>
</html>
  `
}

function generateRevisionReminderEmail(revision: any, siteUrl: string): string {
  const teacherName = revision.teacher?.profiles?.username || revision.teacher?.profiles?.full_name || '老師'
  const studentName = revision.submission.author?.username || revision.submission.author?.full_name || '同學'
  
  const timeRange = revision.a_sec !== null && revision.b_sec !== null ? 
    `${Math.floor(revision.a_sec / 60)}:${(revision.a_sec % 60).toString().padStart(2, '0')} - ${Math.floor(revision.b_sec / 60)}:${(revision.b_sec % 60).toString().padStart(2, '0')}` : 
    null

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>重新練習建議</title>
</head>
<body style="font-family: Arial, sans-serif; background-color: #0f0f0f; color: #ffffff; margin: 0; padding: 20px;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #1a1a1a; border-radius: 8px; overflow: hidden;">
    <div style="background: linear-gradient(135deg, #f59e0b, #ef4444); padding: 30px; text-align: center;">
      <h1 style="margin: 0; font-size: 28px;">🎯 重新練習建議</h1>
    </div>
    
    <div style="padding: 30px;">
      <h2 style="color: #f59e0b;">嗨 ${studentName}！</h2>
      <p>${teacherName} 建議你重新練習作品「<strong>${revision.submission.title}</strong>」。</p>
      
      <div style="background-color: #2d2d2d; padding: 20px; border-radius: 8px; margin: 20px 0;">
        <h3 style="color: #f59e0b; margin-top: 0;">建議原因</h3>
        <p style="margin: 0; line-height: 1.6;">${revision.reason}</p>
      </div>
      
      ${revision.detailed_feedback ? `
      <div style="background-color: #2d2d2d; padding: 20px; border-radius: 8px; margin: 20px 0;">
        <h3 style="color: #10b981; margin-top: 0;">詳細建議</h3>
        <p style="margin: 0; line-height: 1.6;">${revision.detailed_feedback}</p>
      </div>
      ` : ''}
      
      ${timeRange ? `
      <div style="background-color: #3b82f6; padding: 15px; border-radius: 6px; margin: 15px 0; text-align: center;">
        <h4 style="margin: 0 0 5px 0; color: #fff;">重點練習時間段</h4>
        <div style="font-size: 18px; font-weight: bold; color: #fff;">${timeRange}</div>
      </div>
      ` : ''}
      
      ${revision.focus_areas && revision.focus_areas.length > 0 ? `
      <h3 style="color: #8b5cf6;">🎯 重點改進領域</h3>
      <ul style="color: #e5e7eb;">
        ${revision.focus_areas.map((area: string) => `<li>${area}</li>`).join('')}
      </ul>
      ` : ''}
      
      ${revision.due_date ? `
      <div style="background-color: #ef4444; padding: 15px; border-radius: 6px; margin: 15px 0; text-align: center;">
        <h4 style="margin: 0 0 5px 0; color: #fff;">建議完成日期</h4>
        <div style="font-size: 16px; color: #fff;">${new Date(revision.due_date).toLocaleDateString('zh-TW')}</div>
      </div>
      ` : ''}
      
      <div style="text-align: center; margin: 30px 0;">
        <a href="${siteUrl}/courses/${revision.submission.course.slug}/learn" 
           style="display: inline-block; background: linear-gradient(135deg, #f59e0b, #ef4444); color: white; text-decoration: none; padding: 15px 30px; border-radius: 8px; font-weight: bold;">
          開始練習 →
        </a>
      </div>
      
      <p style="color: #9ca3af; font-size: 14px;">
        不要氣餒！每一次的練習都是進步的機會。加油！💪
      </p>
    </div>
  </div>
</body>
</html>
  `
}

function generateCustomEmail(message: any, siteUrl: string): string {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>${message.title}</title>
</head>
<body style="font-family: Arial, sans-serif; background-color: #0f0f0f; color: #ffffff; margin: 0; padding: 20px;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #1a1a1a; border-radius: 8px; overflow: hidden;">
    <div style="background: linear-gradient(135deg, #8b5cf6, #06b6d4); padding: 30px; text-align: center;">
      <h1 style="margin: 0; font-size: 28px;">🎸 ${message.title}</h1>
    </div>
    
    <div style="padding: 30px;">
      <div style="line-height: 1.6;">
        ${message.content.replace(/\n/g, '<br>')}
      </div>
      
      <div style="text-align: center; margin: 30px 0;">
        <a href="${siteUrl}" 
           style="display: inline-block; background: linear-gradient(135deg, #8b5cf6, #06b6d4); color: white; text-decoration: none; padding: 15px 30px; border-radius: 8px; font-weight: bold;">
          前往學習平台 →
        </a>
      </div>
    </div>
  </div>
</body>
</html>
  `
}
