#!/bin/bash

# Edge Functions 部署腳本
echo "🚀 部署 Supabase Edge Functions"
echo "================================"

# 檢查 Supabase CLI
if ! command -v supabase &> /dev/null; then
    echo "❌ Supabase CLI 未安裝"
    echo "請安裝: https://supabase.com/docs/guides/cli"
    exit 1
fi

# 檢查是否已登入
if ! supabase projects list &> /dev/null; then
    echo "❌ 請先登入 Supabase CLI"
    echo "執行: supabase login"
    exit 1
fi

echo "📦 部署 sign-bunny-url 函數..."
supabase functions deploy sign-bunny-url

if [ $? -eq 0 ]; then
    echo "✅ sign-bunny-url 函數部署成功"
else
    echo "❌ 函數部署失敗"
    exit 1
fi

echo ""
echo "🔧 設定環境變數..."

# 設定 Edge Function 環境變數
echo "設定 BUNNY_SIGNING_KEY..."
read -p "請輸入 Bunny CDN Signing Key: " bunny_key
supabase secrets set BUNNY_SIGNING_KEY="$bunny_key"

echo "設定 BUNNY_BASE_URL..."
read -p "請輸入 Bunny CDN Base URL (如: https://vz-xxxxx.b-cdn.net): " bunny_url
supabase secrets set BUNNY_BASE_URL="$bunny_url"

echo ""
echo "✅ Edge Functions 部署完成！"
echo ""
echo "📋 接下來的步驟:"
echo "1. 確認函數在 Supabase Dashboard 中顯示為 'Active'"
echo "2. 測試函數調用是否正常"
echo "3. 檢查日誌以確保沒有錯誤"
echo ""
echo "🔗 函數 URL:"
echo "https://your-project-ref.supabase.co/functions/v1/sign-bunny-url"
