import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import PDFDocument from 'pdfkit'
import { Readable } from 'stream'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const invoiceId = params.id
    
    // 獲取當前用戶
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser()
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    // 獲取發票資訊
    const invoice = await getInvoiceData(invoiceId, user.id)
    if (!invoice) {
      return NextResponse.json({ error: 'Invoice not found' }, { status: 404 })
    }

    // 檢查權限（用戶只能下載自己的發票，管理員可以下載所有發票）
    const { data: profile } = await supabaseAdmin
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (invoice.user_id !== user.id && profile?.role !== 'admin') {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 })
    }

    // 生成 PDF 發票
    const pdfBuffer = await generateInvoicePDF(invoice)

    // 返回 PDF
    return new NextResponse(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="invoice-${invoiceId}.pdf"`,
        'Cache-Control': 'private, no-cache'
      }
    })

  } catch (error) {
    console.error('Invoice generation error:', error)
    return NextResponse.json(
      { error: 'Failed to generate invoice' },
      { status: 500 }
    )
  }
}

// 獲取發票資料
async function getInvoiceData(invoiceId: string, userId: string) {
  try {
    // 根據發票 ID 類型決定查詢來源
    let invoice = null

    // 嘗試從訂閱記錄獲取
    if (invoiceId.startsWith('sub_')) {
      const { data } = await supabaseAdmin
        .from('user_subscriptions')
        .select(`
          *,
          plans (name, description, price_cents, currency),
          profiles (full_name, email)
        `)
        .eq('id', invoiceId.replace('sub_', ''))
        .eq('user_id', userId)
        .single()

      if (data) {
        invoice = {
          id: `SUB-${data.id}`,
          type: 'subscription',
          user_id: data.user_id,
          user_name: data.profiles.full_name,
          user_email: data.profiles.email,
          item_name: data.plans.name,
          item_description: data.plans.description,
          amount_cents: data.plans.price_cents,
          currency: data.plans.currency,
          created_at: data.created_at,
          payment_method: data.payment_method || 'stripe',
          transaction_id: data.stripe_subscription_id || data.payment_intent_id
        }
      }
    }

    // 嘗試從組合包購買記錄獲取
    if (!invoice && invoiceId.startsWith('bundle_')) {
      const { data } = await supabaseAdmin
        .from('bundle_purchases')
        .select(`
          *,
          bundles (title, description),
          profiles (full_name, email)
        `)
        .eq('id', invoiceId.replace('bundle_', ''))
        .eq('user_id', userId)
        .single()

      if (data) {
        invoice = {
          id: `BUNDLE-${data.id}`,
          type: 'bundle',
          user_id: data.user_id,
          user_name: data.profiles.full_name,
          user_email: data.profiles.email,
          item_name: data.bundles.title,
          item_description: data.bundles.description,
          amount_cents: data.price_paid_cents,
          currency: data.currency,
          created_at: data.purchased_at,
          payment_method: data.payment_method,
          transaction_id: data.payment_intent_id
        }
      }
    }

    // 嘗試從兌換記錄獲取（免費項目）
    if (!invoice && invoiceId.startsWith('redeem_')) {
      const { data } = await supabaseAdmin
        .from('code_redemptions')
        .select(`
          *,
          profiles (full_name, email)
        `)
        .eq('id', invoiceId.replace('redeem_', ''))
        .eq('user_id', userId)
        .single()

      if (data && data.success) {
        invoice = {
          id: `REDEEM-${data.id}`,
          type: 'redemption',
          user_id: data.user_id,
          user_name: data.profiles.full_name,
          user_email: data.profiles.email,
          item_name: '兌換序號',
          item_description: `兌換碼: ${data.code}`,
          amount_cents: 0,
          currency: 'TWD',
          created_at: data.created_at,
          payment_method: 'redeem_code',
          transaction_id: data.code
        }
      }
    }

    return invoice
  } catch (error) {
    console.error('Error fetching invoice data:', error)
    return null
  }
}

// 生成 PDF 發票
async function generateInvoicePDF(invoice: any): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({ margin: 50 })
      const chunks: Buffer[] = []

      doc.on('data', chunk => chunks.push(chunk))
      doc.on('end', () => resolve(Buffer.concat(chunks)))
      doc.on('error', reject)

      // 公司資訊
      const companyInfo = {
        name: '吉他學習平台有限公司',
        address: '台北市信義區信義路五段7號',
        phone: '02-1234-5678',
        email: 'support@guitar-platform.com',
        taxId: '12345678'
      }

      // 標題
      doc.fontSize(24).font('Helvetica-Bold')
      doc.text('發票 / Invoice', 50, 50)

      // 發票編號和日期
      doc.fontSize(12).font('Helvetica')
      doc.text(`發票編號: ${invoice.id}`, 400, 50)
      doc.text(`開立日期: ${new Date(invoice.created_at).toLocaleDateString('zh-TW')}`, 400, 70)

      // 公司資訊
      doc.fontSize(14).font('Helvetica-Bold')
      doc.text('開立者資訊', 50, 120)
      
      doc.fontSize(10).font('Helvetica')
      doc.text(companyInfo.name, 50, 140)
      doc.text(companyInfo.address, 50, 155)
      doc.text(`電話: ${companyInfo.phone}`, 50, 170)
      doc.text(`Email: ${companyInfo.email}`, 50, 185)
      doc.text(`統一編號: ${companyInfo.taxId}`, 50, 200)

      // 買受人資訊
      doc.fontSize(14).font('Helvetica-Bold')
      doc.text('買受人資訊', 300, 120)
      
      doc.fontSize(10).font('Helvetica')
      doc.text(invoice.user_name, 300, 140)
      doc.text(invoice.user_email, 300, 155)

      // 分隔線
      doc.moveTo(50, 230).lineTo(550, 230).stroke()

      // 項目標題
      doc.fontSize(12).font('Helvetica-Bold')
      doc.text('品名', 50, 250)
      doc.text('數量', 300, 250)
      doc.text('單價', 400, 250)
      doc.text('金額', 500, 250)

      // 分隔線
      doc.moveTo(50, 270).lineTo(550, 270).stroke()

      // 項目內容
      doc.fontSize(10).font('Helvetica')
      doc.text(invoice.item_name, 50, 290)
      if (invoice.item_description) {
        doc.text(invoice.item_description, 50, 305, { width: 240 })
      }
      
      doc.text('1', 300, 290)
      
      const amount = invoice.amount_cents / 100
      const formattedAmount = formatCurrency(amount, invoice.currency)
      
      doc.text(formattedAmount, 400, 290)
      doc.text(formattedAmount, 500, 290)

      // 分隔線
      doc.moveTo(50, 330).lineTo(550, 330).stroke()

      // 總計
      doc.fontSize(12).font('Helvetica-Bold')
      doc.text('小計:', 400, 350)
      doc.text(formattedAmount, 500, 350)

      // 稅額（台灣營業稅 5%，但這裡簡化為 0）
      const taxAmount = 0
      doc.text('營業稅 (5%):', 400, 370)
      doc.text(formatCurrency(taxAmount, invoice.currency), 500, 370)

      // 總計
      doc.fontSize(14).font('Helvetica-Bold')
      doc.text('總計:', 400, 390)
      doc.text(formattedAmount, 500, 390)

      // 付款資訊
      doc.fontSize(10).font('Helvetica')
      doc.text('付款方式:', 50, 430)
      doc.text(getPaymentMethodName(invoice.payment_method), 150, 430)

      if (invoice.transaction_id) {
        doc.text('交易編號:', 50, 450)
        doc.text(invoice.transaction_id, 150, 450)
      }

      // 備註
      doc.text('備註:', 50, 480)
      
      if (invoice.type === 'redemption') {
        doc.text('此為兌換序號發票，無實際金額交易', 50, 500)
      } else {
        doc.text('感謝您使用吉他學習平台服務', 50, 500)
      }

      // 頁腳
      doc.fontSize(8).font('Helvetica')
      doc.text('本發票為電子發票，具有法律效力', 50, 750)
      doc.text(`生成時間: ${new Date().toLocaleString('zh-TW')}`, 400, 750)

      doc.end()

    } catch (error) {
      reject(error)
    }
  })
}

// 格式化貨幣
function formatCurrency(amount: number, currency: string): string {
  const symbols: Record<string, string> = {
    'TWD': 'NT$',
    'USD': '$',
    'JPY': '¥',
    'KRW': '₩'
  }
  
  const symbol = symbols[currency] || currency
  const decimals = currency === 'JPY' || currency === 'KRW' ? 0 : 2
  
  return `${symbol}${amount.toFixed(decimals)}`
}

// 付款方式名稱
function getPaymentMethodName(method: string): string {
  const names: Record<string, string> = {
    'stripe': 'Stripe (信用卡)',
    'ecpay': 'ECPay (綠界)',
    'newebpay': 'NewebPay (藍新)',
    'redeem_code': '兌換序號'
  }
  
  return names[method] || method
}
