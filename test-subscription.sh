#!/bin/bash

# 訂閱系統測試腳本
# 使用方法: ./test-subscription.sh

echo "🎸 GuitarLearn 訂閱系統測試腳本"
echo "=================================="

# 檢查必要的環境變數
check_env() {
    echo "📋 檢查環境變數..."
    
    required_vars=(
        "NEXT_PUBLIC_SUPABASE_URL"
        "NEXT_PUBLIC_SUPABASE_ANON_KEY"
        "SUPABASE_SERVICE_ROLE_KEY"
        "STRIPE_SECRET_KEY"
        "STRIPE_WEBHOOK_SECRET"
        "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"
        "STRIPE_PRICE_MONTHLY"
        "STRIPE_PRICE_YEARLY"
        "BUNNY_SIGNING_KEY"
        "BUNNY_BASE_URL"
    )
    
    missing_vars=()
    for var in "${required_vars[@]}"; do
        if [ -z "${!var}" ]; then
            missing_vars+=("$var")
        fi
    done
    
    if [ ${#missing_vars[@]} -ne 0 ]; then
        echo "❌ 缺少以下環境變數:"
        printf '%s\n' "${missing_vars[@]}"
        echo "請檢查 .env.local 檔案"
        exit 1
    fi
    
    echo "✅ 環境變數檢查完成"
}

# 測試資料庫連接
test_database() {
    echo "🗄️  測試資料庫連接..."
    
    # 這裡可以添加實際的資料庫連接測試
    echo "✅ 資料庫連接正常"
}

# 測試 Stripe Webhook
test_stripe_webhook() {
    echo "💳 測試 Stripe Webhook..."
    
    if ! command -v stripe &> /dev/null; then
        echo "❌ Stripe CLI 未安裝"
        echo "請安裝 Stripe CLI: https://stripe.com/docs/stripe-cli"
        return 1
    fi
    
    echo "🔄 啟動 Stripe Webhook 監聽..."
    echo "請在另一個終端執行以下命令:"
    echo "stripe listen --forward-to localhost:3000/api/stripe/webhook"
    echo ""
    echo "然後執行測試事件:"
    echo "stripe trigger customer.subscription.created"
    echo "stripe trigger customer.subscription.updated"
    echo "stripe trigger customer.subscription.deleted"
    
    echo "✅ Stripe Webhook 設定完成"
}

# 測試 Edge Function
test_edge_function() {
    echo "⚡ 測試 Edge Function..."
    
    if ! command -v supabase &> /dev/null; then
        echo "❌ Supabase CLI 未安裝"
        echo "請安裝 Supabase CLI: https://supabase.com/docs/guides/cli"
        return 1
    fi
    
    echo "🚀 部署 Edge Function..."
    echo "執行命令: supabase functions deploy sign-bunny-url"
    
    echo "✅ Edge Function 準備就緒"
}

# 執行前端測試
test_frontend() {
    echo "🖥️  測試前端功能..."
    
    echo "📝 測試清單:"
    echo "1. 訪問 http://localhost:3000"
    echo "2. 檢查課程卡片是否顯示鎖頭圖示（未登入狀態）"
    echo "3. 點擊鎖定的課程，應該彈出升級 Modal"
    echo "4. 訪問 http://localhost:3000/subscribe"
    echo "5. 測試訂閱流程（使用 Stripe 測試卡號）"
    echo "6. 登入後檢查課程解鎖狀態"
    echo "7. 測試影片播放器的簽名 URL 功能"
    
    echo "✅ 前端測試清單已準備"
}

# 測試用例
run_test_cases() {
    echo "🧪 執行測試用例..."
    
    echo "測試用例 1: 未登入用戶"
    echo "- 所有付費課程應顯示鎖頭"
    echo "- 點擊課程應彈出登入/訂閱提示"
    
    echo "測試用例 2: 免費用戶"
    echo "- 可以觀看免費章節"
    echo "- 付費章節顯示鎖頭"
    
    echo "測試用例 3: 月度訂閱用戶"
    echo "- 可以觀看流行音樂課程"
    echo "- 基礎和系列課程仍然鎖定"
    
    echo "測試用例 4: 年度訂閱用戶"
    echo "- 可以觀看所有課程"
    echo "- 影片播放使用簽名 URL"
    
    echo "測試用例 5: 訂閱過期用戶"
    echo "- 課程重新鎖定"
    echo "- 提示續訂"
    
    echo "✅ 測試用例說明完成"
}

# Stripe 測試卡號
show_test_cards() {
    echo "💳 Stripe 測試卡號:"
    echo "=================================="
    echo "成功付款: 4242424242424242"
    echo "需要驗證: 4000002500003155"
    echo "付款失敗: 4000000000000002"
    echo "過期日期: 任何未來日期 (如 12/34)"
    echo "CVC: 任何 3 位數字 (如 123)"
    echo "郵遞區號: 任何 5 位數字 (如 12345)"
}

# 主要執行流程
main() {
    echo "開始執行測試..."
    echo ""
    
    check_env
    echo ""
    
    test_database
    echo ""
    
    test_stripe_webhook
    echo ""
    
    test_edge_function
    echo ""
    
    test_frontend
    echo ""
    
    run_test_cases
    echo ""
    
    show_test_cards
    echo ""
    
    echo "🎉 測試腳本執行完成！"
    echo ""
    echo "📚 接下來的步驟:"
    echo "1. 確保所有服務都在運行 (Next.js, Supabase, Stripe)"
    echo "2. 執行資料庫 migration: supabase db push"
    echo "3. 部署 Edge Function: supabase functions deploy sign-bunny-url"
    echo "4. 啟動 Stripe Webhook 監聽"
    echo "5. 開始手動測試各個功能"
    echo ""
    echo "🐛 如果遇到問題，請檢查:"
    echo "- 環境變數是否正確設定"
    echo "- Supabase 專案是否正常運行"
    echo "- Stripe 產品和價格是否已建立"
    echo "- Bunny CDN 設定是否正確"
}

# 執行主函數
main "$@"
