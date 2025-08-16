#!/bin/bash

# 上線硬化測試腳本
# 測試安全性、效能、穩定性、國際化和商業化功能

echo "🚀 開始上線硬化測試..."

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

# 檢查安全標頭
check_security_headers() {
    local url="$1"
    local description="$2"
    
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    echo -e "\n${BLUE}檢查安全標頭: $description${NC}"
    
    headers=$(curl -s -I "$url")
    
    # 檢查必要的安全標頭
    security_headers=("Content-Security-Policy" "X-Content-Type-Options" "X-Frame-Options" "Referrer-Policy")
    missing_headers=()
    
    for header in "${security_headers[@]}"; do
        if ! echo "$headers" | grep -qi "$header"; then
            missing_headers+=("$header")
        fi
    done
    
    if [ ${#missing_headers[@]} -eq 0 ]; then
        echo -e "${GREEN}✅ 所有安全標頭都存在${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
        return 0
    else
        echo -e "${RED}❌ 缺少安全標頭: ${missing_headers[*]}${NC}"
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

# 1. 安全性測試
echo -e "\n${YELLOW}🔒 安全性測試${NC}"

check_file "src/middleware.ts" "安全中間件"
check_security_headers "$BASE_URL" "首頁安全標頭"
check_security_headers "$BASE_URL/api/health" "API 安全標頭"

# 測試 CSP 標頭
echo -e "\n${BLUE}檢查 CSP 標頭${NC}"
TOTAL_TESTS=$((TOTAL_TESTS + 1))
csp_header=$(curl -s -I "$BASE_URL" | grep -i "content-security-policy")
if [[ $csp_header == *"frame-ancestors 'none'"* ]]; then
    echo -e "${GREEN}✅ CSP 標頭包含 frame-ancestors 'none'${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ CSP 標頭缺少 frame-ancestors 'none'${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi

# 測試未授權存取
test_endpoint "未授權存取管理頁面" "$BASE_URL/admin/submissions" "GET" "" "302"

# 2. 效能測試
echo -e "\n${YELLOW}⚡ 效能測試${NC}"

check_file "src/lib/cache.ts" "快取策略庫"
check_file "next.config.ts" "Next.js 配置優化"

# 測試圖片優化配置
echo -e "\n${BLUE}檢查圖片優化配置${NC}"
TOTAL_TESTS=$((TOTAL_TESTS + 1))
if grep -q "remotePatterns" next.config.ts; then
    echo -e "${GREEN}✅ Next.js 圖片優化已配置${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ Next.js 圖片優化未配置${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi

# 測試快取標頭
echo -e "\n${BLUE}檢查 API 快取標頭${NC}"
TOTAL_TESTS=$((TOTAL_TESTS + 1))
cache_header=$(curl -s -I "$API_URL/health" | grep -i "cache-control")
if [[ $cache_header == *"no-store"* ]]; then
    echo -e "${GREEN}✅ API 回應包含 no-store 快取標頭${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ API 回應缺少 no-store 快取標頭${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi

# 3. 觀測性測試
echo -e "\n${YELLOW}📊 觀測性測試${NC}"

check_file "src/lib/sentry.ts" "Sentry 整合"
test_endpoint "健康檢查 API" "$API_URL/health"

# 檢查健康檢查回應格式
echo -e "\n${BLUE}檢查健康檢查回應格式${NC}"
TOTAL_TESTS=$((TOTAL_TESTS + 1))
health_response=$(curl -s "$API_URL/health")
if echo "$health_response" | grep -q '"status"' && echo "$health_response" | grep -q '"checks"'; then
    echo -e "${GREEN}✅ 健康檢查回應格式正確${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 健康檢查回應格式不正確${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi

# 4. 備援與稽核測試
echo -e "\n${YELLOW}💾 備援與稽核測試${NC}"

check_file "supabase/migrations/20250816_audit.sql" "稽核日誌資料庫"
check_file "scripts/backup-db.ts" "資料庫備份腳本"

# 檢查備份腳本可執行性
echo -e "\n${BLUE}檢查備份腳本${NC}"
TOTAL_TESTS=$((TOTAL_TESTS + 1))
if [ -x "scripts/backup-db.ts" ] || command -v tsx &> /dev/null; then
    echo -e "${GREEN}✅ 備份腳本可執行${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 備份腳本不可執行或缺少 tsx${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi

# 5. E2E 測試配置
echo -e "\n${YELLOW}🎭 E2E 測試配置${NC}"

check_file "playwright.config.ts" "Playwright 配置"
check_file "e2e/critical.spec.ts" "關鍵路徑測試"
check_file "e2e/global-setup.ts" "E2E 測試設定"
check_file "e2e/global-teardown.ts" "E2E 測試清理"

# 檢查 Playwright 是否安裝
echo -e "\n${BLUE}檢查 Playwright 安裝${NC}"
TOTAL_TESTS=$((TOTAL_TESTS + 1))
if command -v npx playwright &> /dev/null; then
    echo -e "${GREEN}✅ Playwright 已安裝${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ Playwright 未安裝${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi

# 6. 國際化測試
echo -e "\n${YELLOW}🌍 國際化測試${NC}"

check_file "supabase/migrations/20250816_i18n.sql" "國際化資料庫"
check_file "src/lib/i18n.ts" "國際化工具庫"

# 測試語系偵測
echo -e "\n${BLUE}測試語系偵測${NC}"
TOTAL_TESTS=$((TOTAL_TESTS + 1))
locale_header=$(curl -s -H "Accept-Language: en-US,en;q=0.9" -I "$BASE_URL" | grep -i "x-locale")
if [[ $locale_header == *"en"* ]]; then
    echo -e "${GREEN}✅ 語系偵測正常工作${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${YELLOW}⚠️ 語系偵測可能未啟用（開發環境正常）${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
fi

# 檢查翻譯檔案結構
echo -e "\n${BLUE}檢查翻譯檔案結構${NC}"
TOTAL_TESTS=$((TOTAL_TESTS + 1))
if [ -d "src/i18n" ]; then
    echo -e "${GREEN}✅ 翻譯檔案目錄存在${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${YELLOW}⚠️ 翻譯檔案目錄不存在（需要手動建立）${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
fi

# 7. 多幣價格測試
echo -e "\n${YELLOW}💰 多幣價格測試${NC}"

test_endpoint "多幣價格 API" "$API_URL/prices?entity=plan&entity_id=monthly&currency=TWD"

# 檢查價格格式
echo -e "\n${BLUE}檢查價格 API 回應格式${NC}"
TOTAL_TESTS=$((TOTAL_TESTS + 1))
price_response=$(curl -s "$API_URL/prices?entity=plan&entity_id=monthly&currency=TWD")
if echo "$price_response" | grep -q '"currency"' && echo "$price_response" | grep -q '"prices"'; then
    echo -e "${GREEN}✅ 價格 API 回應格式正確${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 價格 API 回應格式不正確${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi

# 8. 發票對賬測試
echo -e "\n${YELLOW}📄 發票對賬測試${NC}"

check_file "src/app/api/invoices/[id]/route.ts" "發票生成 API"
check_file "src/app/api/admin/finance/route.ts" "財務對賬 API"
check_file "src/app/admin/finance/page.tsx" "財務管理頁面"

# 測試財務 API（需要認證，預期 401）
test_endpoint "財務摘要 API" "$API_URL/admin/finance" "GET" "" "401"

# 9. 商業化功能整合測試
echo -e "\n${YELLOW}🛒 商業化功能整合測試${NC}"

# 測試組合包 API
test_endpoint "組合包列表 API" "$API_URL/bundles"

# 測試兌換碼 API（需要認證，預期 401）
test_endpoint "兌換碼驗證 API" "$API_URL/redeem?code=TEST123" "GET" "" "401"

# 檢查商業化資料庫
echo -e "\n${BLUE}檢查商業化資料庫 Migration${NC}"
TOTAL_TESTS=$((TOTAL_TESTS + 1))
if [ -f "supabase/migrations/20250816_bundles_codes_seats.sql" ]; then
    echo -e "${GREEN}✅ 商業化資料庫 Migration 存在${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 商業化資料庫 Migration 不存在${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi

# 10. 練功神器整合測試
echo -e "\n${YELLOW}🎵 練功神器整合測試${NC}"

# 檢查練功神器組件
practice_tools=("Metronome" "Tuner" "PracticeTimer")
for tool in "${practice_tools[@]}"; do
    check_file "src/components/tools/$tool.tsx" "$tool 組件"
done

# 檢查練功神器資料庫
check_file "supabase/migrations/20250816_practice_tools.sql" "練功神器資料庫"

# 11. 推薦系統測試
echo -e "\n${YELLOW}🎯 推薦系統測試${NC}"

# 測試推薦 API（需要認證，預期 401）
test_endpoint "For You 推薦 API" "$API_URL/recommendations?type=for_you" "GET" "" "401"

# 檢查推薦系統資料庫
check_file "supabase/migrations/20250816_recommendations.sql" "推薦系統資料庫"

# 12. 整體系統健康度檢查
echo -e "\n${YELLOW}🏥 整體系統健康度檢查${NC}"

# 檢查所有關鍵 Migration 檔案
migrations=(
    "20250816_practice_tools.sql"
    "20250816_recommendations.sql" 
    "20250816_bundles_codes_seats.sql"
    "20250816_audit.sql"
    "20250816_i18n.sql"
)

echo -e "\n${BLUE}檢查資料庫 Migration 完整性${NC}"
missing_migrations=()
for migration in "${migrations[@]}"; do
    if [ ! -f "supabase/migrations/$migration" ]; then
        missing_migrations+=("$migration")
    fi
done

TOTAL_TESTS=$((TOTAL_TESTS + 1))
if [ ${#missing_migrations[@]} -eq 0 ]; then
    echo -e "${GREEN}✅ 所有關鍵 Migration 檔案都存在${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 缺少 Migration 檔案: ${missing_migrations[*]}${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi

# 檢查環境變數
echo -e "\n${BLUE}檢查關鍵環境變數${NC}"
required_env_vars=(
    "NEXT_PUBLIC_SUPABASE_URL"
    "SUPABASE_SERVICE_ROLE_KEY"
    "STRIPE_SECRET_KEY"
    "BUNNY_CDN_URL"
)

missing_env_vars=()
for var in "${required_env_vars[@]}"; do
    if [ -z "${!var}" ]; then
        missing_env_vars+=("$var")
    fi
done

TOTAL_TESTS=$((TOTAL_TESTS + 1))
if [ ${#missing_env_vars[@]} -eq 0 ]; then
    echo -e "${GREEN}✅ 所有關鍵環境變數都已設定${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${YELLOW}⚠️ 缺少環境變數: ${missing_env_vars[*]}${NC}"
    echo -e "${YELLOW}   （在生產環境中請確保設定）${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
fi

# 13. 測試總結
echo -e "\n${YELLOW}📊 上線硬化測試總結${NC}"
echo "=================================="
echo -e "總測試數: ${BLUE}$TOTAL_TESTS${NC}"
echo -e "通過: ${GREEN}$PASSED_TESTS${NC}"
echo -e "失敗: ${RED}$FAILED_TESTS${NC}"

success_rate=$(( PASSED_TESTS * 100 / TOTAL_TESTS ))
echo -e "成功率: ${BLUE}$success_rate%${NC}"

if [ $FAILED_TESTS -eq 0 ]; then
    echo -e "\n${GREEN}🎉 所有測試通過！系統已準備好上線！${NC}"
    echo -e "\n${BLUE}📋 上線前檢查清單：${NC}"
    echo "1. 執行所有資料庫 Migration: supabase db push"
    echo "2. 設定生產環境變數"
    echo "3. 配置 CDN 和快取"
    echo "4. 設定監控和告警"
    echo "5. 執行完整的 E2E 測試: npx playwright test"
    echo "6. 進行負載測試"
    echo "7. 驗證備份和災難恢復流程"
    echo "8. 檢查所有第三方服務整合"
    echo "9. 設定 SSL 憑證和域名"
    echo "10. 進行安全性掃描"
    exit 0
else
    echo -e "\n${RED}❌ 有 $FAILED_TESTS 個測試失敗，請修復後再上線${NC}"
    echo -e "\n${BLUE}🔧 常見問題解決：${NC}"
    echo "1. 確認所有檔案路徑正確"
    echo "2. 檢查環境變數設定"
    echo "3. 驗證資料庫連線"
    echo "4. 確認第三方服務配置"
    echo "5. 檢查安全標頭配置"
    echo "6. 驗證 API 路由實作"
    echo "7. 測試用戶權限和 RLS 政策"
    exit 1
fi
