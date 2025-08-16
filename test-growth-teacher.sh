#!/bin/bash

# Growth 功能和老師工具測試腳本
# 測試 SEO、分享、推薦、A/B測試、Email行銷、老師評分等功能

echo "🚀 開始測試 Growth 功能和老師工具..."

# 顏色定義
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 測試結果統計
TOTAL_TESTS=0
PASSED_TESTS=0
FAILED_TESTS=0

# 測試函數
test_endpoint() {
    local name="$1"
    local url="$2"
    local method="${3:-GET}"
    local data="$4"
    local expected_status="${5:-200}"
    
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    echo -e "\n${BLUE}測試: $name${NC}"
    echo "URL: $url"
    
    if [ "$method" = "GET" ]; then
        response=$(curl -s -w "\n%{http_code}" "$url")
    else
        response=$(curl -s -w "\n%{http_code}" -X "$method" -H "Content-Type: application/json" -d "$data" "$url")
    fi
    
    status_code=$(echo "$response" | tail -n1)
    body=$(echo "$response" | head -n -1)
    
    if [ "$status_code" = "$expected_status" ]; then
        echo -e "${GREEN}✅ 通過 (狀態碼: $status_code)${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
        return 0
    else
        echo -e "${RED}❌ 失敗 (期望: $expected_status, 實際: $status_code)${NC}"
        echo "回應: $body"
        FAILED_TESTS=$((FAILED_TESTS + 1))
        return 1
    fi
}

# 檢查檔案存在
check_file() {
    local file="$1"
    local description="$2"
    
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    echo -e "\n${BLUE}檢查檔案: $description${NC}"
    echo "路徑: $file"
    
    if [ -f "$file" ]; then
        echo -e "${GREEN}✅ 檔案存在${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
        return 0
    else
        echo -e "${RED}❌ 檔案不存在${NC}"
        FAILED_TESTS=$((FAILED_TESTS + 1))
        return 1
    fi
}

# 設定基礎 URL
BASE_URL="http://localhost:3000"
API_URL="$BASE_URL/api"

echo -e "${YELLOW}📋 測試環境設定${NC}"
echo "Base URL: $BASE_URL"
echo "API URL: $API_URL"

# 1. SEO 基建測試
echo -e "\n${YELLOW}🔍 SEO 基建測試${NC}"

check_file "public/robots.txt" "robots.txt"
check_file "src/app/sitemap.ts" "動態 sitemap"
check_file "src/lib/seo.ts" "SEO 工具庫"
check_file "src/app/api/og/route.tsx" "OG 圖片生成"

test_endpoint "robots.txt 訪問" "$BASE_URL/robots.txt"
test_endpoint "sitemap.xml 生成" "$BASE_URL/sitemap.xml"
test_endpoint "OG 圖片生成" "$BASE_URL/api/og?title=測試課程&subtitle=測試描述&type=course"

# 2. 分享短鏈測試
echo -e "\n${YELLOW}🔗 分享短鏈測試${NC}"

check_file "src/app/api/short-links/route.ts" "短鏈 API"
check_file "src/app/s/[slug]/page.tsx" "短鏈轉址頁面"
check_file "src/lib/sharing.ts" "分享工具庫"

# 測試短鏈 API（需要認證，預期 401）
test_endpoint "短鏈列表 API" "$API_URL/short-links" "GET" "" "401"

# 3. 推薦系統測試
echo -e "\n${YELLOW}👥 推薦系統測試${NC}"

check_file "src/app/r/[code]/page.tsx" "推薦頁面"
check_file "src/app/api/referrals/route.ts" "推薦 API"

# 測試推薦頁面（應該重定向到首頁，預期 404 因為推薦碼不存在）
test_endpoint "推薦頁面訪問" "$BASE_URL/r/TESTCODE" "GET" "" "404"

# 4. A/B 測試基礎設施
echo -e "\n${YELLOW}🧪 A/B 測試基礎設施${NC}"

check_file "src/lib/experiments.ts" "A/B 測試工具庫"
check_file "src/app/pricing/page.tsx" "A/B 測試訂閱頁面"

test_endpoint "訂閱頁面訪問" "$BASE_URL/pricing"

# 5. Email 行銷功能
echo -e "\n${YELLOW}📧 Email 行銷功能${NC}"

check_file "supabase/functions/onboarding-emails/index.ts" "Onboarding Email Function"

# 6. 老師工具資料庫
echo -e "\n${YELLOW}🎓 老師工具資料庫${NC}"

check_file "supabase/migrations/20250816_teacher_tooling.sql" "老師工具 Migration"
check_file "supabase/migrations/20250816_growth_features.sql" "Growth 功能 Migration"

# 7. 老師 Edge Functions
echo -e "\n${YELLOW}⚡ 老師 Edge Functions${NC}"

check_file "supabase/functions/grade-submission/index.ts" "評分 Edge Function"
check_file "supabase/functions/notify-student/index.ts" "通知學員 Edge Function"

# 8. 老師審核介面
echo -e "\n${YELLOW}👨‍🏫 老師審核介面${NC}"

check_file "src/app/admin/review/[id]/page.tsx" "老師審核頁面"

# 測試老師審核頁面（需要認證和權限）
test_endpoint "老師審核頁面" "$BASE_URL/admin/review/1" "GET" "" "200"

# 9. 學員講評檢視
echo -e "\n${YELLOW}👨‍🎓 學員講評檢視${NC}"

check_file "src/app/me/submissions/[id]/page.tsx" "學員講評檢視頁面"

# 測試學員講評頁面
test_endpoint "學員講評頁面" "$BASE_URL/me/submissions/1" "GET" "" "200"

# 10. 資料庫 Migration 檢查
echo -e "\n${YELLOW}🗄️ 資料庫 Migration 檢查${NC}"

# 檢查 Migration 檔案語法
echo -e "\n${BLUE}檢查 Growth Migration 語法${NC}"
if command -v psql &> /dev/null; then
    if psql --dry-run -f "supabase/migrations/20250816_growth_features.sql" 2>/dev/null; then
        echo -e "${GREEN}✅ Growth Migration 語法正確${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${RED}❌ Growth Migration 語法錯誤${NC}"
        FAILED_TESTS=$((FAILED_TESTS + 1))
    fi
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
else
    echo -e "${YELLOW}⚠️ 未安裝 psql，跳過語法檢查${NC}"
fi

echo -e "\n${BLUE}檢查老師工具 Migration 語法${NC}"
if command -v psql &> /dev/null; then
    if psql --dry-run -f "supabase/migrations/20250816_teacher_tooling.sql" 2>/dev/null; then
        echo -e "${GREEN}✅ 老師工具 Migration 語法正確${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${RED}❌ 老師工具 Migration 語法錯誤${NC}"
        FAILED_TESTS=$((FAILED_TESTS + 1))
    fi
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
else
    echo -e "${YELLOW}⚠️ 未安裝 psql，跳過語法檢查${NC}"
fi

# 11. TypeScript 編譯檢查
echo -e "\n${YELLOW}🔧 TypeScript 編譯檢查${NC}"

echo -e "\n${BLUE}檢查 TypeScript 編譯${NC}"
if command -v npx &> /dev/null; then
    if npx tsc --noEmit --skipLibCheck 2>/dev/null; then
        echo -e "${GREEN}✅ TypeScript 編譯通過${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${RED}❌ TypeScript 編譯失敗${NC}"
        FAILED_TESTS=$((FAILED_TESTS + 1))
    fi
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
else
    echo -e "${YELLOW}⚠️ 未安裝 TypeScript，跳過編譯檢查${NC}"
fi

# 12. 功能整合測試
echo -e "\n${YELLOW}🔄 功能整合測試${NC}"

# 測試 SEO 元數據生成
echo -e "\n${BLUE}測試 SEO 元數據生成${NC}"
if node -e "
const { generateMetadata } = require('./src/lib/seo.ts');
const metadata = generateMetadata({
  title: '測試課程',
  description: '測試描述',
  url: '/test'
});
console.log('SEO 元數據生成成功');
" 2>/dev/null; then
    echo -e "${GREEN}✅ SEO 元數據生成正常${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ SEO 元數據生成失敗${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 13. 安全性檢查
echo -e "\n${YELLOW}🔒 安全性檢查${NC}"

# 檢查 RLS 政策
echo -e "\n${BLUE}檢查 RLS 政策設定${NC}"
if grep -q "enable row level security" supabase/migrations/20250816_growth_features.sql && \
   grep -q "enable row level security" supabase/migrations/20250816_teacher_tooling.sql; then
    echo -e "${GREEN}✅ RLS 政策已啟用${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ RLS 政策未正確設定${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 檢查敏感資訊
echo -e "\n${BLUE}檢查敏感資訊洩露${NC}"
if ! grep -r "password\|secret\|key" src/ --include="*.ts" --include="*.tsx" | grep -v "process.env" | grep -v "placeholder" | grep -v "example"; then
    echo -e "${GREEN}✅ 未發現硬編碼敏感資訊${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 發現可能的敏感資訊洩露${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 14. 效能檢查
echo -e "\n${YELLOW}⚡ 效能檢查${NC}"

# 檢查大檔案
echo -e "\n${BLUE}檢查檔案大小${NC}"
large_files=$(find src/ -name "*.ts" -o -name "*.tsx" | xargs wc -l | awk '$1 > 500 {print $2 " (" $1 " lines)"}')
if [ -z "$large_files" ]; then
    echo -e "${GREEN}✅ 所有檔案大小合理${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${YELLOW}⚠️ 發現大檔案:${NC}"
    echo "$large_files"
    PASSED_TESTS=$((PASSED_TESTS + 1))  # 警告不算失敗
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 15. 測試總結
echo -e "\n${YELLOW}📊 測試總結${NC}"
echo "=================================="
echo -e "總測試數: ${BLUE}$TOTAL_TESTS${NC}"
echo -e "通過: ${GREEN}$PASSED_TESTS${NC}"
echo -e "失敗: ${RED}$FAILED_TESTS${NC}"

if [ $FAILED_TESTS -eq 0 ]; then
    echo -e "\n${GREEN}🎉 所有測試通過！Growth 功能和老師工具準備就緒！${NC}"
    exit 0
else
    echo -e "\n${RED}❌ 有 $FAILED_TESTS 個測試失敗，請檢查上述錯誤${NC}"
    exit 1
fi
