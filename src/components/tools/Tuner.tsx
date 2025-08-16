'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { Mic, MicOff, Settings, Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { 
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { supabase } from '@/lib/supabase'
import { toast } from 'sonner'

interface TunerSettings {
  refA: number // A4 參考頻率
  sensitivity: number // 靈敏度
  notation: 'sharp' | 'flat' // 升降記號偏好
}

interface NoteInfo {
  name: string
  frequency: number
  cents: number
  octave: number
}

// 標準吉他調音（從低音弦到高音弦）
const GUITAR_TUNING = [
  { name: 'E', frequency: 82.41, octave: 2 },  // 6弦
  { name: 'A', frequency: 110.00, octave: 2 }, // 5弦
  { name: 'D', frequency: 146.83, octave: 3 }, // 4弦
  { name: 'G', frequency: 196.00, octave: 3 }, // 3弦
  { name: 'B', frequency: 246.94, octave: 3 }, // 2弦
  { name: 'E', frequency: 329.63, octave: 4 }  // 1弦
]

export function Tuner() {
  const [isListening, setIsListening] = useState(false)
  const [currentNote, setCurrentNote] = useState<NoteInfo | null>(null)
  const [frequency, setFrequency] = useState(0)
  const [volume, setVolume] = useState(0)
  const [settings, setSettings] = useState<TunerSettings>({
    refA: 440,
    sensitivity: 0.8,
    notation: 'sharp'
  })

  // Audio 相關 refs
  const audioContextRef = useRef<AudioContext | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const microphoneRef = useRef<MediaStreamAudioSourceNode | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const animationFrameRef = useRef<number | null>(null)
  const bufferRef = useRef<Float32Array | null>(null)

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
        .select('tuner_ref_a, tuner_sensitivity, tuner_notation')
        .eq('user_id', user.id)
        .single()

      if (error && error.code !== 'PGRST116') {
        console.error('Failed to load tuner settings:', error)
        return
      }

      if (data) {
        setSettings(prev => ({
          ...prev,
          refA: data.tuner_ref_a || 440,
          sensitivity: data.tuner_sensitivity || 0.8,
          notation: data.tuner_notation || 'sharp'
        }))
      }
    } catch (error) {
      console.error('Failed to load user settings:', error)
    }
  }

  // 保存用戶設定
  const saveUserSettings = async (newSettings: Partial<TunerSettings>) => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { error } = await supabase
        .from('practice_settings')
        .upsert({
          user_id: user.id,
          tuner_ref_a: newSettings.refA || settings.refA,
          tuner_sensitivity: newSettings.sensitivity ?? settings.sensitivity,
          tuner_notation: newSettings.notation || settings.notation
        })

      if (error) {
        console.error('Failed to save tuner settings:', error)
      }
    } catch (error) {
      console.error('Failed to save user settings:', error)
    }
  }

  // 頻率轉音名
  const frequencyToNote = useCallback((freq: number): NoteInfo => {
    const A4 = settings.refA
    const C0 = A4 * Math.pow(2, -4.75) // C0 頻率
    
    if (freq <= 0) {
      return { name: '--', frequency: 0, cents: 0, octave: 0 }
    }

    const h = Math.round(12 * Math.log2(freq / C0))
    const octave = Math.floor(h / 12)
    const n = h % 12

    const noteNames = settings.notation === 'sharp' 
      ? ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
      : ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']

    const noteName = noteNames[n]
    const targetFreq = C0 * Math.pow(2, h / 12)
    const cents = Math.round(1200 * Math.log2(freq / targetFreq))

    return {
      name: noteName,
      frequency: targetFreq,
      cents,
      octave
    }
  }, [settings.refA, settings.notation])

  // 自相關法檢測基頻
  const detectPitch = useCallback((buffer: Float32Array, sampleRate: number): number => {
    const bufferSize = buffer.length
    const minPeriod = Math.floor(sampleRate / 800) // 最高 800Hz
    const maxPeriod = Math.floor(sampleRate / 80)  // 最低 80Hz
    
    let bestCorrelation = 0
    let bestPeriod = 0

    // 自相關計算
    for (let period = minPeriod; period < maxPeriod; period++) {
      let correlation = 0
      
      for (let i = 0; i < bufferSize - period; i++) {
        correlation += buffer[i] * buffer[i + period]
      }
      
      correlation = correlation / (bufferSize - period)
      
      if (correlation > bestCorrelation) {
        bestCorrelation = bestCorrelation
        bestPeriod = period
      }
    }

    // 如果相關性太低，認為沒有檢測到音調
    if (bestCorrelation < 0.01) {
      return 0
    }

    return sampleRate / bestPeriod
  }, [])

  // 分析音頻
  const analyzeAudio = useCallback(() => {
    if (!analyserRef.current || !bufferRef.current) return

    const analyser = analyserRef.current
    const buffer = bufferRef.current
    
    analyser.getFloatTimeDomainData(buffer)

    // 計算音量 (RMS)
    let sum = 0
    for (let i = 0; i < buffer.length; i++) {
      sum += buffer[i] * buffer[i]
    }
    const rms = Math.sqrt(sum / buffer.length)
    const volumeLevel = Math.min(100, rms * 1000)
    setVolume(volumeLevel)

    // 只有在音量足夠時才檢測音調
    if (volumeLevel > settings.sensitivity * 10) {
      const detectedFreq = detectPitch(buffer, audioContextRef.current!.sampleRate)
      
      if (detectedFreq > 0) {
        setFrequency(detectedFreq)
        setCurrentNote(frequencyToNote(detectedFreq))
      } else {
        setCurrentNote(null)
      }
    } else {
      setCurrentNote(null)
      setFrequency(0)
    }

    animationFrameRef.current = requestAnimationFrame(analyzeAudio)
  }, [settings.sensitivity, detectPitch, frequencyToNote])

  // 開始監聽
  const startListening = useCallback(async () => {
    try {
      // 初始化 AudioContext
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)()
      }

      const audioContext = audioContextRef.current
      
      if (audioContext.state === 'suspended') {
        await audioContext.resume()
      }

      // 請求麥克風權限
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false
        }
      })

      streamRef.current = stream

      // 創建音頻節點
      const microphone = audioContext.createMediaStreamSource(stream)
      const analyser = audioContext.createAnalyser()
      
      analyser.fftSize = 4096
      analyser.smoothingTimeConstant = 0.8
      
      microphone.connect(analyser)
      
      microphoneRef.current = microphone
      analyserRef.current = analyser
      bufferRef.current = new Float32Array(analyser.fftSize)

      setIsListening(true)
      analyzeAudio()

      // 追蹤事件
      if (typeof window !== 'undefined' && (window as any).analytics) {
        (window as any).analytics.track('tuner_open', {
          ref_a: settings.refA,
          sensitivity: settings.sensitivity
        })
      }

    } catch (error) {
      console.error('Failed to start tuner:', error)
      toast.error('無法存取麥克風，請檢查權限設定')
    }
  }, [settings.refA, settings.sensitivity, analyzeAudio])

  // 停止監聽
  const stopListening = useCallback(() => {
    setIsListening(false)
    setCurrentNote(null)
    setFrequency(0)
    setVolume(0)

    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current)
      animationFrameRef.current = null
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }

    if (microphoneRef.current) {
      microphoneRef.current.disconnect()
      microphoneRef.current = null
    }

    analyserRef.current = null
    bufferRef.current = null
  }, [])

  // 切換監聽狀態
  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening()
    } else {
      startListening()
    }
  }, [isListening, startListening, stopListening])

  // 設定更新
  const updateSetting = useCallback(<K extends keyof TunerSettings>(
    key: K,
    value: TunerSettings[K]
  ) => {
    const newSettings = { ...settings, [key]: value }
    setSettings(newSettings)
    saveUserSettings({ [key]: value })
  }, [settings, saveUserSettings])

  // 獲取調音指示
  const getTuningIndicator = useCallback(() => {
    if (!currentNote || currentNote.cents === 0) {
      return { color: 'gray', text: '調音中...', progress: 50 }
    }

    const cents = currentNote.cents
    const absents = Math.abs(cents)

    if (absents <= 5) {
      return { color: 'green', text: '準確！', progress: 50 }
    } else if (absents <= 15) {
      return { 
        color: 'yellow', 
        text: cents > 0 ? '偏高' : '偏低',
        progress: 50 + (cents / 50) * 25
      }
    } else {
      return { 
        color: 'red', 
        text: cents > 0 ? '太高' : '太低',
        progress: Math.max(0, Math.min(100, 50 + (cents / 50) * 50))
      }
    }
  }, [currentNote])

  // 檢查是否為標準吉他調音
  const getGuitarStringMatch = useCallback(() => {
    if (!currentNote) return null

    return GUITAR_TUNING.find(string => {
      const targetNote = frequencyToNote(string.frequency)
      return targetNote.name === currentNote.name && 
             Math.abs(currentNote.frequency - string.frequency) < 10
    })
  }, [currentNote, frequencyToNote])

  // 清理
  useEffect(() => {
    return () => {
      stopListening()
    }
  }, [stopListening])

  const tuningIndicator = getTuningIndicator()
  const guitarString = getGuitarStringMatch()

  return (
    <Card className="w-full max-w-md mx-auto bg-gray-900 border-gray-700">
      <CardHeader className="text-center">
        <CardTitle className="flex items-center justify-center space-x-2">
          <span>調音器</span>
          {isListening && (
            <Badge variant="outline" className="text-green-400 border-green-400">
              監聽中
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      
      <CardContent className="space-y-6">
        {/* 音名顯示 */}
        <div className="text-center space-y-2">
          <div className="text-6xl font-mono font-bold text-white">
            {currentNote?.name || '--'}
          </div>
          {currentNote && (
            <div className="text-lg text-gray-400">
              {currentNote.octave}
            </div>
          )}
          
          {guitarString && (
            <Badge className="bg-blue-500">
              吉他 {GUITAR_TUNING.indexOf(guitarString) + 1} 弦
            </Badge>
          )}
        </div>

        {/* 頻率顯示 */}
        <div className="text-center space-y-1">
          <div className="text-2xl font-mono">
            {frequency > 0 ? `${frequency.toFixed(1)} Hz` : '-- Hz'}
          </div>
          {currentNote && currentNote.cents !== 0 && (
            <div className={`text-sm font-medium ${
              Math.abs(currentNote.cents) <= 5 ? 'text-green-400' :
              Math.abs(currentNote.cents) <= 15 ? 'text-yellow-400' : 'text-red-400'
            }`}>
              {currentNote.cents > 0 ? '+' : ''}{currentNote.cents} cents
            </div>
          )}
        </div>

        {/* 調音指示器 */}
        <div className="space-y-2">
          <div className="flex justify-between text-sm text-gray-400">
            <span>低</span>
            <span className={`font-medium ${
              tuningIndicator.color === 'green' ? 'text-green-400' :
              tuningIndicator.color === 'yellow' ? 'text-yellow-400' : 'text-red-400'
            }`}>
              {tuningIndicator.text}
            </span>
            <span>高</span>
          </div>
          
          <div className="relative">
            <Progress 
              value={tuningIndicator.progress} 
              className="h-3"
            />
            <div className="absolute top-0 left-1/2 transform -translate-x-0.5 w-1 h-3 bg-white opacity-50" />
          </div>
        </div>

        {/* 音量指示 */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm text-gray-400">
            <div className="flex items-center space-x-1">
              <Volume2 className="h-4 w-4" />
              <span>音量</span>
            </div>
            <span>{Math.round(volume)}%</span>
          </div>
          <Progress value={volume} className="h-2" />
        </div>

        {/* 標準吉他調音參考 */}
        <div className="space-y-2">
          <div className="text-sm text-gray-400 text-center">標準調音</div>
          <div className="grid grid-cols-6 gap-1">
            {GUITAR_TUNING.map((string, index) => {
              const stringNote = frequencyToNote(string.frequency)
              const isActive = currentNote && 
                               stringNote.name === currentNote.name &&
                               Math.abs(currentNote.frequency - string.frequency) < 20
              
              return (
                <div
                  key={index}
                  className={`text-center p-2 rounded text-sm font-medium transition-colors ${
                    isActive 
                      ? 'bg-green-500 text-white' 
                      : 'bg-gray-700 text-gray-300'
                  }`}
                >
                  <div>{stringNote.name}</div>
                  <div className="text-xs">{6 - index}弦</div>
                </div>
              )
            })}
          </div>
        </div>

        {/* 控制按鈕 */}
        <div className="flex items-center justify-center space-x-4">
          <Button
            onClick={toggleListening}
            size="lg"
            className={`w-16 h-16 rounded-full ${
              isListening 
                ? 'bg-red-500 hover:bg-red-600' 
                : 'bg-green-500 hover:bg-green-600'
            }`}
          >
            {isListening ? (
              <MicOff className="h-8 w-8" />
            ) : (
              <Mic className="h-8 w-8" />
            )}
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
                  <Label>A4 參考頻率 (Hz)</Label>
                  <Slider
                    value={[settings.refA]}
                    onValueChange={([value]) => updateSetting('refA', value)}
                    min={415}
                    max={466}
                    step={1}
                  />
                  <div className="text-sm text-gray-400 text-center">
                    {settings.refA} Hz
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>靈敏度</Label>
                  <Slider
                    value={[settings.sensitivity]}
                    onValueChange={([value]) => updateSetting('sensitivity', value)}
                    min={0.1}
                    max={1.0}
                    step={0.1}
                  />
                  <div className="text-sm text-gray-400 text-center">
                    {Math.round(settings.sensitivity * 100)}%
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>音名記號</Label>
                  <Select
                    value={settings.notation}
                    onValueChange={(value) => updateSetting('notation', value as any)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="sharp">升記號 (#)</SelectItem>
                      <SelectItem value="flat">降記號 (♭)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </PopoverContent>
          </Popover>
        </div>

        {/* 使用提示 */}
        <div className="text-xs text-gray-500 text-center space-y-1">
          <div>將樂器靠近麥克風，彈奏單音</div>
          <div>綠色表示音準正確（±5 cents）</div>
        </div>
      </CardContent>
    </Card>
  )
}
