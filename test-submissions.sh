#!/bin/bash

# 投稿系統測試腳本
# 使用方法: ./test-submissions.sh

echo "🎸 GuitarLearn 投稿系統測試腳本"
echo "=================================="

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
    
    if [ -z "$NEXT_PUBLIC_SUPABASE_ANON_KEY" ]; then
        echo -e "${RED}❌ NEXT_PUBLIC_SUPABASE_ANON_KEY 未設定${NC}"
        exit 1
    fi
    
    echo -e "${GREEN}✅ 環境檢查完成${NC}"
    echo ""
}

# 測試 Edge Functions
test_edge_functions() {
    echo "⚡ 測試 Edge Functions..."
    
    # 測試 submit-youtube (無認證)
    run_test "投稿 - 無認證" \
        "curl -s -o /dev/null -w '%{http_code}' -X POST '$NEXT_PUBLIC_SUPABASE_URL/functions/v1/submit-youtube' -H 'Content-Type: application/json' -d '{\"courseId\":\"test\",\"youtubeUrl\":\"https://youtube.com/watch?v=test\"}'" \
        401
    
    # 測試 moderate-submission (無認證)
    run_test "審核 - 無認證" \
        "curl -s -o /dev/null -w '%{http_code}' -X POST '$NEXT_PUBLIC_SUPABASE_URL/functions/v1/moderate-submission' -H 'Content-Type: application/json' -d '{\"id\":\"test\",\"action\":\"approve\"}'" \
        401
    
    # 測試無效 YouTube URL
    run_test "投稿 - 無效 URL" \
        "curl -s -o /dev/null -w '%{http_code}' -X POST '$NEXT_PUBLIC_SUPABASE_URL/functions/v1/submit-youtube' -H 'Authorization: Bearer $NEXT_PUBLIC_SUPABASE_ANON_KEY' -H 'Content-Type: application/json' -d '{\"courseId\":\"test\",\"youtubeUrl\":\"invalid-url\"}'" \
        400
}

# 測試 Rate Limiting
test_rate_limiting() {
    echo "🚦 測試 Rate Limiting..."
    
    # 快速發送多個請求測試限制
    echo "發送多個請求測試限制..."
    for i in {1..15}; do
        status=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$NEXT_PUBLIC_SUPABASE_URL/functions/v1/submit-youtube" \
            -H "Authorization: Bearer $NEXT_PUBLIC_SUPABASE_ANON_KEY" \
            -H "Content-Type: application/json" \
            -d "{\"courseId\":\"test-$i\",\"youtubeUrl\":\"https://youtube.com/watch?v=test$i\"}")
        
        echo "請求 $i: HTTP $status"
        
        if [ "$status" -eq 429 ]; then
            echo -e "${GREEN}✅ Rate Limiting 正常工作 (第 $i 次請求被限制)${NC}"
            break
        fi
        
        # 短暫延遲避免過快
        sleep 0.1
    done
    echo ""
}

# 測試內容過濾
test_content_filtering() {
    echo "🔍 測試內容過濾..."
    
    # 測試髒話過濾
    run_test "內容過濾 - 髒話" \
        "curl -s -o /dev/null -w '%{http_code}' -X POST '$NEXT_PUBLIC_SUPABASE_URL/functions/v1/submit-youtube' -H 'Authorization: Bearer $NEXT_PUBLIC_SUPABASE_ANON_KEY' -H 'Content-Type: application/json' -d '{\"courseId\":\"test\",\"youtubeUrl\":\"https://youtube.com/watch?v=test\",\"title\":\"幹你媽的測試\"}'" \
        400
    
    # 測試過長內容
    long_title=$(printf 'a%.0s' {1..300})
    run_test "內容過濾 - 過長標題" \
        "curl -s -o /dev/null -w '%{http_code}' -X POST '$NEXT_PUBLIC_SUPABASE_URL/functions/v1/submit-youtube' -H 'Authorization: Bearer $NEXT_PUBLIC_SUPABASE_ANON_KEY' -H 'Content-Type: application/json' -d '{\"courseId\":\"test\",\"youtubeUrl\":\"https://youtube.com/watch?v=test\",\"title\":\"$long_title\"}'" \
        400
}

# 測試重複投稿
test_duplicate_submission() {
    echo "🔄 測試重複投稿檢查..."
    
    # 這個測試需要實際的認證用戶，所以只能模擬
    echo "模擬重複投稿測試..."
    echo "第一次投稿應該成功，第二次相同內容應該返回 409"
    echo ""
}

# 測試 YouTube URL 解析
test_youtube_parsing() {
    echo "📺 測試 YouTube URL 解析..."
    
    # 測試各種 YouTube URL 格式
    local test_urls=(
        "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
        "https://youtu.be/dQw4w9WgXcQ"
        "https://youtube.com/watch?v=dQw4w9WgXcQ"
        "https://m.youtube.com/watch?v=dQw4w9WgXcQ"
    )
    
    for url in "${test_urls[@]}"; do
        echo "測試 URL: $url"
        # 這裡只能測試格式，實際解析需要在應用中測試
    done
    echo ""
}

# 測試資料庫觸發器
test_database_triggers() {
    echo "🗄️  測試資料庫觸發器..."
    
    echo "資料庫觸發器測試需要直接操作資料庫："
    echo "1. 插入 like 記錄應該增加 submission.like_count"
    echo "2. 刪除 like 記錄應該減少 submission.like_count"
    echo "3. 插入 comment 記錄應該增加 submission.comment_count"
    echo "4. 刪除 comment 記錄應該減少 submission.comment_count"
    echo ""
}

# 測試 Realtime 功能
test_realtime() {
    echo "⚡ 測試 Realtime 功能..."
    
    echo "Realtime 功能測試需要前端配合："
    echo "1. 開啟兩個瀏覽器視窗到作品牆頁面"
    echo "2. 在一個視窗中點讚"
    echo "3. 另一個視窗應該即時更新點讚數"
    echo "4. 評論功能同理"
    echo ""
}

# 測試管理員功能
test_admin_functions() {
    echo "👑 測試管理員功能..."
    
    echo "管理員功能測試："
    echo "1. 非管理員用戶調用 moderate-submission 應該返回 403"
    echo "2. 管理員用戶可以批准/拒絕投稿"
    echo "3. 審核後狀態應該正確更新"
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
        echo -e "${GREEN}🎉 所有測試通過！${NC}"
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
    echo "1. 投稿流程測試："
    echo "   - 訪問 /upload 頁面"
    echo "   - 輸入有效的 YouTube URL"
    echo "   - 選擇課程和章節"
    echo "   - 提交作品"
    echo "   - 檢查是否顯示「審核中」狀態"
    echo ""
    echo "2. 作品牆測試："
    echo "   - 訪問課程頁面的「學員作品」標籤"
    echo "   - 檢查已批准的作品是否顯示"
    echo "   - 測試點讚功能"
    echo "   - 測試排序功能（熱門/最新）"
    echo ""
    echo "3. 管理後台測試："
    echo "   - 以管理員身份訪問 /admin/submissions"
    echo "   - 測試篩選功能"
    echo "   - 測試批准/拒絕功能"
    echo "   - 測試批次操作"
    echo ""
    echo "4. Realtime 測試："
    echo "   - 開啟兩個瀏覽器視窗"
    echo "   - 在一個視窗中點讚/評論"
    echo "   - 檢查另一個視窗是否即時更新"
    echo ""
    echo "5. 安全測試："
    echo "   - 嘗試提交包含髒話的內容"
    echo "   - 快速連續提交多個作品"
    echo "   - 嘗試提交非 YouTube 連結"
    echo ""
}

# 主執行流程
main() {
    echo "開始執行投稿系統測試..."
    echo ""
    
    check_environment
    test_edge_functions
    test_rate_limiting
    test_content_filtering
    test_duplicate_submission
    test_youtube_parsing
    test_database_triggers
    test_realtime
    test_admin_functions
    
    generate_report
    show_manual_tests
    
    echo "🎉 測試腳本執行完成！"
    echo ""
    echo "📚 接下來的步驟："
    echo "1. 執行資料庫 migration: supabase db push"
    echo "2. 部署 Edge Functions: supabase functions deploy submit-youtube moderate-submission"
    echo "3. 設定管理員權限"
    echo "4. 執行手動測試"
    echo ""
}

# 執行主函數
main "$@"
