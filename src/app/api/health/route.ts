import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

interface HealthCheck {
  service: string
  status: 'healthy' | 'degraded' | 'unhealthy'
  responseTime: number
  error?: string
  details?: any
}

export async function GET(request: NextRequest) {
  const startTime = Date.now()
  const checks: HealthCheck[] = []
  
  try {
    // 檢查資料庫連線
    const dbCheck = await checkDatabase()
    checks.push(dbCheck)

    // 檢查 Realtime 連線
    const realtimeCheck = await checkRealtime()
    checks.push(realtimeCheck)

    // 檢查 CDN 連線
    const cdnCheck = await checkCDN()
    checks.push(cdnCheck)

    // 檢查外部服務
    const stripeCheck = await checkStripe()
    checks.push(stripeCheck)

    // 檢查快取系統
    const cacheCheck = await checkCache()
    checks.push(cacheCheck)

    // 檢查檔案系統
    const storageCheck = await checkStorage()
    checks.push(storageCheck)

    // 計算整體狀態
    const overallStatus = calculateOverallStatus(checks)
    const totalResponseTime = Date.now() - startTime

    const healthReport = {
      status: overallStatus,
      timestamp: new Date().toISOString(),
      responseTime: totalResponseTime,
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV,
      checks,
      summary: {
        healthy: checks.filter(c => c.status === 'healthy').length,
        degraded: checks.filter(c => c.status === 'degraded').length,
        unhealthy: checks.filter(c => c.status === 'unhealthy').length,
        total: checks.length
      }
    }

    // 記錄健康檢查事件
    await logHealthCheck(healthReport)

    // 根據狀態返回適當的 HTTP 狀態碼
    const httpStatus = overallStatus === 'healthy' ? 200 : 
                      overallStatus === 'degraded' ? 200 : 503

    return NextResponse.json(healthReport, { status: httpStatus })

  } catch (error) {
    console.error('Health check failed:', error)
    
    const errorReport = {
      status: 'unhealthy' as const,
      timestamp: new Date().toISOString(),
      responseTime: Date.now() - startTime,
      error: error instanceof Error ? error.message : 'Unknown error',
      checks
    }

    return NextResponse.json(errorReport, { status: 503 })
  }
}

async function checkDatabase(): Promise<HealthCheck> {
  const startTime = Date.now()
  
  try {
    // 簡單的資料庫查詢測試
    const { data, error } = await supabaseAdmin
      .from('profiles')
      .select('count')
      .limit(1)
      .single()

    const responseTime = Date.now() - startTime

    if (error) {
      return {
        service: 'database',
        status: 'unhealthy',
        responseTime,
        error: error.message
      }
    }

    return {
      service: 'database',
      status: responseTime < 1000 ? 'healthy' : 'degraded',
      responseTime,
      details: { connection: 'active' }
    }
  } catch (error) {
    return {
      service: 'database',
      status: 'unhealthy',
      responseTime: Date.now() - startTime,
      error: error instanceof Error ? error.message : 'Database connection failed'
    }
  }
}

async function checkRealtime(): Promise<HealthCheck> {
  const startTime = Date.now()
  
  try {
    // 檢查 Realtime 連線狀態
    const channel = supabaseAdmin.channel('health-check')
    
    return new Promise((resolve) => {
      const timeout = setTimeout(() => {
        channel.unsubscribe()
        resolve({
          service: 'realtime',
          status: 'degraded',
          responseTime: Date.now() - startTime,
          error: 'Connection timeout'
        })
      }, 5000)

      channel
        .on('presence', { event: 'sync' }, () => {
          clearTimeout(timeout)
          channel.unsubscribe()
          resolve({
            service: 'realtime',
            status: 'healthy',
            responseTime: Date.now() - startTime,
            details: { connection: 'active' }
          })
        })
        .subscribe()
    })
  } catch (error) {
    return {
      service: 'realtime',
      status: 'unhealthy',
      responseTime: Date.now() - startTime,
      error: error instanceof Error ? error.message : 'Realtime connection failed'
    }
  }
}

async function checkCDN(): Promise<HealthCheck> {
  const startTime = Date.now()
  
  try {
    const cdnUrl = process.env.BUNNY_CDN_URL || 'https://cdn.example.com'
    const response = await fetch(`${cdnUrl}/health`, {
      method: 'HEAD',
      signal: AbortSignal.timeout(5000)
    })

    const responseTime = Date.now() - startTime

    return {
      service: 'cdn',
      status: response.ok ? 'healthy' : 'degraded',
      responseTime,
      details: { 
        statusCode: response.status,
        url: cdnUrl
      }
    }
  } catch (error) {
    return {
      service: 'cdn',
      status: 'degraded', // CDN 不是關鍵服務
      responseTime: Date.now() - startTime,
      error: error instanceof Error ? error.message : 'CDN check failed'
    }
  }
}

async function checkStripe(): Promise<HealthCheck> {
  const startTime = Date.now()
  
  try {
    if (!process.env.STRIPE_SECRET_KEY) {
      return {
        service: 'stripe',
        status: 'degraded',
        responseTime: 0,
        error: 'Stripe not configured'
      }
    }

    // 簡單的 Stripe API 測試
    const response = await fetch('https://api.stripe.com/v1/account', {
      headers: {
        'Authorization': `Bearer ${process.env.STRIPE_SECRET_KEY}`
      },
      signal: AbortSignal.timeout(5000)
    })

    const responseTime = Date.now() - startTime

    return {
      service: 'stripe',
      status: response.ok ? 'healthy' : 'degraded',
      responseTime,
      details: { statusCode: response.status }
    }
  } catch (error) {
    return {
      service: 'stripe',
      status: 'degraded', // 支付不是即時關鍵服務
      responseTime: Date.now() - startTime,
      error: error instanceof Error ? error.message : 'Stripe check failed'
    }
  }
}

async function checkCache(): Promise<HealthCheck> {
  const startTime = Date.now()
  
  try {
    // 檢查 Next.js 快取
    const testKey = `health-check-${Date.now()}`
    const testValue = 'test-value'
    
    // 這裡可以檢查 Redis 或其他快取系統
    // 目前使用簡單的記憶體測試
    const cache = new Map()
    cache.set(testKey, testValue)
    const retrieved = cache.get(testKey)
    
    const responseTime = Date.now() - startTime

    return {
      service: 'cache',
      status: retrieved === testValue ? 'healthy' : 'degraded',
      responseTime,
      details: { type: 'memory' }
    }
  } catch (error) {
    return {
      service: 'cache',
      status: 'degraded',
      responseTime: Date.now() - startTime,
      error: error instanceof Error ? error.message : 'Cache check failed'
    }
  }
}

async function checkStorage(): Promise<HealthCheck> {
  const startTime = Date.now()
  
  try {
    // 檢查 Supabase Storage
    const { data, error } = await supabaseAdmin.storage
      .from('public')
      .list('', { limit: 1 })

    const responseTime = Date.now() - startTime

    if (error) {
      return {
        service: 'storage',
        status: 'degraded',
        responseTime,
        error: error.message
      }
    }

    return {
      service: 'storage',
      status: 'healthy',
      responseTime,
      details: { buckets: 'accessible' }
    }
  } catch (error) {
    return {
      service: 'storage',
      status: 'degraded',
      responseTime: Date.now() - startTime,
      error: error instanceof Error ? error.message : 'Storage check failed'
    }
  }
}

function calculateOverallStatus(checks: HealthCheck[]): 'healthy' | 'degraded' | 'unhealthy' {
  const unhealthyCount = checks.filter(c => c.status === 'unhealthy').length
  const degradedCount = checks.filter(c => c.status === 'degraded').length
  
  // 如果有任何關鍵服務不健康
  const criticalServices = ['database']
  const criticalUnhealthy = checks.filter(c => 
    criticalServices.includes(c.service) && c.status === 'unhealthy'
  ).length

  if (criticalUnhealthy > 0) {
    return 'unhealthy'
  }

  if (unhealthyCount > 0 || degradedCount > checks.length / 2) {
    return 'degraded'
  }

  return 'healthy'
}

async function logHealthCheck(report: any): Promise<void> {
  try {
    // 記錄健康檢查結果到事件表
    await supabaseAdmin
      .from('events')
      .insert({
        type: 'health_check',
        metadata: {
          status: report.status,
          responseTime: report.responseTime,
          summary: report.summary,
          timestamp: report.timestamp
        }
      })
  } catch (error) {
    console.error('Failed to log health check:', error)
  }
}
