#!/bin/bash

# 🚀 吉他學習平台一鍵部署腳本
# 自動部署到 Supabase + Vercel

set -e  # 遇到錯誤立即停止

# 顏色定義
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# 藝術字標題
echo -e "${PURPLE}"
cat << "EOF"
   ____       _ _               _                           _             
  / ___|_   _(_) |_ __ _ _ __   | |    ___  __ _ _ __ _ __ (_)_ __   __ _ 
 | |  _| | | | | __/ _` | '__|  | |   / _ \/ _` | '__| '_ \| | '_ \ / _` |
 | |_| | |_| | | || (_| | |     | |__|  __/ (_| | |  | | | | | | | | (_| |
  \____|\__,_|_|\__\__,_|_|     |_____\___|\__,_|_|  |_| |_|_|_| |_|\__, |
                                                                    |___/ 
  ____  _       _    __                      
 |  _ \| | __ _| |_ / _| ___  _ __ _ __ ___   
 | |_) | |/ _` | __| |_ / _ \| '__| '_ ` _ \  
 |  __/| | (_| | |_|  _| (_) | |  | | | | | | 
 |_|   |_|\__,_|\__|_|  \___/|_|  |_| |_| |_| 
                                              
EOF
echo -e "${NC}"

echo -e "${CYAN}🎸 歡迎使用吉他學習平台一鍵部署工具！${NC}"
echo -e "${YELLOW}本腳本將幫你部署到 Supabase 和 Vercel${NC}"
echo ""

# 檢查必要工具
echo -e "${BLUE}🔧 檢查必要工具...${NC}"

check_command() {
    if ! command -v $1 &> /dev/null; then
        echo -e "${RED}❌ $1 未安裝，請先安裝：${NC}"
        case $1 in
            "git")
                echo "  macOS: brew install git"
                echo "  Ubuntu: sudo apt install git"
                ;;
            "node")
                echo "  請安裝 Node.js 18+: https://nodejs.org/"
                ;;
            "npm")
                echo "  Node.js 安裝後會自動包含 npm"
                ;;
            "supabase")
                echo "  npm install -g supabase"
                ;;
            "vercel")
                echo "  npm install -g vercel"
                ;;
        esac
        exit 1
    else
        echo -e "${GREEN}✅ $1 已安裝${NC}"
    fi
}

check_command "git"
check_command "node"
check_command "npm"

# 檢查並安裝 Supabase CLI
if ! command -v supabase &> /dev/null; then
    echo -e "${YELLOW}📦 安裝 Supabase CLI...${NC}"
    npm install -g supabase
fi

# 檢查並安裝 Vercel CLI
if ! command -v vercel &> /dev/null; then
    echo -e "${YELLOW}📦 安裝 Vercel CLI...${NC}"
    npm install -g vercel
fi

echo -e "${GREEN}✅ 所有工具檢查完成${NC}"
echo ""

# 步驟 1: 設定 Supabase
echo -e "${BLUE}📊 步驟 1: 設定 Supabase${NC}"
echo "請先在 https://supabase.com 建立新專案"
echo ""

read -p "請輸入你的 Supabase 專案 URL (例如: https://xxx.supabase.co): " SUPABASE_URL
read -p "請輸入你的 Supabase anon key: " SUPABASE_ANON_KEY
read -s -p "請輸入你的 Supabase service role key: " SUPABASE_SERVICE_ROLE_KEY
echo ""

# 驗證 Supabase 連線
echo -e "${YELLOW}🔗 驗證 Supabase 連線...${NC}"
if curl -s -H "apikey: $SUPABASE_ANON_KEY" "$SUPABASE_URL/rest/v1/" > /dev/null; then
    echo -e "${GREEN}✅ Supabase 連線成功${NC}"
else
    echo -e "${RED}❌ Supabase 連線失敗，請檢查 URL 和 API Key${NC}"
    exit 1
fi

# 步驟 2: 部署資料庫 Schema
echo -e "${BLUE}📊 步驟 2: 部署資料庫 Schema${NC}"

# 設定 Supabase 專案
echo -e "${YELLOW}🔧 設定 Supabase 專案...${NC}"
supabase login --token "$SUPABASE_SERVICE_ROLE_KEY" || true

# 初始化 Supabase 專案（如果還沒有）
if [ ! -f "supabase/config.toml" ]; then
    echo -e "${YELLOW}📝 初始化 Supabase 專案...${NC}"
    supabase init
fi

# 連結到遠端專案
PROJECT_ID=$(echo "$SUPABASE_URL" | sed 's/.*\/\/\([^.]*\).*/\1/')
echo -e "${YELLOW}🔗 連結到 Supabase 專案 ($PROJECT_ID)...${NC}"
supabase link --project-ref "$PROJECT_ID" || true

# 推送資料庫 migrations
echo -e "${YELLOW}📤 推送資料庫 migrations...${NC}"
supabase db push

echo -e "${GREEN}✅ Supabase 設定完成${NC}"
echo ""

# 步驟 3: 設定環境變數
echo -e "${BLUE}🔧 步驟 3: 設定環境變數${NC}"

# 創建 .env.local 檔案
cat > .env.local << EOF
# Supabase
NEXT_PUBLIC_SUPABASE_URL=$SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY=$SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=$SUPABASE_SERVICE_ROLE_KEY

# App
NEXT_PUBLIC_APP_URL=https://your-app.vercel.app
NODE_ENV=production

# Stripe (請在 Stripe Dashboard 獲取)
STRIPE_PUBLISHABLE_KEY=pk_live_...
STRIPE_SECRET_KEY=sk_live_...
STRIPE_WEBHOOK_SECRET=whsec_...

# Bunny CDN (請在 Bunny.net 獲取)
BUNNY_CDN_URL=https://your-cdn.b-cdn.net
BUNNY_CDN_API_KEY=your-api-key
BUNNY_CDN_STORAGE_ZONE=your-storage-zone

# ECPay (台灣金流)
ECPAY_MERCHANT_ID=your-merchant-id
ECPAY_HASH_KEY=your-hash-key
ECPAY_HASH_IV=your-hash-iv

# NewebPay (台灣金流)
NEWEBPAY_MERCHANT_ID=your-merchant-id
NEWEBPAY_HASH_KEY=your-hash-key
NEWEBPAY_HASH_IV=your-hash-iv

# Sentry (錯誤追蹤)
NEXT_PUBLIC_SENTRY_DSN=https://your-dsn@sentry.io/project-id

# Email (可選)
RESEND_API_KEY=your-resend-api-key
EOF

echo -e "${GREEN}✅ 環境變數檔案已創建 (.env.local)${NC}"
echo -e "${YELLOW}⚠️  請編輯 .env.local 填入你的 API 金鑰${NC}"
echo ""

# 步驟 4: 安裝依賴
echo -e "${BLUE}📦 步驟 4: 安裝專案依賴${NC}"
npm install

echo -e "${GREEN}✅ 依賴安裝完成${NC}"
echo ""

# 步驟 5: 建置專案
echo -e "${BLUE}🔨 步驟 5: 建置專案${NC}"
npm run build

if [ $? -eq 0 ]; then
    echo -e "${GREEN}✅ 專案建置成功${NC}"
else
    echo -e "${RED}❌ 專案建置失敗，請檢查錯誤訊息${NC}"
    exit 1
fi
echo ""

# 步驟 6: 部署到 Vercel
echo -e "${BLUE}🚀 步驟 6: 部署到 Vercel${NC}"

# 登入 Vercel
echo -e "${YELLOW}🔐 登入 Vercel...${NC}"
vercel login

# 部署專案
echo -e "${YELLOW}📤 部署專案到 Vercel...${NC}"
vercel --prod

# 獲取部署 URL
VERCEL_URL=$(vercel ls | grep "guitar-learning-platform" | head -1 | awk '{print $2}')

if [ -n "$VERCEL_URL" ]; then
    echo -e "${GREEN}✅ 部署成功！${NC}"
    echo -e "${CYAN}🌐 你的應用程式 URL: https://$VERCEL_URL${NC}"
else
    echo -e "${YELLOW}⚠️  請手動檢查 Vercel 部署狀態${NC}"
fi
echo ""

# 步驟 7: 設定 Vercel 環境變數
echo -e "${BLUE}⚙️  步驟 7: 設定 Vercel 環境變數${NC}"
echo -e "${YELLOW}請在 Vercel Dashboard 設定以下環境變數：${NC}"
echo ""
echo "1. 前往 https://vercel.com/dashboard"
echo "2. 選擇你的專案"
echo "3. 前往 Settings > Environment Variables"
echo "4. 添加以下變數："
echo ""
echo "NEXT_PUBLIC_SUPABASE_URL=$SUPABASE_URL"
echo "NEXT_PUBLIC_SUPABASE_ANON_KEY=$SUPABASE_ANON_KEY"
echo "SUPABASE_SERVICE_ROLE_KEY=$SUPABASE_SERVICE_ROLE_KEY"
echo "... (其他環境變數請參考 .env.local)"
echo ""

# 步驟 8: 部署後驗證
echo -e "${BLUE}🧪 步驟 8: 部署後驗證${NC}"

if [ -n "$VERCEL_URL" ]; then
    echo -e "${YELLOW}🔍 測試部署的應用程式...${NC}"
    
    # 測試首頁
    if curl -s "https://$VERCEL_URL" > /dev/null; then
        echo -e "${GREEN}✅ 首頁載入成功${NC}"
    else
        echo -e "${RED}❌ 首頁載入失敗${NC}"
    fi
    
    # 測試健康檢查 API
    if curl -s "https://$VERCEL_URL/api/health" > /dev/null; then
        echo -e "${GREEN}✅ API 運作正常${NC}"
    else
        echo -e "${RED}❌ API 無法存取${NC}"
    fi
fi

# 完成部署
echo ""
echo -e "${GREEN}🎉 部署完成！${NC}"
echo ""
echo -e "${CYAN}📋 接下來的步驟：${NC}"
echo "1. 在 Vercel Dashboard 設定所有環境變數"
echo "2. 重新部署以套用環境變數"
echo "3. 測試所有功能是否正常運作"
echo "4. 設定自訂域名（可選）"
echo "5. 設定 SSL 憑證"
echo "6. 配置 CDN 和快取"
echo ""
echo -e "${YELLOW}🔗 有用的連結：${NC}"
echo "• Vercel Dashboard: https://vercel.com/dashboard"
echo "• Supabase Dashboard: https://supabase.com/dashboard"
echo "• 應用程式 URL: https://$VERCEL_URL"
echo ""
echo -e "${BLUE}📚 需要幫助？${NC}"
echo "• 查看部署文件: ./docs/deployment.md"
echo "• 執行測試: ./test-production-ready.sh"
echo "• 故障排除: ./docs/troubleshooting.md"
echo ""
echo -e "${PURPLE}感謝使用吉他學習平台！🎸✨${NC}"
