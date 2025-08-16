#!/bin/bash

# 搜尋排行與安全功能測試腳本
# 使用方法: ./test-search-security.sh

echo "🔍 GuitarLearn 搜尋排行與安全功能測試腳本"
echo "============================================="

# 顏色定義
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# 測試結果統計
TOTAL_TESTS=0
PASSED_TESTS=0
FAILED_TESTS=0

# 測試函數
run_test() {
    local test_name="$1"
    local test_command="$2"
    local expected_status="$3"
    
    echo -e "${BLUE}測試: $test_name${NC}"
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    
    # 執行測試命令
    response=$(eval "$test_command" 2>&1)
    status=$?
    
    if [ "$status" -eq "$expected_status" ]; then
        echo -e "${GREEN}✅ 通過${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
    else
        echo -e "${RED}❌ 失敗${NC}"
        echo "預期狀態碼: $expected_status, 實際: $status"
        echo "回應: $response"
        FAILED_TESTS=$((FAILED_TESTS + 1))
    fi
    echo ""
}

# 檢查環境
check_environment() {
    echo "📋 檢查測試環境..."
    
    # 檢查必要工具
    if ! command -v curl &> /dev/null; then
        echo -e "${RED}❌ curl 未安裝${NC}"
        exit 1
    fi
    
    if ! command -v jq &> /dev/null; then
        echo -e "${YELLOW}⚠️  jq 未安裝，JSON 解析可能受限${NC}"
    fi
    
    # 檢查環境變數
    if [ -z "$NEXT_PUBLIC_SUPABASE_URL" ]; then
        echo -e "${RED}❌ NEXT_PUBLIC_SUPABASE_URL 未設定${NC}"
        exit 1
    fi
    
    if [ -z "$RESEND_API_KEY" ]; then
        echo -e "${YELLOW}⚠️  RESEND_API_KEY 未設定，無法測試 Email 功能${NC}"
    fi
    
    echo -e "${GREEN}✅ 環境檢查完成${NC}"
    echo ""
}

# 測試搜尋功能
test_search_functionality() {
    echo "🔍 測試搜尋功能..."
    
    # 測試基本搜尋
    run_test "搜尋 - 基本查詢" \
        "curl -s -o /dev/null -w '%{http_code}' 'http://localhost:3000/api/search?q=guitar'" \
        200
    
    # 測試空查詢
    run_test "搜尋 - 空查詢" \
        "curl -s -o /dev/null -w '%{http_code}' 'http://localhost:3000/api/search?q='" \
        200
    
    # 測試類型篩選
    run_test "搜尋 - 類型篩選" \
        "curl -s -o /dev/null -w '%{http_code}' 'http://localhost:3000/api/search?q=guitar&type=course'" \
        200
    
    # 測試搜尋建議
    run_test "搜尋建議" \
        "curl -s -o /dev/null -w '%{http_code}' -X POST -H 'Content-Type: application/json' -d '{\"query\":\"gui\"}' 'http://localhost:3000/api/search'" \
        200
    
    echo "搜尋功能手動測試項目："
    echo "1. 中文搜尋: 搜尋「吉他」應該有結果"
    echo "2. 英文搜尋: 搜尋「guitar」應該有結果"
    echo "3. 拼寫容錯: 搜尋「guiter」應該有結果"
    echo "4. 模糊搜尋: 搜尋「gui」應該有建議"
    echo "5. 標籤搜尋: 搜尋「初級」應該篩選出初級課程"
    echo ""
}

# 測試排行榜功能
test_ranking_functionality() {
    echo "🏆 測試排行榜功能..."
    
    # 測試課程排行
    run_test "排行榜 - 課程週榜" \
        "curl -s -o /dev/null -w '%{http_code}' 'http://localhost:3000/api/ranks?type=courses&period=weekly'" \
        200
    
    # 測試作品排行
    run_test "排行榜 - 作品週榜" \
        "curl -s -o /dev/null -w '%{http_code}' 'http://localhost:3000/api/ranks?type=submissions&period=weekly'" \
        200
    
    # 測試全時間排行
    run_test "排行榜 - 全時間" \
        "curl -s -o /dev/null -w '%{http_code}' 'http://localhost:3000/api/ranks?type=courses&period=all'" \
        200
    
    echo "排行榜手動測試項目："
    echo "1. 課程排行: 檢查分數計算是否正確"
    echo "2. 作品排行: 檢查點讚和評論權重"
    echo "3. 時間篩選: 週榜和全時間榜單不同"
    echo "4. 排序正確: 分數高的在前面"
    echo ""
}

# 測試每週回顧 Email
test_weekly_digest() {
    echo "📧 測試每週回顧 Email..."
    
    echo "每週回顧測試項目："
    echo "1. Edge Function 部署:"
    echo "   supabase functions deploy weekly-digest"
    echo ""
    echo "2. 手動觸發測試:"
    echo "   curl -X POST '$NEXT_PUBLIC_SUPABASE_URL/functions/v1/weekly-digest' \\"
    echo "        -H 'Authorization: Bearer \$SUPABASE_ANON_KEY' \\"
    echo "        -H 'Content-Type: application/json' \\"
    echo "        -d '{\"manual\": true}'"
    echo ""
    echo "3. 排程設定 (在 Supabase Dashboard):"
    echo "   SELECT cron.schedule('weekly-digest', '0 9 * * 1', 'SELECT net.http_post(url:=\$\$\$SUPABASE_URL/functions/v1/weekly-digest\$\$, headers:=jsonb_build_object(\"Authorization\", \"Bearer \$SERVICE_ROLE_KEY\"));');"
    echo ""
    echo "4. 檢查項目:"
    echo "   - 只對 email_opt_in=true 的用戶發送"
    echo "   - 只對有學習活動的用戶發送"
    echo "   - Email 內容包含學習統計"
    echo "   - 包含成就和推薦課程"
    echo ""
}

# 測試播放保護
test_playback_protection() {
    echo "🛡️  測試播放保護..."
    
    echo "播放保護測試項目："
    echo ""
    echo "1. 設備指紋生成:"
    echo "   - 開啟瀏覽器開發者工具"
    echo "   - 執行: console.log(generateDeviceHash())"
    echo "   - 應該生成32字符的設備哈希"
    echo ""
    echo "2. 單帳單路播放:"
    echo "   - 在設備A開始播放影片"
    echo "   - 在設備B嘗試播放相同帳號"
    echo "   - 設備B應該收到403錯誤"
    echo "   - 等待60秒後設備B可以接手播放"
    echo ""
    echo "3. 心跳機制:"
    echo "   - 播放期間每30秒發送心跳"
    echo "   - 停止播放後心跳停止"
    echo "   - 檢查 playback_sessions 表記錄"
    echo ""
    echo "4. 管理員強制下線:"
    echo "   - 訪問 /admin/security"
    echo "   - 查看活躍會話列表"
    echo "   - 撤銷指定會話"
    echo ""
}

# 測試 Rate Limiting
test_rate_limiting() {
    echo "⏱️  測試 Rate Limiting..."
    
    echo "Rate Limiting 測試項目："
    echo ""
    echo "1. 點讚限制測試:"
    echo "   - 快速連續點讚30次以上"
    echo "   - 應該收到429錯誤"
    echo "   - 錯誤訊息包含重試時間"
    echo ""
    echo "2. 評論限制測試:"
    echo "   - 快速發表20條以上評論"
    echo "   - 應該收到429錯誤"
    echo ""
    echo "3. 信任分數影響:"
    echo "   - 高信任分數用戶限制較寬鬆"
    echo "   - 低信任分數用戶限制較嚴格"
    echo "   - 檢查 rate_limits 表記錄"
    echo ""
    echo "4. IP 限制:"
    echo "   - 相同IP的不同用戶共享部分限制"
    echo ""
}

# 測試信任分數系統
test_trust_score_system() {
    echo "🎯 測試信任分數系統..."
    
    echo "信任分數測試項目："
    echo ""
    echo "1. 初始分數:"
    echo "   - 新用戶預設50分"
    echo "   - 檢查 profiles.trust_score 欄位"
    echo ""
    echo "2. 分數調整:"
    echo "   - 管理員可以手動調整分數"
    echo "   - 分數範圍限制在0-100"
    echo "   - 調整記錄在 events 表"
    echo ""
    echo "3. 自動調整觸發:"
    echo "   - 投稿被拒絕 → 分數下降"
    echo "   - 投稿被批准 → 分數上升"
    echo "   - 被多次檢舉 → 分數下降"
    echo ""
    echo "4. 影響功能:"
    echo "   - 低分用戶評論僅自己可見"
    echo "   - 低分用戶操作頻率受限"
    echo "   - 高分用戶享有更多權限"
    echo ""
}

# 測試內容過濾
test_content_filtering() {
    echo "🚫 測試內容過濾..."
    
    echo "內容過濾測試項目："
    echo ""
    echo "1. 關鍵詞黑名單:"
    echo "   - 提交包含黑名單詞彙的內容"
    echo "   - 應該被自動拒絕"
    echo "   - 檢查 moderation_blacklist 表"
    echo ""
    echo "2. 重複內容檢測:"
    echo "   - 60秒內提交相同內容"
    echo "   - 應該被拒絕"
    echo ""
    echo "3. 垃圾內容檢測:"
    echo "   - 提交大量重複字符"
    echo "   - 提交過多連結"
    echo "   - 應該被標記為垃圾內容"
    echo ""
    echo "4. 管理員黑名單管理:"
    echo "   - 訪問 /admin/security"
    echo "   - 添加/編輯/停用黑名單項目"
    echo "   - 測試不同嚴重程度設定"
    echo ""
}

# 測試陰影封禁
test_shadow_ban() {
    echo "👻 測試陰影封禁..."
    
    echo "陰影封禁測試項目："
    echo ""
    echo "1. 低信任分數觸發:"
    echo "   - 信任分數低於20的用戶"
    echo "   - 發表的評論設定 shadow=true"
    echo "   - 只有自己能看到評論"
    echo ""
    echo "2. 管理員手動設定:"
    echo "   - 管理員可以手動設定陰影封禁"
    echo "   - 可以添加封禁原因"
    echo ""
    echo "3. 解除封禁:"
    echo "   - 提升信任分數可自動解除"
    echo "   - 管理員可以手動解除"
    echo ""
    echo "4. 用戶體驗:"
    echo "   - 被封禁用戶不知道自己被封禁"
    echo "   - 評論正常提交但他人看不到"
    echo ""
}

# 測試資料庫效能
test_database_performance() {
    echo "⚡ 測試資料庫效能..."
    
    echo "資料庫效能測試項目："
    echo ""
    echo "1. 搜尋索引效能:"
    echo "   - 測試 tsvector 全文搜尋"
    echo "   - 測試 trigram 模糊搜尋"
    echo "   - 檢查查詢執行計劃"
    echo ""
    echo "2. 排行榜視圖效能:"
    echo "   - 測試週榜視圖查詢時間"
    echo "   - 考慮使用物化視圖"
    echo ""
    echo "3. 事件表清理:"
    echo "   - 執行 cleanup_old_events() 函數"
    echo "   - 檢查舊記錄是否被清理"
    echo ""
    echo "4. 索引使用率:"
    echo "   - 檢查各個索引的使用情況"
    echo "   - 移除未使用的索引"
    echo ""
}

# 生成測試報告
generate_report() {
    echo "📊 測試報告"
    echo "============"
    echo -e "總測試數: $TOTAL_TESTS"
    echo -e "${GREEN}通過: $PASSED_TESTS${NC}"
    echo -e "${RED}失敗: $FAILED_TESTS${NC}"
    
    if [ $FAILED_TESTS -eq 0 ]; then
        echo -e "${GREEN}🎉 所有自動測試通過！${NC}"
    else
        echo -e "${YELLOW}⚠️  有 $FAILED_TESTS 個測試失敗${NC}"
    fi
    echo ""
}

# 手動測試指南
show_manual_tests() {
    echo "📝 手動測試指南"
    echo "==============="
    echo ""
    
    echo -e "${PURPLE}1. 搜尋功能完整測試：${NC}"
    echo "   - 訪問 /search 頁面"
    echo "   - 測試中英文搜尋"
    echo "   - 測試篩選和排序"
    echo "   - 測試搜尋建議"
    echo ""
    
    echo -e "${PURPLE}2. 排行榜功能測試：${NC}"
    echo "   - 訪問 /ranks 頁面"
    echo "   - 檢查課程和作品排行"
    echo "   - 測試時間篩選"
    echo "   - 驗證分數計算"
    echo ""
    
    echo -e "${PURPLE}3. 播放保護測試：${NC}"
    echo "   - 多設備同時播放測試"
    echo "   - 心跳機制測試"
    echo "   - 管理員強制下線測試"
    echo ""
    
    echo -e "${PURPLE}4. 安全功能測試：${NC}"
    echo "   - Rate limiting 測試"
    echo "   - 內容過濾測試"
    echo "   - 信任分數系統測試"
    echo "   - 陰影封禁測試"
    echo ""
    
    echo -e "${PURPLE}5. 管理後台測試：${NC}"
    echo "   - 訪問 /admin/security"
    echo "   - 測試會話管理"
    echo "   - 測試黑名單管理"
    echo "   - 測試信任分數調整"
    echo ""
}

# 部署檢查清單
show_deployment_checklist() {
    echo "🚀 部署檢查清單"
    echo "==============="
    echo ""
    
    echo "1. 資料庫 Migration："
    echo "   ✓ supabase db push"
    echo ""
    
    echo "2. Edge Functions 部署："
    echo "   ✓ supabase functions deploy weekly-digest"
    echo ""
    
    echo "3. 環境變數設定："
    echo "   ✓ RESEND_API_KEY (Email 服務)"
    echo "   ✓ SITE_URL (Email 連結)"
    echo ""
    
    echo "4. 定時任務設定："
    echo "   ✓ 每週一 09:00 發送週報"
    echo "   ✓ 每日清理舊記錄"
    echo ""
    
    echo "5. 索引和效能："
    echo "   ✓ 搜尋索引已建立"
    echo "   ✓ 排行榜視圖已優化"
    echo "   ✓ 清理函數已設定"
    echo ""
    
    echo "6. 安全設定："
    echo "   ✓ RLS 政策已啟用"
    echo "   ✓ 黑名單已初始化"
    echo "   ✓ Rate limiting 已配置"
    echo ""
}

# 主執行流程
main() {
    echo "開始執行搜尋排行與安全功能測試..."
    echo ""
    
    check_environment
    test_search_functionality
    test_ranking_functionality
    test_weekly_digest
    test_playback_protection
    test_rate_limiting
    test_trust_score_system
    test_content_filtering
    test_shadow_ban
    test_database_performance
    
    generate_report
    show_manual_tests
    show_deployment_checklist
    
    echo "🎉 搜尋排行與安全功能測試腳本執行完成！"
    echo ""
    echo "📚 接下來的步驟："
    echo "1. 執行資料庫 migration: supabase db push"
    echo "2. 部署 Edge Functions: supabase functions deploy weekly-digest"
    echo "3. 設定環境變數和定時任務"
    echo "4. 執行手動測試驗證所有功能"
    echo "5. 監控系統效能和安全狀況"
    echo ""
}

# 執行主函數
main "$@"
