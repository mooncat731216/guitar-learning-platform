import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const featured = searchParams.get('featured') === 'true'
    const limit = parseInt(searchParams.get('limit') || '20')
    const offset = parseInt(searchParams.get('offset') || '0')

    let query = supabaseAdmin
      .from('bundle_details')
      .select('*')
      .eq('active', true)
      .order('featured', { ascending: false })
      .order('created_at', { ascending: false })

    if (featured) {
      query = query.eq('featured', true)
    }

    // 檢查有效期
    const now = new Date().toISOString()
    query = query.or(`valid_from.is.null,valid_from.lte.${now}`)
    query = query.or(`valid_until.is.null,valid_until.gte.${now}`)

    const { data: bundles, error } = await query
      .range(offset, offset + limit - 1)

    if (error) {
      console.error('Error fetching bundles:', error)
      return NextResponse.json({ error: 'Failed to fetch bundles' }, { status: 500 })
    }

    // 計算折扣百分比
    const bundlesWithDiscount = bundles?.map(bundle => ({
      ...bundle,
      discount_percentage: bundle.original_price_cents && bundle.original_price_cents > bundle.price_cents
        ? Math.round((1 - bundle.price_cents / bundle.original_price_cents) * 100)
        : 0,
      savings_cents: bundle.original_price_cents && bundle.original_price_cents > bundle.price_cents
        ? bundle.original_price_cents - bundle.price_cents
        : 0
    }))

    return NextResponse.json({
      bundles: bundlesWithDiscount || [],
      total: bundles?.length || 0
    })

  } catch (error) {
    console.error('Bundles API error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}

// 創建組合包（管理員功能）
export async function POST(request: NextRequest) {
  try {
    const { data: { user }, error: authError } = await supabase.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // 檢查管理員權限
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (profile?.role !== 'admin') {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
    }

    const body = await request.json()
    const {
      slug,
      title,
      description,
      short_description,
      price_cents,
      original_price_cents,
      currency = 'TWD',
      featured = false,
      max_purchases,
      valid_from,
      valid_until,
      thumbnail_url,
      tags = [],
      course_ids = []
    } = body

    // 驗證必填欄位
    if (!slug || !title || !price_cents || course_ids.length === 0) {
      return NextResponse.json({
        error: 'Missing required fields: slug, title, price_cents, course_ids'
      }, { status: 400 })
    }

    // 創建組合包
    const { data: bundle, error: bundleError } = await supabaseAdmin
      .from('bundles')
      .insert({
        slug,
        title,
        description,
        short_description,
        price_cents,
        original_price_cents,
        currency,
        featured,
        max_purchases,
        valid_from,
        valid_until,
        thumbnail_url,
        tags
      })
      .select()
      .single()

    if (bundleError) {
      console.error('Error creating bundle:', bundleError)
      return NextResponse.json({ error: 'Failed to create bundle' }, { status: 500 })
    }

    // 添加課程到組合包
    const bundleItems = course_ids.map((courseId: number, index: number) => ({
      bundle_id: bundle.id,
      course_id: courseId,
      sort_order: index
    }))

    const { error: itemsError } = await supabaseAdmin
      .from('bundle_items')
      .insert(bundleItems)

    if (itemsError) {
      console.error('Error creating bundle items:', itemsError)
      // 回滾：刪除已創建的組合包
      await supabaseAdmin.from('bundles').delete().eq('id', bundle.id)
      return NextResponse.json({ error: 'Failed to create bundle items' }, { status: 500 })
    }

    // 追蹤事件
    await supabaseAdmin
      .from('events')
      .insert({
        user_id: user.id,
        type: 'bundle_created',
        metadata: {
          bundle_id: bundle.id,
          bundle_slug: slug,
          course_count: course_ids.length
        }
      })

    return NextResponse.json({
      success: true,
      bundle: {
        ...bundle,
        course_count: course_ids.length
      }
    })

  } catch (error) {
    console.error('Bundle creation error:', error)
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    )
  }
}
