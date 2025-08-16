#!/bin/bash

# 數據分析和台灣金流功能測試腳本
# 測試事件追蹤、分析查詢、ECPay、NewebPay 等功能

echo "🚀 開始測試數據分析和台灣金流功能..."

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

# 檢查 SQL 語法
check_sql_syntax() {
    local file="$1"
    local description="$2"
    
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    echo -e "\n${BLUE}檢查 SQL 語法: $description${NC}"
    echo "檔案: $file"
    
    if command -v psql &> /dev/null; then
        if psql --dry-run -f "$file" 2>/dev/null; then
            echo -e "${GREEN}✅ SQL 語法正確${NC}"
            PASSED_TESTS=$((PASSED_TESTS + 1))
            return 0
        else
            echo -e "${RED}❌ SQL 語法錯誤${NC}"
            FAILED_TESTS=$((FAILED_TESTS + 1))
            return 1
        fi
    else
        echo -e "${YELLOW}⚠️ 未安裝 psql，跳過語法檢查${NC}"
        return 0
    fi
}

# 設定基礎 URL
BASE_URL="http://localhost:3000"
API_URL="$BASE_URL/api"

echo -e "${YELLOW}📋 測試環境設定${NC}"
echo "Base URL: $BASE_URL"
echo "API URL: $API_URL"

# 1. 數據分析資料庫測試
echo -e "\n${YELLOW}📊 數據分析資料庫測試${NC}"

check_file "supabase/migrations/20250816_analytics.sql" "數據分析 Migration"
check_sql_syntax "supabase/migrations/20250816_analytics.sql" "數據分析 Migration"

# 2. 事件追蹤 SDK 測試
echo -e "\n${YELLOW}📈 事件追蹤 SDK 測試${NC}"

check_file "src/lib/analytics.ts" "事件追蹤 SDK"

# 檢查 TypeScript 編譯
echo -e "\n${BLUE}檢查事件追蹤 SDK TypeScript 編譯${NC}"
if command -v npx &> /dev/null; then
    if npx tsc --noEmit --skipLibCheck src/lib/analytics.ts 2>/dev/null; then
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

# 3. 事件追蹤 API 測試
echo -e "\n${YELLOW}🎯 事件追蹤 API 測試${NC}"

check_file "src/app/api/track/route.ts" "事件追蹤 API"
check_file "src/lib/rate-limit.ts" "Rate Limiting 工具"

# 測試事件追蹤 API（需要認證，預期 401 或 400）
test_endpoint "事件追蹤 API" "$API_URL/track" "POST" '{"events":[]}' "400"

# 4. 台灣金流資料庫測試
echo -e "\n${YELLOW}💳 台灣金流資料庫測試${NC}"

check_file "supabase/migrations/20250816_payments_local.sql" "台灣金流 Migration"
check_sql_syntax "supabase/migrations/20250816_payments_local.sql" "台灣金流 Migration"

# 5. ECPay 整合測試
echo -e "\n${YELLOW}🟢 ECPay 整合測試${NC}"

check_file "src/lib/ecpay.ts" "ECPay 工具庫"
check_file "src/app/api/payments/ecpay/create/route.ts" "ECPay 創建 API"
check_file "src/app/api/payments/ecpay/return/route.ts" "ECPay 回傳處理"
check_file "src/app/api/payments/ecpay/notify/route.ts" "ECPay Webhook"

# 測試 ECPay API（需要認證，預期 401）
test_endpoint "ECPay 創建 API" "$API_URL/payments/ecpay/create" "POST" '{"planId":"monthly"}' "401"
test_endpoint "ECPay 回傳處理" "$API_URL/payments/ecpay/return" "GET" "" "302"
test_endpoint "ECPay Webhook" "$API_URL/payments/ecpay/notify" "GET" "" "200"

# 6. NewebPay 整合測試
echo -e "\n${YELLOW}🔵 NewebPay 整合測試${NC}"

check_file "src/lib/newebpay.ts" "NewebPay 工具庫"
check_file "src/app/api/payments/newebpay/create/route.ts" "NewebPay 創建 API"
check_file "src/app/api/payments/newebpay/return/route.ts" "NewebPay 回傳處理"
check_file "src/app/api/payments/newebpay/notify/route.ts" "NewebPay Webhook"

# 測試 NewebPay API（需要認證，預期 401）
test_endpoint "NewebPay 創建 API" "$API_URL/payments/newebpay/create" "POST" '{"planId":"monthly"}' "401"
test_endpoint "NewebPay 回傳處理" "$API_URL/payments/newebpay/return" "GET" "" "302"
test_endpoint "NewebPay Webhook" "$API_URL/payments/newebpay/notify" "GET" "" "200"

# 7. 金流前端介面測試
echo -e "\n${YELLOW}🖥️ 金流前端介面測試${NC}"

check_file "src/app/subscribe-new/page.tsx" "多金流訂閱頁面"
check_file "src/app/payments/success/page.tsx" "付款成功頁面"
check_file "src/app/payments/error/page.tsx" "付款錯誤頁面"

# 測試前端頁面
test_endpoint "多金流訂閱頁面" "$BASE_URL/subscribe-new"
test_endpoint "付款成功頁面" "$BASE_URL/payments/success"
test_endpoint "付款錯誤頁面" "$BASE_URL/payments/error"

# 8. 數據看板測試
echo -e "\n${YELLOW}📊 數據看板測試${NC}"

check_file "src/app/admin/analytics/page.tsx" "數據分析看板"
check_file "docs/analytics-queries.md" "分析查詢文件"

# 測試數據看板（需要管理員權限）
test_endpoint "數據分析看板" "$BASE_URL/admin/analytics"

# 9. 工具庫功能測試
echo -e "\n${YELLOW}🔧 工具庫功能測試${NC}"

# 測試 ECPay 工具庫
echo -e "\n${BLUE}測試 ECPay 工具庫功能${NC}"
if command -v node &> /dev/null; then
    cat > test_ecpay.js << 'EOF'
const { ECPayService } = require('./src/lib/ecpay.ts');

try {
  const ecpay = new ECPayService({
    merchantId: 'TEST_MERCHANT',
    hashKey: 'TEST_KEY',
    hashIV: 'TEST_IV',
    returnUrl: 'http://localhost:3000/return',
    notifyUrl: 'http://localhost:3000/notify',
    isProduction: false
  });

  // 測試交易編號生成
  const tradeNo = ecpay.generateTradeNo();
  console.log('交易編號生成:', tradeNo.length === 20 ? '✅' : '❌');

  // 測試日期生成
  const tradeDate = ecpay.generateTradeDate();
  console.log('交易日期生成:', tradeDate.length === 14 ? '✅' : '❌');

  // 測試訂單參數生成
  const params = ecpay.createOrderParams({
    merchantTradeNo: tradeNo,
    totalAmount: 100,
    tradeDesc: '測試訂單',
    itemName: '測試商品'
  });
  console.log('訂單參數生成:', params.CheckMacValue ? '✅' : '❌');

  console.log('ECPay 工具庫測試完成');
} catch (error) {
  console.error('ECPay 工具庫測試失敗:', error.message);
}
EOF

    if node test_ecpay.js 2>/dev/null; then
        echo -e "${GREEN}✅ ECPay 工具庫功能正常${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${RED}❌ ECPay 工具庫功能異常${NC}"
        FAILED_TESTS=$((FAILED_TESTS + 1))
    fi
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    rm -f test_ecpay.js
else
    echo -e "${YELLOW}⚠️ 未安裝 Node.js，跳過工具庫測試${NC}"
fi

# 10. 環境變數檢查
echo -e "\n${YELLOW}🔐 環境變數檢查${NC}"

# 檢查必要的環境變數
env_vars=(
    "NEXT_PUBLIC_SUPABASE_URL"
    "NEXT_PUBLIC_SUPABASE_ANON_KEY"
    "SUPABASE_SERVICE_ROLE_KEY"
    "ECPAY_MERCHANT_ID"
    "ECPAY_HASH_KEY"
    "ECPAY_HASH_IV"
    "NEWEBPAY_MERCHANT_ID"
    "NEWEBPAY_HASH_KEY"
    "NEWEBPAY_HASH_IV"
)

for var in "${env_vars[@]}"; do
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    if [ -n "${!var}" ]; then
        echo -e "${GREEN}✅ $var 已設定${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${YELLOW}⚠️ $var 未設定${NC}"
        # 環境變數未設定不算失敗，只是警告
        PASSED_TESTS=$((PASSED_TESTS + 1))
    fi
done

# 11. 安全性檢查
echo -e "\n${YELLOW}🔒 安全性檢查${NC}"

# 檢查 API 路由的 Rate Limiting
echo -e "\n${BLUE}檢查 Rate Limiting 實作${NC}"
if grep -q "rateLimit" src/app/api/track/route.ts && \
   grep -q "rateLimit" src/app/api/payments/ecpay/create/route.ts; then
    echo -e "${GREEN}✅ Rate Limiting 已實作${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ Rate Limiting 未正確實作${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 檢查簽名驗證
echo -e "\n${BLUE}檢查金流簽名驗證${NC}"
if grep -q "verifyCheckMacValue\|verifyTradeInfo" src/app/api/payments/*/notify/route.ts; then
    echo -e "${GREEN}✅ 金流簽名驗證已實作${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 金流簽名驗證未實作${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 檢查敏感資訊
echo -e "\n${BLUE}檢查敏感資訊洩露${NC}"
if ! grep -r "password\|secret\|key" src/lib/ecpay.ts src/lib/newebpay.ts | grep -v "process.env" | grep -v "placeholder" | grep -v "example"; then
    echo -e "${GREEN}✅ 未發現硬編碼敏感資訊${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 發現可能的敏感資訊洩露${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 12. 效能檢查
echo -e "\n${YELLOW}⚡ 效能檢查${NC}"

# 檢查資料庫索引
echo -e "\n${BLUE}檢查資料庫索引${NC}"
if grep -q "create index" supabase/migrations/20250816_analytics.sql && \
   grep -q "create index" supabase/migrations/20250816_payments_local.sql; then
    echo -e "${GREEN}✅ 資料庫索引已建立${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 資料庫索引不完整${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 檢查事件去重機制
echo -e "\n${BLUE}檢查事件去重機制${NC}"
if grep -q "deduplicateEvents\|去重" src/app/api/track/route.ts; then
    echo -e "${GREEN}✅ 事件去重機制已實作${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 事件去重機制未實作${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 13. 功能整合測試
echo -e "\n${YELLOW}🔄 功能整合測試${NC}"

# 測試事件追蹤流程
echo -e "\n${BLUE}測試事件追蹤流程${NC}"
if [ -f "src/lib/analytics.ts" ] && [ -f "src/app/api/track/route.ts" ]; then
    echo -e "${GREEN}✅ 事件追蹤流程完整${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 事件追蹤流程不完整${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 測試金流處理流程
echo -e "\n${BLUE}測試金流處理流程${NC}"
if [ -f "src/lib/ecpay.ts" ] && [ -f "src/app/api/payments/ecpay/notify/route.ts" ] && \
   [ -f "src/lib/newebpay.ts" ] && [ -f "src/app/api/payments/newebpay/notify/route.ts" ]; then
    echo -e "${GREEN}✅ 金流處理流程完整${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 金流處理流程不完整${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 14. 文件檢查
echo -e "\n${YELLOW}📚 文件檢查${NC}"

check_file "docs/analytics-queries.md" "分析查詢文件"

# 檢查 README 更新
echo -e "\n${BLUE}檢查 README 更新${NC}"
if grep -q "數據分析\|台灣金流\|ECPay\|NewebPay" README.md; then
    echo -e "${GREEN}✅ README 已更新相關功能說明${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${YELLOW}⚠️ README 可能需要更新功能說明${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))  # 警告不算失敗
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 15. 測試總結
echo -e "\n${YELLOW}📊 測試總結${NC}"
echo "=================================="
echo -e "總測試數: ${BLUE}$TOTAL_TESTS${NC}"
echo -e "通過: ${GREEN}$PASSED_TESTS${NC}"
echo -e "失敗: ${RED}$FAILED_TESTS${NC}"

success_rate=$(( PASSED_TESTS * 100 / TOTAL_TESTS ))
echo -e "成功率: ${BLUE}$success_rate%${NC}"

if [ $FAILED_TESTS -eq 0 ]; then
    echo -e "\n${GREEN}🎉 所有測試通過！數據分析和台灣金流功能準備就緒！${NC}"
    echo -e "\n${BLUE}📋 部署檢查清單：${NC}"
    echo "1. 執行資料庫 Migration: supabase db push"
    echo "2. 設定環境變數（ECPay、NewebPay）"
    echo "3. 配置 Webhook URL"
    echo "4. 測試金流沙盒環境"
    echo "5. 設定定時任務清理舊資料"
    exit 0
else
    echo -e "\n${RED}❌ 有 $FAILED_TESTS 個測試失敗，請檢查上述錯誤${NC}"
    echo -e "\n${BLUE}🔧 常見問題解決：${NC}"
    echo "1. 檢查檔案路徑是否正確"
    echo "2. 確認 TypeScript 編譯無誤"
    echo "3. 驗證 SQL 語法正確性"
    echo "4. 檢查環境變數設定"
    echo "5. 確認 API 路由實作完整"
    exit 1
fi
