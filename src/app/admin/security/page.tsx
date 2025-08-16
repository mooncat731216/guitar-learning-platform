'use client'

import { useState, useEffect } from 'react'
import { Shield, Users, Monitor, AlertTriangle, Ban, Eye, Trash2, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { supabase } from '@/lib/supabase'

interface PlaybackSession {
  id: string
  user_id: string
  device_hash: string
  device_info: any
  ip_address: string
  user_agent: string
  created_at: string
  last_seen_at: string
  revoked: boolean
  user: {
    email: string
    profiles: {
      username: string | null
      full_name: string | null
    }
  }
}

interface BlacklistItem {
  id: number
  type: string
  value: string
  reason: string | null
  severity: string
  is_active: boolean
  created_at: string
}

interface TrustScoreUser {
  id: string
  email: string
  username: string | null
  full_name: string | null
  trust_score: number
  trust_updated_at: string
}

export default function AdminSecurityPage() {
  const [activeTab, setActiveTab] = useState<'sessions' | 'blacklist' | 'trust'>('sessions')
  const [sessions, setSessions] = useState<PlaybackSession[]>([])
  const [blacklist, setBlacklist] = useState<BlacklistItem[]>([])
  const [trustUsers, setTrustUsers] = useState<TrustScoreUser[]>([])
  const [isLoading, setIsLoading] = useState(true)
  
  // 新增黑名單項目的狀態
  const [newBlacklistType, setNewBlacklistType] = useState('keyword')
  const [newBlacklistValue, setNewBlacklistValue] = useState('')
  const [newBlacklistReason, setNewBlacklistReason] = useState('')
  const [newBlacklistSeverity, setNewBlacklistSeverity] = useState('medium')

  useEffect(() => {
    loadData()
  }, [activeTab])

  const loadData = async () => {
    setIsLoading(true)
    try {
      if (activeTab === 'sessions') {
        await loadPlaybackSessions()
      } else if (activeTab === 'blacklist') {
        await loadBlacklist()
      } else if (activeTab === 'trust') {
        await loadTrustScores()
      }
    } catch (error) {
      console.error('Failed to load data:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const loadPlaybackSessions = async () => {
    const { data, error } = await supabase
      .from('playback_sessions')
      .select(`
        *,
        user:auth.users(
          email,
          profiles(username, full_name)
        )
      `)
      .order('last_seen_at', { ascending: false })
      .limit(50)

    if (error) {
      console.error('Failed to load sessions:', error)
    } else {
      setSessions(data || [])
    }
  }

  const loadBlacklist = async () => {
    const { data, error } = await supabase
      .from('moderation_blacklist')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Failed to load blacklist:', error)
    } else {
      setBlacklist(data || [])
    }
  }

  const loadTrustScores = async () => {
    const { data, error } = await supabase
      .from('profiles')
      .select(`
        id,
        username,
        full_name,
        trust_score,
        trust_updated_at,
        user:auth.users(email)
      `)
      .order('trust_score', { ascending: true })
      .limit(100)

    if (error) {
      console.error('Failed to load trust scores:', error)
    } else {
      setTrustUsers(data?.map(user => ({
        ...user,
        email: user.user?.email || 'Unknown'
      })) || [])
    }
  }

  const revokeSession = async (sessionId: string) => {
    try {
      const { error } = await supabase
        .from('playback_sessions')
        .update({
          revoked: true,
          revoked_at: new Date().toISOString(),
          revoked_reason: 'admin_revoked'
        })
        .eq('id', sessionId)

      if (error) throw error

      setSessions(prev => prev.map(session => 
        session.id === sessionId 
          ? { ...session, revoked: true }
          : session
      ))
    } catch (error) {
      console.error('Failed to revoke session:', error)
    }
  }

  const addBlacklistItem = async () => {
    if (!newBlacklistValue.trim()) return

    try {
      const { data, error } = await supabase
        .from('moderation_blacklist')
        .insert({
          type: newBlacklistType,
          value: newBlacklistValue.trim(),
          reason: newBlacklistReason.trim() || null,
          severity: newBlacklistSeverity
        })
        .select()
        .single()

      if (error) throw error

      setBlacklist(prev => [data, ...prev])
      setNewBlacklistValue('')
      setNewBlacklistReason('')
    } catch (error) {
      console.error('Failed to add blacklist item:', error)
    }
  }

  const toggleBlacklistItem = async (id: number, isActive: boolean) => {
    try {
      const { error } = await supabase
        .from('moderation_blacklist')
        .update({ is_active: !isActive })
        .eq('id', id)

      if (error) throw error

      setBlacklist(prev => prev.map(item => 
        item.id === id 
          ? { ...item, is_active: !isActive }
          : item
      ))
    } catch (error) {
      console.error('Failed to toggle blacklist item:', error)
    }
  }

  const updateTrustScore = async (userId: string, delta: number, reason: string) => {
    try {
      const { error } = await supabase.rpc('update_trust_score', {
        p_user_id: userId,
        p_delta: delta,
        p_reason: reason
      })

      if (error) throw error

      // 重新載入信任分數
      await loadTrustScores()
    } catch (error) {
      console.error('Failed to update trust score:', error)
    }
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleString('zh-TW')
  }

  const getDeviceInfo = (deviceInfo: any) => {
    if (!deviceInfo) return 'Unknown'
    return `${deviceInfo.platform || 'Unknown'} - ${deviceInfo.screen || 'Unknown'}`
  }

  const getTrustLevel = (score: number) => {
    if (score >= 80) return { label: '很高', color: 'bg-green-500' }
    if (score >= 60) return { label: '高', color: 'bg-blue-500' }
    if (score >= 40) return { label: '中等', color: 'bg-yellow-500' }
    if (score >= 20) return { label: '低', color: 'bg-orange-500' }
    return { label: '很低', color: 'bg-red-500' }
  }

  return (
    <div className="container mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white mb-2 flex items-center">
          <Shield className="h-8 w-8 mr-3 text-red-500" />
          安全管理中心
        </h1>
        <p className="text-gray-400">
          管理播放會話、黑名單和用戶信任分數
        </p>
      </div>

      {/* Tabs */}
      <div className="mb-6">
        <div className="flex space-x-1 bg-gray-800 p-1 rounded-lg w-fit">
          <Button
            variant={activeTab === 'sessions' ? 'default' : 'ghost'}
            onClick={() => setActiveTab('sessions')}
            className={`${
              activeTab === 'sessions' 
                ? 'bg-red-500 text-white' 
                : 'text-gray-400 hover:text-white hover:bg-gray-700'
            }`}
          >
            <Monitor className="h-4 w-4 mr-2" />
            播放會話
          </Button>
          <Button
            variant={activeTab === 'blacklist' ? 'default' : 'ghost'}
            onClick={() => setActiveTab('blacklist')}
            className={`${
              activeTab === 'blacklist' 
                ? 'bg-red-500 text-white' 
                : 'text-gray-400 hover:text-white hover:bg-gray-700'
            }`}
          >
            <Ban className="h-4 w-4 mr-2" />
            黑名單管理
          </Button>
          <Button
            variant={activeTab === 'trust' ? 'default' : 'ghost'}
            onClick={() => setActiveTab('trust')}
            className={`${
              activeTab === 'trust' 
                ? 'bg-red-500 text-white' 
                : 'text-gray-400 hover:text-white hover:bg-gray-700'
            }`}
          >
            <Users className="h-4 w-4 mr-2" />
            信任分數
          </Button>
        </div>
      </div>

      {/* Loading */}
      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-red-500"></div>
        </div>
      )}

      {/* Playback Sessions Tab */}
      {!isLoading && activeTab === 'sessions' && (
        <div className="space-y-4">
          <Card className="bg-gray-900 border-gray-700">
            <CardHeader>
              <CardTitle className="text-white">活躍播放會話</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {sessions.map((session) => (
                  <div key={session.id} className={`p-4 rounded-lg border ${
                    session.revoked ? 'bg-gray-800 border-gray-600' : 'bg-gray-800 border-green-500/30'
                  }`}>
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <div className="flex items-center space-x-2 mb-2">
                          <span className="font-medium text-white">
                            {session.user?.profiles?.username || session.user?.profiles?.full_name || session.user?.email}
                          </span>
                          <Badge className={session.revoked ? 'bg-red-500/20 text-red-400' : 'bg-green-500/20 text-green-400'}>
                            {session.revoked ? '已撤銷' : '活躍'}
                          </Badge>
                        </div>
                        <div className="text-sm text-gray-400 space-y-1">
                          <div>設備: {getDeviceInfo(session.device_info)}</div>
                          <div>IP: {session.ip_address}</div>
                          <div>最後活動: {formatDate(session.last_seen_at)}</div>
                          <div>建立時間: {formatDate(session.created_at)}</div>
                        </div>
                      </div>
                      {!session.revoked && (
                        <Button
                          size="sm"
                          onClick={() => revokeSession(session.id)}
                          className="bg-red-500 hover:bg-red-600 text-white"
                        >
                          <Ban className="h-4 w-4 mr-1" />
                          撤銷
                        </Button>
                      )}
                    </div>
                  </div>
                ))}

                {sessions.length === 0 && (
                  <div className="text-center py-8 text-gray-500">
                    沒有找到播放會話
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Blacklist Tab */}
      {!isLoading && activeTab === 'blacklist' && (
        <div className="space-y-6">
          {/* Add New Item */}
          <Card className="bg-gray-900 border-gray-700">
            <CardHeader>
              <CardTitle className="text-white">新增黑名單項目</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <select
                  value={newBlacklistType}
                  onChange={(e) => setNewBlacklistType(e.target.value)}
                  className="px-3 py-2 bg-gray-800 border border-gray-600 rounded text-white"
                >
                  <option value="keyword">關鍵詞</option>
                  <option value="user">用戶</option>
                  <option value="ip">IP地址</option>
                  <option value="domain">域名</option>
                </select>
                
                <Input
                  placeholder="值"
                  value={newBlacklistValue}
                  onChange={(e) => setNewBlacklistValue(e.target.value)}
                  className="bg-gray-800 border-gray-600 text-white"
                />
                
                <select
                  value={newBlacklistSeverity}
                  onChange={(e) => setNewBlacklistSeverity(e.target.value)}
                  className="px-3 py-2 bg-gray-800 border border-gray-600 rounded text-white"
                >
                  <option value="low">低</option>
                  <option value="medium">中</option>
                  <option value="high">高</option>
                </select>
                
                <Button
                  onClick={addBlacklistItem}
                  disabled={!newBlacklistValue.trim()}
                  className="bg-red-500 hover:bg-red-600 text-white"
                >
                  <Plus className="h-4 w-4 mr-1" />
                  新增
                </Button>
              </div>
              
              <Input
                placeholder="原因（可選）"
                value={newBlacklistReason}
                onChange={(e) => setNewBlacklistReason(e.target.value)}
                className="bg-gray-800 border-gray-600 text-white"
              />
            </CardContent>
          </Card>

          {/* Blacklist Items */}
          <Card className="bg-gray-900 border-gray-700">
            <CardHeader>
              <CardTitle className="text-white">黑名單項目</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {blacklist.map((item) => (
                  <div key={item.id} className="flex items-center justify-between p-3 bg-gray-800 rounded">
                    <div className="flex-1">
                      <div className="flex items-center space-x-2 mb-1">
                        <Badge variant="outline" className="border-gray-600 text-gray-400">
                          {item.type}
                        </Badge>
                        <span className="font-medium text-white">{item.value}</span>
                        <Badge className={`${
                          item.severity === 'high' ? 'bg-red-500/20 text-red-400' :
                          item.severity === 'medium' ? 'bg-yellow-500/20 text-yellow-400' :
                          'bg-gray-500/20 text-gray-400'
                        }`}>
                          {item.severity}
                        </Badge>
                        <Badge className={item.is_active ? 'bg-green-500/20 text-green-400' : 'bg-gray-500/20 text-gray-400'}>
                          {item.is_active ? '啟用' : '停用'}
                        </Badge>
                      </div>
                      {item.reason && (
                        <div className="text-sm text-gray-400">{item.reason}</div>
                      )}
                    </div>
                    <Button
                      size="sm"
                      onClick={() => toggleBlacklistItem(item.id, item.is_active)}
                      className={item.is_active ? 'bg-gray-600 hover:bg-gray-700' : 'bg-green-600 hover:bg-green-700'}
                    >
                      {item.is_active ? '停用' : '啟用'}
                    </Button>
                  </div>
                ))}

                {blacklist.length === 0 && (
                  <div className="text-center py-8 text-gray-500">
                    沒有黑名單項目
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Trust Scores Tab */}
      {!isLoading && activeTab === 'trust' && (
        <Card className="bg-gray-900 border-gray-700">
          <CardHeader>
            <CardTitle className="text-white">用戶信任分數</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {trustUsers.map((user) => {
                const trustLevel = getTrustLevel(user.trust_score)
                return (
                  <div key={user.id} className="flex items-center justify-between p-3 bg-gray-800 rounded">
                    <div className="flex-1">
                      <div className="flex items-center space-x-2 mb-1">
                        <span className="font-medium text-white">
                          {user.username || user.full_name || user.email}
                        </span>
                        <Badge className={`${trustLevel.color}/20 text-white`}>
                          {user.trust_score} - {trustLevel.label}
                        </Badge>
                      </div>
                      <div className="text-sm text-gray-400">
                        更新時間: {formatDate(user.trust_updated_at)}
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Button
                        size="sm"
                        onClick={() => updateTrustScore(user.id, -10, 'admin_decrease')}
                        className="bg-red-500 hover:bg-red-600 text-white"
                      >
                        -10
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => updateTrustScore(user.id, 10, 'admin_increase')}
                        className="bg-green-500 hover:bg-green-600 text-white"
                      >
                        +10
                      </Button>
                    </div>
                  </div>
                )
              })}

              {trustUsers.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  沒有用戶資料
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
