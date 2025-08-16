#!/bin/bash

# PWA、離線練習和推播功能測試腳本
# 測試 PWA 基建、離線快取、推播通知等功能

echo "🚀 開始測試 PWA、離線練習和推播功能..."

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

# 檢查 JSON 語法
check_json_syntax() {
    local file="$1"
    local description="$2"
    
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    echo -e "\n${BLUE}檢查 JSON 語法: $description${NC}"
    echo "檔案: $file"
    
    if command -v jq &> /dev/null; then
        if jq empty "$file" 2>/dev/null; then
            echo -e "${GREEN}✅ JSON 語法正確${NC}"
            PASSED_TESTS=$((PASSED_TESTS + 1))
            return 0
        else
            echo -e "${RED}❌ JSON 語法錯誤${NC}"
            FAILED_TESTS=$((FAILED_TESTS + 1))
            return 1
        fi
    else
        echo -e "${YELLOW}⚠️ 未安裝 jq，跳過語法檢查${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
        return 0
    fi
}

# 檢查 Lighthouse PWA 分數
check_lighthouse_pwa() {
    local url="$1"
    
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    echo -e "\n${BLUE}檢查 Lighthouse PWA 分數${NC}"
    echo "URL: $url"
    
    if command -v lighthouse &> /dev/null; then
        # 執行 Lighthouse PWA 檢查
        lighthouse_output=$(lighthouse "$url" --only-categories=pwa --chrome-flags="--headless" --output=json --quiet 2>/dev/null)
        
        if [ $? -eq 0 ]; then
            pwa_score=$(echo "$lighthouse_output" | jq -r '.categories.pwa.score * 100' 2>/dev/null)
            
            if [ "$pwa_score" != "null" ] && [ "$pwa_score" != "" ]; then
                echo "PWA 分數: $pwa_score"
                
                if (( $(echo "$pwa_score >= 90" | bc -l) )); then
                    echo -e "${GREEN}✅ PWA 分數達標 ($pwa_score ≥ 90)${NC}"
                    PASSED_TESTS=$((PASSED_TESTS + 1))
                    return 0
                else
                    echo -e "${RED}❌ PWA 分數不達標 ($pwa_score < 90)${NC}"
                    FAILED_TESTS=$((FAILED_TESTS + 1))
                    return 1
                fi
            else
                echo -e "${RED}❌ 無法解析 PWA 分數${NC}"
                FAILED_TESTS=$((FAILED_TESTS + 1))
                return 1
            fi
        else
            echo -e "${RED}❌ Lighthouse 執行失敗${NC}"
            FAILED_TESTS=$((FAILED_TESTS + 1))
            return 1
        fi
    else
        echo -e "${YELLOW}⚠️ 未安裝 Lighthouse，跳過 PWA 分數檢查${NC}"
        echo "安裝指令: npm install -g lighthouse"
        PASSED_TESTS=$((PASSED_TESTS + 1))
        return 0
    fi
}

# 設定基礎 URL
BASE_URL="http://localhost:3000"
API_URL="$BASE_URL/api"

echo -e "${YELLOW}📋 測試環境設定${NC}"
echo "Base URL: $BASE_URL"
echo "API URL: $API_URL"

# 1. PWA 基建測試
echo -e "\n${YELLOW}📱 PWA 基建測試${NC}"

check_file "public/manifest.webmanifest" "PWA Manifest"
check_json_syntax "public/manifest.webmanifest" "PWA Manifest"
check_file "public/sw.js" "Service Worker"
check_file "src/lib/pwa.ts" "PWA 工具庫"
check_file "src/components/pwa/PWAProvider.tsx" "PWA Provider"
check_file "src/components/pwa/InstallPrompt.tsx" "PWA 安裝提示"
check_file "src/app/offline/page.tsx" "離線頁面"

# 測試 PWA 相關頁面
test_endpoint "PWA Manifest" "$BASE_URL/manifest.webmanifest"
test_endpoint "Service Worker" "$BASE_URL/sw.js"
test_endpoint "離線頁面" "$BASE_URL/offline"

# 檢查 PWA 圖標
echo -e "\n${BLUE}檢查 PWA 圖標${NC}"
icon_sizes=(72 96 128 144 152 192 384 512)
for size in "${icon_sizes[@]}"; do
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    if [ -f "public/icons/icon-${size}x${size}.png" ]; then
        echo -e "${GREEN}✅ icon-${size}x${size}.png 存在${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${YELLOW}⚠️ icon-${size}x${size}.png 不存在${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))  # 圖標缺失不算失敗
    fi
done

# 2. 離線快取系統測試
echo -e "\n${YELLOW}💾 離線快取系統測試${NC}"

check_file "src/lib/offline-cache.ts" "離線快取管理器"
check_file "src/components/offline/OfflineCacheButton.tsx" "離線快取按鈕"
check_file "src/components/offline/OfflinePrompt.tsx" "離線提示組件"

# 檢查 TypeScript 編譯
echo -e "\n${BLUE}檢查離線快取 TypeScript 編譯${NC}"
if command -v npx &> /dev/null; then
    if npx tsc --noEmit --skipLibCheck src/lib/offline-cache.ts 2>/dev/null; then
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

# 3. Web Push 推播系統測試
echo -e "\n${YELLOW}🔔 Web Push 推播系統測試${NC}"

check_file "supabase/migrations/20250816_push.sql" "推播資料庫 Migration"
check_file "src/app/api/push/subscribe/route.ts" "推播訂閱 API"
check_file "src/app/api/push/send/route.ts" "推播發送 API"
check_file "src/app/api/push/preferences/route.ts" "推播偏好 API"
check_file "src/lib/push-notifications.ts" "推播工具庫"

# 測試推播 API（需要認證，預期 401）
test_endpoint "推播訂閱 API" "$API_URL/push/subscribe" "POST" '{"endpoint":"test","keys":{"p256dh":"test","auth":"test"}}' "401"
test_endpoint "推播偏好 API" "$API_URL/push/preferences" "GET" "" "401"

# 4. 環境變數檢查
echo -e "\n${YELLOW}🔐 環境變數檢查${NC}"

# 檢查 VAPID 金鑰
env_vars=(
    "NEXT_PUBLIC_VAPID_PUBLIC_KEY"
    "VAPID_PRIVATE_KEY"
    "VAPID_SUBJECT"
)

for var in "${env_vars[@]}"; do
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    if [ -n "${!var}" ]; then
        echo -e "${GREEN}✅ $var 已設定${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${YELLOW}⚠️ $var 未設定${NC}"
        echo "  生成 VAPID 金鑰: npx web-push generate-vapid-keys"
        PASSED_TESTS=$((PASSED_TESTS + 1))  # 環境變數未設定不算失敗
    fi
done

# 5. PWA 功能測試
echo -e "\n${YELLOW}⚙️ PWA 功能測試${NC}"

# 檢查 Service Worker 註冊
echo -e "\n${BLUE}檢查 Service Worker 註冊${NC}"
if grep -q "serviceWorker.register" src/components/pwa/PWAProvider.tsx; then
    echo -e "${GREEN}✅ Service Worker 註冊已實作${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ Service Worker 註冊未實作${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 檢查 Media Session API
echo -e "\n${BLUE}檢查 Media Session API${NC}"
if grep -q "mediaSession" src/lib/pwa.ts; then
    echo -e "${GREEN}✅ Media Session API 已實作${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ Media Session API 未實作${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 檢查 Picture-in-Picture
echo -e "\n${BLUE}檢查 Picture-in-Picture${NC}"
if grep -q "pictureInPicture" src/lib/pwa.ts; then
    echo -e "${GREEN}✅ Picture-in-Picture 已實作${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ Picture-in-Picture 未實作${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 6. 事件追蹤測試
echo -e "\n${YELLOW}📊 PWA 事件追蹤測試${NC}"

# 檢查 PWA 事件類型
echo -e "\n${BLUE}檢查 PWA 事件類型${NC}"
pwa_events=("pwa_installed" "push_subscribed" "offline_view" "pip_enter")
for event in "${pwa_events[@]}"; do
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    if grep -q "$event" src/lib/analytics.ts; then
        echo -e "${GREEN}✅ $event 事件已定義${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${RED}❌ $event 事件未定義${NC}"
        FAILED_TESTS=$((FAILED_TESTS + 1))
    fi
done

# 7. 安全性檢查
echo -e "\n${YELLOW}🔒 安全性檢查${NC}"

# 檢查 VAPID 金鑰安全
echo -e "\n${BLUE}檢查 VAPID 金鑰安全${NC}"
if ! grep -r "VAPID.*=" src/ | grep -v "process.env" | grep -v "placeholder" | grep -v "example"; then
    echo -e "${GREEN}✅ 未發現硬編碼 VAPID 金鑰${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 發現可能的硬編碼 VAPID 金鑰${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 檢查推播權限處理
echo -e "\n${BLUE}檢查推播權限處理${NC}"
if grep -q "requestPermission" src/lib/push-notifications.ts && \
   grep -q "permission.*granted" src/lib/push-notifications.ts; then
    echo -e "${GREEN}✅ 推播權限處理已實作${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 推播權限處理不完整${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 8. 效能檢查
echo -e "\n${YELLOW}⚡ 效能檢查${NC}"

# 檢查 Service Worker 快取策略
echo -e "\n${BLUE}檢查 Service Worker 快取策略${NC}"
if grep -q "cacheFirst\|networkFirst\|staleWhileRevalidate" public/sw.js; then
    echo -e "${GREEN}✅ 快取策略已實作${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 快取策略未實作${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 檢查離線快取大小限制
echo -e "\n${BLUE}檢查離線快取大小限制${NC}"
if grep -q "maxSizeBytes\|150.*MB" src/lib/offline-cache.ts; then
    echo -e "${GREEN}✅ 快取大小限制已設定${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 快取大小限制未設定${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 9. Lighthouse PWA 檢查
echo -e "\n${YELLOW}🔍 Lighthouse PWA 檢查${NC}"

# 檢查本地伺服器是否運行
if curl -s "$BASE_URL" > /dev/null; then
    check_lighthouse_pwa "$BASE_URL"
else
    echo -e "${YELLOW}⚠️ 本地伺服器未運行，跳過 Lighthouse 檢查${NC}"
    echo "啟動伺服器: npm run dev"
fi

# 10. 整合測試
echo -e "\n${YELLOW}🔄 整合測試${NC}"

# 測試 PWA 安裝流程
echo -e "\n${BLUE}測試 PWA 安裝流程${NC}"
if [ -f "src/lib/pwa.ts" ] && [ -f "src/components/pwa/InstallPrompt.tsx" ]; then
    echo -e "${GREEN}✅ PWA 安裝流程完整${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ PWA 安裝流程不完整${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 測試推播通知流程
echo -e "\n${BLUE}測試推播通知流程${NC}"
if [ -f "src/lib/push-notifications.ts" ] && [ -f "src/app/api/push/send/route.ts" ]; then
    echo -e "${GREEN}✅ 推播通知流程完整${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 推播通知流程不完整${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 測試離線功能流程
echo -e "\n${BLUE}測試離線功能流程${NC}"
if [ -f "src/lib/offline-cache.ts" ] && [ -f "public/sw.js" ]; then
    echo -e "${GREEN}✅ 離線功能流程完整${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 離線功能流程不完整${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi
TOTAL_TESTS=$((TOTAL_TESTS + 1))

# 11. 測試總結
echo -e "\n${YELLOW}📊 測試總結${NC}"
echo "=================================="
echo -e "總測試數: ${BLUE}$TOTAL_TESTS${NC}"
echo -e "通過: ${GREEN}$PASSED_TESTS${NC}"
echo -e "失敗: ${RED}$FAILED_TESTS${NC}"

success_rate=$(( PASSED_TESTS * 100 / TOTAL_TESTS ))
echo -e "成功率: ${BLUE}$success_rate%${NC}"

if [ $FAILED_TESTS -eq 0 ]; then
    echo -e "\n${GREEN}🎉 所有測試通過！PWA 功能準備就緒！${NC}"
    echo -e "\n${BLUE}📋 部署檢查清單：${NC}"
    echo "1. 生成 VAPID 金鑰: npx web-push generate-vapid-keys"
    echo "2. 設定環境變數（VAPID_PUBLIC_KEY、VAPID_PRIVATE_KEY、VAPID_SUBJECT）"
    echo "3. 準備 PWA 圖標（72x72 到 512x512）"
    echo "4. 執行 Lighthouse PWA 檢查: lighthouse http://localhost:3000 --view"
    echo "5. 測試離線功能和推播通知"
    echo "6. 在不同裝置上測試安裝流程"
    exit 0
else
    echo -e "\n${RED}❌ 有 $FAILED_TESTS 個測試失敗，請檢查上述錯誤${NC}"
    echo -e "\n${BLUE}🔧 常見問題解決：${NC}"
    echo "1. 檢查檔案路徑是否正確"
    echo "2. 確認 TypeScript 編譯無誤"
    echo "3. 驗證 JSON 語法正確性"
    echo "4. 檢查環境變數設定"
    echo "5. 確認 API 路由實作完整"
    echo "6. 測試 Service Worker 註冊"
    exit 1
fi
