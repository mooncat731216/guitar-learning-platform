#!/bin/bash

# 🌐 域名設定腳本
# 幫助設定自訂域名和 SSL 憑證

set -e

# 顏色定義
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m'

echo -e "${PURPLE}🌐 域名設定助手${NC}"
echo ""

# 獲取域名資訊
read -p "請輸入你的域名 (例如: example.com): " DOMAIN
read -p "是否要設定 www 子域名? (y/n): " SETUP_WWW

echo ""
echo -e "${BLUE}📋 域名設定資訊${NC}"
echo "主域名: $DOMAIN"
if [ "$SETUP_WWW" = "y" ] || [ "$SETUP_WWW" = "Y" ]; then
    echo "WWW 域名: www.$DOMAIN"
    SETUP_WWW=true
else
    SETUP_WWW=false
fi
echo ""

# 檢查 Vercel CLI
if ! command -v vercel &> /dev/null; then
    echo -e "${RED}❌ Vercel CLI 未安裝${NC}"
    echo "請先安裝: npm install -g vercel"
    exit 1
fi

# 1. 在 Vercel 添加域名
echo -e "${YELLOW}🔧 步驟 1: 在 Vercel 添加域名${NC}"
echo "正在添加域名到 Vercel..."

# 添加主域名
echo "添加主域名: $DOMAIN"
vercel domains add "$DOMAIN" || echo "域名可能已存在"

# 添加 www 域名
if [ "$SETUP_WWW" = true ]; then
    echo "添加 WWW 域名: www.$DOMAIN"
    vercel domains add "www.$DOMAIN" || echo "域名可能已存在"
fi

echo -e "${GREEN}✅ 域名已添加到 Vercel${NC}"
echo ""

# 2. 獲取 DNS 設定資訊
echo -e "${YELLOW}📡 步驟 2: DNS 設定資訊${NC}"
echo ""
echo -e "${CYAN}請在你的域名註冊商設定以下 DNS 記錄：${NC}"
echo ""

# 主域名設定
echo -e "${BLUE}主域名 ($DOMAIN):${NC}"
echo "類型: A"
echo "名稱: @"
echo "值: 76.76.19.61"
echo "TTL: 3600"
echo ""

# WWW 域名設定
if [ "$SETUP_WWW" = true ]; then
    echo -e "${BLUE}WWW 域名 (www.$DOMAIN):${NC}"
    echo "類型: CNAME"
    echo "名稱: www"
    echo "值: cname.vercel-dns.com"
    echo "TTL: 3600"
    echo ""
fi

# 3. 常見域名註冊商設定指南
echo -e "${YELLOW}🏢 常見域名註冊商設定指南${NC}"
echo ""

echo -e "${CYAN}Cloudflare:${NC}"
echo "1. 登入 Cloudflare Dashboard"
echo "2. 選擇你的域名"
echo "3. 前往 DNS > Records"
echo "4. 添加上述 DNS 記錄"
echo "5. 確保 Proxy status 為 'DNS only' (灰色雲朵)"
echo ""

echo -e "${CYAN}Namecheap:${NC}"
echo "1. 登入 Namecheap 帳號"
echo "2. 前往 Domain List"
echo "3. 點擊 'Manage' 按鈕"
echo "4. 前往 'Advanced DNS' 標籤"
echo "5. 添加上述 DNS 記錄"
echo ""

echo -e "${CYAN}GoDaddy:${NC}"
echo "1. 登入 GoDaddy 帳號"
echo "2. 前往 'My Products'"
echo "3. 點擊域名旁的 'DNS'"
echo "4. 添加上述 DNS 記錄"
echo ""

echo -e "${CYAN}Google Domains:${NC}"
echo "1. 登入 Google Domains"
echo "2. 選擇你的域名"
echo "3. 前往 'DNS' 標籤"
echo "4. 在 'Custom records' 區域添加記錄"
echo ""

# 4. DNS 傳播檢查
echo -e "${YELLOW}⏰ 步驟 3: DNS 傳播檢查${NC}"
echo ""
echo "DNS 記錄可能需要 24-48 小時才能完全傳播"
echo "你可以使用以下工具檢查 DNS 傳播狀態："
echo ""
echo "• https://dnschecker.org/"
echo "• https://www.whatsmydns.net/"
echo "• https://dns.google/ (Google Public DNS)"
echo ""

# 5. 驗證域名設定
echo -e "${YELLOW}🧪 步驟 4: 驗證域名設定${NC}"
echo ""

check_dns() {
    local domain="$1"
    local record_type="$2"
    local expected="$3"
    
    echo -e "${CYAN}檢查 $domain ($record_type 記錄)...${NC}"
    
    if [ "$record_type" = "A" ]; then
        result=$(dig +short A "$domain" @8.8.8.8 2>/dev/null || echo "ERROR")
    else
        result=$(dig +short CNAME "$domain" @8.8.8.8 2>/dev/null || echo "ERROR")
    fi
    
    if [ "$result" = "ERROR" ] || [ -z "$result" ]; then
        echo -e "${YELLOW}⏳ DNS 記錄尚未傳播或設定錯誤${NC}"
        return 1
    elif echo "$result" | grep -q "$expected"; then
        echo -e "${GREEN}✅ DNS 記錄正確${NC}"
        return 0
    else
        echo -e "${RED}❌ DNS 記錄不正確${NC}"
        echo "期望: $expected"
        echo "實際: $result"
        return 1
    fi
}

# 檢查主域名
if command -v dig &> /dev/null; then
    check_dns "$DOMAIN" "A" "76.76.19.61"
    
    if [ "$SETUP_WWW" = true ]; then
        check_dns "www.$DOMAIN" "CNAME" "cname.vercel-dns.com"
    fi
else
    echo -e "${YELLOW}⚠️  dig 命令未安裝，無法自動檢查 DNS${NC}"
    echo "請手動使用線上工具檢查 DNS 設定"
fi

echo ""

# 6. SSL 憑證設定
echo -e "${YELLOW}🔒 步驟 5: SSL 憑證設定${NC}"
echo ""
echo "Vercel 會自動為你的域名申請 Let's Encrypt SSL 憑證"
echo "這個過程通常需要幾分鐘到幾小時"
echo ""
echo "你可以在 Vercel Dashboard 檢查 SSL 憑證狀態："
echo "1. 前往 https://vercel.com/dashboard"
echo "2. 選擇你的專案"
echo "3. 前往 Settings > Domains"
echo "4. 檢查域名旁的 SSL 狀態"
echo ""

# 7. 測試域名
echo -e "${YELLOW}🧪 步驟 6: 測試域名${NC}"
echo ""

test_domain() {
    local domain="$1"
    echo -e "${CYAN}測試 $domain...${NC}"
    
    if curl -s -o /dev/null -w "%{http_code}" "https://$domain" | grep -q "200"; then
        echo -e "${GREEN}✅ $domain 正常運作${NC}"
    else
        echo -e "${YELLOW}⏳ $domain 尚未準備好或 SSL 憑證尚未生效${NC}"
    fi
}

test_domain "$DOMAIN"
if [ "$SETUP_WWW" = true ]; then
    test_domain "www.$DOMAIN"
fi

echo ""

# 8. 更新應用程式設定
echo -e "${YELLOW}⚙️  步驟 7: 更新應用程式設定${NC}"
echo ""
echo "請更新以下環境變數："
echo ""
echo "NEXT_PUBLIC_APP_URL=https://$DOMAIN"
echo ""
echo "在 Vercel Dashboard 中："
echo "1. 前往 Settings > Environment Variables"
echo "2. 更新 NEXT_PUBLIC_APP_URL"
echo "3. 重新部署專案"
echo ""

# 9. 設定重定向（可選）
if [ "$SETUP_WWW" = true ]; then
    echo -e "${YELLOW}🔄 步驟 8: 設定重定向 (可選)${NC}"
    echo ""
    echo "建議設定 www 到非 www 的重定向（或相反）"
    echo "這可以在 Vercel 的 vercel.json 中設定："
    echo ""
    echo '{'
    echo '  "redirects": ['
    echo '    {'
    echo '      "source": "https://www.'$DOMAIN'/(.*)",'
    echo '      "destination": "https://'$DOMAIN'/$1",'
    echo '      "permanent": true'
    echo '    }'
    echo '  ]'
    echo '}'
    echo ""
fi

# 10. 完成設定
echo -e "${GREEN}🎉 域名設定完成！${NC}"
echo ""
echo -e "${CYAN}📋 設定摘要：${NC}"
echo "主域名: https://$DOMAIN"
if [ "$SETUP_WWW" = true ]; then
    echo "WWW 域名: https://www.$DOMAIN"
fi
echo ""
echo -e "${BLUE}📚 後續步驟：${NC}"
echo "1. 等待 DNS 傳播完成 (24-48 小時)"
echo "2. 檢查 SSL 憑證狀態"
echo "3. 更新應用程式環境變數"
echo "4. 測試所有功能是否正常"
echo "5. 設定 SEO 和分析工具"
echo ""
echo -e "${YELLOW}🔗 有用的工具：${NC}"
echo "• DNS 檢查: https://dnschecker.org/"
echo "• SSL 檢查: https://www.ssllabs.com/ssltest/"
echo "• 網站速度: https://pagespeed.web.dev/"
echo "• Vercel Dashboard: https://vercel.com/dashboard"
echo ""
echo -e "${PURPLE}感謝使用域名設定助手！🌐✨${NC}"

# 創建驗證腳本
cat > "verify-domain.sh" << EOF
#!/bin/bash
# 域名驗證腳本
echo "🧪 驗證域名設定..."
echo ""

# 檢查主域名
echo "檢查 $DOMAIN..."
curl -s -o /dev/null -w "HTTP Status: %{http_code}, Response Time: %{time_total}s\n" "https://$DOMAIN"

EOF

if [ "$SETUP_WWW" = true ]; then
    cat >> "verify-domain.sh" << EOF
# 檢查 WWW 域名
echo "檢查 www.$DOMAIN..."
curl -s -o /dev/null -w "HTTP Status: %{http_code}, Response Time: %{time_total}s\n" "https://www.$DOMAIN"

EOF
fi

cat >> "verify-domain.sh" << EOF
echo ""
echo "✅ 域名驗證完成"
EOF

chmod +x verify-domain.sh

echo -e "${CYAN}💡 提示: 執行 ./verify-domain.sh 可以快速驗證域名狀態${NC}"
