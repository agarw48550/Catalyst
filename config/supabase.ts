import { createClient } from '@supabase/supabase-js'
import { config } from './index'

// Client-side Supabase client (uses anon key)
// Only create if environment variables are available
const supabaseUrl = config.supabase?.url || ''
const supabaseAnonKey = config.supabase?.anonKey || ''
const supabaseServiceRoleKey = config.supabase?.serviceRoleKey || ''

export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(
      supabaseUrl,
      supabaseAnonKey,
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
        },
      }
    )
  : null

// Server-side Supabase client (uses service role key for admin operations)
export const supabaseAdmin = supabaseUrl && supabaseServiceRoleKey
  ? createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })
  : null

// Types for database tables
export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          email: string
          full_name: string | null
          avatar_url: string | null
          phone: string | null
          location: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          email: string
          full_name?: string | null
          avatar_url?: string | null
          phone?: string | null
          location?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          email?: string
          full_name?: string | null
          avatar_url?: string | null
          phone?: string | null
          location?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      resumes: {
        Row: {
          id: string
          user_id: string
          title: string
          content: any
          file_url: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          title: string
          content: any
          file_url?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          content?: any
          file_url?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      interview_sessions: {
        Row: {
          id: string
          user_id: string
          type: string
          status: string
          transcript: any
          feedback: any | null
          job_application_id: string | null
          difficulty: string | null
          created_at: string
          completed_at: string | null
        }
        Insert: {
          id?: string
          user_id: string
          type: string
          status?: string
          transcript?: any
          feedback?: any | null
          job_application_id?: string | null
          difficulty?: string | null
          created_at?: string
          completed_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          type?: string
          status?: string
          transcript?: any
          feedback?: any | null
          job_application_id?: string | null
          difficulty?: string | null
          created_at?: string
          completed_at?: string | null
        }
        Relationships: []
      }
      master_resumes: {
        Row: {
          user_id: string
          resume_text: string
          structured_json: any | null
          updated_at: string
          created_at: string
        }
        Insert: {
          user_id: string
          resume_text?: string
          structured_json?: any | null
          updated_at?: string
          created_at?: string
        }
        Update: {
          user_id?: string
          resume_text?: string
          structured_json?: any | null
          updated_at?: string
          created_at?: string
        }
        Relationships: []
      }
      resume_ai_jobs: {
        Row: {
          id: string
          user_id: string
          application_id: string | null
          kind: string
          status: string
          input: any
          result: any | null
          error_code: string | null
          error_message: string | null
          model: string | null
          attempt: number
          created_at: string
          updated_at: string
          started_at: string | null
          completed_at: string | null
        }
        Insert: {
          id?: string
          user_id: string
          application_id?: string | null
          kind?: string
          status?: string
          input?: any
          result?: any | null
          error_code?: string | null
          error_message?: string | null
          model?: string | null
          attempt?: number
          created_at?: string
          updated_at?: string
          started_at?: string | null
          completed_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          application_id?: string | null
          kind?: string
          status?: string
          input?: any
          result?: any | null
          error_code?: string | null
          error_message?: string | null
          model?: string | null
          attempt?: number
          created_at?: string
          updated_at?: string
          started_at?: string | null
          completed_at?: string | null
        }
        Relationships: []
      }
      job_applications: {
        Row: {
          id: string
          user_id: string
          job_title: string
          company: string
          job_description: string
          resume_text: string
          language: string
          company_research: any
          research_status: string
          created_at: string
          updated_at: string
          source_url?: string | null
          listing_kind?: string | null
          tracker_status?: string
          follow_up_at?: string | null
          follow_up_note?: string | null
        }
        Insert: {
          id?: string
          user_id: string
          job_title: string
          company: string
          job_description: string
          resume_text: string
          language?: string
          company_research?: any
          research_status?: string
          created_at?: string
          updated_at?: string
          source_url?: string | null
          listing_kind?: string | null
          tracker_status?: string
          follow_up_at?: string | null
          follow_up_note?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          job_title?: string
          company?: string
          job_description?: string
          resume_text?: string
          language?: string
          company_research?: any
          research_status?: string
          created_at?: string
          updated_at?: string
          source_url?: string | null
          listing_kind?: string | null
          tracker_status?: string
          follow_up_at?: string | null
          follow_up_note?: string | null
        }
        Relationships: []
      }
      saved_jobs: {
        Row: {
          id: string
          user_id: string
          job_id: string
          source: string
          job_data: any
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          job_id: string
          source: string
          job_data: any
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          job_id?: string
          source?: string
          job_data?: any
          created_at?: string
        }
        Relationships: []
      }
      user_activity: {
        Row: {
          user_id: string
          last_active_at: string
          warning_sent_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id: string
          last_active_at?: string
          warning_sent_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          last_active_at?: string
          warning_sent_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      cold_email_drafts: {
        Row: {
          id: string
          user_id: string
          company_key: string
          company: string
          to_address: string
          subject: string
          body: string
          contact_page: string | null
          interests: string | null
          evidence_url: string | null
          resume_application_id: string | null
          resume_attached: boolean
          updated_at: string
          created_at: string
          outreach_status?: string
          follow_up_at?: string | null
          follow_up_note?: string | null
          sent_at?: string | null
        }
        Insert: {
          id?: string
          user_id: string
          company_key: string
          company: string
          to_address?: string
          subject?: string
          body?: string
          contact_page?: string | null
          interests?: string | null
          evidence_url?: string | null
          resume_application_id?: string | null
          resume_attached?: boolean
          updated_at?: string
          created_at?: string
          outreach_status?: string
          follow_up_at?: string | null
          follow_up_note?: string | null
          sent_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          company_key?: string
          company?: string
          to_address?: string
          subject?: string
          body?: string
          contact_page?: string | null
          interests?: string | null
          evidence_url?: string | null
          resume_application_id?: string | null
          resume_attached?: boolean
          updated_at?: string
          created_at?: string
          outreach_status?: string
          follow_up_at?: string | null
          follow_up_note?: string | null
          sent_at?: string | null
        }
        Relationships: []
      }
      user_onboarding: {
        Row: {
          user_id: string
          completed_at: string | null
          skipped_at: string | null
          goal: string | null
          field: string | null
          location: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id: string
          completed_at?: string | null
          skipped_at?: string | null
          goal?: string | null
          field?: string | null
          location?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          completed_at?: string | null
          skipped_at?: string | null
          goal?: string | null
          field?: string | null
          location?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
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
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
