import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const type = searchParams.get('type') || 'courses'
    const period = searchParams.get('period') || 'weekly'
    const limit = Math.min(parseInt(searchParams.get('limit') || '10'), 50)

    let data, error

    if (type === 'courses') {
      if (period === 'weekly') {
        ({ data, error } = await supabase
          .from('rank_courses_weekly')
          .select(`
            id,
            title,
            thumbnail_url,
            instructor_name,
            tags,
            views,
            likes,
            comments,
            enrollments,
            score,
            created_at
          `)
          .limit(limit))
      } else {
        // 全時間排行（可以根據總統計）
        ({ data, error } = await supabase
          .from('courses')
          .select(`
            id,
            title,
            thumbnail_url,
            instructor_name,
            tags,
            created_at,
            view_count,
            like_count
          `)
          .eq('is_published', true)
          .order('view_count', { ascending: false })
          .limit(limit))
      }
    } else if (type === 'submissions') {
      ({ data, error } = await supabase
        .from('rank_submissions_weekly')
        .select(`
          id,
          title,
          youtube_url,
          thumbnail_url,
          created_at,
          author_id,
          course_id,
          views,
          like_count,
          comment_count,
          score,
          author:profiles!submissions_author_id_fkey(
            username,
            full_name,
            avatar_url
          ),
          course:courses!submissions_course_id_fkey(
            title
          )
        `)
        .limit(limit))
    }

    if (error) {
      console.error('Ranks API error:', error)
      return NextResponse.json(
        { error: 'Failed to fetch rankings', details: error.message },
        { status: 500 }
      )
    }

    return NextResponse.json({
      type,
      period,
      data: data || [],
      generated_at: new Date().toISOString()
    })

  } catch (error) {
    console.error('Ranks API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
