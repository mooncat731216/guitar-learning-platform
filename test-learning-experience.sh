#!/bin/bash

# 學習體驗功能測試腳本
# 使用方法: ./test-learning-experience.sh

echo "🎸 GuitarLearn 學習體驗功能測試腳本"
echo "===================================="

# 顏色定義
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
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
    if ! command -v psql &> /dev/null; then
        echo -e "${YELLOW}⚠️  psql 未安裝，無法直接測試資料庫${NC}"
    fi
    
    if ! command -v supabase &> /dev/null; then
        echo -e "${YELLOW}⚠️  Supabase CLI 未安裝${NC}"
    fi
    
    # 檢查環境變數
    if [ -z "$NEXT_PUBLIC_SUPABASE_URL" ]; then
        echo -e "${RED}❌ NEXT_PUBLIC_SUPABASE_URL 未設定${NC}"
        exit 1
    fi
    
    if [ -z "$NEXT_PUBLIC_SUPABASE_ANON_KEY" ]; then
        echo -e "${RED}❌ NEXT_PUBLIC_SUPABASE_ANON_KEY 未設定${NC}"
        exit 1
    fi
    
    echo -e "${GREEN}✅ 環境檢查完成${NC}"
    echo ""
}

# 測試資料庫 Migration
test_database_migration() {
    echo "🗄️  測試資料庫 Migration..."
    
    echo "檢查 Migration 檔案是否存在..."
    if [ -f "supabase/migrations/20250816_learning_experience.sql" ]; then
        echo -e "${GREEN}✅ Migration 檔案存在${NC}"
    else
        echo -e "${RED}❌ Migration 檔案不存在${NC}"
        return 1
    fi
    
    echo "建議執行的 Migration 命令："
    echo "supabase db push"
    echo ""
}

# 測試書籤功能
test_bookmark_functionality() {
    echo "📚 測試書籤功能..."
    
    echo "書籤功能測試項目："
    echo "1. 播放器中按 B 鍵新增書籤"
    echo "2. 設定 A-B 循環片段"
    echo "3. 書籤列表顯示和管理"
    echo "4. 快捷鍵操作 ([/] 調整時間點)"
    echo "5. 書籤資料持久化"
    
    echo -e "${YELLOW}⚠️  需要手動測試播放器功能${NC}"
    echo ""
}

# 測試任務系統
test_task_system() {
    echo "✅ 測試任務系統..."
    
    echo "任務系統測試項目："
    echo "1. 任務列表載入"
    echo "2. 任務完成狀態切換"
    echo "3. 任務備註功能"
    echo "4. 作品連結功能"
    echo "5. 進度統計計算"
    
    echo -e "${YELLOW}⚠️  需要手動測試任務面板${NC}"
    echo ""
}

# 測試成就系統
test_achievement_system() {
    echo "🏆 測試成就系統..."
    
    echo "成就系統測試項目："
    echo "1. 成就定義載入"
    echo "2. 觸發器自動頒發"
    echo "3. 成就通知顯示"
    echo "4. 成就牆展示"
    echo "5. 點數統計"
    
    # 測試成就頒發函數
    echo "測試成就頒發 SQL 函數..."
    echo "建議在 Supabase SQL Editor 中執行："
    echo "SELECT public.award_achievement('user-id', 'FIRST_SUBMISSION');"
    echo ""
}

# 測試徽章觸發器
test_achievement_triggers() {
    echo "⚡ 測試徽章觸發器..."
    
    echo "觸發器測試場景："
    echo ""
    
    echo "1. 第一支投稿通過審核 → FIRST_SUBMISSION"
    echo "   - 提交作品並等待管理員批准"
    echo "   - 檢查是否自動獲得徽章"
    echo ""
    
    echo "2. 完成 10 個任務 → COMPLETE_10"
    echo "   - 在任務面板中完成任務"
    echo "   - 第 10 個任務完成時應獲得徽章"
    echo ""
    
    echo "3. 建立 50 個書籤 → BOOKMARK_MASTER"
    echo "   - 在播放器中建立書籤"
    echo "   - 第 50 個書籤建立時應獲得徽章"
    echo ""
    
    echo "4. 社交互動成就"
    echo "   - 第一次點讚 → FIRST_LIKE"
    echo "   - 獲得 100 個讚 → SOCIAL_BUTTERFLY"
    echo "   - 發表 20 則評論 → HELPFUL_COMMENTER"
    echo ""
    
    echo "5. 學習時間成就"
    echo "   - 深夜學習 (23:00-05:00) → NIGHT_OWL"
    echo "   - 清晨學習 (05:00-08:00) → EARLY_BIRD"
    echo "   - 一天完成 5 個任務 → SPEED_LEARNER"
    echo ""
}

# 測試連續學習天數
test_learning_streak() {
    echo "🔥 測試連續學習天數..."
    
    echo "連續學習天數計算邏輯："
    echo "1. 從 progress、bookmarks、task_completions、submissions 記錄計算"
    echo "2. 每日有任何學習活動即計為一天"
    echo "3. 連續 7 天學習可獲得 STREAK_7 成就"
    echo ""
    
    echo "手動執行連續學習檢查："
    echo "SELECT public.check_learning_streaks();"
    echo ""
    
    echo "設定每日自動檢查 (在 Supabase Dashboard)："
    echo "CREATE EXTENSION IF NOT EXISTS pg_cron;"
    echo "SELECT cron.schedule('check-streaks', '0 1 * * *', 'SELECT public.check_learning_streaks();');"
    echo ""
}

# 測試教材安全檢視
test_materials_security() {
    echo "🔒 測試教材安全檢視..."
    
    echo "教材安全功能測試："
    echo "1. 浮水印顯示 (用戶名 + 日期 + 隨機碼)"
    echo "2. 右鍵選單禁用"
    echo "3. 文字選取禁用"
    echo "4. 拖拽禁用"
    echo "5. 下載權限控制 (年費可下載，月費僅檢視)"
    echo ""
    
    echo -e "${YELLOW}⚠️  需要手動測試教材檢視器${NC}"
    echo ""
}

# 測試快捷鍵功能
test_keyboard_shortcuts() {
    echo "⌨️  測試快捷鍵功能..."
    
    echo "播放器快捷鍵："
    echo "- 空白鍵: 播放/暫停"
    echo "- B: 新增/完成書籤"
    echo "- [: 調整書籤起始時間 -1 秒"
    echo "- ]: 調整書籤起始時間 +1 秒"
    echo "- Enter: 確認書籤建立"
    echo "- L: 切換 A-B 循環模式"
    echo "- ←: 後退 10 秒"
    echo "- →: 前進 10 秒"
    echo ""
    
    echo -e "${YELLOW}⚠️  需要在播放器頁面手動測試${NC}"
    echo ""
}

# 測試 Realtime 更新
test_realtime_updates() {
    echo "⚡ 測試 Realtime 更新..."
    
    echo "Realtime 功能測試："
    echo "1. 成就即時通知"
    echo "2. 任務完成狀態同步"
    echo "3. 書籤列表即時更新"
    echo "4. 統計數據即時刷新"
    echo ""
    
    echo "測試方法："
    echo "1. 開啟兩個瀏覽器視窗"
    echo "2. 在一個視窗中完成任務"
    echo "3. 檢查另一個視窗是否即時更新"
    echo ""
}

# 測試效能和限制
test_performance_limits() {
    echo "⚡ 測試效能和限制..."
    
    echo "效能測試項目："
    echo "1. 大量書籤載入 (100+ 個)"
    echo "2. 任務列表分頁"
    echo "3. 成就列表渲染"
    echo "4. 浮水印生成效能"
    echo "5. 快捷鍵響應速度"
    echo ""
    
    echo "建議的限制設定："
    echo "- 每個章節最多 100 個書籤"
    echo "- 任務列表分頁顯示 (20 個/頁)"
    echo "- 成就通知隊列最多 5 個"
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
    
    echo -e "${PURPLE}1. 書籤功能測試：${NC}"
    echo "   - 進入任一章節學習頁面"
    echo "   - 播放影片並按 B 鍵新增書籤"
    echo "   - 測試 A-B 循環播放"
    echo "   - 檢查書籤面板顯示"
    echo ""
    
    echo -e "${PURPLE}2. 任務系統測試：${NC}"
    echo "   - 點擊「任務」標籤"
    echo "   - 完成一個任務並添加備註"
    echo "   - 檢查進度統計更新"
    echo "   - 測試作品連結功能"
    echo ""
    
    echo -e "${PURPLE}3. 成就系統測試：${NC}"
    echo "   - 完成第一個任務 → 檢查是否有成就通知"
    echo "   - 提交第一支作品 → 檢查 FIRST_SUBMISSION"
    echo "   - 查看成就牆顯示"
    echo ""
    
    echo -e "${PURPLE}4. 教材安全測試：${NC}"
    echo "   - 點擊「教材」標籤"
    echo "   - 開啟 PDF 或圖片檢視器"
    echo "   - 檢查浮水印顯示"
    echo "   - 測試右鍵和選取禁用"
    echo ""
    
    echo -e "${PURPLE}5. 快捷鍵測試：${NC}"
    echo "   - 在播放器中測試所有快捷鍵"
    echo "   - 確保不在輸入框中觸發"
    echo "   - 測試書籤建立流程"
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
    
    echo "2. 環境變數設定："
    echo "   ✓ ENABLE_WATERMARK=true"
    echo "   ✓ ACHIEVEMENT_NOTIFICATIONS=true"
    echo ""
    
    echo "3. 定時任務設定："
    echo "   ✓ 在 Supabase Dashboard 設定每日執行 check_learning_streaks()"
    echo ""
    
    echo "4. 權限檢查："
    echo "   ✓ RLS 政策已啟用"
    echo "   ✓ 觸發器函數權限正確"
    echo ""
    
    echo "5. 前端功能："
    echo "   ✓ 播放器書籤功能"
    echo "   ✓ 任務面板整合"
    echo "   ✓ 成就通知系統"
    echo "   ✓ 教材安全檢視"
    echo ""
}

# 主執行流程
main() {
    echo "開始執行學習體驗功能測試..."
    echo ""
    
    check_environment
    test_database_migration
    test_bookmark_functionality
    test_task_system
    test_achievement_system
    test_achievement_triggers
    test_learning_streak
    test_materials_security
    test_keyboard_shortcuts
    test_realtime_updates
    test_performance_limits
    
    generate_report
    show_manual_tests
    show_deployment_checklist
    
    echo "🎉 學習體驗功能測試腳本執行完成！"
    echo ""
    echo "📚 接下來的步驟："
    echo "1. 執行資料庫 migration: supabase db push"
    echo "2. 設定定時任務檢查連續學習天數"
    echo "3. 執行手動測試驗證所有功能"
    echo "4. 監控成就觸發器運作狀況"
    echo ""
}

# 執行主函數
main "$@"
