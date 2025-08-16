import { MetadataRoute } from 'next'
import { supabase } from '@/lib/supabase'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://guitarlearn.com'

  // 靜態頁面
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${baseUrl}/courses`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/ranks`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/search`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.6,
    },
    {
      url: `${baseUrl}/pricing`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.8,
    },
  ]

  try {
    // 獲取已發布的課程
    const { data: courses } = await supabase
      .from('courses')
      .select('id, slug, updated_at')
      .eq('is_published', true)
      .order('updated_at', { ascending: false })

    const coursePages: MetadataRoute.Sitemap = (courses || []).map((course) => ({
      url: `${baseUrl}/courses/${course.slug || course.id}`,
      lastModified: new Date(course.updated_at),
      changeFrequency: 'weekly' as const,
      priority: 0.8,
    }))

    // 獲取已發布的章節（僅免費預覽章節）
    const { data: chapters } = await supabase
      .from('chapters')
      .select(`
        id, 
        slug, 
        updated_at,
        course:courses!inner(slug, is_published)
      `)
      .eq('is_published', true)
      .eq('is_free', true)
      .eq('courses.is_published', true)
      .order('updated_at', { ascending: false })

    const chapterPages: MetadataRoute.Sitemap = (chapters || []).map((chapter) => ({
      url: `${baseUrl}/courses/${chapter.course.slug}/chapters/${chapter.slug || chapter.id}`,
      lastModified: new Date(chapter.updated_at),
      changeFrequency: 'weekly' as const,
      priority: 0.7,
    }))

    // 獲取已批准的作品（作品牆）
    const { data: submissions } = await supabase
      .from('submissions')
      .select(`
        id,
        updated_at,
        course:courses!inner(slug, is_published)
      `)
      .eq('status', 'approved')
      .eq('courses.is_published', true)
      .order('updated_at', { ascending: false })
      .limit(1000) // 限制數量避免 sitemap 過大

    const submissionPages: MetadataRoute.Sitemap = (submissions || []).map((submission) => ({
      url: `${baseUrl}/courses/${submission.course.slug}/works/${submission.id}`,
      lastModified: new Date(submission.updated_at),
      changeFrequency: 'monthly' as const,
      priority: 0.5,
    }))

    return [...staticPages, ...coursePages, ...chapterPages, ...submissionPages]

  } catch (error) {
    console.error('Error generating sitemap:', error)
    return staticPages
  }
}
