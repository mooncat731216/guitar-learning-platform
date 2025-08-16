import { NextRequest, NextResponse } from 'next/server'
import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs'

// 支援的語系
const locales = ['zh-Hant', 'en', 'ja', 'ko']
const defaultLocale = 'zh-Hant'

export async function middleware(request: NextRequest) {
  // 語系處理
  const locale = getLocale(request)
  const response = handleI18nRouting(request, locale)

  // 建立 Supabase 客戶端
  const supabase = createMiddlewareClient({ req: request, res: response })

  // 刷新會話（如果過期）
  await supabase.auth.getSession()

  // 安全標頭設定
  setSecurityHeaders(response, request)

  // 特殊路由處理
  const { pathname } = request.nextUrl

  // API 路由快取控制
  if (pathname.startsWith('/api/')) {
    response.headers.set('Cache-Control', 'private, no-store, no-cache, must-revalidate')
    response.headers.set('Pragma', 'no-cache')
    response.headers.set('Expires', '0')
  }

  // 管理員路由保護
  if (pathname.startsWith('/admin')) {
    const { data: { user } } = await supabase.auth.getUser()
    
    if (!user) {
      return NextResponse.redirect(new URL('/auth/login', request.url))
    }

    // 檢查管理員權限
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (profile?.role !== 'admin') {
      return NextResponse.redirect(new URL('/', request.url))
    }
  }

  // 調音器頁面麥克風權限提示
  if (pathname === '/practice' || pathname.startsWith('/practice/')) {
    response.headers.set('Permissions-Policy', 'microphone=(self)')
  } else {
    // 其他頁面禁用麥克風
    response.headers.set('Permissions-Policy', 'microphone=(), camera=(), geolocation=(), payment=()')
  }

  return response
}

// 語系偵測函數
function getLocale(request: NextRequest): string {
  // 1. 檢查 URL 路徑中的語系
  const pathname = request.nextUrl.pathname
  const pathnameLocale = locales.find(
    locale => pathname.startsWith(`/${locale}/`) || pathname === `/${locale}`
  )

  if (pathnameLocale) {
    return pathnameLocale
  }

  // 2. 檢查 Cookie 中的語系偏好
  const cookieLocale = request.cookies.get('locale')?.value
  if (cookieLocale && locales.includes(cookieLocale)) {
    return cookieLocale
  }

  // 3. 檢查 Accept-Language 標頭
  const acceptLanguage = request.headers.get('accept-language')
  if (acceptLanguage) {
    const browserLocale = getBrowserLocale(acceptLanguage)
    if (browserLocale) {
      return browserLocale
    }
  }

  // 4. 返回預設語系
  return defaultLocale
}

// 解析瀏覽器語系偏好
function getBrowserLocale(acceptLanguage: string): string | null {
  const languages = acceptLanguage
    .split(',')
    .map(lang => {
      const [locale, q = '1'] = lang.trim().split(';q=')
      return { locale: locale.trim(), quality: parseFloat(q) }
    })
    .sort((a, b) => b.quality - a.quality)

  for (const { locale } of languages) {
    // 完全匹配
    if (locales.includes(locale)) {
      return locale
    }

    // 語言匹配（忽略地區）
    const language = locale.split('-')[0]
    const matchedLocale = locales.find(l => l.startsWith(language))
    if (matchedLocale) {
      return matchedLocale
    }

    // 特殊處理中文
    if (locale.includes('zh')) {
      if (locale.includes('TW') || locale.includes('HK') || locale.includes('Hant')) {
        return 'zh-Hant'
      }
    }
  }

  return null
}

// i18n 路由處理
function handleI18nRouting(request: NextRequest, locale: string): NextResponse {
  const pathname = request.nextUrl.pathname

  // 檢查路徑是否已包含語系
  const pathnameHasLocale = locales.some(
    locale => pathname.startsWith(`/${locale}/`) || pathname === `/${locale}`
  )

  // 如果路徑沒有語系且不是預設語系，重定向到帶語系的路徑
  if (!pathnameHasLocale && locale !== defaultLocale) {
    const newUrl = new URL(`/${locale}${pathname}`, request.url)
    newUrl.search = request.nextUrl.search

    const response = NextResponse.redirect(newUrl)
    response.cookies.set('locale', locale, {
      maxAge: 365 * 24 * 60 * 60, // 1 年
      httpOnly: false,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax'
    })

    return response
  }

  // 如果是預設語系且路徑包含語系前綴，重定向到無前綴路徑
  if (locale === defaultLocale && pathname.startsWith(`/${defaultLocale}`)) {
    const newPathname = pathname.slice(`/${defaultLocale}`.length) || '/'
    const newUrl = new URL(newPathname, request.url)
    newUrl.search = request.nextUrl.search

    return NextResponse.redirect(newUrl)
  }

  const response = NextResponse.next()

  // 設定語系 Cookie
  response.cookies.set('locale', locale, {
    maxAge: 365 * 24 * 60 * 60, // 1 年
    httpOnly: false,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax'
  })

  // 設定語系標頭供應用程式使用
  response.headers.set('x-locale', locale)

  return response
}

function setSecurityHeaders(response: NextResponse, request: NextRequest) {
  const { pathname } = request.nextUrl
  const isDev = process.env.NODE_ENV === 'development'
  
  // Content Security Policy
  const cspDirectives = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://js.stripe.com https://checkout.stripe.com https://www.googletagmanager.com https://www.google-analytics.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https: http:",
    "media-src 'self' blob: https://*.bunnycdn.com https://*.b-cdn.net",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.stripe.com https://checkout.stripe.com https://*.bunnycdn.com https://www.google-analytics.com",
    "frame-src 'self' https://js.stripe.com https://checkout.stripe.com https://www.youtube.com https://player.vimeo.com",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://checkout.stripe.com",
    "upgrade-insecure-requests"
  ]

  // 開發環境放寬限制
  if (isDev) {
    cspDirectives[1] = "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://js.stripe.com https://checkout.stripe.com https://www.googletagmanager.com https://www.google-analytics.com http://localhost:* ws://localhost:*"
    cspDirectives[8] = "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.stripe.com https://checkout.stripe.com https://*.bunnycdn.com https://www.google-analytics.com http://localhost:* ws://localhost:*"
    // 移除 upgrade-insecure-requests
    cspDirectives.pop()
  }

  const csp = cspDirectives.join('; ')
  
  response.headers.set('Content-Security-Policy', csp)
  
  // HSTS (僅在生產環境)
  if (!isDev) {
    response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload')
  }
  
  // 其他安全標頭
  response.headers.set('X-Content-Type-Options', 'nosniff')
  response.headers.set('X-Frame-Options', 'DENY')
  response.headers.set('X-XSS-Protection', '1; mode=block')
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  response.headers.set('X-DNS-Prefetch-Control', 'off')
  
  // 移除可能洩露資訊的標頭
  response.headers.delete('X-Powered-By')
  response.headers.delete('Server')
  
  // CORS 設定（僅允許同源）
  response.headers.set('Access-Control-Allow-Origin', request.headers.get('origin') || '*')
  response.headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  response.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With')
  response.headers.set('Access-Control-Max-Age', '86400')
  
  // 防止點擊劫持
  if (pathname.startsWith('/admin') || pathname.startsWith('/me')) {
    response.headers.set('X-Frame-Options', 'SAMEORIGIN')
  }
  
  // CSP 報告（生產環境）
  if (!isDev && process.env.CSP_REPORT_URI) {
    response.headers.set('Content-Security-Policy-Report-Only', 
      csp + `; report-uri ${process.env.CSP_REPORT_URI}`)
  }
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
