import { FullConfig } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'

async function globalTeardown(config: FullConfig) {
  console.log('🧹 Cleaning up E2E test environment...')

  // 初始化 Supabase 客戶端
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  try {
    // 清理測試資料
    await cleanupTestData(supabase)

    // 重置環境變數
    delete process.env.NODE_ENV
    delete process.env.DISABLE_ANALYTICS
    delete process.env.DISABLE_EMAILS

    console.log('✅ E2E test environment cleanup complete')

  } catch (error) {
    console.error('❌ Failed to cleanup E2E test environment:', error)
  }
}

async function cleanupTestData(supabase: any) {
  try {
    // 刪除測試用戶的相關資料
    const testEmails = [
      'e2e-test@example.com',
      'e2e-teacher@example.com'
    ]

    for (const email of testEmails) {
      const { data: user } = await supabase.auth.admin.getUserByEmail(email)
      
      if (user) {
        // 刪除用戶相關資料
        await supabase.from('submissions').delete().eq('author_id', user.id)
        await supabase.from('bookmarks').delete().eq('user_id', user.id)
        await supabase.from('user_subscriptions').delete().eq('user_id', user.id)
        await supabase.from('practice_sessions').delete().eq('user_id', user.id)
        await supabase.from('events').delete().eq('user_id', user.id)
        
        // 刪除用戶帳號
        await supabase.auth.admin.deleteUser(user.id)
      }
    }

    // 清理測試課程
    await supabase.from('courses').delete().eq('title', 'E2E Test Course')
    
    // 清理測試方案
    await supabase.from('plans').delete().eq('id', 'test-monthly')

  } catch (error) {
    console.warn('Warning: Some cleanup operations failed:', error)
  }
}

export default globalTeardown
