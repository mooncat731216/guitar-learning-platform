// 國際化工具庫

import { cookies } from 'next/headers'

// 支援的語系
export const locales = ['zh-Hant', 'en', 'ja', 'ko'] as const
export const defaultLocale = 'zh-Hant'

export type Locale = typeof locales[number]

// 語系資訊
export const localeInfo: Record<Locale, {
  name: string
  nativeName: string
  flag: string
  currency: string
  direction: 'ltr' | 'rtl'
}> = {
  'zh-Hant': {
    name: 'Traditional Chinese',
    nativeName: '繁體中文',
    flag: '🇹🇼',
    currency: 'TWD',
    direction: 'ltr'
  },
  'en': {
    name: 'English',
    nativeName: 'English',
    flag: '🇺🇸',
    currency: 'USD',
    direction: 'ltr'
  },
  'ja': {
    name: 'Japanese',
    nativeName: '日本語',
    flag: '🇯🇵',
    currency: 'JPY',
    direction: 'ltr'
  },
  'ko': {
    name: 'Korean',
    nativeName: '한국어',
    flag: '🇰🇷',
    currency: 'KRW',
    direction: 'ltr'
  }
}

// 翻譯字典類型
export interface Dictionary {
  [key: string]: string | Dictionary
}

// 翻譯字典快取
const dictionaryCache = new Map<Locale, Dictionary>()

// 獲取當前語系
export function getCurrentLocale(): Locale {
  const cookieStore = cookies()
  const locale = cookieStore.get('locale')?.value as Locale
  
  return locales.includes(locale) ? locale : defaultLocale
}

// 載入翻譯字典
export async function loadDictionary(locale: Locale): Promise<Dictionary> {
  // 檢查快取
  if (dictionaryCache.has(locale)) {
    return dictionaryCache.get(locale)!
  }

  try {
    // 動態載入翻譯檔案
    const dictionary = await import(`../i18n/${locale}.json`)
    dictionaryCache.set(locale, dictionary.default)
    return dictionary.default
  } catch (error) {
    console.warn(`Failed to load dictionary for locale ${locale}:`, error)
    
    // 回退到預設語系
    if (locale !== defaultLocale) {
      return loadDictionary(defaultLocale)
    }
    
    return {}
  }
}

// 翻譯函數
export function createTranslator(dictionary: Dictionary) {
  return function t(key: string, params?: Record<string, string | number>): string {
    const value = getNestedValue(dictionary, key)
    
    if (typeof value !== 'string') {
      console.warn(`Translation key "${key}" not found or not a string`)
      return key
    }
    
    // 參數替換
    if (params) {
      return value.replace(/\{\{(\w+)\}\}/g, (match, paramKey) => {
        return params[paramKey]?.toString() || match
      })
    }
    
    return value
  }
}

// 獲取巢狀物件值
function getNestedValue(obj: Dictionary, path: string): any {
  return path.split('.').reduce((current, key) => {
    return current && typeof current === 'object' ? current[key] : undefined
  }, obj)
}

// 格式化數字
export function formatNumber(
  value: number,
  locale: Locale,
  options?: Intl.NumberFormatOptions
): string {
  const localeMap: Record<Locale, string> = {
    'zh-Hant': 'zh-TW',
    'en': 'en-US',
    'ja': 'ja-JP',
    'ko': 'ko-KR'
  }
  
  return new Intl.NumberFormat(localeMap[locale], options).format(value)
}

// 格式化貨幣
export function formatCurrency(
  amount: number,
  locale: Locale,
  currency?: string
): string {
  const targetCurrency = currency || localeInfo[locale].currency
  
  const localeMap: Record<Locale, string> = {
    'zh-Hant': 'zh-TW',
    'en': 'en-US',
    'ja': 'ja-JP',
    'ko': 'ko-KR'
  }
  
  return new Intl.NumberFormat(localeMap[locale], {
    style: 'currency',
    currency: targetCurrency,
    minimumFractionDigits: targetCurrency === 'JPY' || targetCurrency === 'KRW' ? 0 : 2
  }).format(amount)
}

// 格式化日期
export function formatDate(
  date: Date | string,
  locale: Locale,
  options?: Intl.DateTimeFormatOptions
): string {
  const dateObj = typeof date === 'string' ? new Date(date) : date
  
  const localeMap: Record<Locale, string> = {
    'zh-Hant': 'zh-TW',
    'en': 'en-US',
    'ja': 'ja-JP',
    'ko': 'ko-KR'
  }
  
  const defaultOptions: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  }
  
  return new Intl.DateTimeFormat(localeMap[locale], options || defaultOptions).format(dateObj)
}

// 格式化相對時間
export function formatRelativeTime(
  date: Date | string,
  locale: Locale
): string {
  const dateObj = typeof date === 'string' ? new Date(date) : date
  const now = new Date()
  const diffInSeconds = Math.floor((now.getTime() - dateObj.getTime()) / 1000)
  
  const localeMap: Record<Locale, string> = {
    'zh-Hant': 'zh-TW',
    'en': 'en-US',
    'ja': 'ja-JP',
    'ko': 'ko-KR'
  }
  
  const rtf = new Intl.RelativeTimeFormat(localeMap[locale], { numeric: 'auto' })
  
  if (diffInSeconds < 60) {
    return rtf.format(-diffInSeconds, 'second')
  } else if (diffInSeconds < 3600) {
    return rtf.format(-Math.floor(diffInSeconds / 60), 'minute')
  } else if (diffInSeconds < 86400) {
    return rtf.format(-Math.floor(diffInSeconds / 3600), 'hour')
  } else if (diffInSeconds < 2592000) {
    return rtf.format(-Math.floor(diffInSeconds / 86400), 'day')
  } else if (diffInSeconds < 31536000) {
    return rtf.format(-Math.floor(diffInSeconds / 2592000), 'month')
  } else {
    return rtf.format(-Math.floor(diffInSeconds / 31536000), 'year')
  }
}

// 複數形式處理
export function pluralize(
  count: number,
  locale: Locale,
  options: {
    zero?: string
    one?: string
    other: string
  }
): string {
  const rules = new Intl.PluralRules(locale === 'zh-Hant' ? 'zh-TW' : locale)
  const rule = rules.select(count)
  
  if (count === 0 && options.zero) {
    return options.zero
  }
  
  switch (rule) {
    case 'one':
      return options.one || options.other
    case 'other':
    default:
      return options.other
  }
}

// 語系路由工具
export function getLocalizedPath(path: string, locale: Locale): string {
  // 移除現有的語系前綴
  const cleanPath = path.replace(/^\/[a-z]{2}(-[A-Z]{2})?/, '')
  
  // 如果是預設語系，不加前綴
  if (locale === defaultLocale) {
    return cleanPath || '/'
  }
  
  // 加上語系前綴
  return `/${locale}${cleanPath || ''}`
}

// 從路徑中提取語系
export function getLocaleFromPath(path: string): Locale {
  const match = path.match(/^\/([a-z]{2}(-[A-Z]{2})?)/)
  if (match) {
    const locale = match[1] as Locale
    return locales.includes(locale) ? locale : defaultLocale
  }
  return defaultLocale
}

// 語系切換 URL 生成
export function getLanguageSwitchUrl(currentPath: string, targetLocale: Locale): string {
  // 移除當前語系前綴
  const cleanPath = currentPath.replace(/^\/[a-z]{2}(-[A-Z]{2})?/, '')
  
  // 生成目標語系的 URL
  return getLocalizedPath(cleanPath, targetLocale)
}

// 檢查是否為 RTL 語系
export function isRTL(locale: Locale): boolean {
  return localeInfo[locale].direction === 'rtl'
}

// 獲取語系的貨幣
export function getLocaleCurrency(locale: Locale): string {
  return localeInfo[locale].currency
}

// 語系驗證
export function isValidLocale(locale: string): locale is Locale {
  return locales.includes(locale as Locale)
}

// 瀏覽器語系偵測
export function detectBrowserLocale(): Locale {
  if (typeof window === 'undefined') {
    return defaultLocale
  }
  
  const browserLanguage = navigator.language || navigator.languages?.[0]
  
  if (!browserLanguage) {
    return defaultLocale
  }
  
  // 完全匹配
  if (isValidLocale(browserLanguage)) {
    return browserLanguage
  }
  
  // 語言匹配（忽略地區）
  const language = browserLanguage.split('-')[0]
  const matchedLocale = locales.find(locale => locale.startsWith(language))
  
  if (matchedLocale) {
    return matchedLocale
  }
  
  // 特殊處理中文
  if (language === 'zh') {
    if (browserLanguage.includes('TW') || browserLanguage.includes('HK') || browserLanguage.includes('Hant')) {
      return 'zh-Hant'
    }
  }
  
  return defaultLocale
}

// React Hook for translations
export function useTranslations(locale: Locale) {
  const [dictionary, setDictionary] = React.useState<Dictionary>({})
  
  React.useEffect(() => {
    loadDictionary(locale).then(setDictionary)
  }, [locale])
  
  return createTranslator(dictionary)
}

// 伺服器端翻譯工具
export async function getServerTranslations(locale: Locale = getCurrentLocale()) {
  const dictionary = await loadDictionary(locale)
  return createTranslator(dictionary)
}
