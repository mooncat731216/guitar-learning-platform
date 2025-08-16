/**
 * 安全與內容過濾工具
 * 包含反盜用、防濫用、內容審核功能
 */

import { supabase } from './supabase'

// 基本髒話和不當詞彙列表
const BLOCKED_WORDS = [
  // 中文髒話
  '幹', '靠', '操', '屌', '婊', '賤', '垃圾', '白痴', '智障', '腦殘', '死', '殺',
  '媽的', '他媽', '你媽', '草', '肏', '干', '淦', '機掰', '雞掰', '北七', '87',
  
  // 英文髒話
  'fuck', 'shit', 'damn', 'bitch', 'asshole', 'bastard', 'crap', 'piss',
  'cock', 'dick', 'pussy', 'whore', 'slut', 'nigger', 'faggot', 'retard',
  
  // 其他不當內容
  '色情', '裸體', '性愛', '做愛', '自殺', '殺人', '毒品', '大麻', '海洛因',
  'porn', 'sex', 'nude', 'naked', 'suicide', 'kill', 'murder', 'drug', 'cocaine'
]

// 垃圾內容模式
const SPAM_PATTERNS = [
  /(.)\1{10,}/, // 重複字符超過10次
  /[A-Z]{20,}/, // 連續大寫超過20個
  /(https?:\/\/[^\s]+){3,}/, // 超過3個連結
  /\d{10,}/, // 超過10位數字
  /(.{1,10})\1{5,}/ // 短語重複超過5次
]

/**
 * 檢查文字是否包含不當內容
 */
export function containsInappropriateContent(text: string): boolean {
  const lowerText = text.toLowerCase()
  return BLOCKED_WORDS.some(word => lowerText.includes(word.toLowerCase()))
}

/**
 * 檢查是否為垃圾內容
 */
export function isSpamContent(text: string): boolean {
  return SPAM_PATTERNS.some(pattern => pattern.test(text))
}

/**
 * 清理和驗證文字內容
 */
export function validateAndCleanText(
  text: string, 
  maxLength: number = 500,
  options: {
    allowEmpty?: boolean
    checkSpam?: boolean
    checkInappropriate?: boolean
  } = {}
): {
  isValid: boolean
  cleanText: string
  error?: string
} {
  const {
    allowEmpty = false,
    checkSpam = true,
    checkInappropriate = true
  } = options

  // 移除多餘空白和特殊字符
  const cleanText = text
    .trim()
    .replace(/\s+/g, ' ') // 合併多個空白
    .replace(/[\u200B-\u200D\uFEFF]/g, '') // 移除零寬字符
  
  // 檢查長度
  if (!allowEmpty && cleanText.length === 0) {
    return {
      isValid: false,
      cleanText: '',
      error: '內容不能為空'
    }
  }
  
  if (cleanText.length > maxLength) {
    return {
      isValid: false,
      cleanText,
      error: `內容長度不能超過 ${maxLength} 字元`
    }
  }
  
  // 檢查垃圾內容
  if (checkSpam && isSpamContent(cleanText)) {
    return {
      isValid: false,
      cleanText,
      error: '內容疑似垃圾訊息'
    }
  }
  
  // 檢查不當內容
  if (checkInappropriate && containsInappropriateContent(cleanText)) {
    return {
      isValid: false,
      cleanText,
      error: '內容包含不當詞彙'
    }
  }
  
  return {
    isValid: true,
    cleanText
  }
}

/**
 * Rate Limiting 相關
 */
interface RateLimitEntry {
  count: number
  resetTime: number
  lastRequest: number
}

class RateLimiter {
  private store = new Map<string, RateLimitEntry>()
  private cleanupInterval: NodeJS.Timeout

  constructor() {
    // 每5分鐘清理過期的記錄
    this.cleanupInterval = setInterval(() => {
      this.cleanup()
    }, 5 * 60 * 1000)
  }

  /**
   * 檢查是否超過限制
   */
  checkLimit(
    key: string, 
    limit: number, 
    windowMs: number = 60000 // 預設1分鐘
  ): {
    allowed: boolean
    remaining: number
    resetTime: number
  } {
    const now = Date.now()
    const entry = this.store.get(key)

    if (!entry || now >= entry.resetTime) {
      // 新的時間窗口
      const newEntry: RateLimitEntry = {
        count: 1,
        resetTime: now + windowMs,
        lastRequest: now
      }
      this.store.set(key, newEntry)
      
      return {
        allowed: true,
        remaining: limit - 1,
        resetTime: newEntry.resetTime
      }
    }

    // 在現有時間窗口內
    if (entry.count >= limit) {
      return {
        allowed: false,
        remaining: 0,
        resetTime: entry.resetTime
      }
    }

    // 更新計數
    entry.count++
    entry.lastRequest = now
    this.store.set(key, entry)

    return {
      allowed: true,
      remaining: limit - entry.count,
      resetTime: entry.resetTime
    }
  }

  /**
   * 清理過期記錄
   */
  private cleanup() {
    const now = Date.now()
    for (const [key, entry] of this.store.entries()) {
      if (now >= entry.resetTime) {
        this.store.delete(key)
      }
    }
  }

  /**
   * 銷毀 Rate Limiter
   */
  destroy() {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval)
    }
    this.store.clear()
  }
}

// 全域 Rate Limiter 實例
export const rateLimiter = new RateLimiter()

/**
 * 生成 Rate Limit Key
 */
export function generateRateLimitKey(
  userId: string, 
  action: string, 
  ip?: string
): string {
  return `${action}:${userId}${ip ? `:${ip}` : ''}`
}

/**
 * 用戶行為分析
 */
export interface UserBehaviorAnalysis {
  isNewUser: boolean
  recentRejections: number
  submissionCount: number
  riskScore: number
  shouldAutoApprove: boolean
  cooldownUntil?: Date
}

/**
 * 分析用戶行為並決定審核策略
 */
export async function analyzeUserBehavior(
  userId: string,
  supabaseClient: any
): Promise<UserBehaviorAnalysis> {
  try {
    // 獲取用戶基本資訊
    const { data: profile } = await supabaseClient
      .from('profiles')
      .select('created_at')
      .eq('id', userId)
      .single()

    const isNewUser = profile 
      ? (Date.now() - new Date(profile.created_at).getTime()) < 7 * 24 * 60 * 60 * 1000 // 7天內註冊
      : true

    // 獲取用戶投稿歷史
    const { data: submissions } = await supabaseClient
      .from('submissions')
      .select('status, created_at')
      .eq('author_id', userId)
      .order('created_at', { ascending: false })
      .limit(20)

    const submissionCount = submissions?.length || 0
    const recentRejections = submissions?.filter(s => 
      s.status === 'rejected' && 
      (Date.now() - new Date(s.created_at).getTime()) < 7 * 24 * 60 * 60 * 1000
    ).length || 0

    // 計算風險分數
    let riskScore = 0
    if (isNewUser) riskScore += 30
    if (recentRejections >= 3) riskScore += 50
    if (recentRejections >= 1) riskScore += 20
    if (submissionCount === 0) riskScore += 20

    // 檢查是否需要冷卻
    let cooldownUntil: Date | undefined
    if (recentRejections >= 3) {
      const lastRejection = submissions?.find(s => s.status === 'rejected')
      if (lastRejection) {
        const lastRejectionTime = new Date(lastRejection.created_at)
        cooldownUntil = new Date(lastRejectionTime.getTime() + 24 * 60 * 60 * 1000) // 24小時冷卻
        
        if (cooldownUntil > new Date()) {
          riskScore = 100 // 冷卻期間風險分數最高
        }
      }
    }

    return {
      isNewUser,
      recentRejections,
      submissionCount,
      riskScore,
      shouldAutoApprove: riskScore < 30 && submissionCount > 5,
      cooldownUntil: cooldownUntil && cooldownUntil > new Date() ? cooldownUntil : undefined
    }
  } catch (error) {
    console.error('Failed to analyze user behavior:', error)
    
    // 發生錯誤時採用保守策略
    return {
      isNewUser: true,
      recentRejections: 0,
      submissionCount: 0,
      riskScore: 50,
      shouldAutoApprove: false
    }
  }
}

/**
 * 設備指紋生成
 */
export function generateDeviceHash(): string {
  if (typeof window === 'undefined') return 'server'

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  ctx?.fillText('Device fingerprint', 10, 10)
  const canvasFingerprint = canvas.toDataURL()

  const deviceInfo = {
    userAgent: navigator.userAgent,
    language: navigator.language,
    platform: navigator.platform,
    screen: `${screen.width}x${screen.height}x${screen.colorDepth}`,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    canvas: canvasFingerprint.slice(-50), // 只取後50字符
    storage: typeof(Storage) !== 'undefined',
    cookies: navigator.cookieEnabled
  }

  // 生成設備哈希
  const deviceString = JSON.stringify(deviceInfo)
  return btoa(deviceString).replace(/[^a-zA-Z0-9]/g, '').slice(0, 32)
}

/**
 * 獲取或生成設備ID
 */
export function getDeviceId(): string {
  if (typeof window === 'undefined') return 'server'

  const storageKey = 'guitar_device_id'
  let deviceId = localStorage.getItem(storageKey)

  if (!deviceId) {
    deviceId = generateDeviceHash()
    localStorage.setItem(storageKey, deviceId)
  }

  return deviceId
}

/**
 * Rate Limiting 檢查
 */
export async function checkRateLimit(
  actionType: string,
  targetId?: string
): Promise<{
  allowed: boolean
  reason?: string
  retryAfter?: number
  currentCount?: number
  limit?: number
}> {
  try {
    const { data, error } = await supabase.rpc('check_rate_limit', {
      p_action_type: actionType,
      p_target_id: targetId,
      p_window_minutes: 60,
      p_max_actions: getActionLimit(actionType)
    })

    if (error) {
      console.error('Rate limit check error:', error)
      return { allowed: true } // 發生錯誤時允許操作
    }

    return data || { allowed: true }
  } catch (error) {
    console.error('Rate limit check failed:', error)
    return { allowed: true }
  }
}

/**
 * 獲取不同操作的限制數量
 */
function getActionLimit(actionType: string): number {
  switch (actionType) {
    case 'like':
      return 100 // 每小時最多100個讚
    case 'comment':
      return 20  // 每小時最多20個評論
    case 'submission':
      return 5   // 每小時最多5個投稿
    case 'search':
      return 200 // 每小時最多200次搜尋
    default:
      return 30
  }
}

/**
 * 內容過濾檢查
 */
export async function checkContentFilter(content: string): Promise<{
  allowed: boolean
  reason?: string
  severity?: string
  matchedKeyword?: string
}> {
  try {
    const { data, error } = await supabase.rpc('check_content_filter', {
      p_content: content
    })

    if (error) {
      console.error('Content filter error:', error)
      return { allowed: true }
    }

    return data || { allowed: true }
  } catch (error) {
    console.error('Content filter failed:', error)
    return { allowed: true }
  }
}

/**
 * 信任分數相關
 */
export interface TrustScoreInfo {
  score: number
  level: 'very_low' | 'low' | 'medium' | 'high' | 'very_high'
  restrictions: string[]
}

export function getTrustLevel(score: number): TrustScoreInfo['level'] {
  if (score >= 80) return 'very_high'
  if (score >= 60) return 'high'
  if (score >= 40) return 'medium'
  if (score >= 20) return 'low'
  return 'very_low'
}

export function getTrustRestrictions(score: number): string[] {
  const restrictions: string[] = []

  if (score < 20) {
    restrictions.push('評論僅自己可見')
    restrictions.push('無法點讚他人作品')
    restrictions.push('投稿需要額外審核')
  } else if (score < 40) {
    restrictions.push('評論頻率受限')
    restrictions.push('投稿需要審核')
  } else if (score < 60) {
    restrictions.push('部分功能受限')
  }

  return restrictions
}

/**
 * 播放會話管理
 */
export class PlaybackSessionManager {
  private sessionId: string | null = null
  private heartbeatInterval: NodeJS.Timeout | null = null
  private deviceHash: string

  constructor() {
    this.deviceHash = getDeviceId()
  }

  async startSession(courseId: string, lessonId: string, videoPath: string): Promise<{
    success: boolean
    sessionId?: string
    error?: string
    retryAfter?: number
  }> {
    try {
      const deviceInfo = this.getDeviceInfo()

      const response = await fetch('/api/playback/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseId,
          lessonId,
          videoPath,
          deviceHash: this.deviceHash,
          deviceInfo
        })
      })

      const data = await response.json()

      if (response.ok && data.sessionId) {
        this.sessionId = data.sessionId
        this.startHeartbeat()
        return { success: true, sessionId: data.sessionId }
      } else {
        return {
          success: false,
          error: data.message || '無法開始播放會話',
          retryAfter: data.retry_after
        }
      }
    } catch (error) {
      console.error('Failed to start playback session:', error)
      return { success: false, error: '網路錯誤' }
    }
  }

  private startHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval)
    }

    this.heartbeatInterval = setInterval(async () => {
      if (this.sessionId) {
        try {
          await supabase.rpc('update_playback_heartbeat', {
            p_session_id: this.sessionId
          })
        } catch (error) {
          console.error('Heartbeat failed:', error)
        }
      }
    }, 30000) // 每30秒發送心跳
  }

  stopSession() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval)
      this.heartbeatInterval = null
    }
    this.sessionId = null
  }

  private getDeviceInfo() {
    if (typeof window === 'undefined') return {}

    return {
      screen: `${screen.width}x${screen.height}`,
      userAgent: navigator.userAgent,
      language: navigator.language,
      platform: navigator.platform,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
    }
  }
}

/**
 * 重複內容檢測
 */
const recentContent = new Map<string, number>()

export function checkDuplicateContent(content: string, windowMs: number = 60000): boolean {
  const now = Date.now()
  const contentHash = btoa(content).slice(0, 16)

  // 清理過期記錄
  for (const [hash, timestamp] of recentContent.entries()) {
    if (now - timestamp > windowMs) {
      recentContent.delete(hash)
    }
  }

  // 檢查是否重複
  if (recentContent.has(contentHash)) {
    return true // 是重複內容
  }

  // 記錄新內容
  recentContent.set(contentHash, now)
  return false
}
