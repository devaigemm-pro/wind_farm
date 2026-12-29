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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      annotation: {
        Row: {
          angle: number
          category: number
          created_at: string
          h: number
          id: string
          inspection_id: string
          is_defect: boolean
          next_step: string | null
          note: string | null
          root_cause: string | null
          root_distance: number | null
          side: string | null
          thumbnail_id: string
          type: string
          updated_at: string
          w: number
          x: number
          y: number
        }
        ComputedFields: never
        Insert: {
          angle?: number
          category: number
          created_at?: string
          h: number
          id?: string
          inspection_id: string
          is_defect?: boolean
          next_step?: string | null
          note?: string | null
          root_cause?: string | null
          root_distance?: number | null
          side?: string | null
          thumbnail_id: string
          type: string
          updated_at?: string
          w: number
          x: number
          y: number
        }
        Update: {
          angle?: number
          category?: number
          created_at?: string
          h?: number
          id?: string
          inspection_id?: string
          is_defect?: boolean
          next_step?: string | null
          note?: string | null
          root_cause?: string | null
          root_distance?: number | null
          side?: string | null
          thumbnail_id?: string
          type?: string
          updated_at?: string
          w?: number
          x?: number
          y?: number
        }
        Relationships: []
      }
      annotation_comment: {
        Row: {
          annotation_id: string
          author_name: string
          created_at: string
          id: string
          text: string
        }
        ComputedFields: never
        Insert: {
          annotation_id: string
          author_name?: string
          created_at?: string
          id?: string
          text: string
        }
        Update: {
          annotation_id?: string
          author_name?: string
          created_at?: string
          id?: string
          text?: string
        }
        Relationships: []
      }
      annotation_type: {
        Row: {
          created_at: string
          display_order: number
          id: string
          is_active: boolean
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_order?: number
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          created_at?: string
          display_order?: number
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      asset_document: {
        Row: {
          created_at: string
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          mime_type: string | null
          uploaded_by: string | null
          wind_farm_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          uploaded_by?: string | null
          wind_farm_id: string
        }
        Update: {
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          uploaded_by?: string | null
          wind_farm_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "asset_document_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_document_wind_farm_id_fkey"
            columns: ["wind_farm_id"]
            isOneToOne: false
            referencedRelation: "wind_farm"
            referencedColumns: ["id"]
          },
        ]
      }
      blade: {
        Row: {
          created_at: string
          id: string
          length_meters: number | null
          position: number
          serial_number: string | null
          turbine_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          length_meters?: number | null
          position: number
          serial_number?: string | null
          turbine_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          length_meters?: number | null
          position?: number
          serial_number?: string | null
          turbine_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blade_turbine_id_fkey"
            columns: ["turbine_id"]
            isOneToOne: false
            referencedRelation: "repair_photos_detailed"
            referencedColumns: ["turbine_id"]
          },
          {
            foreignKeyName: "blade_turbine_id_fkey"
            columns: ["turbine_id"]
            isOneToOne: false
            referencedRelation: "turbine"
            referencedColumns: ["id"]
          },
        ]
      }
      campaign: {
        Row: {
          created_at: string
          created_by: string | null
          hoist_details: Json | null
          id: string
          name: string
          parent_campaign_id: string | null
          quote_id: string | null
          report_comment: string | null
          report_recommendation: string | null
          status: string | null
          turbine_id: string | null
          type: string
          updated_at: string
          wind_farm_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          hoist_details?: Json | null
          id?: string
          name: string
          parent_campaign_id?: string | null
          quote_id?: string | null
          report_comment?: string | null
          report_recommendation?: string | null
          status?: string | null
          turbine_id?: string | null
          type?: string
          updated_at?: string
          wind_farm_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          hoist_details?: Json | null
          id?: string
          name?: string
          parent_campaign_id?: string | null
          quote_id?: string | null
          report_comment?: string | null
          report_recommendation?: string | null
          status?: string | null
          turbine_id?: string | null
          type?: string
          updated_at?: string
          wind_farm_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_parent_campaign_id_fkey"
            columns: ["parent_campaign_id"]
            isOneToOne: false
            referencedRelation: "campaign"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quote"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_turbine_id_fkey"
            columns: ["turbine_id"]
            isOneToOne: false
            referencedRelation: "repair_photos_detailed"
            referencedColumns: ["turbine_id"]
          },
          {
            foreignKeyName: "campaign_turbine_id_fkey"
            columns: ["turbine_id"]
            isOneToOne: false
            referencedRelation: "turbine"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "campaign_wind_farm_id_fkey"
            columns: ["wind_farm_id"]
            isOneToOne: false
            referencedRelation: "wind_farm"
            referencedColumns: ["id"]
          },
        ]
      }
      cleaning_photo: {
        Row: {
          campaign_id: string
          capture_order: number
          captured_at: string | null
          cleaning_zone_id: string | null
          created_at: string | null
          filename: string
          id: string
          metadata: Json | null
          storage_path: string
          thumbnail_path: string | null
          uploaded_at: string | null
          zone_code: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          capture_order?: number
          captured_at?: string | null
          cleaning_zone_id?: string | null
          created_at?: string | null
          filename: string
          id?: string
          metadata?: Json | null
          storage_path: string
          thumbnail_path?: string | null
          uploaded_at?: string | null
          zone_code: string
        }
        Update: {
          campaign_id?: string
          capture_order?: number
          captured_at?: string | null
          cleaning_zone_id?: string | null
          created_at?: string | null
          filename?: string
          id?: string
          metadata?: Json | null
          storage_path?: string
          thumbnail_path?: string | null
          uploaded_at?: string | null
          zone_code?: string
        }
        Relationships: [
          {
            foreignKeyName: "cleaning_photo_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaign"
            referencedColumns: ["id"]
          },
        ]
      }
      defect: {
        Row: {
          action_text: string | null
          action_urgency: string | null
          created_at: string
          defect_identifier: string | null
          defect_number: string | null
          description: string | null
          distance_from_root: number
          height_cm: number | null
          id: string
          inspection_id: string
          next_step: string | null
          notes: string | null
          resolved: boolean | null
          root_cause: string | null
          severity: number
          side: string | null
          type: string
          updated_at: string
          width_cm: number | null
        }
        ComputedFields: never
        Insert: {
          action_text?: string | null
          action_urgency?: string | null
          created_at?: string
          defect_identifier?: string | null
          defect_number?: string | null
          description?: string | null
          distance_from_root: number
          height_cm?: number | null
          id?: string
          inspection_id: string
          next_step?: string | null
          notes?: string | null
          resolved?: boolean | null
          root_cause?: string | null
          severity: number
          side?: string | null
          type: string
          updated_at?: string
          width_cm?: number | null
        }
        Update: {
          action_text?: string | null
          action_urgency?: string | null
          created_at?: string
          defect_identifier?: string | null
          defect_number?: string | null
          description?: string | null
          distance_from_root?: number
          height_cm?: number | null
          id?: string
          inspection_id?: string
          next_step?: string | null
          notes?: string | null
          resolved?: boolean | null
          root_cause?: string | null
          severity?: number
          side?: string | null
          type?: string
          updated_at?: string
          width_cm?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "defect_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "inspection"
            referencedColumns: ["id"]
          },
        ]
      }
      defect_comment: {
        Row: {
          author_id: string | null
          created_at: string
          defect_id: string
          id: string
          text: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          created_at?: string
          defect_id: string
          id?: string
          text: string
        }
        Update: {
          author_id?: string | null
          created_at?: string
          defect_id?: string
          id?: string
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "defect_comment_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "defect_comment_defect_id_fkey"
            columns: ["defect_id"]
            isOneToOne: false
            referencedRelation: "defect"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "defect_comment_defect_id_fkey"
            columns: ["defect_id"]
            isOneToOne: false
            referencedRelation: "repair_photos_detailed"
            referencedColumns: ["defect_id"]
          },
        ]
      }
      defect_image: {
        Row: {
          defect_id: string
          evidence_id: string
        }
        ComputedFields: never
        Insert: {
          defect_id: string
          evidence_id: string
        }
        Update: {
          defect_id?: string
          evidence_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "defect_image_defect_id_fkey"
            columns: ["defect_id"]
            isOneToOne: false
            referencedRelation: "defect"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "defect_image_defect_id_fkey"
            columns: ["defect_id"]
            isOneToOne: false
            referencedRelation: "repair_photos_detailed"
            referencedColumns: ["defect_id"]
          },
          {
            foreignKeyName: "defect_image_evidence_id_fkey"
            columns: ["evidence_id"]
            isOneToOne: false
            referencedRelation: "evidence"
            referencedColumns: ["id"]
          },
        ]
      }
      defect_import: {
        Row: {
          created_at: string
          error_count: number
          file_name: string | null
          id: string
          ok_count: number
          total: number
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_count?: number
          file_name?: string | null
          id?: string
          ok_count?: number
          total?: number
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          error_count?: number
          file_name?: string | null
          id?: string
          ok_count?: number
          total?: number
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "defect_import_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      defect_import_row: {
        Row: {
          created_at: string
          defect_identifier: string | null
          fila: number | null
          id: string
          import_id: string
          lado: string | null
          motivo: string | null
          parque: string | null
          serial_pala: string | null
          status: string
          tipo: string | null
          turbina: string | null
          ubicacion_danio: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          defect_identifier?: string | null
          fila?: number | null
          id?: string
          import_id: string
          lado?: string | null
          motivo?: string | null
          parque?: string | null
          serial_pala?: string | null
          status: string
          tipo?: string | null
          turbina?: string | null
          ubicacion_danio?: string | null
        }
        Update: {
          created_at?: string
          defect_identifier?: string | null
          fila?: number | null
          id?: string
          import_id?: string
          lado?: string | null
          motivo?: string | null
          parque?: string | null
          serial_pala?: string | null
          status?: string
          tipo?: string | null
          turbina?: string | null
          ubicacion_danio?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "defect_import_row_import_id_fkey"
            columns: ["import_id"]
            isOneToOne: false
            referencedRelation: "defect_import"
            referencedColumns: ["id"]
          },
        ]
      }
      evidence: {
        Row: {
          filename: string
          geo_lat: number | null
          geo_lng: number | null
          id: string
          inspection_id: string
          mime_type: string
          size_bytes: number
          storage_path: string
          uploaded_at: string
        }
        ComputedFields: never
        Insert: {
          filename: string
          geo_lat?: number | null
          geo_lng?: number | null
          id?: string
          inspection_id: string
          mime_type: string
          size_bytes: number
          storage_path: string
          uploaded_at?: string
        }
        Update: {
          filename?: string
          geo_lat?: number | null
          geo_lng?: number | null
          id?: string
          inspection_id?: string
          mime_type?: string
          size_bytes?: number
          storage_path?: string
          uploaded_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "evidence_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "inspection"
            referencedColumns: ["id"]
          },
        ]
      }
      hoist_cert_item: {
        Row: {
          campaign_id: string
          created_at: string | null
          id: string
          item_code: string
          item_type: string
          measurement_unit: string | null
          measurement_value: string | null
          metadata: Json | null
          passed: boolean | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string | null
          id?: string
          item_code: string
          item_type: string
          measurement_unit?: string | null
          measurement_value?: string | null
          metadata?: Json | null
          passed?: boolean | null
          updated_at?: string | null
        }
        Update: {
          campaign_id?: string
          created_at?: string | null
          id?: string
          item_code?: string
          item_type?: string
          measurement_unit?: string | null
          measurement_value?: string | null
          metadata?: Json | null
          passed?: boolean | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hoist_cert_item_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaign"
            referencedColumns: ["id"]
          },
        ]
      }
      hoist_cert_photo: {
        Row: {
          campaign_id: string
          capture_order: number
          captured_at: string | null
          created_at: string | null
          filename: string
          hoist_item_id: string | null
          id: string
          item_code: string
          metadata: Json | null
          storage_path: string
          thumbnail_path: string | null
          uploaded_at: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          capture_order?: number
          captured_at?: string | null
          created_at?: string | null
          filename: string
          hoist_item_id?: string | null
          id?: string
          item_code: string
          metadata?: Json | null
          storage_path: string
          thumbnail_path?: string | null
          uploaded_at?: string | null
        }
        Update: {
          campaign_id?: string
          capture_order?: number
          captured_at?: string | null
          created_at?: string | null
          filename?: string
          hoist_item_id?: string | null
          id?: string
          item_code?: string
          metadata?: Json | null
          storage_path?: string
          thumbnail_path?: string | null
          uploaded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hoist_cert_photo_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaign"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hoist_cert_photo_hoist_item_id_fkey"
            columns: ["hoist_item_id"]
            isOneToOne: false
            referencedRelation: "hoist_cert_item"
            referencedColumns: ["id"]
          },
        ]
      }
      inspection: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          blade_id: string | null
          campaign_id: string | null
          completed_at: string | null
          created_at: string
          id: string
          inspected_by: string | null
          inspection_type: string | null
          inspector_id: string | null
          notes: string | null
          photos_count: number | null
          scheduled_date: string
          stage: string
          status: string
          turbine_id: string | null
          updated_at: string
          vertical_blade: string | null
          viewed_percent: number | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          blade_id?: string | null
          campaign_id?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          inspected_by?: string | null
          inspection_type?: string | null
          inspector_id?: string | null
          notes?: string | null
          photos_count?: number | null
          scheduled_date: string
          stage?: string
          status?: string
          turbine_id?: string | null
          updated_at?: string
          vertical_blade?: string | null
          viewed_percent?: number | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          blade_id?: string | null
          campaign_id?: string | null
          completed_at?: string | null
          created_at?: string
          id?: string
          inspected_by?: string | null
          inspection_type?: string | null
          inspector_id?: string | null
          notes?: string | null
          photos_count?: number | null
          scheduled_date?: string
          stage?: string
          status?: string
          turbine_id?: string | null
          updated_at?: string
          vertical_blade?: string | null
          viewed_percent?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "inspection_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_blade_id_fkey"
            columns: ["blade_id"]
            isOneToOne: false
            referencedRelation: "blade"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaign"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_inspector_id_fkey"
            columns: ["inspector_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_turbine_id_fkey"
            columns: ["turbine_id"]
            isOneToOne: false
            referencedRelation: "repair_photos_detailed"
            referencedColumns: ["turbine_id"]
          },
          {
            foreignKeyName: "inspection_turbine_id_fkey"
            columns: ["turbine_id"]
            isOneToOne: false
            referencedRelation: "turbine"
            referencedColumns: ["id"]
          },
        ]
      }
      inspection_photo: {
        Row: {
          analyzed: boolean | null
          blade_id: string
          campaign_id: string
          captured_at: string | null
          defect_id: string | null
          face: string
          filename: string
          flight_plan_order: number
          height_px: number | null
          id: string
          inspection_id: string | null
          is_tagged: boolean | null
          metadata: Json | null
          radial_position: number
          repair_selected: boolean | null
          repair_stage: string | null
          storage_path: string
          thumbnail_path: string | null
          uploaded_at: string
          width_px: number | null
        }
        ComputedFields: never
        Insert: {
          analyzed?: boolean | null
          blade_id: string
          campaign_id: string
          captured_at?: string | null
          defect_id?: string | null
          face: string
          filename: string
          flight_plan_order: number
          height_px?: number | null
          id?: string
          inspection_id?: string | null
          is_tagged?: boolean | null
          metadata?: Json | null
          radial_position: number
          repair_selected?: boolean | null
          repair_stage?: string | null
          storage_path: string
          thumbnail_path?: string | null
          uploaded_at?: string
          width_px?: number | null
        }
        Update: {
          analyzed?: boolean | null
          blade_id?: string
          campaign_id?: string
          captured_at?: string | null
          defect_id?: string | null
          face?: string
          filename?: string
          flight_plan_order?: number
          height_px?: number | null
          id?: string
          inspection_id?: string | null
          is_tagged?: boolean | null
          metadata?: Json | null
          radial_position?: number
          repair_selected?: boolean | null
          repair_stage?: string | null
          storage_path?: string
          thumbnail_path?: string | null
          uploaded_at?: string
          width_px?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "inspection_photo_blade_id_fkey"
            columns: ["blade_id"]
            isOneToOne: false
            referencedRelation: "blade"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_photo_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaign"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_photo_defect_id_fkey"
            columns: ["defect_id"]
            isOneToOne: false
            referencedRelation: "defect"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_photo_defect_id_fkey"
            columns: ["defect_id"]
            isOneToOne: false
            referencedRelation: "repair_photos_detailed"
            referencedColumns: ["defect_id"]
          },
          {
            foreignKeyName: "inspection_photo_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "inspection"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          id: string
          last_name: string | null
          name: string
          role: string
          rut: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id: string
          last_name?: string | null
          name: string
          role?: string
          rut?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          last_name?: string | null
          name?: string
          role?: string
          rut?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      quote: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          currency: string
          id: string
          quoted_at: string | null
          quoted_by: string | null
          requested_by: string | null
          status: string
          total_amount: number
          turbine_id: string | null
          updated_at: string
          wind_farm_id: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          currency?: string
          id?: string
          quoted_at?: string | null
          quoted_by?: string | null
          requested_by?: string | null
          status?: string
          total_amount?: number
          turbine_id?: string | null
          updated_at?: string
          wind_farm_id?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          currency?: string
          id?: string
          quoted_at?: string | null
          quoted_by?: string | null
          requested_by?: string | null
          status?: string
          total_amount?: number
          turbine_id?: string | null
          updated_at?: string
          wind_farm_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "quote_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_quoted_by_fkey"
            columns: ["quoted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_turbine_id_fkey"
            columns: ["turbine_id"]
            isOneToOne: false
            referencedRelation: "repair_photos_detailed"
            referencedColumns: ["turbine_id"]
          },
          {
            foreignKeyName: "quote_turbine_id_fkey"
            columns: ["turbine_id"]
            isOneToOne: false
            referencedRelation: "turbine"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_wind_farm_id_fkey"
            columns: ["wind_farm_id"]
            isOneToOne: false
            referencedRelation: "wind_farm"
            referencedColumns: ["id"]
          },
        ]
      }
      quote_item: {
        Row: {
          created_at: string
          defect_id: string | null
          hourly_rate: number
          id: string
          item_total: number
          labor_hours: number
          labor_subtotal: number
          materials: NonNullable<Json>
          materials_subtotal: number
          quote_id: string
          technicians: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          defect_id?: string | null
          hourly_rate?: number
          id?: string
          item_total?: number
          labor_hours?: number
          labor_subtotal?: number
          materials?: NonNullable<Json>
          materials_subtotal?: number
          quote_id: string
          technicians?: number
        }
        Update: {
          created_at?: string
          defect_id?: string | null
          hourly_rate?: number
          id?: string
          item_total?: number
          labor_hours?: number
          labor_subtotal?: number
          materials?: NonNullable<Json>
          materials_subtotal?: number
          quote_id?: string
          technicians?: number
        }
        Relationships: [
          {
            foreignKeyName: "quote_item_defect_id_fkey"
            columns: ["defect_id"]
            isOneToOne: false
            referencedRelation: "defect"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quote_item_defect_id_fkey"
            columns: ["defect_id"]
            isOneToOne: false
            referencedRelation: "repair_photos_detailed"
            referencedColumns: ["defect_id"]
          },
          {
            foreignKeyName: "quote_item_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quote"
            referencedColumns: ["id"]
          },
        ]
      }
      repair: {
        Row: {
          assigned_technician_id: string | null
          blade_color: string | null
          completed_at: string | null
          created_at: string | null
          current_stage: string | null
          defect_id: string | null
          final_category: number | null
          id: string
          progress_percent: number | null
          start_category: number | null
          started_at: string | null
          status: string
          technician_id: string | null
          turbine_id: string | null
          updated_at: string | null
          work_order_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_technician_id?: string | null
          blade_color?: string | null
          completed_at?: string | null
          created_at?: string | null
          current_stage?: string | null
          defect_id?: string | null
          final_category?: number | null
          id?: string
          progress_percent?: number | null
          start_category?: number | null
          started_at?: string | null
          status?: string
          technician_id?: string | null
          turbine_id?: string | null
          updated_at?: string | null
          work_order_id: string
        }
        Update: {
          assigned_technician_id?: string | null
          blade_color?: string | null
          completed_at?: string | null
          created_at?: string | null
          current_stage?: string | null
          defect_id?: string | null
          final_category?: number | null
          id?: string
          progress_percent?: number | null
          start_category?: number | null
          started_at?: string | null
          status?: string
          technician_id?: string | null
          turbine_id?: string | null
          updated_at?: string | null
          work_order_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "repair_assigned_technician_id_fkey"
            columns: ["assigned_technician_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_defect_id_fkey"
            columns: ["defect_id"]
            isOneToOne: false
            referencedRelation: "defect"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_defect_id_fkey"
            columns: ["defect_id"]
            isOneToOne: false
            referencedRelation: "repair_photos_detailed"
            referencedColumns: ["defect_id"]
          },
          {
            foreignKeyName: "repair_technician_id_fkey"
            columns: ["technician_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_turbine_id_fkey"
            columns: ["turbine_id"]
            isOneToOne: false
            referencedRelation: "repair_photos_detailed"
            referencedColumns: ["turbine_id"]
          },
          {
            foreignKeyName: "repair_turbine_id_fkey"
            columns: ["turbine_id"]
            isOneToOne: false
            referencedRelation: "turbine"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: true
            referencedRelation: "repair_photos_detailed"
            referencedColumns: ["work_order_id"]
          },
          {
            foreignKeyName: "repair_work_order_id_fkey"
            columns: ["work_order_id"]
            isOneToOne: true
            referencedRelation: "work_order"
            referencedColumns: ["id"]
          },
        ]
      }
      repair_photo: {
        Row: {
          capture_order: number
          captured_at: string | null
          created_at: string | null
          filename: string
          id: string
          metadata: Json | null
          repair_id: string
          repair_stage_id: string
          stage_code: string
          storage_path: string
          thumbnail_path: string | null
          uploaded_at: string | null
        }
        ComputedFields: never
        Insert: {
          capture_order?: number
          captured_at?: string | null
          created_at?: string | null
          filename: string
          id?: string
          metadata?: Json | null
          repair_id: string
          repair_stage_id: string
          stage_code: string
          storage_path: string
          thumbnail_path?: string | null
          uploaded_at?: string | null
        }
        Update: {
          capture_order?: number
          captured_at?: string | null
          created_at?: string | null
          filename?: string
          id?: string
          metadata?: Json | null
          repair_id?: string
          repair_stage_id?: string
          stage_code?: string
          storage_path?: string
          thumbnail_path?: string | null
          uploaded_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "repair_photo_repair_id_fkey"
            columns: ["repair_id"]
            isOneToOne: false
            referencedRelation: "repair"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_photo_repair_id_fkey"
            columns: ["repair_id"]
            isOneToOne: false
            referencedRelation: "repair_photos_detailed"
            referencedColumns: ["repair_id"]
          },
          {
            foreignKeyName: "repair_photo_repair_stage_id_fkey"
            columns: ["repair_stage_id"]
            isOneToOne: false
            referencedRelation: "repair_photos_detailed"
            referencedColumns: ["repair_stage_id"]
          },
          {
            foreignKeyName: "repair_photo_repair_stage_id_fkey"
            columns: ["repair_stage_id"]
            isOneToOne: false
            referencedRelation: "repair_stage"
            referencedColumns: ["id"]
          },
        ]
      }
      repair_stage: {
        Row: {
          completed_at: string | null
          created_at: string | null
          enabled: boolean | null
          id: string
          note: string | null
          optional: boolean | null
          repair_id: string
          sort_order: number
          stage_code: string
          stage_label: string
          started_at: string | null
          status: string
          updated_at: string | null
          z1: number | null
          z2: number | null
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string | null
          enabled?: boolean | null
          id?: string
          note?: string | null
          optional?: boolean | null
          repair_id: string
          sort_order: number
          stage_code: string
          stage_label: string
          started_at?: string | null
          status?: string
          updated_at?: string | null
          z1?: number | null
          z2?: number | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string | null
          enabled?: boolean | null
          id?: string
          note?: string | null
          optional?: boolean | null
          repair_id?: string
          sort_order?: number
          stage_code?: string
          stage_label?: string
          started_at?: string | null
          status?: string
          updated_at?: string | null
          z1?: number | null
          z2?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "repair_stage_repair_id_fkey"
            columns: ["repair_id"]
            isOneToOne: false
            referencedRelation: "repair"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_stage_repair_id_fkey"
            columns: ["repair_id"]
            isOneToOne: false
            referencedRelation: "repair_photos_detailed"
            referencedColumns: ["repair_id"]
          },
        ]
      }
      repair_stage_catalog: {
        Row: {
          code: string
          id: number
          label: string
          optional: boolean | null
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          code: string
          id?: number
          label: string
          optional?: boolean | null
          sort_order: number
        }
        Update: {
          code?: string
          id?: number
          label?: string
          optional?: boolean | null
          sort_order?: number
        }
        Relationships: []
      }
      report: {
        Row: {
          filename: string
          generated_at: string
          generated_by: string | null
          id: string
          reference_id: string
          storage_path: string
          type: string
        }
        ComputedFields: never
        Insert: {
          filename: string
          generated_at?: string
          generated_by?: string | null
          id?: string
          reference_id: string
          storage_path: string
          type: string
        }
        Update: {
          filename?: string
          generated_at?: string
          generated_by?: string | null
          id?: string
          reference_id?: string
          storage_path?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_generated_by_fkey"
            columns: ["generated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      turbine: {
        Row: {
          anticlockwise: boolean | null
          created_at: string
          id: string
          latitude: number | null
          longitude: number | null
          manufacturer: string | null
          model: string | null
          name: string
          power_kw: number | null
          powering_date: string | null
          serial_number: string | null
          tower_serial_number: string | null
          updated_at: string
          wind_farm_id: string
        }
        ComputedFields: never
        Insert: {
          anticlockwise?: boolean | null
          created_at?: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          manufacturer?: string | null
          model?: string | null
          name: string
          power_kw?: number | null
          powering_date?: string | null
          serial_number?: string | null
          tower_serial_number?: string | null
          updated_at?: string
          wind_farm_id: string
        }
        Update: {
          anticlockwise?: boolean | null
          created_at?: string
          id?: string
          latitude?: number | null
          longitude?: number | null
          manufacturer?: string | null
          model?: string | null
          name?: string
          power_kw?: number | null
          powering_date?: string | null
          serial_number?: string | null
          tower_serial_number?: string | null
          updated_at?: string
          wind_farm_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "turbine_wind_farm_id_fkey"
            columns: ["wind_farm_id"]
            isOneToOne: false
            referencedRelation: "wind_farm"
            referencedColumns: ["id"]
          },
        ]
      }
      turbine_model_flight_config: {
        Row: {
          blade_length_m: number
          capture_distance_m: number | null
          created_at: string | null
          flight_speed_ms: number | null
          gimbal_pitch_le: number | null
          gimbal_pitch_ps: number | null
          gimbal_pitch_ss: number | null
          gimbal_pitch_te: number | null
          hub_height_m: number
          id: string
          model_name: string
          notes: string | null
          overlap_percent: number | null
          photos_per_face: number | null
          preferred_camera: string | null
          rotor_diameter_m: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          blade_length_m: number
          capture_distance_m?: number | null
          created_at?: string | null
          flight_speed_ms?: number | null
          gimbal_pitch_le?: number | null
          gimbal_pitch_ps?: number | null
          gimbal_pitch_ss?: number | null
          gimbal_pitch_te?: number | null
          hub_height_m: number
          id?: string
          model_name: string
          notes?: string | null
          overlap_percent?: number | null
          photos_per_face?: number | null
          preferred_camera?: string | null
          rotor_diameter_m: number
          updated_at?: string | null
        }
        Update: {
          blade_length_m?: number
          capture_distance_m?: number | null
          created_at?: string | null
          flight_speed_ms?: number | null
          gimbal_pitch_le?: number | null
          gimbal_pitch_ps?: number | null
          gimbal_pitch_ss?: number | null
          gimbal_pitch_te?: number | null
          hub_height_m?: number
          id?: string
          model_name?: string
          notes?: string | null
          overlap_percent?: number | null
          photos_per_face?: number | null
          preferred_camera?: string | null
          rotor_diameter_m?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          role: string
          user_id: string
        }
        Update: {
          created_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      wind_farm: {
        Row: {
          client: string | null
          country: string | null
          created_at: string
          id: string
          latitude: number | null
          location: string
          longitude: number | null
          manager_name: string | null
          manager_role: string | null
          name: string
          powering_date: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          client?: string | null
          country?: string | null
          created_at?: string
          id?: string
          latitude?: number | null
          location: string
          longitude?: number | null
          manager_name?: string | null
          manager_role?: string | null
          name: string
          powering_date?: string | null
          updated_at?: string
        }
        Update: {
          client?: string | null
          country?: string | null
          created_at?: string
          id?: string
          latitude?: number | null
          location?: string
          longitude?: number | null
          manager_name?: string | null
          manager_role?: string | null
          name?: string
          powering_date?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      wind_farm_user: {
        Row: {
          created_at: string
          user_id: string
          wind_farm_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
          wind_farm_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
          wind_farm_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "wind_farm_user_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "wind_farm_user_wind_farm_id_fkey"
            columns: ["wind_farm_id"]
            isOneToOne: false
            referencedRelation: "wind_farm"
            referencedColumns: ["id"]
          },
        ]
      }
      work_order: {
        Row: {
          blade_side: string | null
          cost_amount: number
          created_at: string
          currency: string
          defect_id: string | null
          id: string
          quote_id: string | null
          quote_item_id: string | null
          status: string
          turbine_id: string | null
          updated_at: string
          wind_farm_id: string | null
        }
        ComputedFields: never
        Insert: {
          blade_side?: string | null
          cost_amount?: number
          created_at?: string
          currency?: string
          defect_id?: string | null
          id?: string
          quote_id?: string | null
          quote_item_id?: string | null
          status?: string
          turbine_id?: string | null
          updated_at?: string
          wind_farm_id?: string | null
        }
        Update: {
          blade_side?: string | null
          cost_amount?: number
          created_at?: string
          currency?: string
          defect_id?: string | null
          id?: string
          quote_id?: string | null
          quote_item_id?: string | null
          status?: string
          turbine_id?: string | null
          updated_at?: string
          wind_farm_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "work_order_defect_id_fkey"
            columns: ["defect_id"]
            isOneToOne: false
            referencedRelation: "defect"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_order_defect_id_fkey"
            columns: ["defect_id"]
            isOneToOne: false
            referencedRelation: "repair_photos_detailed"
            referencedColumns: ["defect_id"]
          },
          {
            foreignKeyName: "work_order_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quote"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_order_quote_item_id_fkey"
            columns: ["quote_item_id"]
            isOneToOne: false
            referencedRelation: "quote_item"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_order_turbine_id_fkey"
            columns: ["turbine_id"]
            isOneToOne: false
            referencedRelation: "repair_photos_detailed"
            referencedColumns: ["turbine_id"]
          },
          {
            foreignKeyName: "work_order_turbine_id_fkey"
            columns: ["turbine_id"]
            isOneToOne: false
            referencedRelation: "turbine"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_order_wind_farm_id_fkey"
            columns: ["wind_farm_id"]
            isOneToOne: false
            referencedRelation: "wind_farm"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      repair_photos_detailed: {
        Row: {
          blade_side: string | null
          capture_order: number | null
          captured_at: string | null
          defect_description: string | null
          defect_id: string | null
          defect_severity: number | null
          defect_type: string | null
          filename: string | null
          metadata: Json | null
          photo_id: string | null
          quote_id: string | null
          repair_completed_at: string | null
          repair_id: string | null
          repair_stage_id: string | null
          repair_started_at: string | null
          repair_status: string | null
          stage_code: string | null
          stage_label: string | null
          stage_note: string | null
          stage_order: number | null
          stage_status: string | null
          storage_path: string | null
          technician_email: string | null
          technician_id: string | null
          technician_name: string | null
          thumbnail_path: string | null
          turbine_id: string | null
          turbine_name: string | null
          uploaded_at: string | null
          wind_farm_id: string | null
          wind_farm_name: string | null
          work_order_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "quote_wind_farm_id_fkey"
            columns: ["wind_farm_id"]
            isOneToOne: false
            referencedRelation: "wind_farm"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "repair_technician_id_fkey"
            columns: ["technician_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_order_quote_id_fkey"
            columns: ["quote_id"]
            isOneToOne: false
            referencedRelation: "quote"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _cascade_delete_rows: {
        Args: {
          p_counts: Json
          p_depth: number
          p_ids: string[]
          p_table: unknown
        }
        Returns: Json
      }
      create_wind_farm: {
        Args: {
          p_client?: string
          p_country?: string
          p_latitude?: number
          p_location: string
          p_longitude?: number
          p_name: string
        }
        Returns: {
          client: string | null
          country: string | null
          created_at: string
          id: string
          latitude: number | null
          location: string
          longitude: number | null
          manager_name: string | null
          manager_role: string | null
          name: string
          powering_date: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "wind_farm"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      delete_wind_farm_cascade: {
        Args: { p_dry_run?: boolean; p_wind_farm_id: string }
        Returns: Json
      }
      get_campaign_photo_stats: {
        Args: { campaign_id_param: string }
        Returns: {
          blades_with_photos: number
          earliest_capture: string
          faces_with_photos: number
          latest_capture: string
          total_analyzed: number
          total_photos: number
        }[]
      }
      get_campaign_upload_progress: {
        Args: { campaign_id_param: string }
        Returns: {
          analyzed_count: number
          blade_id: string
          blade_position: number
          face: string
          photo_count: number
        }[]
      }
      get_cleaning_photo_uploaders: {
        Args: { photo_ids: string[] }
        Returns: {
          photo_id: string
          uploader_name: string
        }[]
      }
      get_cleaning_photos_by_zone: {
        Args: { campaign_id_param: string }
        Returns: {
          cleaning_zone_id: string
          photo_count: number
          photos: Json
          zone_code: string
          zone_label: string
          zone_order: number
        }[]
      }
      get_defects_dashboard: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_search?: string
          p_sort_dir?: string
          p_sort_field?: string
        }
        Returns: {
          action_text: string
          action_urgency: string
          asset_name: string
          blade_id: string
          blade_position: number
          category: number
          defect_type: string
          height_cm: number
          id: string
          inspection_id: string
          next_step: string
          notes: string
          resolved: boolean
          root_cause: string
          root_distance: number
          side: string
          total_count: number
          turbine_model: string
          turbine_name: string
          width_cm: number
        }[]
      }
      get_hoist_cert_items: {
        Args: { campaign_id_param: string }
        Returns: {
          hoist_item_id: string
          item_code: string
          item_label: string
          item_order: number
          item_type: string
          measurement_unit: string
          measurement_value: string
          passed: boolean
          photo_count: number
          photos: Json
        }[]
      }
      get_hoist_photo_uploaders: {
        Args: { photo_ids: string[] }
        Returns: {
          photo_id: string
          uploader_name: string
        }[]
      }
      get_repair_photo_uploaders: {
        Args: { photo_ids: string[] }
        Returns: {
          photo_id: string
          uploader_name: string
        }[]
      }
      get_repair_photos_by_stage: {
        Args: { repair_id_param: string }
        Returns: {
          photo_count: number
          photos: Json
          repair_stage_id: string
          stage_code: string
          stage_label: string
          stage_note: string
          stage_order: number
          stage_status: string
        }[]
      }
      get_repairs_for_quote: {
        Args: { quote_id_param: string }
        Returns: {
          completed_at: string
          defect_id: string
          defect_severity: number
          defect_type: string
          repair_id: string
          repair_status: string
          started_at: string
          technician_name: string
          total_photos: number
          turbine_name: string
          work_order_id: string
        }[]
      }
      get_upload_records: {
        Args: Record<PropertyKey, never>
        Returns: {
          campaign_id: string
          campaign_name: string
          photo_count: number
          status: string
          turbine_names: string[]
          uploaded_at: string
          uploaded_by: string
          wind_farm_id: string
          wind_farm_name: string
        }[]
      }
      get_user_role: { Args: Record<PropertyKey, never>; Returns: string }
      get_wind_farm_detail: {
        Args: { p_wind_farm_id: string }
        Returns: {
          id: string
          inspections_count: number
          location: string
          name: string
          oldest_inspection: string
          powering_date: string
          sub_assets_count: number
          total_power: number
        }[]
      }
      get_wind_farm_subassets: {
        Args: { p_wind_farm_id: string }
        Returns: {
          id: string
          inspections_count: number
          last_inspection: string
          model: string
          name: string
          power_kw: number
          powering_date: string
          serial_number: string
        }[]
      }
      get_wind_farms_dashboard: {
        Args: Record<PropertyKey, never>
        Returns: {
          id: string
          inspections_count: number
          name: string
          oldest_inspection: string
          powering_date: string
          sub_assets_count: number
          total_power: number
        }[]
      }
      recompute_campaign_defect_numbers: {
        Args: { p_campaign_id: string }
        Returns: undefined
      }
      recompute_repair_campaign_status: {
        Args: { p_quote_id: string }
        Returns: undefined
      }
      set_field_campaign_status: {
        Args: { p_campaign_id: string; p_status: string }
        Returns: string
      }
      toggle_defect_resolved: {
        Args: { p_defect_id: string; p_resolved: boolean }
        Returns: undefined
      }
      user_can_access_farm: { Args: { farm: string }; Returns: boolean }
      user_has_any_role: { Args: { roles: string[] }; Returns: boolean }
      user_roles_array: { Args: Record<PropertyKey, never>; Returns: string[] }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
