import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

export async function POST(request: NextRequest) {
  try {
    const { url, title, description, customSlug } = await request.json()

    if (!url) {
      return NextResponse.json(
        { error: 'URL is required' },
        { status: 400 }
      )
    }

    // 驗證 URL 格式
    try {
      new URL(url)
    } catch {
      return NextResponse.json(
        { error: 'Invalid URL format' },
        { status: 400 }
      )
    }

    let slug = customSlug
    
    // 如果沒有自定義 slug，生成一個
    if (!slug) {
      const { data: generatedSlug, error: slugError } = await supabase
        .rpc('generate_short_slug')

      if (slugError) {
        throw slugError
      }
      slug = generatedSlug
    }

    // 檢查 slug 是否已存在
    const { data: existing } = await supabase
      .from('short_links')
      .select('id')
      .eq('slug', slug)
      .single()

    if (existing) {
      return NextResponse.json(
        { error: 'Slug already exists' },
        { status: 409 }
      )
    }

    // 創建短鏈
    const { data, error } = await supabase
      .from('short_links')
      .insert({
        slug,
        url,
        title,
        description,
        created_by: (await supabase.auth.getUser()).data.user?.id
      })
      .select()
      .single()

    if (error) {
      throw error
    }

    const shortUrl = `${process.env.NEXT_PUBLIC_APP_URL}/s/${slug}`

    return NextResponse.json({
      id: data.id,
      slug: data.slug,
      url: data.url,
      shortUrl,
      title: data.title,
      description: data.description,
      clickCount: data.click_count,
      createdAt: data.created_at
    })

  } catch (error) {
    console.error('Short link creation error:', error)
    return NextResponse.json(
      { error: 'Failed to create short link' },
      { status: 500 }
    )
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const page = parseInt(searchParams.get('page') || '1')
    const limit = Math.min(parseInt(searchParams.get('limit') || '20'), 100)
    const offset = (page - 1) * limit

    const { data: user } = await supabase.auth.getUser()
    
    if (!user.user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    // 檢查是否為管理員
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.user.id)
      .single()

    const isAdmin = profile?.role === 'admin'

    let query = supabase
      .from('short_links')
      .select('*', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)

    // 非管理員只能看自己的短鏈
    if (!isAdmin) {
      query = query.eq('created_by', user.user.id)
    }

    const { data, error, count } = await query

    if (error) {
      throw error
    }

    return NextResponse.json({
      data: data || [],
      pagination: {
        page,
        limit,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / limit)
      }
    })

  } catch (error) {
    console.error('Short links fetch error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch short links' },
      { status: 500 }
    )
  }
}
