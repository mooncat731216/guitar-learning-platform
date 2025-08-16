# 🚀 部署指南

## 快速部署

### 一鍵部署（推薦）

```bash
# 給予執行權限
chmod +x deploy.sh

# 執行部署腳本
./deploy.sh
```

這個腳本會自動：
1. 檢查並安裝必要工具
2. 設定 Supabase 專案
3. 部署資料庫 Schema
4. 建置專案
5. 部署到 Vercel
6. 驗證部署結果

## 手動部署步驟

### 1. 準備工作

#### 安裝必要工具
```bash
# Node.js 18+ (https://nodejs.org/)
node --version

# Supabase CLI
npm install -g supabase

# Vercel CLI
npm install -g vercel
```

#### 建立帳號
- [Supabase](https://supabase.com) - 資料庫和後端服務
- [Vercel](https://vercel.com) - 前端部署平台

### 2. 設定 Supabase

#### 建立新專案
1. 前往 [Supabase Dashboard](https://supabase.com/dashboard)
2. 點擊 "New Project"
3. 選擇組織和設定專案名稱
4. 選擇地區（建議選擇 Asia Pacific (Singapore)）
5. 設定資料庫密碼
6. 等待專案建立完成

#### 獲取 API 金鑰
1. 前往專案 Settings > API
2. 複製以下資訊：
   - Project URL
   - anon public key
   - service_role secret key

#### 部署資料庫 Schema
```bash
# 登入 Supabase
supabase login

# 初始化專案
supabase init

# 連結到遠端專案
supabase link --project-ref YOUR_PROJECT_ID

# 推送 migrations
supabase db push
```

### 3. 設定環境變數

建立 `.env.local` 檔案：

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# App
NEXT_PUBLIC_APP_URL=https://your-app.vercel.app
NODE_ENV=production

# Stripe
STRIPE_PUBLISHABLE_KEY=pk_live_...
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...

# Bunny CDN
BUNNY_CDN_URL=https://your-cdn.b-cdn.net
BUNNY_CDN_API_KEY=your-api-key
BUNNY_CDN_STORAGE_ZONE=your-storage-zone

# 台灣金流
ECPAY_MERCHANT_ID=your-merchant-id
ECPAY_HASH_KEY=your-hash-key
ECPAY_HASH_IV=your-hash-iv

NEWEBPAY_MERCHANT_ID=your-merchant-id
NEWEBPAY_HASH_KEY=your-hash-key
NEWEBPAY_HASH_IV=your-hash-iv

# 錯誤追蹤
NEXT_PUBLIC_SENTRY_DSN=https://your-dsn@sentry.io/project-id

# Email
RESEND_API_KEY=your-resend-api-key
```

### 4. 本地測試

```bash
# 安裝依賴
npm install

# 啟動開發伺服器
npm run dev

# 執行測試
npm run test

# 建置專案
npm run build
```

### 5. 部署到 Vercel

#### 使用 Vercel CLI
```bash
# 登入 Vercel
vercel login

# 部署到生產環境
vercel --prod
```

#### 使用 GitHub 整合
1. 將程式碼推送到 GitHub
2. 前往 [Vercel Dashboard](https://vercel.com/dashboard)
3. 點擊 "Import Project"
4. 選擇你的 GitHub 倉庫
5. 配置專案設定
6. 部署

### 6. 設定 Vercel 環境變數

1. 前往 Vercel Dashboard
2. 選擇你的專案
3. 前往 Settings > Environment Variables
4. 添加所有環境變數
5. 重新部署專案

### 7. 設定自訂域名

#### 在 Vercel 設定域名
1. 前往專案 Settings > Domains
2. 添加你的域名
3. 按照指示設定 DNS 記錄

#### DNS 設定範例
```
Type: CNAME
Name: www
Value: cname.vercel-dns.com

Type: A
Name: @
Value: 76.76.19.61
```

## 第三方服務設定

### Stripe 設定

1. 建立 [Stripe 帳號](https://stripe.com)
2. 獲取 API 金鑰
3. 設定 Webhook 端點：`https://your-domain.com/api/webhooks/stripe`
4. 選擇事件：
   - `checkout.session.completed`
   - `invoice.payment_succeeded`
   - `customer.subscription.updated`

### Bunny CDN 設定

1. 建立 [Bunny.net 帳號](https://bunny.net)
2. 建立 Pull Zone
3. 建立 Storage Zone
4. 獲取 API 金鑰
5. 設定 CORS 政策

### ECPay/NewebPay 設定

1. 申請商家帳號
2. 獲取商家 ID 和金鑰
3. 設定回調 URL：
   - 成功：`https://your-domain.com/api/webhooks/ecpay/success`
   - 失敗：`https://your-domain.com/api/webhooks/ecpay/fail`

### Sentry 設定

1. 建立 [Sentry 帳號](https://sentry.io)
2. 建立新專案
3. 獲取 DSN
4. 設定錯誤過濾規則

## 部署後檢查

### 執行部署驗證
```bash
# 執行完整的生產環境測試
./test-production-ready.sh

# 執行 E2E 測試
npx playwright test
```

### 手動檢查清單

- [ ] 首頁正常載入
- [ ] 用戶註冊/登入功能
- [ ] 課程播放功能
- [ ] 支付流程測試
- [ ] API 健康檢查
- [ ] 安全標頭設定
- [ ] SSL 憑證有效
- [ ] CDN 快取正常
- [ ] 錯誤追蹤運作
- [ ] Email 發送功能

## 監控和維護

### 設定監控

1. **Vercel Analytics**：自動啟用
2. **Sentry 錯誤追蹤**：即時錯誤通知
3. **Supabase 監控**：資料庫效能監控
4. **Uptime 監控**：使用 UptimeRobot 或類似服務

### 定期維護

```bash
# 每週執行資料庫備份
npm run backup:db

# 每月檢查依賴更新
npm audit
npm update

# 每季執行完整測試
npm run test:all
```

## 故障排除

### 常見問題

#### 1. 建置失敗
```bash
# 檢查 Node.js 版本
node --version  # 需要 18+

# 清除快取
npm cache clean --force
rm -rf node_modules package-lock.json
npm install
```

#### 2. 資料庫連線失敗
- 檢查 Supabase URL 和 API 金鑰
- 確認 RLS 政策設定正確
- 檢查網路連線

#### 3. Vercel 部署失敗
- 檢查環境變數設定
- 確認建置命令正確
- 查看 Vercel 部署日誌

#### 4. 域名設定問題
- 檢查 DNS 記錄
- 等待 DNS 傳播（最多 48 小時）
- 使用 DNS 檢查工具驗證

### 獲取幫助

- [Vercel 文件](https://vercel.com/docs)
- [Supabase 文件](https://supabase.com/docs)
- [Next.js 文件](https://nextjs.org/docs)
- [專案 GitHub Issues](https://github.com/your-repo/issues)

## 效能優化

### 圖片優化
- 使用 WebP/AVIF 格式
- 設定適當的快取標頭
- 使用 CDN 加速

### 快取策略
- 靜態資源長期快取
- API 回應私有快取
- 使用 ISR 增量靜態再生

### 監控指標
- Core Web Vitals
- 伺服器回應時間
- 錯誤率
- 用戶滿意度

恭喜！你的吉他學習平台現在已經成功部署到生產環境！🎸✨
