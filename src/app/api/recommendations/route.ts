import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { createClient } from '@supabase/supabase-js'

// 使用 Service Role Key 來存取推薦視圖
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const limit = parseInt(searchParams.get('limit') || '12')
    const type = searchParams.get('type') || 'for_you' // 'for_you', 'next_step', 'similar'
    const courseId = searchParams.get('course_id')
    const excludeCompleted = searchParams.get('exclude_completed') !== 'false'

    // 獲取當前用戶
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    let recommendations = []

    switch (type) {
      case 'for_you':
        recommendations = await getForYouRecommendations(user.id, limit, excludeCompleted)
        break
      
      case 'next_step':
        recommendations = await getNextStepRecommendations(user.id, courseId, limit)
        break
      
      case 'similar':
        if (!courseId) {
          return NextResponse.json({ error: 'course_id required for similar recommendations' }, { status: 400 })
        }
        recommendations = await getSimilarCourses(courseId, limit, user.id)
        break
      
      default:
        return NextResponse.json({ error: 'Invalid recommendation type' }, { status: 400 })
    }

    // 追蹤推薦事件
    await trackRecommendationEvent(user.id, type, recommendations.length)

    return NextResponse.json({
      recommendations,
      type,
      user_id: user.id,
      generated_at: new Date().toISOString()
    })

  } catch (error) {
    console.error('Recommendation API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// For You 推薦（首頁個人化推薦）
async function getForYouRecommendations(userId: string, limit: number, excludeCompleted: boolean) {
  try {
    const { data, error } = await supabaseAdmin.rpc('get_user_recommendations', {
      p_user_id: userId,
      p_limit: limit,
      p_exclude_completed: excludeCompleted
    })

    if (error) {
      console.error('Error getting for you recommendations:', error)
      return []
    }

    return data || []
  } catch (error) {
    console.error('Error in getForYouRecommendations:', error)
    return []
  }
}

// 下一步學習推薦
async function getNextStepRecommendations(userId: string, currentCourseId: string | null, limit: number) {
  try {
    const { data, error } = await supabaseAdmin.rpc('get_next_step_recommendations', {
      p_user_id: userId,
      p_current_course_id: currentCourseId ? parseInt(currentCourseId) : null,
      p_limit: limit
    })

    if (error) {
      console.error('Error getting next step recommendations:', error)
      return []
    }

    return data || []
  } catch (error) {
    console.error('Error in getNextStepRecommendations:', error)
    return []
  }
}

// 相似課程推薦
async function getSimilarCourses(courseId: string, limit: number, userId: string) {
  try {
    // 基於內容相似度的推薦
    const { data: similarCourses, error } = await supabaseAdmin
      .from('course_content_similarity')
      .select(`
        course_b,
        difficulty_similarity,
        category_similarity,
        tag_similarity,
        instructor_similarity,
        length_similarity,
        courses!course_content_similarity_course_b_fkey (
          id,
          title,
          difficulty_level,
          category,
          thumbnail_url,
          instructor_id,
          profiles!courses_instructor_id_fkey (
            full_name
          )
        )
      `)
      .eq('course_a', parseInt(courseId))
      .order('difficulty_similarity', { ascending: false })
      .order('category_similarity', { ascending: false })
      .order('tag_similarity', { ascending: false })
      .limit(limit * 2) // 獲取更多候選，後續過濾

    if (error) {
      console.error('Error getting similar courses:', error)
      return []
    }

    // 計算綜合相似度分數並排序
    const recommendations = similarCourses
      ?.map(item => {
        const course = item.courses
        if (!course) return null

        const similarityScore = 
          item.difficulty_similarity * 0.3 +
          item.category_similarity * 0.25 +
          item.tag_similarity * 0.25 +
          item.instructor_similarity * 0.1 +
          item.length_similarity * 0.1

        return {
          course_id: course.id,
          title: course.title,
          difficulty_level: course.difficulty_level,
          category: course.category,
          instructor_name: course.profiles?.full_name || 'Unknown',
          thumbnail_url: course.thumbnail_url,
          recommendation_score: similarityScore,
          recommendation_reason: 'similar_content'
        }
      })
      .filter(Boolean)
      .sort((a, b) => b.recommendation_score - a.recommendation_score)
      .slice(0, limit)

    return recommendations || []
  } catch (error) {
    console.error('Error in getSimilarCourses:', error)
    return []
  }
}

// 追蹤推薦事件
async function trackRecommendationEvent(userId: string, type: string, count: number) {
  try {
    await supabaseAdmin
      .from('events')
      .insert({
        user_id: userId,
        type: 'recommendation_generated',
        metadata: {
          recommendation_type: type,
          recommendation_count: count,
          timestamp: new Date().toISOString()
        }
      })
  } catch (error) {
    console.error('Error tracking recommendation event:', error)
  }
}

// POST 方法：刷新推薦緩存
export async function POST(request: NextRequest) {
  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { action } = body

    if (action === 'refresh_cache') {
      await supabaseAdmin.rpc('refresh_recommendation_cache', {
        p_user_id: user.id
      })

      return NextResponse.json({ 
        success: true, 
        message: 'Recommendation cache refreshed' 
      })
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 })

  } catch (error) {
    console.error('Recommendation POST error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
