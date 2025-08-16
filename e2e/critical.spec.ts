import { test, expect, Page } from '@playwright/test'

// 測試用戶資料
const TEST_USER = {
  email: 'e2e-test@example.com',
  password: 'TestPassword123!',
  name: 'E2E Test User'
}

const TEST_TEACHER = {
  email: 'e2e-teacher@example.com',
  password: 'TeacherPassword123!',
  name: 'E2E Test Teacher'
}

// 關鍵路徑測試：完整用戶旅程
test.describe('Critical User Journey', () => {
  test.beforeEach(async ({ page }) => {
    // 清理測試環境
    await page.goto('/')
    await page.evaluate(() => {
      localStorage.clear()
      sessionStorage.clear()
    })
  })

  test('Complete user journey: Register → Subscribe → Learn → Submit → Badge', async ({ page }) => {
    // 1. 用戶註冊
    await test.step('User Registration', async () => {
      await page.goto('/auth/register')
      
      await page.fill('[data-testid="email-input"]', TEST_USER.email)
      await page.fill('[data-testid="password-input"]', TEST_USER.password)
      await page.fill('[data-testid="name-input"]', TEST_USER.name)
      
      await page.click('[data-testid="register-button"]')
      
      // 等待註冊成功
      await expect(page).toHaveURL(/\/auth\/verify/)
      
      // 模擬 email 驗證（在測試環境中自動驗證）
      if (process.env.NODE_ENV === 'test') {
        await page.goto('/auth/callback?token=test-verification-token')
      }
      
      await expect(page).toHaveURL('/')
    })

    // 2. 訂閱月方案
    await test.step('Monthly Subscription', async () => {
      await page.goto('/subscribe')
      
      // 選擇月方案
      await page.click('[data-testid="plan-monthly"]')
      
      // 填寫付款資訊（測試模式）
      await page.fill('[data-testid="card-number"]', '4242424242424242')
      await page.fill('[data-testid="card-expiry"]', '12/25')
      await page.fill('[data-testid="card-cvc"]', '123')
      
      await page.click('[data-testid="subscribe-button"]')
      
      // 等待付款成功
      await expect(page.locator('[data-testid="success-message"]')).toBeVisible()
      await expect(page).toHaveURL(/\/me/)
    })

    // 3. 播放簽名影片
    await test.step('Play Protected Video', async () => {
      await page.goto('/courses/1/lessons/1')
      
      // 等待影片載入
      await expect(page.locator('[data-testid="video-player"]')).toBeVisible()
      
      // 點擊播放
      await page.click('[data-testid="play-button"]')
      
      // 等待影片開始播放
      await page.waitForTimeout(2000)
      
      // 檢查影片是否正在播放
      const isPlaying = await page.evaluate(() => {
        const video = document.querySelector('video') as HTMLVideoElement
        return video && !video.paused
      })
      
      expect(isPlaying).toBe(true)
    })

    // 4. 使用 A-B 循環和書籤
    await test.step('A-B Loop and Bookmarks', async () => {
      // 設定 A 點
      await page.click('[data-testid="set-point-a"]')
      
      // 快進一點
      await page.keyboard.press('ArrowRight')
      await page.keyboard.press('ArrowRight')
      
      // 設定 B 點
      await page.click('[data-testid="set-point-b"]')
      
      // 啟用 A-B 循環
      await page.click('[data-testid="toggle-ab-loop"]')
      
      // 等待循環播放
      await page.waitForTimeout(3000)
      
      // 新增書籤
      await page.keyboard.press('b')
      
      await page.fill('[data-testid="bookmark-title"]', 'Test Bookmark')
      await page.click('[data-testid="save-bookmark"]')
      
      // 檢查書籤是否已新增
      await expect(page.locator('[data-testid="bookmark-list"]')).toContainText('Test Bookmark')
    })

    // 5. 上傳作品投稿
    await test.step('Submit YouTube Work', async () => {
      await page.goto('/upload')
      
      await page.fill('[data-testid="youtube-url"]', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
      await page.selectOption('[data-testid="lesson-select"]', '1')
      await page.fill('[data-testid="submission-title"]', 'E2E Test Submission')
      await page.fill('[data-testid="submission-description"]', 'This is a test submission from E2E tests')
      
      await page.click('[data-testid="submit-button"]')
      
      // 等待提交成功
      await expect(page.locator('[data-testid="success-message"]')).toBeVisible()
      await expect(page.locator('[data-testid="success-message"]')).toContainText('投稿成功')
    })

    // 6. 老師審核（切換到老師帳號）
    await test.step('Teacher Review', async () => {
      // 登出學生帳號
      await page.click('[data-testid="user-menu"]')
      await page.click('[data-testid="logout-button"]')
      
      // 登入老師帳號
      await page.goto('/auth/login')
      await page.fill('[data-testid="email-input"]', TEST_TEACHER.email)
      await page.fill('[data-testid="password-input"]', TEST_TEACHER.password)
      await page.click('[data-testid="login-button"]')
      
      // 前往審核頁面
      await page.goto('/admin/submissions')
      
      // 找到待審核的投稿
      await expect(page.locator('[data-testid="submission-item"]')).toBeVisible()
      
      // 點擊審核
      await page.click('[data-testid="review-submission"]')
      
      // 給予評分
      await page.click('[data-testid="rating-4"]')
      await page.fill('[data-testid="feedback-text"]', 'Great work! Keep practicing.')
      
      // 核准投稿
      await page.click('[data-testid="approve-button"]')
      
      // 等待審核完成
      await expect(page.locator('[data-testid="success-message"]')).toBeVisible()
    })

    // 7. 學生查看講評和獲得徽章
    await test.step('Student View Feedback and Badge', async () => {
      // 登出老師帳號
      await page.click('[data-testid="user-menu"]')
      await page.click('[data-testid="logout-button"]')
      
      // 登入學生帳號
      await page.goto('/auth/login')
      await page.fill('[data-testid="email-input"]', TEST_USER.email)
      await page.fill('[data-testid="password-input"]', TEST_USER.password)
      await page.click('[data-testid="login-button"]')
      
      // 前往我的投稿頁面
      await page.goto('/me/submissions')
      
      // 檢查投稿狀態
      await expect(page.locator('[data-testid="submission-status"]')).toContainText('已核准')
      
      // 查看講評
      await page.click('[data-testid="view-feedback"]')
      await expect(page.locator('[data-testid="feedback-content"]')).toContainText('Great work!')
      
      // 檢查是否獲得徽章
      await page.goto('/me/badges')
      await expect(page.locator('[data-testid="badge-first-submission"]')).toBeVisible()
    })

    // 8. 完成課程任務
    await test.step('Complete Course Tasks', async () => {
      await page.goto('/courses/1')
      
      // 檢查任務列表
      await expect(page.locator('[data-testid="task-list"]')).toBeVisible()
      
      // 完成觀看任務
      await page.click('[data-testid="task-watch-lesson"]')
      await expect(page.locator('[data-testid="task-watch-lesson"]')).toHaveClass(/completed/)
      
      // 完成投稿任務（已在前面步驟完成）
      await expect(page.locator('[data-testid="task-submit-work"]')).toHaveClass(/completed/)
      
      // 檢查課程完成徽章
      await page.goto('/me/badges')
      await expect(page.locator('[data-testid="badge-course-complete"]')).toBeVisible()
    })

    // 9. 使用練功神器
    await test.step('Practice Tools', async () => {
      await page.goto('/practice')
      
      // 測試節拍器
      await page.click('[data-testid="metronome-tab"]')
      await page.click('[data-testid="metronome-play"]')
      
      // 等待節拍器開始
      await page.waitForTimeout(2000)
      
      // 檢查節拍器是否在運行
      const isMetronomeRunning = await page.locator('[data-testid="metronome-status"]').textContent()
      expect(isMetronomeRunning).toContain('播放中')
      
      // 測試調音器（需要麥克風權限）
      await page.click('[data-testid="tuner-tab"]')
      
      // 在測試環境中模擬麥克風權限
      await page.evaluate(() => {
        // Mock getUserMedia for testing
        Object.defineProperty(navigator, 'mediaDevices', {
          value: {
            getUserMedia: () => Promise.resolve({
              getTracks: () => [{ stop: () => {} }]
            })
          }
        })
      })
      
      await page.click('[data-testid="tuner-start"]')
      await expect(page.locator('[data-testid="tuner-status"]')).toContainText('監聽中')
      
      // 測試練習計時器
      await page.click('[data-testid="timer-tab"]')
      await page.click('[data-testid="timer-start"]')
      
      // 等待計時器運行
      await page.waitForTimeout(3000)
      
      // 停止計時器
      await page.click('[data-testid="timer-stop"]')
      
      // 填寫練習記錄
      await page.fill('[data-testid="practice-notes"]', 'E2E test practice session')
      await page.click('[data-testid="save-practice"]')
      
      await expect(page.locator('[data-testid="success-message"]')).toBeVisible()
    })

    // 10. 檢查推薦系統
    await test.step('Recommendation System', async () => {
      await page.goto('/')
      
      // 檢查 For You 推薦區塊
      await expect(page.locator('[data-testid="for-you-section"]')).toBeVisible()
      await expect(page.locator('[data-testid="recommended-course"]')).toHaveCount.greaterThan(0)
      
      // 檢查下一步學習推薦
      await expect(page.locator('[data-testid="next-step-section"]')).toBeVisible()
      
      // 點擊推薦課程
      await page.click('[data-testid="recommended-course"]:first-child')
      
      // 檢查是否正確導航到課程頁面
      await expect(page).toHaveURL(/\/courses\/\d+/)
    })
  })

  // 效能測試
  test('Performance benchmarks', async ({ page }) => {
    // 測試首頁載入效能
    const startTime = Date.now()
    await page.goto('/')
    const loadTime = Date.now() - startTime
    
    expect(loadTime).toBeLessThan(3000) // 首頁應在 3 秒內載入
    
    // 檢查 Core Web Vitals
    const metrics = await page.evaluate(() => {
      return new Promise((resolve) => {
        new PerformanceObserver((list) => {
          const entries = list.getEntries()
          const vitals: any = {}
          
          entries.forEach((entry: any) => {
            if (entry.name === 'largest-contentful-paint') {
              vitals.lcp = entry.value
            }
            if (entry.name === 'first-input-delay') {
              vitals.fid = entry.value
            }
            if (entry.name === 'cumulative-layout-shift') {
              vitals.cls = entry.value
            }
          })
          
          resolve(vitals)
        }).observe({ entryTypes: ['largest-contentful-paint', 'first-input', 'layout-shift'] })
        
        // 超時保護
        setTimeout(() => resolve({}), 5000)
      })
    })
    
    console.log('Core Web Vitals:', metrics)
  })

  // 安全性測試
  test('Security checks', async ({ page }) => {
    // 檢查 CSP 標頭
    const response = await page.goto('/')
    const cspHeader = response?.headers()['content-security-policy']
    
    expect(cspHeader).toBeDefined()
    expect(cspHeader).toContain("frame-ancestors 'none'")
    
    // 檢查未授權存取
    await page.goto('/admin/submissions')
    await expect(page).toHaveURL(/\/auth\/login/)
    
    // 檢查 XSS 防護
    await page.goto('/search?q=<script>alert("xss")</script>')
    
    const alertFired = await page.evaluate(() => {
      return new Promise((resolve) => {
        const originalAlert = window.alert
        let alertCalled = false
        
        window.alert = () => {
          alertCalled = true
        }
        
        setTimeout(() => {
          window.alert = originalAlert
          resolve(alertCalled)
        }, 1000)
      })
    })
    
    expect(alertFired).toBe(false)
  })

  // 可用性測試
  test('Accessibility checks', async ({ page }) => {
    await page.goto('/')
    
    // 檢查基本的可用性要求
    const axeResults = await page.evaluate(() => {
      // 簡單的可用性檢查
      const issues = []
      
      // 檢查圖片 alt 屬性
      const images = document.querySelectorAll('img')
      images.forEach((img, index) => {
        if (!img.alt) {
          issues.push(`Image ${index} missing alt attribute`)
        }
      })
      
      // 檢查表單標籤
      const inputs = document.querySelectorAll('input')
      inputs.forEach((input, index) => {
        if (!input.labels?.length && !input.getAttribute('aria-label')) {
          issues.push(`Input ${index} missing label`)
        }
      })
      
      return issues
    })
    
    expect(axeResults.length).toBe(0)
  })
})

// 清理函數
test.afterAll(async () => {
  // 清理測試資料
  console.log('Cleaning up test data...')
  
  // 這裡可以加入清理測試用戶、投稿等資料的邏輯
  // 例如：呼叫清理 API 或直接操作資料庫
})
