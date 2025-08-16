// Sentry 錯誤追蹤和效能監控設定

import * as Sentry from '@sentry/nextjs'

// Sentry 初始化配置
export function initSentry() {
  if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
    Sentry.init({
      dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
      environment: process.env.NODE_ENV,
      
      // 效能監控
      tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
      
      // 會話重播
      replaysSessionSampleRate: 0.1,
      replaysOnErrorSampleRate: 1.0,
      
      // 整合設定
      integrations: [
        new Sentry.BrowserTracing({
          // 自動追蹤路由變化
          routingInstrumentation: Sentry.nextRouterInstrumentation,
          
          // 追蹤特定操作
          tracePropagationTargets: [
            'localhost',
            /^https:\/\/.*\.supabase\.co/,
            /^https:\/\/api\.stripe\.com/,
          ],
        }),
        new Sentry.Replay({
          // 遮罩敏感資料
          maskAllText: true,
          maskAllInputs: true,
          blockAllMedia: true,
        }),
      ],
      
      // 錯誤過濾
      beforeSend(event, hint) {
        // 過濾掉開發環境的錯誤
        if (process.env.NODE_ENV === 'development') {
          return null
        }
        
        // 過濾掉網路錯誤
        if (event.exception) {
          const error = hint.originalException
          if (error instanceof Error) {
            // 過濾掉常見的網路錯誤
            if (error.message.includes('Network Error') ||
                error.message.includes('fetch')) {
              return null
            }
          }
        }
        
        return event
      },
      
      // 效能事件過濾
      beforeSendTransaction(event) {
        // 過濾掉太短的事務
        if (event.spans && event.spans.length === 0) {
          return null
        }
        
        return event
      },
    })
  }
}

// 自定義錯誤追蹤函數
export function captureError(error: Error, context?: Record<string, any>) {
  Sentry.withScope((scope) => {
    if (context) {
      Object.keys(context).forEach(key => {
        scope.setContext(key, context[key])
      })
    }
    
    scope.setLevel('error')
    Sentry.captureException(error)
  })
}

// 用戶操作追蹤
export function captureUserAction(action: string, data?: Record<string, any>) {
  Sentry.addBreadcrumb({
    message: action,
    category: 'user-action',
    data,
    level: 'info',
  })
}

// 效能追蹤
export function startTransaction(name: string, op: string) {
  return Sentry.startTransaction({
    name,
    op,
  })
}

// API 錯誤追蹤
export function captureAPIError(
  error: Error, 
  request: Request, 
  response?: Response
) {
  Sentry.withScope((scope) => {
    scope.setContext('request', {
      url: request.url,
      method: request.method,
      headers: Object.fromEntries(request.headers.entries()),
    })
    
    if (response) {
      scope.setContext('response', {
        status: response.status,
        statusText: response.statusText,
      })
    }
    
    scope.setLevel('error')
    scope.setTag('api_error', true)
    Sentry.captureException(error)
  })
}

// 資料庫錯誤追蹤
export function captureDBError(error: Error, query?: string, params?: any) {
  Sentry.withScope((scope) => {
    if (query) {
      scope.setContext('database', {
        query,
        params,
      })
    }
    
    scope.setLevel('error')
    scope.setTag('db_error', true)
    Sentry.captureException(error)
  })
}

// 支付錯誤追蹤
export function capturePaymentError(
  error: Error, 
  paymentData?: Record<string, any>
) {
  Sentry.withScope((scope) => {
    if (paymentData) {
      // 移除敏感資料
      const sanitizedData = { ...paymentData }
      delete sanitizedData.card
      delete sanitizedData.payment_method
      
      scope.setContext('payment', sanitizedData)
    }
    
    scope.setLevel('error')
    scope.setTag('payment_error', true)
    Sentry.captureException(error)
  })
}

// 用戶認證錯誤追蹤
export function captureAuthError(error: Error, userId?: string) {
  Sentry.withScope((scope) => {
    if (userId) {
      scope.setUser({ id: userId })
    }
    
    scope.setLevel('error')
    scope.setTag('auth_error', true)
    Sentry.captureException(error)
  })
}

// 效能指標追蹤
export function capturePerformanceMetric(
  name: string, 
  value: number, 
  unit: string = 'ms'
) {
  Sentry.metrics.gauge(name, value, {
    unit,
    tags: {
      environment: process.env.NODE_ENV || 'development',
    },
  })
}

// Web Vitals 追蹤
export function captureWebVital(metric: any) {
  Sentry.metrics.gauge(`web_vital.${metric.name}`, metric.value, {
    unit: 'ms',
    tags: {
      environment: process.env.NODE_ENV || 'development',
    },
  })
}

// 自定義事件追蹤
export function captureCustomEvent(
  eventName: string, 
  data?: Record<string, any>
) {
  Sentry.addBreadcrumb({
    message: eventName,
    category: 'custom-event',
    data,
    level: 'info',
  })
  
  // 也可以發送到自定義分析
  if (typeof window !== 'undefined' && (window as any).analytics) {
    (window as any).analytics.track(eventName, data)
  }
}

// 用戶設定
export function setUser(user: {
  id: string
  email?: string
  username?: string
  subscription?: string
}) {
  Sentry.setUser({
    id: user.id,
    email: user.email,
    username: user.username,
    subscription: user.subscription,
  })
}

// 清除用戶資訊
export function clearUser() {
  Sentry.setUser(null)
}

// 設定標籤
export function setTag(key: string, value: string) {
  Sentry.setTag(key, value)
}

// 設定上下文
export function setContext(key: string, context: Record<string, any>) {
  Sentry.setContext(key, context)
}

// 錯誤邊界組件
export function withSentryErrorBoundary<P extends object>(
  Component: React.ComponentType<P>
) {
  return Sentry.withErrorBoundary(Component, {
    fallback: ({ error, resetError }) => (
      <div className="flex flex-col items-center justify-center min-h-screen p-4">
        <div className="text-center max-w-md">
          <h2 className="text-2xl font-bold text-red-600 mb-4">
            糟糕！出現了錯誤
          </h2>
          <p className="text-gray-600 mb-6">
            我們已經記錄了這個錯誤，並會盡快修復。
          </p>
          <button
            onClick={resetError}
            className="px-4 py-2 bg-blue-500 text-white rounded hover:bg-blue-600"
          >
            重試
          </button>
        </div>
      </div>
    ),
    beforeCapture: (scope, error, errorInfo) => {
      scope.setContext('errorBoundary', errorInfo)
      scope.setLevel('error')
    },
  })
}

// React Hook for error tracking
export function useSentryError() {
  return {
    captureError,
    captureUserAction,
    captureCustomEvent,
    setUser,
    clearUser,
  }
}
