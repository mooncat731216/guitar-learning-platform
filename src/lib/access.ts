export type Plan = 'free' | 'monthly' | 'yearly';

export interface UserSubscription {
  plan_id: string | null;
  status: string;
  current_period_end: string | null;
}

export interface CourseAccess {
  canAccess: boolean;
  reason?: 'no_subscription' | 'expired' | 'insufficient_plan' | 'free_content';
  requiredPlan?: Plan;
}

// 權限映射表
const PLAN_ENTITLEMENTS: Record<Plan, string[]> = {
  free: [],
  monthly: ['流行'],
  yearly: ['流行', '基礎', '系列:木18', '系列:烏18', '系列:電12']
};

/**
 * 檢查用戶是否可以存取特定課程
 */
export function canAccessCourse(
  subscription: UserSubscription | null,
  courseTags: string[]
): CourseAccess {
  // 如果沒有訂閱，只能看免費內容
  if (!subscription || !subscription.plan_id) {
    return {
      canAccess: false,
      reason: 'no_subscription',
      requiredPlan: getRequiredPlan(courseTags)
    };
  }

  // 檢查訂閱是否有效
  if (subscription.status !== 'active') {
    return {
      canAccess: false,
      reason: 'no_subscription',
      requiredPlan: getRequiredPlan(courseTags)
    };
  }

  // 檢查訂閱是否過期
  if (subscription.current_period_end) {
    const expiryDate = new Date(subscription.current_period_end);
    if (expiryDate < new Date()) {
      return {
        canAccess: false,
        reason: 'expired',
        requiredPlan: getRequiredPlan(courseTags)
      };
    }
  }

  // 檢查方案權限
  const planId = subscription.plan_id as Plan;
  const allowedTags = PLAN_ENTITLEMENTS[planId] || [];
  const hasAccess = courseTags.some(tag => allowedTags.includes(tag));

  if (!hasAccess) {
    return {
      canAccess: false,
      reason: 'insufficient_plan',
      requiredPlan: getRequiredPlan(courseTags)
    };
  }

  return { canAccess: true };
}

/**
 * 檢查章節是否可以存取（考慮免費章節）
 */
export function canAccessChapter(
  subscription: UserSubscription | null,
  courseTags: string[],
  isFreeChapter: boolean = false
): CourseAccess {
  // 免費章節任何人都可以看
  if (isFreeChapter) {
    return { 
      canAccess: true, 
      reason: 'free_content' 
    };
  }

  // 其他情況按課程權限檢查
  return canAccessCourse(subscription, courseTags);
}

/**
 * 根據課程標籤決定需要的最低方案
 */
function getRequiredPlan(courseTags: string[]): Plan {
  // 檢查是否需要年度方案
  const yearlyOnlyTags = ['基礎', '系列:木18', '系列:烏18', '系列:電12'];
  if (courseTags.some(tag => yearlyOnlyTags.includes(tag))) {
    return 'yearly';
  }

  // 檢查是否需要月度方案
  const monthlyTags = ['流行'];
  if (courseTags.some(tag => monthlyTags.includes(tag))) {
    return 'monthly';
  }

  return 'monthly'; // 預設建議月度方案
}

/**
 * 取得方案顯示名稱
 */
export function getPlanDisplayName(plan: Plan): string {
  const names: Record<Plan, string> = {
    free: '免費方案',
    monthly: '月度訂閱',
    yearly: '年度訂閱'
  };
  return names[plan];
}

/**
 * 取得方案可存取的內容描述
 */
export function getPlanFeatures(plan: Plan): string[] {
  const features: Record<Plan, string[]> = {
    free: ['免費試看章節', '基礎社群功能'],
    monthly: [
      '流行音樂課程',
      '基礎教學內容',
      '作品上傳與分享',
      '社群互動功能'
    ],
    yearly: [
      '所有流行音樂課程',
      '完整基礎教學',
      '進階系列課程',
      '獨家內容存取',
      '優先客服支援',
      '離線下載功能'
    ]
  };
  return features[plan];
}

/**
 * 檢查是否需要升級提示
 */
export function shouldShowUpgradePrompt(
  subscription: UserSubscription | null,
  courseTags: string[]
): boolean {
  const access = canAccessCourse(subscription, courseTags);
  return !access.canAccess && access.reason !== 'free_content';
}

/**
 * 取得升級提示訊息
 */
export function getUpgradeMessage(
  subscription: UserSubscription | null,
  courseTags: string[]
): string {
  const access = canAccessCourse(subscription, courseTags);
  
  if (access.canAccess) {
    return '';
  }

  switch (access.reason) {
    case 'no_subscription':
      return `此內容需要${getPlanDisplayName(access.requiredPlan!)}才能觀看`;
    case 'expired':
      return '您的訂閱已過期，請續訂以繼續觀看';
    case 'insufficient_plan':
      return `此內容需要升級至${getPlanDisplayName(access.requiredPlan!)}`;
    default:
      return '需要訂閱才能觀看此內容';
  }
}
