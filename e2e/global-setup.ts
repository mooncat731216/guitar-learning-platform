import { chromium, FullConfig } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'

async function globalSetup(config: FullConfig) {
  console.log('🚀 Setting up E2E test environment...')

  // 初始化 Supabase 客戶端
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  try {
    // 1. 清理測試資料
    await cleanupTestData(supabase)

    // 2. 建立測試用戶
    await createTestUsers(supabase)

    // 3. 建立測試課程和內容
    await createTestContent(supabase)

    // 4. 設定測試環境變數
    await setupTestEnvironment()

    console.log('✅ E2E test environment setup complete')

  } catch (error) {
    console.error('❌ Failed to setup E2E test environment:', error)
    throw error
  }
}

async function cleanupTestData(supabase: any) {
  console.log('🧹 Cleaning up existing test data...')

  try {
    // 刪除測試用戶的相關資料
    const testEmails = [
      'e2e-test@example.com',
      'e2e-teacher@example.com'
    ]

    for (const email of testEmails) {
      // 獲取用戶 ID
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

  } catch (error) {
    console.warn('Warning: Some cleanup operations failed:', error)
  }
}

async function createTestUsers(supabase: any) {
  console.log('👤 Creating test users...')

  // 建立測試學生
  const { data: student, error: studentError } = await supabase.auth.admin.createUser({
    email: 'e2e-test@example.com',
    password: 'TestPassword123!',
    email_confirm: true,
    user_metadata: {
      full_name: 'E2E Test User'
    }
  })

  if (studentError) {
    console.error('Failed to create test student:', studentError)
  } else {
    // 建立學生 profile
    await supabase.from('profiles').upsert({
      id: student.user.id,
      full_name: 'E2E Test User',
      role: 'student'
    })
  }

  // 建立測試老師
  const { data: teacher, error: teacherError } = await supabase.auth.admin.createUser({
    email: 'e2e-teacher@example.com',
    password: 'TeacherPassword123!',
    email_confirm: true,
    user_metadata: {
      full_name: 'E2E Test Teacher'
    }
  })

  if (teacherError) {
    console.error('Failed to create test teacher:', teacherError)
  } else {
    // 建立老師 profile
    await supabase.from('profiles').upsert({
      id: teacher.user.id,
      full_name: 'E2E Test Teacher',
      role: 'instructor'
    })
  }
}

async function createTestContent(supabase: any) {
  console.log('📚 Creating test content...')

  try {
    // 建立測試課程
    const { data: course, error: courseError } = await supabase
      .from('courses')
      .insert({
        title: 'E2E Test Course',
        description: 'This is a test course for E2E testing',
        difficulty_level: 1,
        category: 'beginner',
        price_cents: 999,
        published: true,
        instructor_id: (await supabase.auth.admin.getUserByEmail('e2e-teacher@example.com')).data?.user?.id
      })
      .select()
      .single()

    if (courseError) {
      console.error('Failed to create test course:', courseError)
      return
    }

    // 建立測試章節
    const { error: lessonError } = await supabase
      .from('lessons')
      .insert({
        course_id: course.id,
        title: 'E2E Test Lesson',
        description: 'This is a test lesson for E2E testing',
        video_url: 'https://example.com/test-video.mp4',
        duration_seconds: 300,
        sort_order: 1,
        is_free: false
      })

    if (lessonError) {
      console.error('Failed to create test lesson:', lessonError)
    }

    // 建立測試任務
    await supabase
      .from('tasks')
      .insert([
        {
          course_id: course.id,
          title: 'Watch the lesson',
          description: 'Complete watching the first lesson',
          type: 'watch_lesson',
          target_id: '1',
          points: 10,
          sort_order: 1
        },
        {
          course_id: course.id,
          title: 'Submit your work',
          description: 'Upload your practice video',
          type: 'submit_work',
          points: 20,
          sort_order: 2
        }
      ])

    // 建立測試方案
    await supabase
      .from('plans')
      .upsert({
        id: 'test-monthly',
        name: 'Test Monthly Plan',
        description: 'Monthly plan for E2E testing',
        price_cents: 999,
        currency: 'TWD',
        duration_months: 1,
        stripe_price_id: 'price_test_monthly',
        active: true
      })

  } catch (error) {
    console.error('Failed to create test content:', error)
  }
}

async function setupTestEnvironment() {
  console.log('⚙️ Setting up test environment...')

  // 設定測試環境變數
  process.env.NODE_ENV = 'test'
  process.env.STRIPE_PUBLISHABLE_KEY = 'pk_test_...' // 測試用 Stripe key
  process.env.STRIPE_SECRET_KEY = 'sk_test_...' // 測試用 Stripe key

  // 設定測試用的 Webhook endpoints
  process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_...'

  // 禁用某些生產環境功能
  process.env.DISABLE_ANALYTICS = 'true'
  process.env.DISABLE_EMAILS = 'true'
}

export default globalSetup
