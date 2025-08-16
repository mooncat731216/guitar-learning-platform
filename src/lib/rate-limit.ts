import { NextRequest } from 'next/server'

interface RateLimitResult {
  success: boolean
  remaining: number
  resetTime: number
}

// 內存存儲（生產環境建議使用 Redis）
const rateLimitStore = new Map<string, { count: number; resetTime: number }>()

// 清理過期記錄
setInterval(() => {
  const now = Date.now()
  for (const [key, value] of rateLimitStore.entries()) {
    if (value.resetTime < now) {
      rateLimitStore.delete(key)
    }
  }
}, 60000) // 每分鐘清理一次

export async function rateLimit(
  request: NextRequest,
  limit: number,
  window: string = '1m'
): Promise<RateLimitResult> {
  // 獲取客戶端標識
  const identifier = getClientIdentifier(request)
  
  // 解析時間窗口
  const windowMs = parseTimeWindow(window)
  const now = Date.now()
  const resetTime = now + windowMs
  
  // 獲取當前計數
  const key = `${identifier}:${window}`
  const current = rateLimitStore.get(key)
  
  if (!current || current.resetTime < now) {
    // 新的時間窗口
    rateLimitStore.set(key, { count: 1, resetTime })
    return {
      success: true,
      remaining: limit - 1,
      resetTime
    }
  }
  
  if (current.count >= limit) {
    // 超出限制
    return {
      success: false,
      remaining: 0,
      resetTime: current.resetTime
    }
  }
  
  // 增加計數
  current.count++
  rateLimitStore.set(key, current)
  
  return {
    success: true,
    remaining: limit - current.count,
    resetTime: current.resetTime
  }
}

function getClientIdentifier(request: NextRequest): string {
  // 優先使用 IP 地址
  const forwarded = request.headers.get('x-forwarded-for')
  const realIp = request.headers.get('x-real-ip')
  const ip = forwarded?.split(',')[0] || realIp || 'unknown'
  
  // 如果有用戶認證，可以結合用戶 ID
  const userAgent = request.headers.get('user-agent') || 'unknown'
  
  return `${ip}:${userAgent.substring(0, 50)}`
}

function parseTimeWindow(window: string): number {
  const match = window.match(/^(\d+)([smhd])$/)
  if (!match) {
    throw new Error('Invalid time window format')
  }
  
  const value = parseInt(match[1])
  const unit = match[2]
  
  switch (unit) {
    case 's': return value * 1000
    case 'm': return value * 60 * 1000
    case 'h': return value * 60 * 60 * 1000
    case 'd': return value * 24 * 60 * 60 * 1000
    default: throw new Error('Invalid time unit')
  }
}
