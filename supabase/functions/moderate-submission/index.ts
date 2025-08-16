import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface ModerationRequest {
  id: string
  action: 'approve' | 'reject'
  notes?: string
}

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    // 建立 Supabase 客戶端（使用 Service Role Key 以獲得管理員權限）
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    // 從 Authorization header 獲取用戶 token 並驗證
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Missing authorization header' }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    // 使用 anon key 客戶端驗證用戶身份
    const anonClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        global: {
          headers: { Authorization: authHeader },
        },
      }
    )

    const {
      data: { user },
      error: authError,
    } = await anonClient.auth.getUser()

    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized' }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    // 檢查用戶是否為管理員
    const { data: isAdminResult, error: adminCheckError } = await supabaseClient
      .rpc('is_admin', { uid: user.id })

    if (adminCheckError || !isAdminResult) {
      return new Response(
        JSON.stringify({ error: 'Forbidden: Admin access required' }),
        {
          status: 403,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    // 解析請求體
    const { id, action, notes }: ModerationRequest = await req.json()

    if (!id || !action || !['approve', 'reject'].includes(action)) {
      return new Response(
        JSON.stringify({ error: 'Invalid parameters' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    // 驗證審核備註（如果提供）
    let moderationNotes = ''
    if (notes) {
      const cleanNotes = notes.trim()
      if (cleanNotes.length > 1000) {
        return new Response(
          JSON.stringify({ error: 'Moderation notes too long (max 1000 characters)' }),
          {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          }
        )
      }
      moderationNotes = cleanNotes
    }

    // 檢查投稿是否存在且為待審核狀態
    const { data: submission, error: fetchError } = await supabaseClient
      .from('submissions')
      .select('id, status, author_id')
      .eq('id', id)
      .single()

    if (fetchError || !submission) {
      return new Response(
        JSON.stringify({ error: 'Submission not found' }),
        {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    if (submission.status !== 'pending') {
      return new Response(
        JSON.stringify({ error: 'Submission is not pending moderation' }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    // 更新投稿狀態
    const updateData: any = {
      status: action === 'approve' ? 'approved' : 'rejected',
      moderated_at: new Date().toISOString(),
      moderated_by: user.id,
      moderation_notes: moderationNotes || null
    }

    // 如果是拒絕，可以設置隱藏原因
    if (action === 'reject' && moderationNotes) {
      updateData.hidden_reason = moderationNotes
    }

    const { data: updatedSubmission, error: updateError } = await supabaseClient
      .from('submissions')
      .update(updateData)
      .eq('id', id)
      .select('id, status, moderated_at')
      .single()

    if (updateError) {
      console.error('Failed to update submission:', updateError)
      return new Response(
        JSON.stringify({ error: 'Failed to update submission' }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      )
    }

    // 如果是批准，可以發送通知給作者（這裡可以擴展）
    if (action === 'approve') {
      // TODO: 發送通知給作者
      console.log(`Submission ${id} approved by admin ${user.id}`)
    } else {
      console.log(`Submission ${id} rejected by admin ${user.id}: ${moderationNotes}`)
    }

    return new Response(
      JSON.stringify({
        success: true,
        submission: updatedSubmission,
        message: `Submission ${action === 'approve' ? 'approved' : 'rejected'} successfully`
      }),
      {
        status: 200,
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

/* To invoke locally:

  1. Run `supabase start` (see: https://supabase.com/docs/reference/cli/supabase-start)
  2. Make an HTTP request:

  curl -i --location --request POST 'http://127.0.0.1:54321/functions/v1/moderate-submission' \
    --header 'Authorization: Bearer [YOUR_ANON_KEY]' \
    --header 'Content-Type: application/json' \
    --data '{"id":"submission-uuid","action":"approve","notes":"Looks good!"}'

*/
