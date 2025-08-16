'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { Play, Pause, Volume2, VolumeX, Settings, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Slider } from '@/components/ui/slider'
import { Badge } from '@/components/ui/badge'
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { 
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'

interface MetronomeSettings {
  bpm: number
  volume: number
  sound: 'click' | 'beep' | 'wood' | 'digital'
  subdivision: '4/4' | '3/4' | '2/4' | '6/8' | '12/8'
  accentEnabled: boolean
  countInBars: number
}

export function Metronome() {
  const [isPlaying, setIsPlaying] = useState(false)
  const [currentBeat, setCurrentBeat] = useState(0)
  const [settings, setSettings] = useState<MetronomeSettings>({
    bpm: 120,
    volume: 0.7,
    sound: 'click',
    subdivision: '4/4',
    accentEnabled: true,
    countInBars: 1
  })
  const [tapTimes, setTapTimes] = useState<number[]>([])
  const [isCountingIn, setIsCountingIn] = useState(false)
  const [countInBeat, setCountInBeat] = useState(0)

  // WebAudio 相關 refs
  const audioContextRef = useRef<AudioContext | null>(null)
  const nextNoteTimeRef = useRef(0)
  const currentBeatRef = useRef(0)
  const timerIdRef = useRef<number | null>(null)
  const scheduleAheadTime = 25.0 // 25ms 提前排程
  const lookAhead = 25.0 // 25ms 檢查間隔

  // 初始化 AudioContext
  const initAudioContext = useCallback(async () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)()
      
      // 如果 AudioContext 被暫停，恢復它
      if (audioContextRef.current.state === 'suspended') {
        await audioContextRef.current.resume()
      }
    }
  }, [])

  // 載入用戶設定
  useEffect(() => {
    loadUserSettings()
  }, [])

  const loadUserSettings = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data, error } = await supabase
        .from('practice_settings')
        .select('*')
        .eq('user_id', user.id)
        .single()

      if (error && error.code !== 'PGRST116') {
        console.error('Failed to load practice settings:', error)
        return
      }

      if (data) {
        setSettings(prev => ({
          ...prev,
          bpm: data.default_bpm || 120,
          volume: data.metronome_volume || 0.7,
          sound: data.metronome_sound || 'click',
          subdivision: data.subdivision || '4/4',
          accentEnabled: data.accent_enabled ?? true,
          countInBars: data.count_in_bars || 1
        }))
      }
    } catch (error) {
      console.error('Failed to load user settings:', error)
    }
  }

  // 保存用戶設定
  const saveUserSettings = async (newSettings: Partial<MetronomeSettings>) => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { error } = await supabase
        .from('practice_settings')
        .upsert({
          user_id: user.id,
          default_bpm: newSettings.bpm || settings.bpm,
          metronome_volume: newSettings.volume ?? settings.volume,
          metronome_sound: newSettings.sound || settings.sound,
          subdivision: newSettings.subdivision || settings.subdivision,
          accent_enabled: newSettings.accentEnabled ?? settings.accentEnabled,
          count_in_bars: newSettings.countInBars ?? settings.countInBars
        })

      if (error) {
        console.error('Failed to save practice settings:', error)
      }
    } catch (error) {
      console.error('Failed to save user settings:', error)
    }
  }

  // 生成節拍器聲音
  const playSound = useCallback((time: number, isAccent: boolean = false) => {
    if (!audioContextRef.current) return

    const ctx = audioContextRef.current
    const oscillator = ctx.createOscillator()
    const gainNode = ctx.createGain()

    oscillator.connect(gainNode)
    gainNode.connect(ctx.destination)

    // 根據聲音類型設定頻率和波形
    switch (settings.sound) {
      case 'click':
        oscillator.frequency.setValueAtTime(isAccent ? 1000 : 800, time)
        oscillator.type = 'square'
        break
      case 'beep':
        oscillator.frequency.setValueAtTime(isAccent ? 880 : 440, time)
        oscillator.type = 'sine'
        break
      case 'wood':
        oscillator.frequency.setValueAtTime(isAccent ? 200 : 150, time)
        oscillator.type = 'triangle'
        break
      case 'digital':
        oscillator.frequency.setValueAtTime(isAccent ? 1200 : 600, time)
        oscillator.type = 'sawtooth'
        break
    }

    // 音量包絡
    const volume = settings.volume * (isAccent ? 1.0 : 0.7)
    gainNode.gain.setValueAtTime(0, time)
    gainNode.gain.linearRampToValueAtTime(volume, time + 0.01)
    gainNode.gain.exponentialRampToValueAtTime(0.001, time + 0.1)

    oscillator.start(time)
    oscillator.stop(time + 0.1)
  }, [settings.sound, settings.volume])

  // 獲取每小節拍數
  const getBeatsPerBar = useCallback(() => {
    switch (settings.subdivision) {
      case '4/4': return 4
      case '3/4': return 3
      case '2/4': return 2
      case '6/8': return 6
      case '12/8': return 12
      default: return 4
    }
  }, [settings.subdivision])

  // 排程下一個節拍
  const scheduleNote = useCallback((beatNumber: number, time: number, isCountIn: boolean = false) => {
    const beatsPerBar = getBeatsPerBar()
    const isAccent = settings.accentEnabled && (beatNumber % beatsPerBar === 0)
    
    playSound(time, isAccent)

    // 更新 UI 中的當前拍子
    if (isCountIn) {
      setCountInBeat(beatNumber + 1)
    } else {
      setCurrentBeat(beatNumber % beatsPerBar)
    }
  }, [getBeatsPerBar, settings.accentEnabled, playSound])

  // 主要排程器
  const scheduler = useCallback(() => {
    if (!audioContextRef.current) return

    while (nextNoteTimeRef.current < audioContextRef.current.currentTime + scheduleAheadTime / 1000) {
      if (isCountingIn) {
        scheduleNote(countInBeat, nextNoteTimeRef.current, true)
        
        if (countInBeat >= settings.countInBars * getBeatsPerBar() - 1) {
          setIsCountingIn(false)
          setCountInBeat(0)
          currentBeatRef.current = 0
        } else {
          setCountInBeat(prev => prev + 1)
        }
      } else {
        scheduleNote(currentBeatRef.current, nextNoteTimeRef.current)
        currentBeatRef.current++
      }

      // 計算下一個節拍的時間
      const secondsPerBeat = 60.0 / settings.bpm
      nextNoteTimeRef.current += secondsPerBeat
    }

    timerIdRef.current = window.setTimeout(scheduler, lookAhead)
  }, [isCountingIn, countInBeat, settings.countInBars, settings.bpm, getBeatsPerBar, scheduleNote])

  // 開始節拍器
  const start = useCallback(async () => {
    await initAudioContext()
    
    if (!audioContextRef.current) {
      toast.error('無法初始化音頻系統')
      return
    }

    setIsPlaying(true)
    currentBeatRef.current = 0
    nextNoteTimeRef.current = audioContextRef.current.currentTime

    if (settings.countInBars > 0) {
      setIsCountingIn(true)
      setCountInBeat(0)
    }

    scheduler()

    // 追蹤事件
    if (typeof window !== 'undefined' && (window as any).analytics) {
      (window as any).analytics.track('metronome_start', {
        bpm: settings.bpm,
        subdivision: settings.subdivision,
        sound: settings.sound
      })
    }
  }, [initAudioContext, settings, scheduler])

  // 停止節拍器
  const stop = useCallback(() => {
    setIsPlaying(false)
    setIsCountingIn(false)
    setCurrentBeat(0)
    setCountInBeat(0)
    
    if (timerIdRef.current) {
      clearTimeout(timerIdRef.current)
      timerIdRef.current = null
    }

    // 追蹤事件
    if (typeof window !== 'undefined' && (window as any).analytics) {
      (window as any).analytics.track('metronome_stop', {
        bpm: settings.bpm,
        subdivision: settings.subdivision
      })
    }
  }, [settings.bpm, settings.subdivision])

  // 切換播放狀態
  const togglePlay = useCallback(() => {
    if (isPlaying) {
      stop()
    } else {
      start()
    }
  }, [isPlaying, start, stop])

  // Tap Tempo 功能
  const handleTap = useCallback(() => {
    const now = Date.now()
    const newTapTimes = [...tapTimes, now].slice(-4) // 保留最近 4 次點擊
    setTapTimes(newTapTimes)

    if (newTapTimes.length >= 2) {
      const intervals = []
      for (let i = 1; i < newTapTimes.length; i++) {
        intervals.push(newTapTimes[i] - newTapTimes[i - 1])
      }
      
      const avgInterval = intervals.reduce((sum, interval) => sum + interval, 0) / intervals.length
      const newBpm = Math.round(60000 / avgInterval)
      
      if (newBpm >= 30 && newBpm <= 300) {
        const newSettings = { ...settings, bpm: newBpm }
        setSettings(newSettings)
        saveUserSettings({ bpm: newBpm })
      }
    }

    // 清除舊的點擊記錄
    setTimeout(() => {
      setTapTimes(prev => prev.filter(time => now - time < 3000))
    }, 3000)
  }, [tapTimes, settings, saveUserSettings])

  // BPM 調整
  const adjustBpm = useCallback((delta: number) => {
    const newBpm = Math.max(30, Math.min(300, settings.bpm + delta))
    const newSettings = { ...settings, bpm: newBpm }
    setSettings(newSettings)
    saveUserSettings({ bpm: newBpm })
  }, [settings, saveUserSettings])

  // 設定更新
  const updateSetting = useCallback(<K extends keyof MetronomeSettings>(
    key: K,
    value: MetronomeSettings[K]
  ) => {
    const newSettings = { ...settings, [key]: value }
    setSettings(newSettings)
    saveUserSettings({ [key]: value })
  }, [settings, saveUserSettings])

  // 清理
  useEffect(() => {
    return () => {
      if (timerIdRef.current) {
        clearTimeout(timerIdRef.current)
      }
    }
  }, [])

  // 鍵盤快捷鍵
  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return

      switch (e.key) {
        case ' ':
          e.preventDefault()
          togglePlay()
          break
        case 'ArrowUp':
          e.preventDefault()
          adjustBpm(1)
          break
        case 'ArrowDown':
          e.preventDefault()
          adjustBpm(-1)
          break
        case 't':
        case 'T':
          e.preventDefault()
          handleTap()
          break
      }
    }

    window.addEventListener('keydown', handleKeyPress)
    return () => window.removeEventListener('keydown', handleKeyPress)
  }, [togglePlay, adjustBpm, handleTap])

  const beatsPerBar = getBeatsPerBar()

  return (
    <Card className="w-full max-w-md mx-auto bg-gray-900 border-gray-700">
      <CardHeader className="text-center">
        <CardTitle className="flex items-center justify-center space-x-2">
          <span>節拍器</span>
          {isCountingIn && (
            <Badge variant="outline" className="text-yellow-400 border-yellow-400">
              預備 {countInBeat + 1}/{settings.countInBars * beatsPerBar}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      
      <CardContent className="space-y-6">
        {/* BPM 顯示和控制 */}
        <div className="text-center space-y-4">
          <div className="text-6xl font-mono font-bold text-green-400">
            {settings.bpm}
          </div>
          <div className="text-sm text-gray-400">BPM</div>
          
          <div className="flex items-center justify-center space-x-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => adjustBpm(-1)}
              className="w-10 h-10"
            >
              -
            </Button>
            
            <Slider
              value={[settings.bpm]}
              onValueChange={([value]) => updateSetting('bpm', value)}
              min={30}
              max={300}
              step={1}
              className="w-32"
            />
            
            <Button
              variant="outline"
              size="sm"
              onClick={() => adjustBpm(1)}
              className="w-10 h-10"
            >
              +
            </Button>
          </div>
        </div>

        {/* 節拍顯示 */}
        <div className="flex justify-center space-x-2">
          {Array.from({ length: beatsPerBar }, (_, i) => (
            <div
              key={i}
              className={`w-4 h-4 rounded-full border-2 transition-all duration-100 ${
                currentBeat === i
                  ? 'bg-green-400 border-green-400 scale-125'
                  : i === 0 && settings.accentEnabled
                  ? 'border-yellow-400'
                  : 'border-gray-600'
              }`}
            />
          ))}
        </div>

        {/* 控制按鈕 */}
        <div className="flex items-center justify-center space-x-4">
          <Button
            onClick={togglePlay}
            size="lg"
            className={`w-16 h-16 rounded-full ${
              isPlaying 
                ? 'bg-red-500 hover:bg-red-600' 
                : 'bg-green-500 hover:bg-green-600'
            }`}
          >
            {isPlaying ? (
              <Pause className="h-8 w-8" />
            ) : (
              <Play className="h-8 w-8 ml-1" />
            )}
          </Button>

          <Button
            onClick={handleTap}
            variant="outline"
            className="px-6 py-3"
          >
            Tap Tempo
          </Button>

          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="icon">
                <Settings className="h-4 w-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80 bg-gray-800 border-gray-600">
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label>拍號</Label>
                  <Select
                    value={settings.subdivision}
                    onValueChange={(value) => updateSetting('subdivision', value as any)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="4/4">4/4</SelectItem>
                      <SelectItem value="3/4">3/4</SelectItem>
                      <SelectItem value="2/4">2/4</SelectItem>
                      <SelectItem value="6/8">6/8</SelectItem>
                      <SelectItem value="12/8">12/8</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>聲音</Label>
                  <Select
                    value={settings.sound}
                    onValueChange={(value) => updateSetting('sound', value as any)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="click">Click</SelectItem>
                      <SelectItem value="beep">Beep</SelectItem>
                      <SelectItem value="wood">Wood</SelectItem>
                      <SelectItem value="digital">Digital</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>音量</Label>
                  <Slider
                    value={[settings.volume]}
                    onValueChange={([value]) => updateSetting('volume', value)}
                    min={0}
                    max={1}
                    step={0.1}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <Label>重音節拍</Label>
                  <Switch
                    checked={settings.accentEnabled}
                    onCheckedChange={(checked) => updateSetting('accentEnabled', checked)}
                  />
                </div>

                <div className="space-y-2">
                  <Label>預備拍數</Label>
                  <Select
                    value={settings.countInBars.toString()}
                    onValueChange={(value) => updateSetting('countInBars', parseInt(value))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">無預備</SelectItem>
                      <SelectItem value="1">1 小節</SelectItem>
                      <SelectItem value="2">2 小節</SelectItem>
                      <SelectItem value="4">4 小節</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </PopoverContent>
          </Popover>
        </div>

        {/* 快捷鍵提示 */}
        <div className="text-xs text-gray-500 text-center space-y-1">
          <div>空格鍵：播放/暫停</div>
          <div>↑/↓：調整 BPM</div>
          <div>T：Tap Tempo</div>
        </div>
      </CardContent>
    </Card>
  )
}
