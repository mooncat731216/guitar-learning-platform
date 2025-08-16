import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const query = searchParams.get('q') || ''
    const type = searchParams.get('type') || 'all'
    const sort = searchParams.get('sort') || 'relevance'
    const tags = searchParams.get('tags')?.split(',').filter(Boolean) || []
    const level = searchParams.get('level')
    const limit = Math.min(parseInt(searchParams.get('limit') || '20'), 50)
    const offset = parseInt(searchParams.get('offset') || '0')

    if (!query.trim()) {
      return NextResponse.json({ 
        results: [], 
        total: 0, 
        message: '請輸入搜尋關鍵詞' 
      })
    }

    // 使用搜尋函數
    let searchQuery = supabase.rpc('search_content', {
      query_text: query.trim(),
      content_type: type,
      limit_count: limit,
      offset_count: offset
    })

    const { data: searchResults, error: searchError } = await searchQuery

    if (searchError) {
      console.error('Search error:', searchError)
      return NextResponse.json(
        { error: 'Search failed', details: searchError.message },
        { status: 500 }
      )
    }

    // 如果有標籤篩選，進一步過濾結果
    let filteredResults = searchResults || []
    
    if (tags.length > 0) {
      filteredResults = filteredResults.filter((result: any) => 
        result.tags && result.tags.some((tag: string) => 
          tags.includes(tag.toLowerCase())
        )
      )
    }

    if (level) {
      filteredResults = filteredResults.filter((result: any) => 
        result.tags && result.tags.some((tag: string) => 
          tag.toLowerCase().includes(level.toLowerCase())
        )
      )
    }

    // 排序
    if (sort === 'newest') {
      filteredResults.sort((a: any, b: any) => 
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      )
    } else if (sort === 'oldest') {
      filteredResults.sort((a: any, b: any) => 
        new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      )
    }
    // 'relevance' 已經由資料庫排序

    return NextResponse.json({
      results: filteredResults,
      total: filteredResults.length,
      query,
      filters: { type, tags, level, sort }
    })

  } catch (error) {
    console.error('Search API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// 搜尋建議 API
export async function POST(request: NextRequest) {
  try {
    const { query } = await request.json()
    
    if (!query || query.length < 2) {
      return NextResponse.json({ suggestions: [] })
    }

    // 獲取熱門搜尋詞
    const { data: popularTerms } = await supabase
      .from('popular_search_terms')
      .select('query, search_count')
      .ilike('query', `%${query}%`)
      .limit(5)

    // 獲取課程標題建議
    const { data: courseSuggestions } = await supabase
      .from('courses')
      .select('title')
      .ilike('title', `%${query}%`)
      .eq('is_published', true)
      .limit(5)

    // 獲取標籤建議
    const { data: courses } = await supabase
      .from('courses')
      .select('tags')
      .eq('is_published', true)

    const allTags = courses?.flatMap(c => c.tags || []) || []
    const tagSuggestions = [...new Set(allTags)]
      .filter(tag => tag.toLowerCase().includes(query.toLowerCase()))
      .slice(0, 5)

    const suggestions = [
      ...(popularTerms?.map(t => ({ text: t.query, type: 'popular', count: t.search_count })) || []),
      ...(courseSuggestions?.map(c => ({ text: c.title, type: 'course' })) || []),
      ...tagSuggestions.map(tag => ({ text: tag, type: 'tag' }))
    ]

    return NextResponse.json({ suggestions })

  } catch (error) {
    console.error('Search suggestions error:', error)
    return NextResponse.json({ suggestions: [] })
  }
}
