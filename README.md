# GuitarLearn - 吉他教學平台

一個像 Spotify 外觀的專業線上吉他教學平台，提供高品質的課程內容和互動學習體驗。

## 🎸 功能特色

### 核心功能
- **Spotify 風格 UI** - 熟悉的深色主題和直觀的導航
- **教學播放器** - 支援倍速播放、A-B 循環、進度同步
- **課程管理** - 完整的課程和章節結構
- **教材系統** - 支援譜圖、PDF、圖片等多種格式
- **作品牆** - 學員可上傳 YouTube 作品並互動
- **即時功能** - 使用 Supabase Realtime 的評論和點讚
- **付費保護** - 整合 Bunny CDN 簽名 URL 限制播放權限

### 技術架構
- **前端**: Next.js 15 + TypeScript + Tailwind CSS
- **UI 組件**: shadcn/ui + Radix UI
- **資料庫**: Supabase (PostgreSQL)
- **即時功能**: Supabase Realtime
- **CDN**: Bunny CDN (付費內容保護)
- **認證**: Supabase Auth

## 🚀 快速開始

### 環境需求
- Node.js 18+
- npm 或 yarn

### 安裝步驟

1. **克隆專案**
```bash
git clone <repository-url>
cd guitar-learning-platform
```

2. **安裝依賴**
```bash
npm install
```

3. **環境變數設置**
```bash
cp .env.local.example .env.local
```

編輯 `.env.local` 並填入以下配置：
```env
# Supabase 配置
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

# Bunny CDN 配置
BUNNY_CDN_API_KEY=your_bunny_cdn_api_key
BUNNY_CDN_STORAGE_ZONE=your_storage_zone_name
BUNNY_CDN_PULL_ZONE=your_pull_zone_url
BUNNY_CDN_SECURITY_KEY=your_security_key

# NextAuth 配置
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=your_nextauth_secret

# 其他配置
YOUTUBE_API_KEY=your_youtube_api_key
```

4. **資料庫設置**
在 Supabase 中執行 `supabase/schema.sql` 來建立資料庫結構。

5. **啟動開發伺服器**
```bash
npm run dev
```

開啟 [http://localhost:3000](http://localhost:3000) 查看結果。

## 📁 專案結構

```
src/
├── app/                    # Next.js App Router
│   ├── courses/           # 課程相關頁面
│   │   └── [id]/         # 動態課程頁面
│   │       ├── page.tsx  # 課程詳情
│   │       └── learn/    # 學習頁面
├── components/            # React 組件
│   ├── ui/               # 基礎 UI 組件
│   ├── layout/           # 佈局組件
│   ├── video/            # 影片播放器
│   └── course/           # 課程相關組件
├── lib/                  # 工具函數和配置
├── types/                # TypeScript 類型定義
└── supabase/             # 資料庫 Schema
```

## 🎯 主要頁面

### 首頁 (`/`)
- 精選課程展示
- 熱門課程推薦
- 平台統計資訊

### 課程詳情 (`/courses/[id]`)
- 課程資訊和章節列表
- 講師介紹
- 報名和收藏功能

### 學習頁面 (`/courses/[id]/learn`)
- 教學影片播放器
- 章節導航側邊欄
- 教材和作品牆面板

## 🔧 開發指南

### 新增課程
1. 在 Supabase 中新增課程資料
2. 上傳影片到 Bunny CDN
3. 設置章節和教材

### 自定義 UI 組件
所有 UI 組件都基於 shadcn/ui，可以輕鬆自定義樣式：

```bash
npx shadcn@latest add [component-name]
```

### 資料庫操作
使用 Supabase 客戶端進行資料操作：

```typescript
import { supabase } from '@/lib/supabase'

// 查詢課程
const { data: courses } = await supabase
  .from('courses')
  .select('*')
  .eq('is_published', true)
```

## 🚀 部署

### Vercel 部署
1. 連接 GitHub 倉庫到 Vercel
2. 設置環境變數
3. 自動部署

### 其他平台
專案支援任何支援 Next.js 的平台部署。

## 💳 訂閱系統功能

### 已完成功能
- ✅ 月度/年度訂閱方案
- ✅ Stripe 付款整合
- ✅ Webhook 自動更新訂閱狀態
- ✅ 課程權限控制 (gating)
- ✅ Bunny CDN 簽名 URL 保護
- ✅ 升級提示 Modal
- ✅ 訂閱頁面和方案展示

## 🎬 投稿社交功能

### 已完成功能
- ✅ YouTube 影片投稿系統
- ✅ 自動影片資訊抓取 (oEmbed)
- ✅ 三級審核流程 (pending/approved/rejected)
- ✅ 管理員審核後台
- ✅ 作品牆展示和互動
- ✅ 即時點讚和評論 (Realtime)
- ✅ Rate Limiting 防濫用
- ✅ 內容過濾和安全檢查
- ✅ 重複投稿檢測
- ✅ 用戶行為分析和冷卻機制

## 🎯 學習體驗功能

### 已完成功能
- ✅ A-B 書籤系統 (播放器內建)
- ✅ 快捷鍵操作 (B-書籤, L-循環, [/]-調整)
- ✅ 任務系統 (練習/測驗/投稿/閱讀)
- ✅ 成就徽章系統 (10種預設成就)
- ✅ 自動觸發器頒發徽章
- ✅ 連續學習天數追蹤
- ✅ 教材安全檢視 (浮水印保護)
- ✅ 權限控制下載 (年費vs月費)
- ✅ 即時成就通知
- ✅ 學習統計和進度追蹤

## 🔍 搜尋排行功能

### 已完成功能
- ✅ 全站搜尋系統 (tsvector + trigram)
- ✅ 中英文模糊搜尋和拼寫容錯
- ✅ 搜尋建議和熱門關鍵詞
- ✅ 課程和章節分類搜尋
- ✅ 週排行榜 (課程和作品)
- ✅ 熱門度算法和分數計算
- ✅ 每週回顧 Email 自動發送
- ✅ 學習統計和推薦系統

## 🛡️ 反盜用安全功能

### 已完成功能
- ✅ 單帳單路播放限制
- ✅ 設備指紋和會話管理
- ✅ 播放心跳機制
- ✅ Rate Limiting 防濫用
- ✅ 信任分數系統 (0-100分)
- ✅ 陰影封禁機制
- ✅ 內容過濾和黑名單
- ✅ 重複內容檢測
- ✅ 管理員安全後台

## 🚀 Growth 成長功能

### 已完成功能
- ✅ SEO 基建 (robots.txt, sitemap, JSON-LD, OG圖片)
- ✅ 分享短鏈系統和 UTM 追蹤
- ✅ 推薦折扣系統 (referral codes)
- ✅ Onboarding/Winback Email 自動化
- ✅ A/B 測試基礎設施
- ✅ 轉化漏斗追蹤
- ✅ 動態 OG 圖片生成
- ✅ 多平台分享工具

## 🎓 老師工具系統

### 已完成功能
- ✅ 時間戳評論系統
- ✅ Rubric 評分模板
- ✅ 作品評分和回饋
- ✅ 請重交功能
- ✅ 學員通知系統
- ✅ 老師審核介面
- ✅ 學員講評檢視
- ✅ 評分統計和分析

## 📊 數據分析系統

### 已完成功能
- ✅ 事件追蹤 SDK (前端)
- ✅ 事件收集 API (後端)
- ✅ 實時統計和彙總視圖
- ✅ 用戶活躍度分析 (DAU/WAU/MAU)
- ✅ 轉化漏斗追蹤
- ✅ 用戶留存分析 (Cohort)
- ✅ 課程成效分析
- ✅ 營收分析和 LTV
- ✅ A/B 測試結果分析
- ✅ 管理員數據看板
- ✅ SQL 報表查詢集

## 💳 台灣金流整合

### 已完成功能
- ✅ 金流抽象層設計
- ✅ ECPay 綠界科技整合
- ✅ NewebPay 藍新金流整合
- ✅ 多金流訂閱頁面
- ✅ Webhook 處理和驗證
- ✅ 付款狀態同步
- ✅ 訂閱管理整合
- ✅ 付款成功/失敗頁面
- ✅ 金流統計和分析

## 📱 PWA / 離線練習 / 推播

### 已完成功能
- ✅ PWA Manifest 和 Service Worker
- ✅ App Shell 預快取和 Runtime Caching
- ✅ 離線回退頁面
- ✅ Media Session API 鎖屏控制
- ✅ Picture-in-Picture 背景播放
- ✅ 離線譜圖快取系統 (LRU + 150MB 限制)
- ✅ Web Push 推播 (VAPID)
- ✅ 推播偏好和排程系統
- ✅ PWA 安裝提示和管理
- ✅ 離線使用提示和快取管理
- ✅ PWA 相關事件追蹤

## 🎵 練功神器：節拍器 + 調音器 + 練習計時

### 已完成功能
- ✅ WebAudio 超穩定節拍器 (25ms 精度排程)
- ✅ Tap Tempo 和多種拍號支援 (4/4, 3/4, 6/8, 12/8)
- ✅ 麥克風調音器 (自相關法頻率檢測)
- ✅ 標準吉他調音和 ±5 cents 精度
- ✅ 練習計時器和會話記錄
- ✅ 練習統計和目標追蹤
- ✅ 連續天數和成就系統
- ✅ 個人化練習建議
- ✅ 練習設定同步和備份

## 🎯 個人化推薦系統

### 已完成功能
- ✅ 協同過濾推薦算法
- ✅ 內容相似度推薦
- ✅ 冷啟動推薦 (新用戶)
- ✅ For You 個人化首頁
- ✅ 下一步學習建議
- ✅ 推薦緩存和效能優化
- ✅ 隱式回饋分數系統
- ✅ 課程共現矩陣分析

## 💰 商業化功能

### 已完成功能
- ✅ 課程組合包系統
- ✅ 禮物卡/兌換序號
- ✅ 團購座位管理
- ✅ 兌換碼生成和驗證
- ✅ 組合包購買流程
- ✅ 座位分配和邀請
- ✅ 商業化數據追蹤
- ✅ 防濫用和安全機制

## 🔒 上線硬化（安全/效能/穩定性）

### 已完成功能
- ✅ CSP 和安全標頭強化
- ✅ API 快取控制和防護
- ✅ Next.js 效能優化配置
- ✅ 圖片優化和 CDN 整合
- ✅ 智能快取策略系統
- ✅ Sentry 錯誤追蹤整合
- ✅ 健康檢查 API
- ✅ 稽核日誌系統
- ✅ 資料庫備份腳本
- ✅ Playwright E2E 測試框架

## 🌍 國際化就緒（多語多幣）

### 已完成功能
- ✅ Next.js i18n 中間件
- ✅ 多語系資料庫架構
- ✅ 動態內容翻譯系統
- ✅ 多貨幣價格顯示
- ✅ 地區化格式工具
- ✅ 自動語系偵測
- ✅ 發票生成系統
- ✅ 財務對賬報告
- ✅ 多幣價格 API
- ✅ 國際化組件庫

### 訂閱方案
- **免費方案**: 基礎功能和免費章節
- **月度訂閱 (NT$ 299/月)**: 流行音樂課程
- **年度訂閱 (NT$ 2,990/年)**: 所有課程 + 進階功能

## 🚀 部署指南

### 1. 環境變數設定
複製 `.env.local.example` 到 `.env.local` 並填入以下資訊：

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

# Stripe
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
STRIPE_PRICE_MONTHLY=price_...
STRIPE_PRICE_YEARLY=price_...

# Bunny CDN
BUNNY_SIGNING_KEY=your_signing_key
BUNNY_BASE_URL=https://vz-xxxxx.b-cdn.net

# App
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### 2. 資料庫設定
```bash
# 執行 migration
supabase db push

# 或手動執行 SQL
psql -h your-db-host -d your-db -f supabase/migrations/20250816_subscriptions.sql
```

### 3. Edge Function 部署
```bash
# 部署簽名 URL 函數
supabase functions deploy sign-bunny-url

# 設定環境變數
supabase secrets set BUNNY_SIGNING_KEY=your_key
supabase secrets set BUNNY_BASE_URL=your_url
```

### 4. Stripe 設定
1. 在 Stripe Dashboard 建立產品和價格
2. 複製 Price ID 到環境變數
3. 設定 Webhook endpoint: `your-domain/api/stripe/webhook`
4. 選擇事件: `customer.subscription.*`, `invoice.payment_failed`

### 5. 本地測試
```bash
# 啟動開發伺服器
npm run dev

# 另一個終端啟動 Stripe Webhook 監聽
stripe listen --forward-to localhost:3000/api/stripe/webhook

# 執行訂閱系統測試
./test-subscription.sh

# 執行投稿系統測試
./test-submissions.sh

# 執行學習體驗功能測試
./test-learning-experience.sh

# 執行搜尋排行與安全功能測試
./test-search-security.sh

# 執行 Growth 和老師工具測試
./test-growth-teacher.sh

# 執行數據分析和台灣金流測試
./test-analytics-payments.sh

# 執行 PWA 和推播功能測試
./test-pwa.sh

# 執行練功神器和商業化功能測試
./test-practice-tools.sh

# 執行上線硬化測試
./test-production-ready.sh
```

## 🧪 測試指南

### Stripe 測試卡號
- **成功付款**: 4242424242424242
- **需要驗證**: 4000002500003155
- **付款失敗**: 4000000000000002
- **過期日期**: 任何未來日期 (如 12/34)
- **CVC**: 任何 3 位數字 (如 123)

### 測試流程
1. **未登入狀態**: 檢查課程鎖頭顯示
2. **免費用戶**: 只能看免費章節
3. **訂閱流程**: 完整的 Stripe 結帳流程
4. **權限驗證**: 不同方案的課程存取權限
5. **影片播放**: 簽名 URL 的安全播放

### Webhook 測試
```bash
# 測試訂閱建立
stripe trigger customer.subscription.created

# 測試訂閱更新
stripe trigger customer.subscription.updated

# 測試訂閱取消
stripe trigger customer.subscription.deleted
```

## 🎬 投稿系統測試

### 功能測試流程
1. **投稿流程**: 訪問 `/upload` → 輸入 YouTube URL → 選擇課程 → 提交
2. **審核流程**: 管理員訪問 `/admin/submissions` → 批准/拒絕投稿
3. **作品牆**: 課程頁面「學員作品」標籤 → 查看已批准作品
4. **即時互動**: 多視窗測試點讚/評論的即時更新

### Edge Functions 測試
```bash
# 部署 Edge Functions
supabase functions deploy submit-youtube
supabase functions deploy moderate-submission

# 設定環境變數
supabase secrets set RATE_LIMIT_PER_MINUTE=10
```

### 安全測試
- **Rate Limiting**: 快速連續提交 15+ 次應該被限制
- **內容過濾**: 包含髒話的標題應該被拒絕
- **重複檢測**: 相同用戶提交相同影片應該返回 409
- **權限控制**: 非管理員調用審核 API 應該返回 403

## 🎯 學習體驗功能測試

### A-B 書籤系統
- **書籤建立**: 播放器中按 B 鍵建立時間片段書籤
- **循環播放**: 選中書籤後按 L 鍵啟用 A-B 循環
- **快捷鍵**: [/] 調整時間點，Enter 確認建立
- **持久化**: 書籤資料正確儲存和載入

### 任務與成就系統
- **任務完成**: 勾選任務並添加備註，統計正確更新
- **成就觸發**: 完成特定條件自動獲得對應徽章
- **即時通知**: 獲得成就時顯示動畫通知
- **連續學習**: 每日學習活動追蹤，7天連續獲得成就

### 教材安全檢視
- **浮水印**: 顯示用戶名、日期、隨機碼的重複浮水印
- **防護措施**: 禁用右鍵、選取、拖拽等操作
- **權限控制**: 年度訂閱可下載，月度僅能線上檢視

### 環境變數設定
```bash
# 學習體驗功能控制
ENABLE_WATERMARK=true
ACHIEVEMENT_NOTIFICATIONS=true

# 搜尋和 Email 功能
RESEND_API_KEY=your_resend_api_key
SITE_URL=https://your-domain.com

# Growth 功能控制
ENABLE_AB_TESTING=true
ENABLE_REFERRALS=true
GOOGLE_SITE_VERIFICATION=your_verification_code

# 老師工具功能
TEACHERS_CAN_COMMENT=true
ENABLE_RUBRIC_SCORING=true

# 數據分析功能
ENABLE_ANALYTICS=true
ANALYTICS_DEBUG=false

# 台灣金流設定
ECPAY_MERCHANT_ID=your_ecpay_merchant_id
ECPAY_HASH_KEY=your_ecpay_hash_key
ECPAY_HASH_IV=your_ecpay_hash_iv
ECPAY_RETURN_URL=https://your-domain.com/api/payments/ecpay/return
ECPAY_NOTIFY_URL=https://your-domain.com/api/payments/ecpay/notify

NEWEBPAY_MERCHANT_ID=your_newebpay_merchant_id
NEWEBPAY_HASH_KEY=your_newebpay_hash_key
NEWEBPAY_HASH_IV=your_newebpay_hash_iv
NEWEBPAY_RETURN_URL=https://your-domain.com/api/payments/newebpay/return
NEWEBPAY_NOTIFY_URL=https://your-domain.com/api/payments/newebpay/notify

# PWA 和推播設定
NEXT_PUBLIC_VAPID_PUBLIC_KEY=your_vapid_public_key
VAPID_PRIVATE_KEY=your_vapid_private_key
VAPID_SUBJECT=mailto:admin@your-domain.com

# 定時任務設定 (在 Supabase Dashboard)
SELECT cron.schedule('check-streaks', '0 1 * * *', 'SELECT public.check_learning_streaks();');
SELECT cron.schedule('weekly-digest', '0 9 * * 1', 'SELECT net.http_post(url:=$$SUPABASE_URL/functions/v1/weekly-digest$$, headers:=jsonb_build_object("Authorization", "Bearer SERVICE_ROLE_KEY"));');
SELECT cron.schedule('onboarding-emails', '*/30 * * * *', 'SELECT net.http_post(url:=$$SUPABASE_URL/functions/v1/onboarding-emails$$, headers:=jsonb_build_object("Authorization", "Bearer SERVICE_ROLE_KEY"));');
SELECT cron.schedule('cleanup-events', '0 2 * * 0', 'SELECT public.cleanup_old_events();');
SELECT cron.schedule('cleanup-payments', '0 3 * * 0', 'SELECT public.cleanup_expired_payment_intents();');
SELECT cron.schedule('daily-push-reminders', '0 20 * * *', 'SELECT net.http_post(url:=$$SUPABASE_URL/functions/v1/daily-push-reminders$$, headers:=jsonb_build_object("Authorization", "Bearer SERVICE_ROLE_KEY"));');
```

### VAPID 金鑰生成

```bash
# 生成 VAPID 金鑰對
npx web-push generate-vapid-keys

# 產生後填入環境變數：
NEXT_PUBLIC_VAPID_PUBLIC_KEY=BG...
VAPID_PRIVATE_KEY=...
VAPID_SUBJECT=mailto:admin@your-domain.com
```

## 🔍 搜尋排行功能測試

### 搜尋系統
- **全文搜尋**: 支援中英文關鍵詞搜尋，使用 tsvector 索引
- **模糊搜尋**: trigram 支援拼寫容錯和部分匹配
- **搜尋建議**: 即時搜尋建議和熱門關鍵詞
- **分類篩選**: 按課程/章節類型、難度、標籤篩選

### 排行榜系統
- **週排行榜**: 基於觀看、點讚、評論、註冊的綜合分數
- **熱門度算法**: 觀看×0.2 + 點讚×2 + 評論×3 + 註冊×5
- **即時更新**: 基於事件追蹤的即時排行計算
- **多維度排序**: 支援相關性、時間、熱門度排序

### 每週回顧 Email
- **自動發送**: 每週一 09:00 自動發送學習回顧
- **個人化內容**: 學習時間、完成章節、獲得成就統計
- **智能推薦**: 基於學習進度推薦下一課程
- **偏好控制**: 用戶可在設定中開關 Email 通知

## 🛡️ 反盜用安全功能測試

### 播放保護系統
- **設備指紋**: 基於瀏覽器特徵生成唯一設備ID
- **單路播放**: 同帳號同時只能在一個設備播放
- **會話管理**: 60秒內設備衝突檢測和自動切換
- **心跳機制**: 每30秒更新播放狀態，檢測活躍度

### Rate Limiting 系統
- **操作限制**: 點讚(100/小時)、評論(20/小時)、投稿(5/小時)
- **信任分數**: 0-100分影響操作頻率限制
- **IP 限制**: 相同IP的請求頻率控制
- **動態調整**: 根據用戶行為自動調整限制

### 內容安全系統
- **關鍵詞過濾**: 可配置的黑名單詞彙檢測
- **重複檢測**: 60秒內相同內容提交阻擋
- **陰影封禁**: 低信任分數用戶評論僅自己可見
- **管理後台**: 完整的安全管理和監控介面

## 🚀 Growth 成長功能測試

### SEO 基建系統
- **robots.txt**: 搜尋引擎爬蟲指引和 sitemap 位置
- **動態 sitemap**: 自動生成課程、章節、作品的 sitemap
- **JSON-LD**: 結構化資料標記，支援 Course、VideoObject、Organization
- **OG 圖片**: 動態生成分享卡片，支援多種主題色彩
- **Meta 標籤**: 完整的 SEO meta 標籤和 canonical URL

### 分享短鏈系統
- **短鏈生成**: 自動生成 6 位隨機短鏈或自定義 slug
- **UTM 追蹤**: 自動添加 utm_source、utm_medium、utm_campaign
- **點擊統計**: 記錄點擊次數、來源、用戶代理
- **多平台分享**: 支援 Facebook、Twitter、LINE、WhatsApp 等
- **原生分享**: 移動設備支援原生分享 API

### 推薦折扣系統
- **推薦碼生成**: 基於用戶名自動生成唯一推薦碼
- **訪問追蹤**: 記錄推薦訪問和 IP 哈希防濫用
- **首購折扣**: 新用戶首次訂閱享受推薦優惠
- **反濫用機制**: 同 IP、同設備、同卡片重複註冊檢測
- **獎勵統計**: 推薦者獎勵統計和轉化追蹤

### A/B 測試基礎設施
- **實驗管理**: 支援多變體實驗和流量分配
- **用戶分組**: 基於用戶 ID 或會話 ID 的一致性分組
- **事件追蹤**: 曝光、點擊、轉化等事件記錄
- **統計分析**: 實時轉化率和統計顯著性分析
- **轉化漏斗**: 多步驟轉化漏斗追蹤

### Email 行銷自動化
- **歡迎 Email**: 註冊後立即發送歡迎信
- **激活提醒**: 24小時未活躍用戶激活提醒
- **訂閱提醒**: 有學習活動但未訂閱的轉化提醒
- **Winback Email**: 取消訂閱14天後的回歸優惠
- **個人化內容**: 基於用戶行為的個人化 Email 內容

## 🎓 老師工具系統測試

### 時間戳評論系統
- **精確定位**: 支援秒級精確的時間戳評論
- **快捷操作**: C 鍵新增評論，←/→ 調整時間
- **即時跳轉**: 點擊評論直接跳轉到對應時間點
- **權限控制**: 僅老師和學員可見評論內容
- **多媒體支援**: 支援文字評論和 @ 提及功能

### Rubric 評分系統
- **評分模板**: 預設基礎和進階評分模板
- **自定義項目**: 支援自定義評分項目和權重
- **即時計算**: 實時計算總分和百分比
- **視覺化評分**: 滑桿式評分界面，直觀易用
- **評分保存**: 支援評分模板保存和重用

### 作品評分回饋
- **綜合評分**: 總分、各項分數、百分比顯示
- **文字回饋**: 支援總體評價和詳細建議
- **優點列表**: 結構化優點記錄和展示
- **改進建議**: 具體的改進方向和建議
- **評分歷史**: 評分時間和評分老師記錄

### 請重交功能
- **重交原因**: 必填的重交原因和詳細建議
- **時間範圍**: 指定需要重新練習的時間段
- **重點領域**: 多個重點改進領域標記
- **截止日期**: 建議完成日期和優先級設定
- **狀態追蹤**: 請求、進行中、已重交、已完成狀態

### 學員通知系統
- **即時通知**: 評分完成、重交請求的即時通知
- **Email 通知**: 詳細的 Email 通知和深度連結
- **通知中心**: 應用內通知中心和已讀狀態
- **個人化內容**: 基於評分結果的個人化通知內容
- **通知偏好**: 用戶可控制的通知偏好設定

### 快捷鍵操作
- **播放控制**: 空格鍵播放/暫停
- **時間跳轉**: ←/→ 鍵 5 秒跳轉
- **評論快捷**: C 鍵快速添加評論
- **保存快捷**: Ctrl+S 快速保存評分
- **時間調整**: ←/→ 微調評論時間點

## 📊 數據分析系統測試

### 事件追蹤系統
- **前端 SDK**: 自動追蹤用戶行為和系統事件
- **會話管理**: 智能會話生成和續期機制
- **離線支援**: 網路中斷時事件暫存，恢復後自動發送
- **去重機制**: 防止重複事件和異常數據
- **Rate Limiting**: API 請求頻率限制和防濫用

### 分析查詢系統
- **實時統計**: 即時活躍用戶、播放次數、訂閱數據
- **用戶分析**: DAU/WAU/MAU 趨勢和活躍度分佈
- **轉化漏斗**: 訪問→註冊→激活→付費→留存的完整漏斗
- **留存分析**: 週留存 Cohort 和生命週期價值
- **課程成效**: 完成率、放棄點、學習路徑分析

### 管理員看板
- **多維度視圖**: 總覽、用戶、營收、課程、實驗分析
- **即時監控**: 實時統計和異常檢測
- **數據匯出**: CSV 格式數據匯出功能
- **視覺化圖表**: 趨勢圖、漏斗圖、留存熱力圖
- **自定義時間範圍**: 7天、30天、90天數據檢視

## 💳 台灣金流系統測試

### ECPay 綠界科技
- **多元支付**: 信用卡、ATM、超商代碼、Apple Pay
- **安全驗證**: CheckMacValue 簽名驗證和 IP 白名單
- **訂單管理**: 自動生成交易編號和訂單追蹤
- **狀態同步**: Webhook 即時狀態更新和重試機制
- **錯誤處理**: 完整的錯誤碼對照和處理流程

### NewebPay 藍新金流
- **彈性支付**: 信用卡、WebATM、超商、LINE Pay
- **加密傳輸**: AES 加密和 SHA256 簽名驗證
- **自定義選項**: 可選擇啟用的付款方式
- **即時回饋**: 付款狀態即時通知和頁面跳轉
- **交易查詢**: 支援訂單狀態查詢和對帳功能

### 金流整合特色
- **統一介面**: 抽象層設計，支援多金流無縫切換
- **智能路由**: 根據用戶偏好和成功率選擇最佳金流
- **失敗重試**: 自動重試機制和降級處理
- **數據分析**: 金流轉化率、成功率、手續費分析
- **合規安全**: PCI DSS 合規和資料保護機制

## 📱 PWA 和離線功能測試

### PWA 基建
- **Manifest 配置**: 完整的 PWA manifest.webmanifest 設定
- **Service Worker**: 智能快取策略和離線支援
- **App Shell**: 核心資源預快取和即時載入
- **安裝提示**: 智能安裝提示和平台適配
- **更新機制**: 自動檢測更新和無縫升級

### 離線功能
- **智能快取**: LRU 演算法和 150MB 大小限制
- **教材下載**: 可控的離線教材快取系統
- **快取管理**: 自動清理和手動管理介面
- **離線檢測**: 網路狀態監控和離線模式
- **資料同步**: 重新連線時自動同步學習進度

### 推播通知
- **VAPID 整合**: 完整的 Web Push 推播系統
- **智能排程**: 基於用戶行為的推播排程
- **偏好管理**: 細粒度的推播偏好設定
- **多場景支援**: 學習提醒、老師回饋、新內容通知
- **統計分析**: 推播效果和點擊率分析

### Media Session 整合
- **鎖屏控制**: 在鎖屏和通知中心控制播放
- **背景播放**: Picture-in-Picture 和背景音訊
- **媒體資訊**: 動態更新播放中的課程資訊
- **快捷操作**: 播放、暫停、快進、快退控制
- **平台適配**: Android、iOS、Desktop 全平台支援

### Lighthouse PWA 檢查
```bash
# 檢查 PWA 分數（目標 ≥ 90）
lighthouse http://localhost:3000 --only-categories=pwa --view

# 自動化檢查
npx @lhci/cli autorun
```

### 安裝指引

#### Android 安裝
1. 在 Chrome 瀏覽器中開啟網站
2. 點擊網址列的「安裝」圖示
3. 或點擊選單中的「加到主畫面」
4. 確認安裝，應用程式將出現在桌面

#### iOS 安裝
1. 在 Safari 瀏覽器中開啟網站
2. 點擊底部分享按鈕 📤
3. 選擇「加入主畫面」➕
4. 自訂名稱後點擊「新增」
5. 應用程式將出現在主畫面

#### Desktop 安裝
1. 在 Chrome/Edge 瀏覽器中開啟網站
2. 點擊網址列的安裝圖示
3. 或使用 Ctrl+Shift+A (Windows) / Cmd+Shift+A (Mac)
4. 確認安裝，應用程式將出現在應用程式列表

## 🎵 練功神器功能測試

### 節拍器測試
- **WebAudio 精度**: 使用 AudioWorklet 排程，避免 setTimeout 漂移
- **Tap Tempo**: 點擊 4 次建立節拍，自動計算 BPM
- **多拍號支援**: 4/4, 3/4, 2/4, 6/8, 12/8 完整支援
- **重音節拍**: 每小節第一拍自動重音提示
- **Count-in**: 可設定 0-4 小節預備拍

### 調音器測試
- **麥克風權限**: 自動請求麥克風存取權限
- **頻率檢測**: 自相關法檢測基頻，80-800Hz 範圍
- **音名識別**: 自動識別最接近的音名和八度
- **Cents 精度**: ±5 cents 內顯示綠色（準確）
- **吉他調音**: 標準六弦調音 E-A-D-G-B-E 支援

### 練習計時測試
- **會話記錄**: 自動記錄開始/結束時間和暫停時長
- **每日目標**: 可設定每日練習目標（預設 30 分鐘）
- **連續天數**: 自動計算練習連續天數和最長記錄
- **練習建議**: 基於統計數據提供個人化建議
- **數據同步**: 所有練習數據雲端同步

## 🎯 推薦系統測試

### For You 推薦
- **協同過濾**: 基於用戶行為相似度推薦
- **內容推薦**: 基於課程標籤、難度、講師相似度
- **冷啟動**: 新用戶基於熱門度和趨勢推薦
- **實時更新**: 用戶行為變化後推薦立即更新
- **推薦解釋**: 顯示推薦原因（其他用戶也喜歡、相似內容等）

### 下一步學習
- **技能進階**: 根據完成課程推薦下一難度
- **同系列課程**: 推薦同講師或相關主題課程
- **學習路徑**: 智能規劃學習順序
- **個人化匹配**: 基於學習偏好和進度推薦
- **動態調整**: 根據學習表現調整推薦策略

## 💰 商業化功能測試

### 課程組合包
- **組合包管理**: 支援多課程打包銷售
- **動態定價**: 支援原價、折扣價顯示
- **有效期控制**: 可設定組合包銷售時間
- **購買限制**: 可設定最大購買次數
- **自動授權**: 購買後自動授予所有課程權限

### 兌換序號系統
- **序號生成**: 自動生成防重複的 8 位兌換碼
- **多類型支援**: 支援課程、組合包、訂閱方案兌換
- **使用限制**: 可設定使用次數和有效期
- **防濫用**: IP 限制、用戶限制、重複兌換檢查
- **兌換記錄**: 完整的兌換歷史和審計日誌

### 團購座位
- **批量購買**: 支援一次購買多個座位
- **座位分配**: 靈活的座位分配和管理
- **邀請系統**: 自動發送邀請郵件
- **使用追蹤**: 座位使用情況和到期管理
- **退款處理**: 支援座位回收和退款

### 安全特色
1. **兌換安全**: 序號加密、使用次數限制、IP 追蹤
2. **權限控制**: RLS 政策、用戶隔離、管理員權限
3. **防濫用**: Rate Limiting、重複檢查、異常監控
4. **數據保護**: 敏感資料加密、審計日誌、合規性
5. **交易安全**: 冪等性設計、事務一致性、錯誤回滾

## 🚀 上線硬化測試

### 安全性測試
- **CSP 標頭**: 嚴格的內容安全政策，防止 XSS 攻擊
- **安全標頭**: HSTS、X-Frame-Options、X-Content-Type-Options
- **權限檢查**: 管理員路由保護、API 認證驗證
- **輸入驗證**: XSS 防護、SQL 注入防護
- **會話安全**: 安全的 Cookie 設定、會話過期處理

### 效能測試
- **Core Web Vitals**: LCP < 2.5s、FID < 100ms、CLS < 0.1
- **快取策略**: 靜態資源長期快取、API 私有快取
- **圖片優化**: WebP/AVIF 格式、響應式尺寸
- **代碼分割**: 動態導入、供應商代碼分離
- **CDN 整合**: 全球內容分發網路

### 穩定性測試
- **健康檢查**: 資料庫、Realtime、CDN、支付服務監控
- **錯誤追蹤**: Sentry 整合、自動錯誤報告
- **備份系統**: 自動資料庫備份、災難恢復
- **稽核日誌**: 完整的操作記錄和審計追蹤
- **監控告警**: 系統狀態監控和異常通知

### 國際化測試
- **多語系**: 繁中、英文、日文、韓文支援
- **自動偵測**: 瀏覽器語系和地區偵測
- **動態翻譯**: 資料庫內容多語系支援
- **多幣顯示**: TWD、USD、JPY、KRW 價格轉換
- **地區化**: 日期、數字、貨幣格式化

### E2E 測試覆蓋
1. **完整用戶旅程**: 註冊→訂閱→學習→投稿→獲得徽章
2. **練功神器**: 節拍器、調音器、練習計時功能
3. **商業化流程**: 組合包購買、兌換碼使用
4. **推薦系統**: For You 推薦、下一步學習
5. **多語系切換**: 語系偵測和內容翻譯
6. **效能基準**: 頁面載入時間、Core Web Vitals
7. **安全性檢查**: CSP 標頭、XSS 防護、權限控制
8. **可用性測試**: 鍵盤導航、螢幕閱讀器支援

## 📝 待辦事項

- [ ] 用戶認證系統整合
- [ ] 訂閱管理頁面
- [ ] 發票和收據功能
- [ ] 即時聊天功能
- [ ] 行動端優化
- [ ] SEO 優化
- [ ] 多語言支援

## 🤝 貢獻

歡迎提交 Issue 和 Pull Request！

## 📄 授權

MIT License
