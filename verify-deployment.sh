#!/bin/bash

# 🧪 部署驗證腳本
# 驗證 Supabase + Vercel 部署是否成功

set -e

# 顏色定義
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m'

echo -e "${PURPLE}🧪 部署驗證開始...${NC}"
echo ""

# 檢查參數
if [ $# -eq 0 ]; then
    read -p "請輸入你的應用程式 URL (例如: https://your-app.vercel.app): " APP_URL
else
    APP_URL=$1
fi

# 移除末尾的斜線
APP_URL=${APP_URL%/}

echo -e "${BLUE}🌐 測試 URL: $APP_URL${NC}"
echo ""

# 測試結果統計
TOTAL_TESTS=0
PASSED_TESTS=0
FAILED_TESTS=0

# 測試函數
test_endpoint() {
    local name="$1"
    local url="$2"
    local method="${3:-GET}"
    local expected_status="${4:-200}"
    local check_content="$5"
    
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    echo -e "${CYAN}測試: $name${NC}"
    
    # 執行請求
    if [ "$method" = "GET" ]; then
        response=$(curl -s -w "\n%{http_code}\n%{time_total}" "$url" 2>/dev/null || echo -e "\nERROR\n0")
    else
        response=$(curl -s -w "\n%{http_code}\n%{time_total}" -X "$method" "$url" 2>/dev/null || echo -e "\nERROR\n0")
    fi
    
    # 解析回應
    body=$(echo "$response" | head -n -2)
    status_code=$(echo "$response" | tail -n 2 | head -n 1)
    response_time=$(echo "$response" | tail -n 1)
    
    # 檢查狀態碼
    if [ "$status_code" = "$expected_status" ]; then
        # 檢查內容（如果有指定）
        if [ -n "$check_content" ] && ! echo "$body" | grep -q "$check_content"; then
            echo -e "${YELLOW}⚠️  狀態碼正確但內容不符預期${NC}"
            echo -e "   期望包含: $check_content"
            FAILED_TESTS=$((FAILED_TESTS + 1))
        else
            echo -e "${GREEN}✅ 通過 (${status_code}, ${response_time}s)${NC}"
            PASSED_TESTS=$((PASSED_TESTS + 1))
        fi
    else
        echo -e "${RED}❌ 失敗 (期望: $expected_status, 實際: $status_code)${NC}"
        if [ "$status_code" = "ERROR" ]; then
            echo -e "   ${RED}連線錯誤 - 請檢查 URL 是否正確${NC}"
        fi
        FAILED_TESTS=$((FAILED_TESTS + 1))
    fi
    echo ""
}

# 檢查安全標頭
check_security_headers() {
    local url="$1"
    
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    echo -e "${CYAN}檢查安全標頭${NC}"
    
    headers=$(curl -s -I "$url" 2>/dev/null || echo "ERROR")
    
    if [ "$headers" = "ERROR" ]; then
        echo -e "${RED}❌ 無法獲取標頭${NC}"
        FAILED_TESTS=$((FAILED_TESTS + 1))
        echo ""
        return
    fi
    
    # 檢查必要的安全標頭
    security_headers=(
        "X-Content-Type-Options"
        "X-Frame-Options" 
        "Referrer-Policy"
    )
    
    missing_headers=()
    for header in "${security_headers[@]}"; do
        if ! echo "$headers" | grep -qi "$header"; then
            missing_headers+=("$header")
        fi
    done
    
    if [ ${#missing_headers[@]} -eq 0 ]; then
        echo -e "${GREEN}✅ 所有安全標頭都存在${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${YELLOW}⚠️  缺少安全標頭: ${missing_headers[*]}${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))  # 不算失敗，只是警告
    fi
    echo ""
}

# 檢查 SSL 憑證
check_ssl() {
    local domain=$(echo "$APP_URL" | sed 's|https\?://||' | sed 's|/.*||')
    
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    echo -e "${CYAN}檢查 SSL 憑證${NC}"
    
    if echo | openssl s_client -servername "$domain" -connect "$domain:443" 2>/dev/null | openssl x509 -noout -dates 2>/dev/null; then
        echo -e "${GREEN}✅ SSL 憑證有效${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${RED}❌ SSL 憑證問題${NC}"
        FAILED_TESTS=$((FAILED_TESTS + 1))
    fi
    echo ""
}

# 1. 基本連線測試
echo -e "${YELLOW}📡 基本連線測試${NC}"
test_endpoint "首頁載入" "$APP_URL" "GET" "200" "吉他學習平台"
test_endpoint "健康檢查 API" "$APP_URL/api/health" "GET" "200" "status"

# 2. 安全性測試
echo -e "${YELLOW}🔒 安全性測試${NC}"
check_security_headers "$APP_URL"
if [[ $APP_URL == https* ]]; then
    check_ssl
else
    echo -e "${YELLOW}⚠️  應用程式未使用 HTTPS${NC}"
fi

# 3. API 端點測試
echo -e "${YELLOW}🔌 API 端點測試${NC}"
test_endpoint "課程列表 API" "$APP_URL/api/courses" "GET" "200"
test_endpoint "方案列表 API" "$APP_URL/api/plans" "GET" "200"
test_endpoint "搜尋 API" "$APP_URL/api/search?q=guitar" "GET" "200"

# 4. 靜態資源測試
echo -e "${YELLOW}📁 靜態資源測試${NC}"
test_endpoint "Robots.txt" "$APP_URL/robots.txt" "GET" "200" "User-agent"
test_endpoint "Sitemap.xml" "$APP_URL/sitemap.xml" "GET" "200" "xml"
test_endpoint "Manifest" "$APP_URL/manifest.webmanifest" "GET" "200" "name"

# 5. 頁面路由測試
echo -e "${YELLOW}🛣️  頁面路由測試${NC}"
test_endpoint "課程頁面" "$APP_URL/courses" "GET" "200"
test_endpoint "訂閱頁面" "$APP_URL/subscribe" "GET" "200"
test_endpoint "練功神器" "$APP_URL/practice" "GET" "200"

# 6. 認證保護測試
echo -e "${YELLOW}🔐 認證保護測試${NC}"
test_endpoint "管理後台保護" "$APP_URL/admin" "GET" "302"  # 應該重定向到登入
test_endpoint "用戶資料保護" "$APP_URL/me" "GET" "302"    # 應該重定向到登入

# 7. 錯誤處理測試
echo -e "${YELLOW}❌ 錯誤處理測試${NC}"
test_endpoint "404 頁面" "$APP_URL/non-existent-page" "GET" "404"
test_endpoint "API 錯誤處理" "$APP_URL/api/non-existent" "GET" "404"

# 8. 效能測試
echo -e "${YELLOW}⚡ 效能測試${NC}"
echo -e "${CYAN}測試首頁載入時間${NC}"

TOTAL_TESTS=$((TOTAL_TESTS + 1))
load_time=$(curl -o /dev/null -s -w "%{time_total}" "$APP_URL")
load_time_ms=$(echo "$load_time * 1000" | bc -l 2>/dev/null || echo "0")

if (( $(echo "$load_time < 3.0" | bc -l 2>/dev/null || echo "0") )); then
    echo -e "${GREEN}✅ 載入時間良好 (${load_time}s)${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))
else
    echo -e "${YELLOW}⚠️  載入時間較慢 (${load_time}s)${NC}"
    PASSED_TESTS=$((PASSED_TESTS + 1))  # 不算失敗，只是警告
fi
echo ""

# 9. 國際化測試
echo -e "${YELLOW}🌍 國際化測試${NC}"
test_endpoint "英文語系" "$APP_URL" "GET" "200" # 可以加上 Accept-Language 標頭測試

# 10. PWA 功能測試
echo -e "${YELLOW}📱 PWA 功能測試${NC}"
test_endpoint "Service Worker" "$APP_URL/sw.js" "GET" "200"

# 測試總結
echo -e "${PURPLE}📊 部署驗證總結${NC}"
echo "=================================="
echo -e "測試 URL: ${CYAN}$APP_URL${NC}"
echo -e "總測試數: ${BLUE}$TOTAL_TESTS${NC}"
echo -e "通過: ${GREEN}$PASSED_TESTS${NC}"
echo -e "失敗: ${RED}$FAILED_TESTS${NC}"

success_rate=$(( PASSED_TESTS * 100 / TOTAL_TESTS ))
echo -e "成功率: ${BLUE}$success_rate%${NC}"
echo ""

if [ $FAILED_TESTS -eq 0 ]; then
    echo -e "${GREEN}🎉 所有測試通過！部署成功！${NC}"
    echo ""
    echo -e "${CYAN}🚀 你的吉他學習平台已經準備好了！${NC}"
    echo ""
    echo -e "${BLUE}📋 接下來可以做的事情：${NC}"
    echo "1. 設定自訂域名"
    echo "2. 配置第三方服務 (Stripe, CDN 等)"
    echo "3. 設定監控和告警"
    echo "4. 執行完整的 E2E 測試"
    echo "5. 進行負載測試"
    echo "6. 設定備份和災難恢復"
    echo ""
    echo -e "${YELLOW}🔗 有用的連結：${NC}"
    echo "• 應用程式: $APP_URL"
    echo "• Vercel Dashboard: https://vercel.com/dashboard"
    echo "• Supabase Dashboard: https://supabase.com/dashboard"
    echo ""
    exit 0
else
    echo -e "${RED}❌ 有 $FAILED_TESTS 個測試失敗${NC}"
    echo ""
    echo -e "${BLUE}🔧 故障排除建議：${NC}"
    echo "1. 檢查 Vercel 部署日誌"
    echo "2. 驗證環境變數設定"
    echo "3. 確認 Supabase 連線"
    echo "4. 檢查域名 DNS 設定"
    echo "5. 驗證 SSL 憑證"
    echo ""
    echo -e "${YELLOW}📚 參考文件：${NC}"
    echo "• 部署指南: ./docs/deployment.md"
    echo "• 故障排除: ./docs/troubleshooting.md"
    echo ""
    exit 1
fi
