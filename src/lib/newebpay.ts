import crypto from 'crypto'

export interface NewebPayConfig {
  merchantId: string
  hashKey: string
  hashIV: string
  returnUrl: string
  notifyUrl: string
  isProduction?: boolean
}

export interface NewebPayOrderData {
  merchantOrderNo: string
  amt: number
  itemDesc: string
  email?: string
  loginType?: number
  orderComment?: string
  credit?: number
  androidPay?: number
  samsungPay?: number
  linePay?: number
  imageUrl?: string
  instFlag?: number
  unionPay?: number
  webATM?: number
  vacc?: number
  cvs?: number
  barcode?: number
}

export interface NewebPayResponse {
  status: string
  message: string
  result: {
    merchantId: string
    amt: string
    tradeNo: string
    merchantOrderNo: string
    respondType: string
    payTime: string
    ip: string
    escrowBank: string
    authBank: string
    respondCode: string
    auth: string
    card6No: string
    card4No: string
    inst: string
    instFirst: string
    instEach: string
    eci: string
    tokenUseStatus: string
    redAmt: string
    paymentMethod: string
    dcc_amt: string
    dcc_rate: string
    dcc_markup: string
    dcc_currency: string
    dcc_currency_code: string
  }
}

export class NewebPayService {
  private config: NewebPayConfig
  private baseUrl: string

  constructor(config: NewebPayConfig) {
    this.config = config
    this.baseUrl = config.isProduction 
      ? 'https://core.newebpay.com'
      : 'https://ccore.newebpay.com'
  }

  // 生成交易編號
  generateOrderNo(prefix: string = 'MAGE'): string {
    const timestamp = Date.now().toString()
    const random = Math.random().toString(36).substring(2, 8).toUpperCase()
    return `${prefix}${timestamp}${random}`.substring(0, 30)
  }

  // AES 加密
  private aesEncrypt(data: string): string {
    const cipher = crypto.createCipher('aes-256-cbc', this.config.hashKey)
    let encrypted = cipher.update(data, 'utf8', 'hex')
    encrypted += cipher.final('hex')
    return encrypted
  }

  // AES 解密
  private aesDecrypt(encryptedData: string): string {
    const decipher = crypto.createDecipher('aes-256-cbc', this.config.hashKey)
    let decrypted = decipher.update(encryptedData, 'hex', 'utf8')
    decrypted += decipher.final('utf8')
    return decrypted
  }

  // SHA256 加密
  private sha256Encrypt(data: string): string {
    return crypto.createHash('sha256').update(data).digest('hex').toUpperCase()
  }

  // 生成 TradeInfo
  generateTradeInfo(orderData: NewebPayOrderData): string {
    const tradeData = {
      MerchantID: this.config.merchantId,
      RespondType: 'JSON',
      TimeStamp: Math.floor(Date.now() / 1000),
      Version: '2.0',
      MerchantOrderNo: orderData.merchantOrderNo,
      Amt: orderData.amt,
      ItemDesc: orderData.itemDesc,
      ReturnURL: this.config.returnUrl,
      NotifyURL: this.config.notifyUrl,
      Email: orderData.email || '',
      LoginType: orderData.loginType || 0,
      OrderComment: orderData.orderComment || '',
      CREDIT: orderData.credit || 1,
      AndroidPay: orderData.androidPay || 0,
      SamsungPay: orderData.samsungPay || 0,
      LINEPAY: orderData.linePay || 0,
      ImageUrl: orderData.imageUrl || '',
      InstFlag: orderData.instFlag || 0,
      UNIONPAY: orderData.unionPay || 0,
      WEBATM: orderData.webATM || 0,
      VACC: orderData.vacc || 0,
      CVS: orderData.cvs || 0,
      BARCODE: orderData.barcode || 0,
    }

    // 移除空值
    const filteredData = Object.fromEntries(
      Object.entries(tradeData).filter(([_, value]) => value !== '' && value !== 0)
    )

    // 轉換為查詢字串
    const queryString = new URLSearchParams(filteredData as any).toString()
    
    // AES 加密
    return this.aesEncrypt(queryString)
  }

  // 生成 TradeSha
  generateTradeSha(tradeInfo: string): string {
    const data = `HashKey=${this.config.hashKey}&${tradeInfo}&HashIV=${this.config.hashIV}`
    return this.sha256Encrypt(data)
  }

  // 創建訂單參數
  createOrderParams(orderData: NewebPayOrderData): {
    MerchantID: string
    TradeInfo: string
    TradeSha: string
    Version: string
  } {
    const tradeInfo = this.generateTradeInfo(orderData)
    const tradeSha = this.generateTradeSha(tradeInfo)

    return {
      MerchantID: this.config.merchantId,
      TradeInfo: tradeInfo,
      TradeSha: tradeSha,
      Version: '2.0',
    }
  }

  // 獲取付款頁面 URL
  getPaymentUrl(): string {
    return `${this.baseUrl}/MPG/mpg_gateway`
  }

  // 生成付款表單 HTML
  generatePaymentForm(orderData: NewebPayOrderData, autoSubmit: boolean = true): string {
    const params = this.createOrderParams(orderData)
    const paymentUrl = this.getPaymentUrl()

    const formFields = Object.entries(params)
      .map(([key, value]) => `<input type="hidden" name="${key}" value="${value}">`)
      .join('\n')

    const autoSubmitScript = autoSubmit 
      ? '<script>document.getElementById("newebpay-form").submit();</script>'
      : ''

    return `
      <form id="newebpay-form" method="post" action="${paymentUrl}">
        ${formFields}
        ${!autoSubmit ? '<button type="submit">前往付款</button>' : ''}
      </form>
      ${autoSubmitScript}
    `
  }

  // 解密回傳資料
  decryptTradeInfo(tradeInfo: string): any {
    try {
      const decryptedData = this.aesDecrypt(tradeInfo)
      return JSON.parse(decryptedData)
    } catch (error) {
      console.error('Failed to decrypt TradeInfo:', error)
      throw new Error('Invalid TradeInfo')
    }
  }

  // 驗證回傳資料
  verifyTradeInfo(tradeInfo: string, tradeSha: string): boolean {
    try {
      const calculatedSha = this.generateTradeSha(tradeInfo)
      return calculatedSha === tradeSha
    } catch (error) {
      console.error('Failed to verify TradeInfo:', error)
      return false
    }
  }

  // 解析回傳資料
  parseResponse(params: { TradeInfo: string; TradeSha: string }): NewebPayResponse {
    // 驗證簽名
    if (!this.verifyTradeInfo(params.TradeInfo, params.TradeSha)) {
      throw new Error('Invalid TradeSha')
    }

    // 解密資料
    const decryptedData = this.decryptTradeInfo(params.TradeInfo)
    
    return decryptedData as NewebPayResponse
  }

  // 檢查交易是否成功
  isTransactionSuccess(response: NewebPayResponse): boolean {
    return response.status === 'SUCCESS'
  }

  // 查詢訂單狀態
  async queryTradeInfo(merchantOrderNo: string): Promise<any> {
    const postData = {
      MerchantID: this.config.merchantId,
      Version: '1.3',
      RespondType: 'JSON',
      CheckValue: '',
      TimeStamp: Math.floor(Date.now() / 1000),
      MerchantOrderNo: merchantOrderNo,
      Amt: 0, // 查詢時可以為 0
    }

    // 生成 CheckValue
    const checkValueData = `IV=${this.config.hashIV}&Amt=${postData.Amt}&MerchantID=${postData.MerchantID}&MerchantOrderNo=${postData.MerchantOrderNo}&Key=${this.config.hashKey}`
    postData.CheckValue = this.sha256Encrypt(checkValueData)

    const queryUrl = `${this.baseUrl}/API/QueryTradeInfo`

    try {
      const response = await fetch(queryUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams(postData as any).toString(),
      })

      const result = await response.json()
      return result
    } catch (error) {
      console.error('Query trade info error:', error)
      throw error
    }
  }

  // 產生測試訂單
  createTestOrder(amount: number, description: string = '測試訂單'): NewebPayOrderData {
    return {
      merchantOrderNo: this.generateOrderNo(),
      amt: amount,
      itemDesc: description,
      email: 'test@example.com',
      credit: 1, // 啟用信用卡
      webATM: 1, // 啟用 WebATM
      vacc: 1,   // 啟用 ATM 轉帳
      cvs: 1,    // 啟用超商代碼
    }
  }
}

// 工廠函數
export function createNewebPayService(config?: Partial<NewebPayConfig>): NewebPayService {
  const defaultConfig: NewebPayConfig = {
    merchantId: process.env.NEWEBPAY_MERCHANT_ID || '',
    hashKey: process.env.NEWEBPAY_HASH_KEY || '',
    hashIV: process.env.NEWEBPAY_HASH_IV || '',
    returnUrl: process.env.NEWEBPAY_RETURN_URL || '',
    notifyUrl: process.env.NEWEBPAY_NOTIFY_URL || '',
    isProduction: process.env.NODE_ENV === 'production',
    ...config
  }

  return new NewebPayService(defaultConfig)
}

// 常用的付款方式
export const NewebPayPaymentMethods = {
  CREDIT: 'credit',      // 信用卡
  WEBATM: 'webatm',     // WebATM
  VACC: 'vacc',         // ATM 轉帳
  CVS: 'cvs',           // 超商代碼
  BARCODE: 'barcode',   // 超商條碼
  LINEPAY: 'linepay',   // LINE Pay
  UNIONPAY: 'unionpay', // 銀聯卡
} as const

// 錯誤碼對照
export const NewebPayErrorCodes = {
  'SUCCESS': '付款成功',
  'TRA10001': '商店代號錯誤',
  'TRA10002': '交易資料錯誤',
  'TRA10003': '交易金額錯誤',
  'TRA10004': '商品資訊錯誤',
  'TRA10005': '商店訂單編號重複',
  'TRA10006': '付款人信箱格式錯誤',
  'TRA10007': '付款人手機號碼格式錯誤',
  'TRA10008': '商店備註格式錯誤',
  'TRA10009': '回傳網址格式錯誤',
  'TRA10010': '商店取號網址格式錯誤',
  'TRA10011': '付款完成返回商店網址格式錯誤',
} as const

export default NewebPayService
