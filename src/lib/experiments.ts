import { supabase } from './supabase'

export interface Experiment {
  id: string
  name: string
  description?: string
  variants: Record<string, any>
  trafficAllocation: number
  isActive: boolean
  startDate?: string
  endDate?: string
}

export interface ExperimentVariant {
  name: string
  config: any
}

// 獲取實驗變體
export async function getExperimentVariant(
  experimentId: string,
  userId?: string,
  sessionId?: string
): Promise<string> {
  try {
    // 如果沒有用戶ID，使用會話ID
    const identifier = userId || sessionId || generateSessionId()

    const { data, error } = await supabase.rpc('assign_experiment_variant', {
      p_user_id: userId || null,
      p_session_id: sessionId || identifier,
      p_experiment_id: experimentId,
    })

    if (error) {
      console.error('Failed to get experiment variant:', error)
      return 'control'
    }

    return data || 'control'
  } catch (error) {
    console.error('Experiment variant error:', error)
    return 'control'
  }
}

// 記錄實驗事件
export async function trackExperimentEvent(
  experimentId: string,
  variant: string,
  eventName: string,
  eventData: any = {},
  userId?: string,
  sessionId?: string
) {
  try {
    await supabase.from('experiment_events').insert({
      user_id: userId || null,
      session_id: sessionId || generateSessionId(),
      experiment_id: experimentId,
      variant,
      event_name: eventName,
      event_data: eventData,
    })
  } catch (error) {
    console.error('Failed to track experiment event:', error)
  }
}

// 生成會話ID
function generateSessionId(): string {
  if (typeof window !== 'undefined') {
    let sessionId = sessionStorage.getItem('experiment_session_id')
    if (!sessionId) {
      sessionId = Math.random().toString(36).substring(2, 15) + 
                  Math.random().toString(36).substring(2, 15)
      sessionStorage.setItem('experiment_session_id', sessionId)
    }
    return sessionId
  }
  return 'server_' + Math.random().toString(36).substring(2, 15)
}

// React Hook for A/B Testing
export function useExperiment(experimentId: string, defaultVariant: string = 'control') {
  const [variant, setVariant] = useState(defaultVariant)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    async function loadVariant() {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        const sessionId = generateSessionId()
        
        const assignedVariant = await getExperimentVariant(
          experimentId,
          user?.id,
          sessionId
        )
        
        setVariant(assignedVariant)
      } catch (error) {
        console.error('Failed to load experiment variant:', error)
        setVariant(defaultVariant)
      } finally {
        setIsLoading(false)
      }
    }

    loadVariant()
  }, [experimentId, defaultVariant])

  const track = useCallback((eventName: string, eventData: any = {}) => {
    trackExperimentEvent(experimentId, variant, eventName, eventData)
  }, [experimentId, variant])

  return { variant, isLoading, track }
}

// 預定義實驗配置
export const EXPERIMENTS = {
  PRICING_PAGE_TEST: {
    id: 'pricing_page_test',
    variants: {
      control: {
        name: '原版',
        ctaColor: 'bg-green-500',
        emphasis: 'features',
        layout: 'standard',
      },
      variant_a: {
        name: '強調價差',
        ctaColor: 'bg-red-500',
        emphasis: 'savings',
        layout: 'comparison',
      },
      variant_b: {
        name: '功能列表',
        ctaColor: 'bg-blue-500',
        emphasis: 'benefits',
        layout: 'detailed',
      },
    },
  },
  ONBOARDING_FLOW: {
    id: 'onboarding_flow_test',
    variants: {
      control: {
        name: '標準流程',
        steps: ['welcome', 'profile', 'preferences', 'first_course'],
        skipable: false,
      },
      variant_a: {
        name: '簡化流程',
        steps: ['welcome', 'first_course'],
        skipable: true,
      },
    },
  },
  CTA_BUTTON_TEST: {
    id: 'cta_button_test',
    variants: {
      control: {
        name: '開始學習',
        color: 'green',
        size: 'medium',
      },
      variant_a: {
        name: '立即體驗',
        color: 'blue',
        size: 'large',
      },
      variant_b: {
        name: '免費試用',
        color: 'orange',
        size: 'medium',
      },
    },
  },
}

// 實驗管理工具
export class ExperimentManager {
  private experiments: Map<string, Experiment> = new Map()

  async loadExperiments() {
    try {
      const { data, error } = await supabase
        .from('experiments')
        .select('*')
        .eq('is_active', true)

      if (error) throw error

      this.experiments.clear()
      data?.forEach((exp) => {
        this.experiments.set(exp.id, exp)
      })
    } catch (error) {
      console.error('Failed to load experiments:', error)
    }
  }

  getExperiment(id: string): Experiment | null {
    return this.experiments.get(id) || null
  }

  async createExperiment(experiment: Omit<Experiment, 'isActive'>) {
    try {
      const { data, error } = await supabase
        .from('experiments')
        .insert({
          id: experiment.id,
          name: experiment.name,
          description: experiment.description,
          variants: experiment.variants,
          traffic_allocation: experiment.trafficAllocation,
          start_date: experiment.startDate,
          end_date: experiment.endDate,
          is_active: true,
        })
        .select()
        .single()

      if (error) throw error

      this.experiments.set(data.id, data)
      return data
    } catch (error) {
      console.error('Failed to create experiment:', error)
      throw error
    }
  }

  async updateExperiment(id: string, updates: Partial<Experiment>) {
    try {
      const { data, error } = await supabase
        .from('experiments')
        .update({
          name: updates.name,
          description: updates.description,
          variants: updates.variants,
          traffic_allocation: updates.trafficAllocation,
          is_active: updates.isActive,
          end_date: updates.endDate,
        })
        .eq('id', id)
        .select()
        .single()

      if (error) throw error

      this.experiments.set(id, data)
      return data
    } catch (error) {
      console.error('Failed to update experiment:', error)
      throw error
    }
  }

  async getExperimentStats(experimentId: string) {
    try {
      // 獲取曝光數據
      const { data: exposures, error: exposuresError } = await supabase
        .from('experiment_exposures')
        .select('variant')
        .eq('experiment_id', experimentId)

      if (exposuresError) throw exposuresError

      // 獲取事件數據
      const { data: events, error: eventsError } = await supabase
        .from('experiment_events')
        .select('variant, event_name, event_data')
        .eq('experiment_id', experimentId)

      if (eventsError) throw eventsError

      // 計算統計
      const stats = {
        totalExposures: exposures?.length || 0,
        variantStats: {} as Record<string, any>,
      }

      // 按變體分組統計
      const variantGroups = exposures?.reduce((acc, exp) => {
        acc[exp.variant] = (acc[exp.variant] || 0) + 1
        return acc
      }, {} as Record<string, number>) || {}

      const variantEvents = events?.reduce((acc, event) => {
        if (!acc[event.variant]) {
          acc[event.variant] = {}
        }
        acc[event.variant][event.event_name] = (acc[event.variant][event.event_name] || 0) + 1
        return acc
      }, {} as Record<string, Record<string, number>>) || {}

      Object.keys(variantGroups).forEach((variant) => {
        const exposureCount = variantGroups[variant]
        const eventCounts = variantEvents[variant] || {}
        
        stats.variantStats[variant] = {
          exposures: exposureCount,
          events: eventCounts,
          conversionRate: eventCounts.conversion ? 
            (eventCounts.conversion / exposureCount * 100).toFixed(2) : '0.00',
        }
      })

      return stats
    } catch (error) {
      console.error('Failed to get experiment stats:', error)
      return {
        totalExposures: 0,
        variantStats: {},
      }
    }
  }
}

// 全局實驗管理器實例
export const experimentManager = new ExperimentManager()

// 初始化實驗（在應用啟動時調用）
export async function initializeExperiments() {
  await experimentManager.loadExperiments()
}

// 轉化漏斗追蹤
export class ConversionFunnel {
  private steps: string[]
  private experimentId: string
  private variant: string

  constructor(experimentId: string, variant: string, steps: string[]) {
    this.experimentId = experimentId
    this.variant = variant
    this.steps = steps
  }

  async trackStep(stepName: string, metadata: any = {}) {
    await trackExperimentEvent(
      this.experimentId,
      this.variant,
      `funnel_${stepName}`,
      { step: stepName, ...metadata }
    )
  }

  async trackConversion(conversionValue?: number) {
    await trackExperimentEvent(
      this.experimentId,
      this.variant,
      'conversion',
      { value: conversionValue }
    )
  }
}

// 導入 React hooks
import { useState, useEffect, useCallback } from 'react'
