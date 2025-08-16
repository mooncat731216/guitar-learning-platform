#!/usr/bin/env tsx

/**
 * 資料庫備份腳本
 * 
 * 功能：
 * 1. 建立完整的資料庫備份
 * 2. 上傳到雲端儲存
 * 3. 清理舊備份
 * 4. 發送備份狀態通知
 * 
 * 使用方式：
 * npm run backup:db
 * npm run backup:db -- --type=schema-only
 * npm run backup:db -- --upload=false
 */

import { exec } from 'child_process'
import { promisify } from 'util'
import { createReadStream, createWriteStream, unlinkSync, statSync } from 'fs'
import { join } from 'path'
import { createGzip } from 'zlib'
import { pipeline } from 'stream'
import { createClient } from '@supabase/supabase-js'

const execAsync = promisify(exec)
const pipelineAsync = promisify(pipeline)

interface BackupOptions {
  type: 'full' | 'schema-only' | 'data-only'
  upload: boolean
  compress: boolean
  cleanup: boolean
  notify: boolean
}

interface BackupResult {
  success: boolean
  filename: string
  size: number
  duration: number
  error?: string
  uploadUrl?: string
}

class DatabaseBackup {
  private supabase: any
  private backupDir: string
  private maxBackups: number = 30 // 保留 30 個備份

  constructor() {
    this.supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    )
    this.backupDir = join(process.cwd(), 'backups')
  }

  async createBackup(options: BackupOptions): Promise<BackupResult> {
    const startTime = Date.now()
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
    const filename = `guitar-platform-${options.type}-${timestamp}.sql`
    const filepath = join(this.backupDir, filename)

    try {
      console.log(`🚀 開始建立 ${options.type} 備份...`)

      // 建立備份目錄
      await this.ensureBackupDir()

      // 執行 pg_dump
      await this.executePgDump(filepath, options.type)

      // 壓縮備份檔案
      let finalFilepath = filepath
      if (options.compress) {
        finalFilepath = await this.compressBackup(filepath)
        unlinkSync(filepath) // 刪除未壓縮的檔案
      }

      const fileSize = statSync(finalFilepath).size
      const duration = Date.now() - startTime

      console.log(`✅ 備份完成: ${finalFilepath}`)
      console.log(`📦 檔案大小: ${this.formatFileSize(fileSize)}`)
      console.log(`⏱️  耗時: ${duration}ms`)

      let uploadUrl: string | undefined

      // 上傳到雲端儲存
      if (options.upload) {
        uploadUrl = await this.uploadBackup(finalFilepath)
      }

      // 清理舊備份
      if (options.cleanup) {
        await this.cleanupOldBackups()
      }

      // 記錄備份事件
      await this.logBackupEvent({
        success: true,
        filename: finalFilepath.split('/').pop()!,
        size: fileSize,
        duration,
        type: options.type,
        uploaded: !!uploadUrl
      })

      // 發送通知
      if (options.notify) {
        await this.sendNotification({
          success: true,
          filename: finalFilepath.split('/').pop()!,
          size: fileSize,
          duration,
          uploadUrl
        })
      }

      return {
        success: true,
        filename: finalFilepath.split('/').pop()!,
        size: fileSize,
        duration,
        uploadUrl
      }

    } catch (error) {
      const duration = Date.now() - startTime
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'

      console.error('❌ 備份失敗:', errorMessage)

      // 記錄失敗事件
      await this.logBackupEvent({
        success: false,
        filename,
        size: 0,
        duration,
        type: options.type,
        error: errorMessage
      })

      // 發送失敗通知
      if (options.notify) {
        await this.sendNotification({
          success: false,
          filename,
          size: 0,
          duration,
          error: errorMessage
        })
      }

      return {
        success: false,
        filename,
        size: 0,
        duration,
        error: errorMessage
      }
    }
  }

  private async ensureBackupDir(): Promise<void> {
    try {
      await execAsync(`mkdir -p ${this.backupDir}`)
    } catch (error) {
      throw new Error(`Failed to create backup directory: ${error}`)
    }
  }

  private async executePgDump(filepath: string, type: string): Promise<void> {
    const dbUrl = process.env.DATABASE_URL
    if (!dbUrl) {
      throw new Error('DATABASE_URL environment variable is required')
    }

    let pgDumpOptions = '--verbose --no-owner --no-privileges'

    switch (type) {
      case 'schema-only':
        pgDumpOptions += ' --schema-only'
        break
      case 'data-only':
        pgDumpOptions += ' --data-only'
        break
      case 'full':
      default:
        // 包含 schema 和 data
        break
    }

    // 排除敏感表格
    const excludeTables = [
      'audit_logs', // 稽核日誌太大，單獨備份
      'events', // 事件日誌太大，單獨備份
    ]

    const excludeOptions = excludeTables
      .map(table => `--exclude-table=${table}`)
      .join(' ')

    const command = `pg_dump ${pgDumpOptions} ${excludeOptions} "${dbUrl}" > "${filepath}"`

    try {
      await execAsync(command, { maxBuffer: 1024 * 1024 * 100 }) // 100MB buffer
    } catch (error) {
      throw new Error(`pg_dump failed: ${error}`)
    }
  }

  private async compressBackup(filepath: string): Promise<string> {
    const compressedPath = `${filepath}.gz`

    await pipelineAsync(
      createReadStream(filepath),
      createGzip({ level: 9 }),
      createWriteStream(compressedPath)
    )

    return compressedPath
  }

  private async uploadBackup(filepath: string): Promise<string> {
    try {
      console.log('📤 上傳備份到雲端儲存...')

      const filename = filepath.split('/').pop()!
      const fileBuffer = createReadStream(filepath)

      // 上傳到 Supabase Storage
      const { data, error } = await this.supabase.storage
        .from('backups')
        .upload(`database/${filename}`, fileBuffer, {
          contentType: 'application/gzip',
          upsert: false
        })

      if (error) {
        throw new Error(`Upload failed: ${error.message}`)
      }

      // 獲取公開 URL
      const { data: urlData } = this.supabase.storage
        .from('backups')
        .getPublicUrl(`database/${filename}`)

      console.log('✅ 備份已上傳到雲端')
      return urlData.publicUrl

    } catch (error) {
      console.error('⚠️ 上傳失敗，備份僅保存在本地:', error)
      throw error
    }
  }

  private async cleanupOldBackups(): Promise<void> {
    try {
      console.log('🧹 清理舊備份...')

      // 列出本地備份檔案
      const { stdout } = await execAsync(`ls -t ${this.backupDir}/*.sql* 2>/dev/null || true`)
      const backupFiles = stdout.trim().split('\n').filter(Boolean)

      // 刪除超過限制的備份
      if (backupFiles.length > this.maxBackups) {
        const filesToDelete = backupFiles.slice(this.maxBackups)
        
        for (const file of filesToDelete) {
          await execAsync(`rm -f "${file}"`)
          console.log(`🗑️ 已刪除舊備份: ${file.split('/').pop()}`)
        }
      }

      // 清理雲端儲存中的舊備份
      await this.cleanupCloudBackups()

    } catch (error) {
      console.error('⚠️ 清理舊備份時發生錯誤:', error)
    }
  }

  private async cleanupCloudBackups(): Promise<void> {
    try {
      const { data: files, error } = await this.supabase.storage
        .from('backups')
        .list('database', {
          limit: 100,
          sortBy: { column: 'created_at', order: 'desc' }
        })

      if (error || !files) return

      // 刪除超過限制的雲端備份
      if (files.length > this.maxBackups) {
        const filesToDelete = files.slice(this.maxBackups)
        
        for (const file of filesToDelete) {
          await this.supabase.storage
            .from('backups')
            .remove([`database/${file.name}`])
          
          console.log(`☁️ 已刪除雲端備份: ${file.name}`)
        }
      }
    } catch (error) {
      console.error('清理雲端備份失敗:', error)
    }
  }

  private async logBackupEvent(event: any): Promise<void> {
    try {
      await this.supabase
        .from('events')
        .insert({
          type: 'database_backup',
          metadata: event
        })
    } catch (error) {
      console.error('記錄備份事件失敗:', error)
    }
  }

  private async sendNotification(result: BackupResult): Promise<void> {
    try {
      // 這裡可以整合 Slack、Discord、Email 等通知服務
      const message = result.success
        ? `✅ 資料庫備份成功\n檔案: ${result.filename}\n大小: ${this.formatFileSize(result.size)}\n耗時: ${result.duration}ms`
        : `❌ 資料庫備份失敗\n錯誤: ${result.error}`

      console.log('📢 通知:', message)

      // 如果有設定 Webhook URL，發送通知
      if (process.env.BACKUP_WEBHOOK_URL) {
        await fetch(process.env.BACKUP_WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: message,
            success: result.success,
            ...result
          })
        })
      }
    } catch (error) {
      console.error('發送通知失敗:', error)
    }
  }

  private formatFileSize(bytes: number): string {
    const units = ['B', 'KB', 'MB', 'GB']
    let size = bytes
    let unitIndex = 0

    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024
      unitIndex++
    }

    return `${size.toFixed(2)} ${units[unitIndex]}`
  }
}

// 主函數
async function main() {
  const args = process.argv.slice(2)
  
  const options: BackupOptions = {
    type: 'full',
    upload: true,
    compress: true,
    cleanup: true,
    notify: true
  }

  // 解析命令列參數
  for (const arg of args) {
    const [key, value] = arg.replace('--', '').split('=')
    
    switch (key) {
      case 'type':
        if (['full', 'schema-only', 'data-only'].includes(value)) {
          options.type = value as any
        }
        break
      case 'upload':
        options.upload = value !== 'false'
        break
      case 'compress':
        options.compress = value !== 'false'
        break
      case 'cleanup':
        options.cleanup = value !== 'false'
        break
      case 'notify':
        options.notify = value !== 'false'
        break
    }
  }

  console.log('🎸 Guitar Learning Platform - 資料庫備份')
  console.log('設定:', options)

  const backup = new DatabaseBackup()
  const result = await backup.createBackup(options)

  if (result.success) {
    console.log('🎉 備份完成！')
    process.exit(0)
  } else {
    console.error('💥 備份失敗！')
    process.exit(1)
  }
}

// 執行主函數
if (require.main === module) {
  main().catch(error => {
    console.error('Unhandled error:', error)
    process.exit(1)
  })
}
