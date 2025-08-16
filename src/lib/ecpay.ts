import crypto from 'crypto'

export interface ECPayConfig {
  merchantId: string
  hashKey: string
  hashIV: string
  returnUrl: string
  notifyUrl: string
  isProduction?: boolean
}

export interface ECPayOrderData {
  merchantTradeNo: string
  merchantTradeDate: string
  totalAmount: number
  tradeDesc: string
  itemName: string
  returnUrl: string
  notifyUrl: string
  choosePayment: string
  encryptType: number
  customField1?: string
  customField2?: string
  customField3?: string
  customField4?: string
}

export interface ECPayResponse {
  merchantId: string
  merchantTradeNo: string
  rtnCode: string
  rtnMsg: string
  tradeNo: string
  tradeAmt: string
  paymentDate: string
  paymentType: string
  paymentTypeChargeFee: string
  tradeDate: string
  checkMacValue: string
  [key: string]: string
}

export class ECPayService {
  private config: ECPayConfig
  private baseUrl: string

  constructor(config: ECPayConfig) {
    this.config = config
    this.baseUrl = config.isProduction 
      ? 'https://payment.ecpay.com.tw'
      : 'https://payment-stage.ecpay.com.tw'
  }

  // 生成交易編號
  generateTradeNo(prefix: string = 'MAGE'): string {
    const timestamp = Date.now().toString()
    const random = Math.random().toString(36).substring(2, 8).toUpperCase()
    return `${prefix}${timestamp}${random}`.substring(0, 20)
  }

  // 生成交易日期
  generateTradeDate(): string {
    return new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '').substring(0, 14)
  }

  // URL 編碼（ECPay 特殊要求）
  private urlEncode(str: string): string {
    return encodeURIComponent(str)
      .replace(/!/g, '%21')
      .replace(/'/g, '%27')
      .replace(/\(/g, '%28')
      .replace(/\)/g, '%29')
      .replace(/\*/g, '%2A')
      .replace(/%20/g, '+')
  }

  // 生成 CheckMacValue
  generateCheckMacValue(params: Record<string, any>): string {
    // 1. 移除 CheckMacValue 參數
    const filteredParams = { ...params }
    delete filteredParams.CheckMacValue

    // 2. 按照鍵名 ASCII 升序排列
    const sortedKeys = Object.keys(filteredParams).sort()

    // 3. 組合參數字串
    const paramString = sortedKeys
      .map(key => `${key}=${filteredParams[key]}`)
      .join('&')

    // 4. 前後加上 HashKey 和 HashIV
    const rawString = `HashKey=${this.config.hashKey}&${paramString}&HashIV=${this.config.hashIV}`

    // 5. URL 編碼
    const encodedString = this.urlEncode(rawString)

    // 6. 轉小寫
    const lowerString = encodedString.toLowerCase()

    // 7. MD5 加密並轉大寫
    const hash = crypto.createHash('md5').update(lowerString).digest('hex').toUpperCase()

    return hash
  }

  // 驗證 CheckMacValue
  verifyCheckMacValue(params: Record<string, any>): boolean {
    const receivedMac = params.CheckMacValue
    const calculatedMac = this.generateCheckMacValue(params)
    return receivedMac === calculatedMac
  }

  // 創建訂單參數
  createOrderParams(orderData: Partial<ECPayOrderData>): Record<string, any> {
    const defaultData: ECPayOrderData = {
      merchantTradeNo: this.generateTradeNo(),
      merchantTradeDate: this.generateTradeDate(),
      totalAmount: 0,
      tradeDesc: 'MAGE Guitar 訂閱',
      itemName: 'MAGE Guitar 訂閱方案',
      returnUrl: this.config.returnUrl,
      notifyUrl: this.config.notifyUrl,
      choosePayment: 'ALL',
      encryptType: 1,
      ...orderData
    }

    const params = {
      MerchantID: this.config.merchantId,
      MerchantTradeNo: defaultData.merchantTradeNo,
      MerchantTradeDate: defaultData.merchantTradeDate,
      PaymentType: 'aio',
      TotalAmount: defaultData.totalAmount,
      TradeDesc: defaultData.tradeDesc,
      ItemName: defaultData.itemName,
      ReturnURL: defaultData.returnUrl,
      NotifyURL: defaultData.notifyUrl,
      ChoosePayment: defaultData.choosePayment,
      EncryptType: defaultData.encryptType,
    }

    // 添加自定義欄位
    if (defaultData.customField1) params.CustomField1 = defaultData.customField1
    if (defaultData.customField2) params.CustomField2 = defaultData.customField2
    if (defaultData.customField3) params.CustomField3 = defaultData.customField3
    if (defaultData.customField4) params.CustomField4 = defaultData.customField4

    // 生成 CheckMacValue
    params.CheckMacValue = this.generateCheckMacValue(params)

    return params
  }

  // 獲取付款頁面 URL
  getPaymentUrl(): string {
    return `${this.baseUrl}/Cashier/AioCheckOut/V5`
  }

  // 生成付款表單 HTML
  generatePaymentForm(orderData: Partial<ECPayOrderData>, autoSubmit: boolean = true): string {
    const params = this.createOrderParams(orderData)
    const paymentUrl = this.getPaymentUrl()

    const formFields = Object.entries(params)
      .map(([key, value]) => `<input type="hidden" name="${key}" value="${value}">`)
      .join('\n')

    const autoSubmitScript = autoSubmit 
      ? '<script>document.getElementById("ecpay-form").submit();</script>'
      : ''

    return `
      <form id="ecpay-form" method="post" action="${paymentUrl}">
        ${formFields}
        ${!autoSubmit ? '<button type="submit">前往付款</button>' : ''}
      </form>
      ${autoSubmitScript}
    `
  }

  // 解析回傳參數
  parseResponse(params: Record<string, any>): ECPayResponse {
    return {
      merchantId: params.MerchantID || '',
      merchantTradeNo: params.MerchantTradeNo || '',
      rtnCode: params.RtnCode || '',
      rtnMsg: params.RtnMsg || '',
      tradeNo: params.TradeNo || '',
      tradeAmt: params.TradeAmt || '',
      paymentDate: params.PaymentDate || '',
      paymentType: params.PaymentType || '',
      paymentTypeChargeFee: params.PaymentTypeChargeFee || '',
      tradeDate: params.TradeDate || '',
      checkMacValue: params.CheckMacValue || '',
      ...params
    }
  }

  // 檢查交易是否成功
  isTransactionSuccess(response: ECPayResponse): boolean {
    return response.rtnCode === '1'
  }

  // 查詢訂單狀態（需要額外實作）
  async queryTradeInfo(merchantTradeNo: string): Promise<any> {
    const params = {
      MerchantID: this.config.merchantId,
      MerchantTradeNo: merchantTradeNo,
      TimeStamp: Math.floor(Date.now() / 1000),
    }

    params.CheckMacValue = this.generateCheckMacValue(params)

    const queryUrl = `${this.baseUrl}/Cashier/QueryTradeInfo/V5`

    try {
      const response = await fetch(queryUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams(params).toString(),
      })

      const result = await response.text()
      
      // 解析回傳結果（ECPay 回傳格式為 key=value&key=value）
      const resultParams = {}
      result.split('&').forEach(pair => {
        const [key, value] = pair.split('=')
        if (key && value) {
          resultParams[key] = decodeURIComponent(value)
        }
      })

      return resultParams
    } catch (error) {
      console.error('Query trade info error:', error)
      throw error
    }
  }

  // 產生測試訂單
  createTestOrder(amount: number, description: string = '測試訂單'): Record<string, any> {
    return this.createOrderParams({
      totalAmount: amount,
      tradeDesc: description,
      itemName: description,
      customField1: 'test_order',
    })
  }
}

// 工廠函數
export function createECPayService(config?: Partial<ECPayConfig>): ECPayService {
  const defaultConfig: ECPayConfig = {
    merchantId: process.env.ECPAY_MERCHANT_ID || '',
    hashKey: process.env.ECPAY_HASH_KEY || '',
    hashIV: process.env.ECPAY_HASH_IV || '',
    returnUrl: process.env.ECPAY_RETURN_URL || '',
    notifyUrl: process.env.ECPAY_NOTIFY_URL || '',
    isProduction: process.env.NODE_ENV === 'production',
    ...config
  }

  return new ECPayService(defaultConfig)
}

// 常用的付款方式
export const ECPayPaymentMethods = {
  ALL: 'ALL',           // 不指定付款方式
  CREDIT: 'Credit',     // 信用卡
  ATM: 'ATM',          // ATM 轉帳
  CVS: 'CVS',          // 超商代碼
  BARCODE: 'BARCODE',  // 超商條碼
  APPLEPAY: 'ApplePay', // Apple Pay
  GOOGLEPAY: 'GooglePay' // Google Pay
} as const

// 錯誤碼對照
export const ECPayErrorCodes = {
  '1': '付款成功',
  '0': '付款失敗',
  '2': 'ATM 取號成功',
  '3': '取號失敗',
  '10100047': '訂單編號重複',
  '10100048': '商店代號錯誤',
  '10100049': 'CheckMacValue 錯誤',
  '10100050': '付款方式錯誤',
  '10100051': '訂單金額錯誤',
  '10100052': '商品名稱錯誤',
} as const

export default ECPayService
