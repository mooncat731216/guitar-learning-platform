export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string
          email: string
          username: string
          full_name: string | null
          avatar_url: string | null
          subscription_type: 'free' | 'premium' | 'pro'
          subscription_expires_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          email: string
          username: string
          full_name?: string | null
          avatar_url?: string | null
          subscription_type?: 'free' | 'premium' | 'pro'
          subscription_expires_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          email?: string
          username?: string
          full_name?: string | null
          avatar_url?: string | null
          subscription_type?: 'free' | 'premium' | 'pro'
          subscription_expires_at?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      courses: {
        Row: {
          id: string
          title: string
          description: string | null
          cover_image_url: string | null
          instructor_id: string
          difficulty_level: 'beginner' | 'intermediate' | 'advanced'
          category: string | null
          price: number
          is_published: boolean
          total_duration: number
          student_count: number
          rating: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          title: string
          description?: string | null
          cover_image_url?: string | null
          instructor_id: string
          difficulty_level?: 'beginner' | 'intermediate' | 'advanced'
          category?: string | null
          price?: number
          is_published?: boolean
          total_duration?: number
          student_count?: number
          rating?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          title?: string
          description?: string | null
          cover_image_url?: string | null
          instructor_id?: string
          difficulty_level?: 'beginner' | 'intermediate' | 'advanced'
          category?: string | null
          price?: number
          is_published?: boolean
          total_duration?: number
          student_count?: number
          rating?: number
          created_at?: string
          updated_at?: string
        }
      }
      chapters: {
        Row: {
          id: string
          course_id: string
          title: string
          description: string | null
          video_url: string | null
          video_duration: number | null
          order_index: number
          is_free: boolean
          is_published: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          course_id: string
          title: string
          description?: string | null
          video_url?: string | null
          video_duration?: number | null
          order_index: number
          is_free?: boolean
          is_published?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          course_id?: string
          title?: string
          description?: string | null
          video_url?: string | null
          video_duration?: number | null
          order_index?: number
          is_free?: boolean
          is_published?: boolean
          created_at?: string
          updated_at?: string
        }
      }
      materials: {
        Row: {
          id: string
          chapter_id: string
          title: string
          file_url: string
          file_type: string | null
          file_size: number | null
          order_index: number
          created_at: string
        }
        Insert: {
          id?: string
          chapter_id: string
          title: string
          file_url: string
          file_type?: string | null
          file_size?: number | null
          order_index?: number
          created_at?: string
        }
        Update: {
          id?: string
          chapter_id?: string
          title?: string
          file_url?: string
          file_type?: string | null
          file_size?: number | null
          order_index?: number
          created_at?: string
        }
      }
      user_progress: {
        Row: {
          id: string
          user_id: string
          course_id: string
          chapter_id: string
          progress_percentage: number
          last_watched_position: number
          completed_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          course_id: string
          chapter_id: string
          progress_percentage?: number
          last_watched_position?: number
          completed_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          course_id?: string
          chapter_id?: string
          progress_percentage?: number
          last_watched_position?: number
          completed_at?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      student_works: {
        Row: {
          id: string
          user_id: string
          chapter_id: string
          title: string
          description: string | null
          youtube_url: string
          thumbnail_url: string | null
          status: 'pending' | 'approved' | 'rejected'
          admin_feedback: string | null
          likes_count: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          chapter_id: string
          title: string
          description?: string | null
          youtube_url: string
          thumbnail_url?: string | null
          status?: 'pending' | 'approved' | 'rejected'
          admin_feedback?: string | null
          likes_count?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          chapter_id?: string
          title?: string
          description?: string | null
          youtube_url?: string
          thumbnail_url?: string | null
          status?: 'pending' | 'approved' | 'rejected'
          admin_feedback?: string | null
          likes_count?: number
          created_at?: string
          updated_at?: string
        }
      }
      work_likes: {
        Row: {
          id: string
          user_id: string
          work_id: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          work_id: string
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          work_id?: string
          created_at?: string
        }
      }
      work_comments: {
        Row: {
          id: string
          user_id: string
          work_id: string
          content: string
          parent_id: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          work_id: string
          content: string
          parent_id?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          work_id?: string
          content?: string
          parent_id?: string | null
          created_at?: string
          updated_at?: string
        }
      }
      course_purchases: {
        Row: {
          id: string
          user_id: string
          course_id: string
          amount: number
          payment_status: 'pending' | 'completed' | 'failed' | 'refunded'
          payment_method: string | null
          transaction_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          course_id: string
          amount: number
          payment_status?: 'pending' | 'completed' | 'failed' | 'refunded'
          payment_method?: string | null
          transaction_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          course_id?: string
          amount?: number
          payment_status?: 'pending' | 'completed' | 'failed' | 'refunded'
          payment_method?: string | null
          transaction_id?: string | null
          created_at?: string
        }
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
  }
}
