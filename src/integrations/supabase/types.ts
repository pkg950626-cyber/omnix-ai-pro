export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_logs: {
        Row: {
          action: string
          admin_id: string
          created_at: string
          details: NonNullable<Json>
          id: string
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_id: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target_user_id?: string | null
        }
        Update: {
          action?: string
          admin_id?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          target_user_id?: string | null
        }
        Relationships: []
      }
      ai_models: {
        Row: {
          created_at: string
          credit_cost: number | null
          description: string
          display_name: string
          fallback_model_id: string | null
          id: string
          is_default: boolean
          is_enabled: boolean
          kind: string
          last_test_at: string | null
          last_test_error: string | null
          last_test_ok: boolean | null
          max_clip_seconds: number | null
          min_plan_tier: number
          provider: string
          sort_order: number
          supports_images: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credit_cost?: number | null
          description?: string
          display_name: string
          fallback_model_id?: string | null
          id: string
          is_default?: boolean
          is_enabled?: boolean
          kind: string
          last_test_at?: string | null
          last_test_error?: string | null
          last_test_ok?: boolean | null
          max_clip_seconds?: number | null
          min_plan_tier?: number
          provider?: string
          sort_order?: number
          supports_images?: boolean
          updated_at?: string
        }
        Update: {
          created_at?: string
          credit_cost?: number | null
          description?: string
          display_name?: string
          fallback_model_id?: string | null
          id?: string
          is_default?: boolean
          is_enabled?: boolean
          kind?: string
          last_test_at?: string | null
          last_test_error?: string | null
          last_test_ok?: boolean | null
          max_clip_seconds?: number | null
          min_plan_tier?: number
          provider?: string
          sort_order?: number
          supports_images?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      announcements: {
        Row: {
          body: string
          created_at: string
          id: string
          is_active: boolean
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          id?: string
          is_active?: boolean
          title: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          is_active?: boolean
          title?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          client_id: string | null
          conversation_id: string
          created_at: string
          id: string
          model_id: string | null
          parts: NonNullable<Json>
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id?: string | null
          conversation_id: string
          created_at?: string
          id?: string
          model_id?: string | null
          parts?: NonNullable<Json>
          role: string
          user_id: string
        }
        Update: {
          client_id?: string | null
          conversation_id?: string
          created_at?: string
          id?: string
          model_id?: string | null
          parts?: NonNullable<Json>
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          model_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          model_id?: string | null
          title?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          model_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      credit_costs: {
        Row: {
          credits: number
          key: string
          label: string
          sort_order: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          credits: number
          key: string
          label: string
          sort_order?: number
          updated_at?: string
        }
        Update: {
          credits?: number
          key?: string
          label?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: []
      }
      credit_transactions: {
        Row: {
          amount: number
          balance_after: number
          created_at: string
          created_by: string | null
          description: string
          id: string
          kind: string
          ref_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          balance_after: number
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          kind: string
          ref_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          balance_after?: number
          created_at?: string
          created_by?: string | null
          description?: string
          id?: string
          kind?: string
          ref_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      generations: {
        Row: {
          completed_at: string | null
          created_at: string
          credits_charged: number
          enhanced_prompt: string | null
          error: string | null
          id: string
          is_saved: boolean
          kind: string
          model_id: string | null
          output_paths: string[]
          params: NonNullable<Json>
          parent_id: string | null
          progress: number
          prompt: string
          provider_job_ids: string[]
          status: string
          style: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          credits_charged?: number
          enhanced_prompt?: string | null
          error?: string | null
          id?: string
          is_saved?: boolean
          kind: string
          model_id?: string | null
          output_paths?: string[]
          params?: NonNullable<Json>
          parent_id?: string | null
          progress?: number
          prompt?: string
          provider_job_ids?: string[]
          status?: string
          style?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          credits_charged?: number
          enhanced_prompt?: string | null
          error?: string | null
          id?: string
          is_saved?: boolean
          kind?: string
          model_id?: string | null
          output_paths?: string[]
          params?: NonNullable<Json>
          parent_id?: string | null
          progress?: number
          prompt?: string
          provider_job_ids?: string[]
          status?: string
          style?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      plans: {
        Row: {
          created_at: string
          credits: number
          daily_chat_limit: number
          daily_gif_limit: number
          daily_image_limit: number
          daily_video_limit: number
          description: string
          features: NonNullable<Json>
          id: string
          is_active: boolean
          max_video_seconds: number
          name: string
          price_cents: number
          priority: string
          sort_order: number
          tier: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credits?: number
          daily_chat_limit?: number
          daily_gif_limit?: number
          daily_image_limit?: number
          daily_video_limit?: number
          description?: string
          features?: NonNullable<Json>
          id: string
          is_active?: boolean
          max_video_seconds?: number
          name: string
          price_cents?: number
          priority?: string
          sort_order?: number
          tier?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          credits?: number
          daily_chat_limit?: number
          daily_gif_limit?: number
          daily_image_limit?: number
          daily_video_limit?: number
          description?: string
          features?: NonNullable<Json>
          id?: string
          is_active?: boolean
          max_video_seconds?: number
          name?: string
          price_cents?: number
          priority?: string
          sort_order?: number
          tier?: number
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          credits: number
          display_name: string | null
          email: string | null
          id: string
          last_seen_at: string | null
          plan_id: string
          status: string
          subscription_status: string
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          credits?: number
          display_name?: string | null
          email?: string | null
          id: string
          last_seen_at?: string | null
          plan_id?: string
          status?: string
          subscription_status?: string
          updated_at?: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          credits?: number
          display_name?: string | null
          email?: string | null
          id?: string
          last_seen_at?: string | null
          plan_id?: string
          status?: string
          subscription_status?: string
          updated_at?: string
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      site_settings: {
        Row: {
          accent_hue: number
          banner_enabled: boolean
          banner_text: string
          footer_text: string
          hero_subtitle: string
          hero_title: string
          id: number
          logo_url: string | null
          maintenance_message: string
          maintenance_mode: boolean
          rate_limit_per_minute: number
          site_name: string
          starting_credits: number
          support_email: string
          support_links: NonNullable<Json>
          tagline: string
          tools_enabled: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accent_hue?: number
          banner_enabled?: boolean
          banner_text?: string
          footer_text?: string
          hero_subtitle?: string
          hero_title?: string
          id?: number
          logo_url?: string | null
          maintenance_message?: string
          maintenance_mode?: boolean
          rate_limit_per_minute?: number
          site_name?: string
          starting_credits?: number
          support_email?: string
          support_links?: NonNullable<Json>
          tagline?: string
          tools_enabled?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          accent_hue?: number
          banner_enabled?: boolean
          banner_text?: string
          footer_text?: string
          hero_subtitle?: string
          hero_title?: string
          id?: number
          logo_url?: string | null
          maintenance_message?: string
          maintenance_mode?: boolean
          rate_limit_per_minute?: number
          site_name?: string
          starting_credits?: number
          support_email?: string
          support_links?: NonNullable<Json>
          tagline?: string
          tools_enabled?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      user_activity: {
        Row: {
          action: string
          created_at: string
          details: NonNullable<Json>
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      apply_credit_change: {
        Args: {
          _created_by?: string
          _delta: number
          _description: string
          _kind: string
          _ref_id?: string
          _user_id: string
        }
        Returns: number
      }
      grant_owner_if_verified: {
        Args: { _confirmed: string; _email: string; _user_id: string }
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_owner: { Args: { _user_id: string }; Returns: boolean }
    }
    Enums: {
      app_role: "owner" | "user"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["owner", "user"],
    },
  },
} as const
