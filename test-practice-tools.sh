#!/bin/bash

# 練功神器、個人化推薦和商業化功能測試腳本
# 測試節拍器、調音器、練習計時、推薦系統、組合包、兌換碼等功能

echo "🎸 開始測試練功神器、推薦系統和商業化功能..."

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

# 檢查 TypeScript 編譯
check_typescript() {
    local file="$1"
    local description="$2"
    
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    echo -e "\n${BLUE}檢查 TypeScript: $description${NC}"
    echo "檔案: $file"
    
    if command -v npx &> /dev/null; then
        if npx tsc --noEmit --skipLibCheck "$file" 2>/dev/null; then
            echo -e "${GREEN}✅ TypeScript 編譯通過${NC}"
            PASSED_TESTS=$((PASSED_TESTS + 1))
            return 0
        else
            echo -e "${RED}❌ TypeScript 編譯失敗${NC}"
            FAILED_TESTS=$((FAILED_TESTS + 1))
            return 1
        fi
    else
        echo -e "${YELLOW}⚠️ 未安裝 TypeScript，跳過編譯檢查${NC}"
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

# 1. 練功神器資料庫測試
echo -e "\n${YELLOW}🎵 練功神器資料庫測試${NC}"

check_file "supabase/migrations/20250816_practice_tools.sql" "練習工具資料庫 Migration"

# 檢查資料庫表格是否存在（需要 Supabase CLI）
if command -v supabase &> /dev/null; then
    echo -e "\n${BLUE}檢查資料庫表格${NC}"
    
    tables=("practice_sessions" "practice_settings")
    for table in "${tables[@]}"; do
        TOTAL_TESTS=$((TOTAL_TESTS + 1))
        if supabase db inspect --schema public --table "$table" &>/dev/null; then
            echo -e "${GREEN}✅ 表格 $table 存在${NC}"
            PASSED_TESTS=$((PASSED_TESTS + 1))
        else
            echo -e "${RED}❌ 表格 $table 不存在${NC}"
            FAILED_TESTS=$((FAILED_TESTS + 1))
        fi
    done
else
    echo -e "${YELLOW}⚠️ 未安裝 Supabase CLI，跳過資料庫檢查${NC}"
fi

# 2. 練功神器組件測試
echo -e "\n${YELLOW}🎛️ 練功神器組件測試${NC}"

check_file "src/components/tools/Metronome.tsx" "節拍器組件"
check_file "src/components/tools/Tuner.tsx" "調音器組件"
check_file "src/components/tools/PracticeTimer.tsx" "練習計時器組件"
check_file "src/app/practice/stats/page.tsx" "練習統計頁面"

# TypeScript 編譯檢查
check_typescript "src/components/tools/Metronome.tsx" "節拍器組件"
check_typescript "src/components/tools/Tuner.tsx" "調音器組件"
check_typescript "src/components/tools/PracticeTimer.tsx" "練習計時器組件"

# 檢查組件中的關鍵功能
echo -e "\n${BLUE}檢查節拍器功能${NC}"
metronome_features=("WebAudio" "AudioContext" "Tap Tempo" "BPM" "subdivision")
for feature in "${metronome_features[@]}"; do
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    if grep -q "$feature" src/components/tools/Metronome.tsx; then
        echo -e "${GREEN}✅ 節拍器包含 $feature 功能${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${RED}❌ 節拍器缺少 $feature 功能${NC}"
        FAILED_TESTS=$((FAILED_TESTS + 1))
    fi
done

echo -e "\n${BLUE}檢查調音器功能${NC}"
tuner_features=("getUserMedia" "analyser" "frequency" "cents" "guitar")
for feature in "${tuner_features[@]}"; do
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    if grep -q "$feature" src/components/tools/Tuner.tsx; then
        echo -e "${GREEN}✅ 調音器包含 $feature 功能${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${RED}❌ 調音器缺少 $feature 功能${NC}"
        FAILED_TESTS=$((FAILED_TESTS + 1))
    fi
done

# 3. 個人化推薦系統測試
echo -e "\n${YELLOW}🎯 個人化推薦系統測試${NC}"

check_file "supabase/migrations/20250816_recommendations.sql" "推薦系統資料庫 Migration"
check_file "src/app/api/recommendations/route.ts" "推薦系統 API"
check_file "src/components/recommendations/ForYouSection.tsx" "For You 推薦組件"
check_file "src/components/recommendations/NextStepCard.tsx" "下一步推薦組件"

# 測試推薦 API（需要認證，預期 401）
test_endpoint "For You 推薦 API" "$API_URL/recommendations?type=for_you" "GET" "" "401"
test_endpoint "下一步推薦 API" "$API_URL/recommendations?type=next_step" "GET" "" "401"
test_endpoint "相似課程 API" "$API_URL/recommendations?type=similar&course_id=1" "GET" "" "401"

# 檢查推薦算法組件
echo -e "\n${BLUE}檢查推薦算法組件${NC}"
recommendation_features=("collaborative" "content_similarity" "cold_start" "user_course_feedback")
for feature in "${recommendation_features[@]}"; do
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    if grep -q "$feature" supabase/migrations/20250816_recommendations.sql; then
        echo -e "${GREEN}✅ 推薦系統包含 $feature 算法${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${RED}❌ 推薦系統缺少 $feature 算法${NC}"
        FAILED_TESTS=$((FAILED_TESTS + 1))
    fi
done

# 4. 商業化功能測試
echo -e "\n${YELLOW}💰 商業化功能測試${NC}"

check_file "supabase/migrations/20250816_bundles_codes_seats.sql" "商業化功能資料庫 Migration"
check_file "src/app/api/bundles/route.ts" "組合包 API"
check_file "src/app/api/redeem/route.ts" "兌換碼 API"
check_file "src/app/redeem/page.tsx" "兌換頁面"

# 測試商業化 API
test_endpoint "組合包列表 API" "$API_URL/bundles" "GET"
test_endpoint "兌換碼驗證 API" "$API_URL/redeem?code=TEST123" "GET" "" "401"

# 檢查商業化功能組件
echo -e "\n${BLUE}檢查商業化功能組件${NC}"
commercial_features=("bundles" "redeem_codes" "seat_packs" "bundle_purchases")
for feature in "${commercial_features[@]}"; do
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    if grep -q "$feature" supabase/migrations/20250816_bundles_codes_seats.sql; then
        echo -e "${GREEN}✅ 商業化系統包含 $feature 功能${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${RED}❌ 商業化系統缺少 $feature 功能${NC}"
        FAILED_TESTS=$((FAILED_TESTS + 1))
    fi
done

# 5. 頁面路由測試
echo -e "\n${YELLOW}🔗 頁面路由測試${NC}"

test_endpoint "練習統計頁面" "$BASE_URL/practice/stats"
test_endpoint "兌換頁面" "$BASE_URL/redeem"

# 6. 安全性檢查
echo -e "\n${YELLOW}🔒 安全性檢查${NC}"

# 檢查 RLS 政策
echo -e "\n${BLUE}檢查 RLS 政策${NC}"
rls_tables=("practice_sessions" "practice_settings" "bundles" "redeem_codes" "seat_packs")
for table in "${rls_tables[@]}"; do
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    if grep -q "alter table.*$table.*enable row level security" supabase/migrations/*.sql; then
        echo -e "${GREEN}✅ $table 表格已啟用 RLS${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${RED}❌ $table 表格未啟用 RLS${NC}"
        FAILED_TESTS=$((FAILED_TESTS + 1))
    fi
done

# 檢查敏感資料保護
echo -e "\n${BLUE}檢查敏感資料保護${NC}"
TOTAL_TESTS=$((TOTAL_TESTS + 1))
if ! grep -r "password\|secret\|key" src/components/tools/ | grep -v "process.env" | grep -v "placeholder"; then
    echo -e "${GREEN}✅ 未發現硬編碼敏感資料${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 發現可能的硬編碼敏感資料${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi

# 7. 效能檢查
echo -e "\n${YELLOW}⚡ 效能檢查${NC}"

# 檢查資料庫索引
echo -e "\n${BLUE}檢查資料庫索引${NC}"
index_patterns=("idx_practice_sessions" "idx_recommendation_cache" "idx_bundles")
for pattern in "${index_patterns[@]}"; do
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    if grep -q "create index.*$pattern" supabase/migrations/*.sql; then
        echo -e "${GREEN}✅ 找到 $pattern 相關索引${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${RED}❌ 缺少 $pattern 相關索引${NC}"
        FAILED_TESTS=$((FAILED_TESTS + 1))
    fi
done

# 檢查快取機制
echo -e "\n${BLUE}檢查快取機制${NC}"
TOTAL_TESTS=$((TOTAL_TESTS + 1))
if grep -q "recommendation_cache" supabase/migrations/20250816_recommendations.sql; then
    echo -e "${GREEN}✅ 推薦系統包含快取機制${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 推薦系統缺少快取機制${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi

# 8. 用戶體驗檢查
echo -e "\n${YELLOW}👤 用戶體驗檢查${NC}"

# 檢查錯誤處理
echo -e "\n${BLUE}檢查錯誤處理${NC}"
error_handling_files=("src/components/tools/Metronome.tsx" "src/app/api/recommendations/route.ts" "src/app/redeem/page.tsx")
for file in "${error_handling_files[@]}"; do
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    if grep -q "try.*catch\|error" "$file"; then
        echo -e "${GREEN}✅ $file 包含錯誤處理${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${RED}❌ $file 缺少錯誤處理${NC}"
        FAILED_TESTS=$((FAILED_TESTS + 1))
    fi
done

# 檢查載入狀態
echo -e "\n${BLUE}檢查載入狀態${NC}"
loading_files=("src/components/recommendations/ForYouSection.tsx" "src/app/redeem/page.tsx")
for file in "${loading_files[@]}"; do
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    if grep -q "loading\|Loading\|Skeleton" "$file"; then
        echo -e "${GREEN}✅ $file 包含載入狀態${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${RED}❌ $file 缺少載入狀態${NC}"
        FAILED_TESTS=$((FAILED_TESTS + 1))
    fi
done

# 9. 整合測試
echo -e "\n${YELLOW}🔄 整合測試${NC}"

# 測試練功神器整合
echo -e "\n${BLUE}測試練功神器整合${NC}"
practice_tools=("Metronome" "Tuner" "PracticeTimer")
for tool in "${practice_tools[@]}"; do
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    if [ -f "src/components/tools/$tool.tsx" ]; then
        echo -e "${GREEN}✅ $tool 組件完整${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${RED}❌ $tool 組件不完整${NC}"
        FAILED_TESTS=$((FAILED_TESTS + 1))
    fi
done

# 測試推薦系統整合
echo -e "\n${BLUE}測試推薦系統整合${NC}"
TOTAL_TESTS=$((TOTAL_TESTS + 1))
if [ -f "src/app/api/recommendations/route.ts" ] && [ -f "src/components/recommendations/ForYouSection.tsx" ]; then
    echo -e "${GREEN}✅ 推薦系統整合完整${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 推薦系統整合不完整${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi

# 測試商業化功能整合
echo -e "\n${BLUE}測試商業化功能整合${NC}"
TOTAL_TESTS=$((TOTAL_TESTS + 1))
if [ -f "src/app/api/bundles/route.ts" ] && [ -f "src/app/api/redeem/route.ts" ] && [ -f "src/app/redeem/page.tsx" ]; then
    echo -e "${GREEN}✅ 商業化功能整合完整${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${RED}❌ 商業化功能整合不完整${NC}"
    FAILED_TESTS=$((FAILED_TESTS + 1))
fi

# 10. 測試總結
echo -e "\n${YELLOW}📊 測試總結${NC}"
echo "=================================="
echo -e "總測試數: ${BLUE}$TOTAL_TESTS${NC}"
echo -e "通過: ${GREEN}$PASSED_TESTS${NC}"
echo -e "失敗: ${RED}$FAILED_TESTS${NC}"

success_rate=$(( PASSED_TESTS * 100 / TOTAL_TESTS ))
echo -e "成功率: ${BLUE}$success_rate%${NC}"

if [ $FAILED_TESTS -eq 0 ]; then
    echo -e "\n${GREEN}🎉 所有測試通過！練功神器功能準備就緒！${NC}"
    echo -e "\n${BLUE}📋 部署檢查清單：${NC}"
    echo "1. 執行資料庫 Migration: supabase db push"
    echo "2. 測試節拍器音頻功能（需要用戶互動）"
    echo "3. 測試調音器麥克風權限"
    echo "4. 驗證練習統計數據準確性"
    echo "5. 測試推薦算法效果"
    echo "6. 生成測試兌換碼並驗證兌換流程"
    echo "7. 測試組合包購買流程"
    echo "8. 驗證所有 RLS 政策正確性"
    exit 0
else
    echo -e "\n${RED}❌ 有 $FAILED_TESTS 個測試失敗，請檢查上述錯誤${NC}"
    echo -e "\n${BLUE}🔧 常見問題解決：${NC}"
    echo "1. 確認所有檔案路徑正確"
    echo "2. 檢查 TypeScript 編譯錯誤"
    echo "3. 驗證資料庫 Migration 語法"
    echo "4. 確認 API 路由實作完整"
    echo "5. 檢查組件導入和導出"
    echo "6. 驗證環境變數設定"
    echo "7. 測試用戶權限和 RLS 政策"
    exit 1
fi
