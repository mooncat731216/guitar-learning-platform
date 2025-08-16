import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface GradeSubmissionRequest {
  submissionId: number
  rubricId?: number
  scores: Record<string, number>
  feedback?: string
  strengths?: string[]
  improvements?: string[]
  requestRevision?: {
    reason: string
    detailedFeedback?: string
    focusAreas?: string[]
    aSec?: number
    bSec?: number
    dueDate?: string
    priority?: 'low' | 'medium' | 'high'
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // 驗證用戶身份
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Missing authorization header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const { data: { user }, error: authError } = await supabase.auth.getUser(
      authHeader.replace('Bearer ', '')
    )

    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Invalid authorization' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 檢查用戶權限
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (!profile || !['teacher', 'admin'].includes(profile.role)) {
      return new Response(
        JSON.stringify({ error: 'Insufficient permissions' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const requestData: GradeSubmissionRequest = await req.json()
    const { submissionId, rubricId, scores, feedback, strengths, improvements, requestRevision } = requestData

    // 驗證作品存在
    const { data: submission, error: submissionError } = await supabase
      .from('submissions')
      .select('id, title, author_id, course_id')
      .eq('id', submissionId)
      .single()

    if (submissionError || !submission) {
      return new Response(
        JSON.stringify({ error: 'Submission not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // 獲取 Rubric 資訊（如果提供）
    let rubricData = null
    let maxScore = 100
    
    if (rubricId) {
      const { data: rubric } = await supabase
        .from('rubric_templates')
        .select('*')
        .eq('id', rubricId)
        .single()
      
      if (rubric) {
        rubricData = rubric
        maxScore = rubric.total_points
      }
    }

    // 計算總分
    const totalScore = Object.values(scores).reduce((sum, score) => sum + score, 0)

    // 儲存或更新評分
    const { data: scoreData, error: scoreError } = await supabase
      .from('submission_scores')
      .upsert({
        submission_id: submissionId,
        rubric_id: rubricId || null,
        scores: scores,
        total_score: totalScore,
        max_score: maxScore,
        feedback: feedback || null,
        strengths: strengths || [],
        improvements: improvements || [],
        graded_by: user.id,
        graded_at: new Date().toISOString(),
      })
      .select()
      .single()

    if (scoreError) {
      throw scoreError
    }

    let revisionData = null

    // 如果請求重交
    if (requestRevision) {
      const { data: revision, error: revisionError } = await supabase
        .from('submission_revisions')
        .insert({
          submission_id: submissionId,
          requested_by: user.id,
          reason: requestRevision.reason,
          detailed_feedback: requestRevision.detailedFeedback || null,
          focus_areas: requestRevision.focusAreas || [],
          a_sec: requestRevision.aSec || null,
          b_sec: requestRevision.bSec || null,
          due_date: requestRevision.dueDate || null,
          priority: requestRevision.priority || 'medium',
        })
        .select()
        .single()

      if (revisionError) {
        console.error('Failed to create revision request:', revisionError)
      } else {
        revisionData = revision
      }
    }

    // 記錄評分事件
    await supabase.from('events').insert({
      user_id: user.id,
      event_type: 'grade_given',
      target_type: 'submission',
      target_id: submissionId.toString(),
      metadata: {
        total_score: totalScore,
        max_score: maxScore,
        percentage: (totalScore / maxScore * 100).toFixed(1),
        has_revision_request: !!requestRevision,
      },
    })

    return new Response(
      JSON.stringify({
        success: true,
        score: scoreData,
        revision: revisionData,
        message: requestRevision ? '評分完成並已請求重交' : '評分完成',
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )

  } catch (error) {
    console.error('Grade submission error:', error)
    return new Response(
      JSON.stringify({ error: 'Internal server error', details: error.message }),
      { 
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      }
    )
  }
})
