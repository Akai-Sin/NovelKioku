export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  novelkioku_private: {
    Tables: {
      bookmarks: {
        Row: {
          bookmark_id: string;
          byte_offset: number;
          chapter_id: string;
          created_at: string;
          locator_version: number;
          owner_id: string;
          revision_id: string;
        };
        ComputedFields: never;
        Insert: {
          bookmark_id: string;
          byte_offset: number;
          chapter_id: string;
          created_at?: string;
          locator_version: number;
          owner_id: string;
          revision_id: string;
        };
        Update: {
          bookmark_id?: string;
          byte_offset?: number;
          chapter_id?: string;
          created_at?: string;
          locator_version?: number;
          owner_id?: string;
          revision_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "bookmarks_owner_id_chapter_id_revision_id_fkey";
            columns: ["owner_id", "chapter_id", "revision_id"];
            isOneToOne: false;
            referencedRelation: "chapter_revisions";
            referencedColumns: ["owner_id", "chapter_id", "revision_id"];
          },
        ];
      };
      chapter_objects: {
        Row: {
          byte_length: number;
          chapter_id: string;
          created_at: string;
          format: string;
          object_id: string;
          object_key: string;
          owner_id: string;
          sha256: string;
        };
        ComputedFields: never;
        Insert: {
          byte_length: number;
          chapter_id: string;
          created_at?: string;
          format: string;
          object_id: string;
          object_key: string;
          owner_id: string;
          sha256: string;
        };
        Update: {
          byte_length?: number;
          chapter_id?: string;
          created_at?: string;
          format?: string;
          object_id?: string;
          object_key?: string;
          owner_id?: string;
          sha256?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chapter_objects_owner_id_chapter_id_fkey";
            columns: ["owner_id", "chapter_id"];
            isOneToOne: false;
            referencedRelation: "chapters";
            referencedColumns: ["owner_id", "chapter_id"];
          },
        ];
      };
      chapter_revisions: {
        Row: {
          chapter_id: string;
          created_at: string;
          object_id: string;
          owner_id: string;
          parent_revision_id: string | null;
          parent_sequence_number: number | null;
          revision_id: string;
          sequence_number: number;
        };
        ComputedFields: never;
        Insert: {
          chapter_id: string;
          created_at?: string;
          object_id: string;
          owner_id: string;
          parent_revision_id?: string | null;
          parent_sequence_number?: never;
          revision_id: string;
          sequence_number: number;
        };
        Update: {
          chapter_id?: string;
          created_at?: string;
          object_id?: string;
          owner_id?: string;
          parent_revision_id?: string | null;
          parent_sequence_number?: never;
          revision_id?: string;
          sequence_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "chapter_revisions_owner_id_chapter_id_object_id_fkey";
            columns: ["owner_id", "chapter_id", "object_id"];
            isOneToOne: false;
            referencedRelation: "chapter_objects";
            referencedColumns: ["owner_id", "chapter_id", "object_id"];
          },
          {
            foreignKeyName: "chapter_revisions_owner_id_chapter_id_parent_revision_id_p_fkey";
            columns: [
              "owner_id",
              "chapter_id",
              "parent_revision_id",
              "parent_sequence_number",
            ];
            isOneToOne: false;
            referencedRelation: "chapter_revisions";
            referencedColumns: [
              "owner_id",
              "chapter_id",
              "revision_id",
              "sequence_number",
            ];
          },
        ];
      };
      chapters: {
        Row: {
          chapter_id: string;
          current_revision_id: string | null;
          novel_id: string;
          owner_id: string;
          position: number;
          source_ref: string | null;
          title: string;
          volume_id: string;
        };
        ComputedFields: never;
        Insert: {
          chapter_id: string;
          current_revision_id?: string | null;
          novel_id: string;
          owner_id: string;
          position: number;
          source_ref?: string | null;
          title: string;
          volume_id: string;
        };
        Update: {
          chapter_id?: string;
          current_revision_id?: string | null;
          novel_id?: string;
          owner_id?: string;
          position?: number;
          source_ref?: string | null;
          title?: string;
          volume_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chapter_current_revision_fk";
            columns: ["owner_id", "chapter_id", "current_revision_id"];
            isOneToOne: false;
            referencedRelation: "chapter_revisions";
            referencedColumns: ["owner_id", "chapter_id", "revision_id"];
          },
          {
            foreignKeyName: "chapters_owner_id_novel_id_volume_id_fkey";
            columns: ["owner_id", "novel_id", "volume_id"];
            isOneToOne: false;
            referencedRelation: "volumes";
            referencedColumns: ["owner_id", "novel_id", "volume_id"];
          },
        ];
      };
      cover_objects: {
        Row: {
          byte_length: number;
          created_at: string;
          height_px: number;
          media_type: string;
          novel_id: string;
          object_id: string;
          object_key: string;
          owner_id: string;
          sha256: string;
          width_px: number;
        };
        ComputedFields: never;
        Insert: {
          byte_length: number;
          created_at?: string;
          height_px: number;
          media_type: string;
          novel_id: string;
          object_id: string;
          object_key: string;
          owner_id: string;
          sha256: string;
          width_px: number;
        };
        Update: {
          byte_length?: number;
          created_at?: string;
          height_px?: number;
          media_type?: string;
          novel_id?: string;
          object_id?: string;
          object_key?: string;
          owner_id?: string;
          sha256?: string;
          width_px?: number;
        };
        Relationships: [
          {
            foreignKeyName: "cover_objects_owner_id_novel_id_fkey";
            columns: ["owner_id", "novel_id"];
            isOneToOne: false;
            referencedRelation: "novels";
            referencedColumns: ["owner_id", "novel_id"];
          },
        ];
      };
      draft_objects: {
        Row: {
          byte_length: number;
          chapter_id: string;
          created_at: string;
          format: string;
          object_id: string;
          object_key: string;
          owner_id: string;
          sha256: string;
        };
        ComputedFields: never;
        Insert: {
          byte_length: number;
          chapter_id: string;
          created_at?: string;
          format: string;
          object_id: string;
          object_key: string;
          owner_id: string;
          sha256: string;
        };
        Update: {
          byte_length?: number;
          chapter_id?: string;
          created_at?: string;
          format?: string;
          object_id?: string;
          object_key?: string;
          owner_id?: string;
          sha256?: string;
        };
        Relationships: [
          {
            foreignKeyName: "draft_objects_owner_id_chapter_id_fkey";
            columns: ["owner_id", "chapter_id"];
            isOneToOne: false;
            referencedRelation: "chapters";
            referencedColumns: ["owner_id", "chapter_id"];
          },
        ];
      };
      drafts: {
        Row: {
          base_revision_id: string | null;
          chapter_id: string;
          draft_id: string;
          object_id: string;
          owner_id: string;
          state: string;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          base_revision_id?: string | null;
          chapter_id: string;
          draft_id: string;
          object_id: string;
          owner_id: string;
          state: string;
          updated_at?: string;
          version: number;
        };
        Update: {
          base_revision_id?: string | null;
          chapter_id?: string;
          draft_id?: string;
          object_id?: string;
          owner_id?: string;
          state?: string;
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "drafts_owner_id_chapter_id_base_revision_id_fkey";
            columns: ["owner_id", "chapter_id", "base_revision_id"];
            isOneToOne: false;
            referencedRelation: "chapter_revisions";
            referencedColumns: ["owner_id", "chapter_id", "revision_id"];
          },
          {
            foreignKeyName: "drafts_owner_id_chapter_id_object_id_fkey";
            columns: ["owner_id", "chapter_id", "object_id"];
            isOneToOne: false;
            referencedRelation: "draft_objects";
            referencedColumns: ["owner_id", "chapter_id", "object_id"];
          },
        ];
      };
      novels: {
        Row: {
          cover_object_id: string | null;
          created_at: string;
          novel_id: string;
          owner_id: string;
          source_ref: string | null;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          cover_object_id?: string | null;
          created_at?: string;
          novel_id: string;
          owner_id: string;
          source_ref?: string | null;
          title: string;
        };
        Update: {
          cover_object_id?: string | null;
          created_at?: string;
          novel_id?: string;
          owner_id?: string;
          source_ref?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "novel_cover_object_fk";
            columns: ["owner_id", "novel_id", "cover_object_id"];
            isOneToOne: false;
            referencedRelation: "cover_objects";
            referencedColumns: ["owner_id", "novel_id", "object_id"];
          },
        ];
      };
      publish_requests: {
        Row: {
          chapter_id: string;
          committed_revision_id: string | null;
          created_at: string;
          expected_revision_id: string | null;
          object_id: string;
          owner_id: string;
          request_id: string;
          reserved_revision_id: string;
          state: string;
        };
        ComputedFields: never;
        Insert: {
          chapter_id: string;
          committed_revision_id?: string | null;
          created_at?: string;
          expected_revision_id?: string | null;
          object_id: string;
          owner_id: string;
          request_id: string;
          reserved_revision_id: string;
          state: string;
        };
        Update: {
          chapter_id?: string;
          committed_revision_id?: string | null;
          created_at?: string;
          expected_revision_id?: string | null;
          object_id?: string;
          owner_id?: string;
          request_id?: string;
          reserved_revision_id?: string;
          state?: string;
        };
        Relationships: [
          {
            foreignKeyName: "publish_requests_owner_id_chapter_id_committed_revision_id_fkey";
            columns: [
              "owner_id",
              "chapter_id",
              "committed_revision_id",
              "object_id",
            ];
            isOneToOne: false;
            referencedRelation: "chapter_revisions";
            referencedColumns: [
              "owner_id",
              "chapter_id",
              "revision_id",
              "object_id",
            ];
          },
          {
            foreignKeyName: "publish_requests_owner_id_chapter_id_expected_revision_id_fkey";
            columns: ["owner_id", "chapter_id", "expected_revision_id"];
            isOneToOne: false;
            referencedRelation: "chapter_revisions";
            referencedColumns: ["owner_id", "chapter_id", "revision_id"];
          },
          {
            foreignKeyName: "publish_requests_owner_id_chapter_id_object_id_fkey";
            columns: ["owner_id", "chapter_id", "object_id"];
            isOneToOne: false;
            referencedRelation: "chapter_objects";
            referencedColumns: ["owner_id", "chapter_id", "object_id"];
          },
        ];
      };
      reading_progress: {
        Row: {
          byte_offset: number;
          chapter_id: string;
          locator_version: number;
          owner_id: string;
          revision_id: string;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          byte_offset: number;
          chapter_id: string;
          locator_version: number;
          owner_id: string;
          revision_id: string;
          updated_at?: string;
          version: number;
        };
        Update: {
          byte_offset?: number;
          chapter_id?: string;
          locator_version?: number;
          owner_id?: string;
          revision_id?: string;
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "reading_progress_owner_id_chapter_id_revision_id_fkey";
            columns: ["owner_id", "chapter_id", "revision_id"];
            isOneToOne: false;
            referencedRelation: "chapter_revisions";
            referencedColumns: ["owner_id", "chapter_id", "revision_id"];
          },
        ];
      };
      volumes: {
        Row: {
          novel_id: string;
          owner_id: string;
          position: number;
          title: string;
          volume_id: string;
        };
        ComputedFields: never;
        Insert: {
          novel_id: string;
          owner_id: string;
          position: number;
          title: string;
          volume_id: string;
        };
        Update: {
          novel_id?: string;
          owner_id?: string;
          position?: number;
          title?: string;
          volume_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "volumes_owner_id_novel_id_fkey";
            columns: ["owner_id", "novel_id"];
            isOneToOne: false;
            referencedRelation: "novels";
            referencedColumns: ["owner_id", "novel_id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      publication: {
        Args: {
          base?: string;
          bytes?: number;
          chapter: string;
          digest?: string;
          media_type?: string;
          operation: string;
          request_key?: string;
        };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "novelkioku_private"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  novelkioku_private: {
    Enums: {},
  },
} as const;
