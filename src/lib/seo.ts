import { Metadata } from 'next'

const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://guitarlearn.com'
const siteName = 'MAGE Guitar'
const defaultTitle = 'MAGE Guitar - 專業吉他線上學習平台'
const defaultDescription = '最專業的吉他線上學習平台，提供系統化課程、個人化練習工具、專業老師指導。從初學到進階，讓你的吉他技巧快速提升。'

export interface SEOData {
  title?: string
  description?: string
  keywords?: string[]
  image?: string
  url?: string
  type?: 'website' | 'article' | 'video' | 'course'
  publishedTime?: string
  modifiedTime?: string
  author?: string
  section?: string
  tags?: string[]
}

export function generateMetadata(data: SEOData = {}): Metadata {
  const title = data.title ? `${data.title} | ${siteName}` : defaultTitle
  const description = data.description || defaultDescription
  const url = data.url ? `${baseUrl}${data.url}` : baseUrl
  const image = data.image || `${baseUrl}/og-default.jpg`

  return {
    title,
    description,
    keywords: data.keywords?.join(', '),
    authors: data.author ? [{ name: data.author }] : [{ name: siteName }],
    creator: siteName,
    publisher: siteName,
    
    // Open Graph
    openGraph: {
      type: data.type || 'website',
      title,
      description,
      url,
      siteName,
      images: [
        {
          url: image,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
      locale: 'zh_TW',
      ...(data.publishedTime && { publishedTime: data.publishedTime }),
      ...(data.modifiedTime && { modifiedTime: data.modifiedTime }),
      ...(data.author && { authors: [data.author] }),
      ...(data.section && { section: data.section }),
      ...(data.tags && { tags: data.tags }),
    },

    // Twitter
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image],
      creator: '@mageguitar',
      site: '@mageguitar',
    },

    // Additional
    alternates: {
      canonical: url,
      languages: {
        'zh-Hant': url,
        'zh-TW': url,
      },
    },

    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-video-preview': -1,
        'max-image-preview': 'large',
        'max-snippet': -1,
      },
    },

    verification: {
      google: process.env.GOOGLE_SITE_VERIFICATION,
    },
  }
}

export function generateCourseJsonLd(course: any) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: course.title,
    description: course.description,
    provider: {
      '@type': 'Organization',
      name: siteName,
      url: baseUrl,
    },
    hasCourseInstance: [
      {
        '@type': 'CourseInstance',
        courseMode: course.level || 'online',
        inLanguage: 'zh-Hant',
        instructor: {
          '@type': 'Person',
          name: course.instructor_name || 'MAGE Guitar 講師',
        },
      },
    ],
    ...(course.chapters && {
      hasPart: course.chapters.map((chapter: any, index: number) => ({
        '@type': 'LearningResource',
        name: chapter.title,
        description: chapter.description,
        position: index + 1,
        url: `${baseUrl}/courses/${course.slug}/chapters/${chapter.slug || chapter.id}`,
        ...(chapter.is_free && { isAccessibleForFree: true }),
      })),
    }),
    offers: course.is_free ? {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'TWD',
      availability: 'https://schema.org/InStock',
    } : undefined,
    image: course.thumbnail_url,
    url: `${baseUrl}/courses/${course.slug || course.id}`,
    datePublished: course.created_at,
    dateModified: course.updated_at,
    keywords: course.tags?.join(', '),
    educationalLevel: course.level,
    teaches: course.tags?.join(', '),
  }
}

export function generateVideoJsonLd(chapter: any, course: any) {
  return {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: chapter.title,
    description: chapter.description,
    thumbnailUrl: chapter.thumbnail_url || course.thumbnail_url,
    uploadDate: chapter.created_at,
    duration: chapter.duration ? `PT${Math.floor(chapter.duration / 60)}M${chapter.duration % 60}S` : undefined,
    contentUrl: chapter.is_free ? `${baseUrl}/courses/${course.slug}/chapters/${chapter.slug || chapter.id}` : undefined,
    embedUrl: chapter.is_free ? `${baseUrl}/courses/${course.slug}/chapters/${chapter.slug || chapter.id}` : undefined,
    isAccessibleForFree: chapter.is_free,
    isFamilyFriendly: true,
    inLanguage: 'zh-Hant',
    publisher: {
      '@type': 'Organization',
      name: siteName,
      url: baseUrl,
    },
    creator: {
      '@type': 'Person',
      name: course.instructor_name || 'MAGE Guitar 講師',
    },
    isPartOf: {
      '@type': 'Course',
      name: course.title,
      url: `${baseUrl}/courses/${course.slug || course.id}`,
    },
    keywords: course.tags?.join(', '),
    educationalUse: 'instruction',
    learningResourceType: 'video',
  }
}

export function generateBreadcrumbJsonLd(items: Array<{ name: string; url: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: `${baseUrl}${item.url}`,
    })),
  }
}

export function generateOrganizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: siteName,
    url: baseUrl,
    logo: `${baseUrl}/logo.png`,
    description: defaultDescription,
    sameAs: [
      'https://www.facebook.com/mageguitar',
      'https://www.youtube.com/mageguitar',
      'https://www.instagram.com/mageguitar',
    ],
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: '+886-2-1234-5678',
      contactType: 'customer service',
      availableLanguage: ['Chinese', 'English'],
    },
    address: {
      '@type': 'PostalAddress',
      addressCountry: 'TW',
      addressRegion: 'Taipei',
    },
  }
}

export function generateWebsiteJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: siteName,
    url: baseUrl,
    description: defaultDescription,
    inLanguage: 'zh-Hant',
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${baseUrl}/search?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  }
}
