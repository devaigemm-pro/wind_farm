-- Reference snapshot of schema "public". NOT a migration.

-- Generated 2026-12-29T04:27:46.848Z by scripts/dump-schema.mjs



create table public.annotation (
  id uuid not null default gen_random_uuid(),
  inspection_id uuid not null,
  thumbnail_id text not null,
  x numeric not null,
  y numeric not null,
  w numeric not null,
  h numeric not null,
  angle numeric not null default 0,
  type text not null,
  category integer not null,
  note text default ''::text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  root_cause text default ''::text,
  next_step text default ''::text,
  side text,
  root_distance numeric,
  is_defect boolean not null default false
);

alter table public.annotation enable row level security;

create table public.annotation_comment (
  id uuid not null default gen_random_uuid(),
  annotation_id uuid not null,
  author_name text not null default 'Inspector'::text,
  text text not null,
  created_at timestamp with time zone not null default now()
);

alter table public.annotation_comment enable row level security;

create table public.annotation_type (
  id uuid not null default gen_random_uuid(),
  name text not null,
  display_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamp with time zone not null default now()
);

alter table public.annotation_type enable row level security;

create table public.asset_document (
  id uuid not null default gen_random_uuid(),
  wind_farm_id uuid not null,
  file_name text not null,
  file_path text not null,
  file_size bigint default 0,
  mime_type text,
  uploaded_by uuid,
  created_at timestamp with time zone not null default now()
);

alter table public.asset_document enable row level security;

create table public.blade (
  id uuid not null default gen_random_uuid(),
  turbine_id uuid not null,
  "position" integer not null,
  serial_number character varying,
  length_meters numeric,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

alter table public.blade enable row level security;

create table public.campaign (
  id uuid not null default gen_random_uuid(),
  name text not null,
  wind_farm_id uuid not null,
  created_by uuid,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  status text default 'awaiting_photos'::text,
  type text not null default 'inspection'::text,
  turbine_id uuid,
  quote_id uuid,
  report_comment text,
  report_recommendation text,
  hoist_details jsonb,
  parent_campaign_id uuid
);

alter table public.campaign enable row level security;

create table public.cleaning_photo (
  id uuid not null default gen_random_uuid(),
  campaign_id uuid not null,
  cleaning_zone_id uuid,
  zone_code text not null,
  storage_path text not null,
  thumbnail_path text,
  filename text not null,
  capture_order integer not null default 1,
  captured_at timestamp with time zone,
  uploaded_at timestamp with time zone default now(),
  metadata jsonb default '{}'::jsonb,
  created_at timestamp with time zone default now()
);

alter table public.cleaning_photo enable row level security;

create table public.defect (
  id uuid not null default gen_random_uuid(),
  inspection_id uuid not null,
  type character varying not null,
  severity integer not null,
  distance_from_root numeric not null,
  description text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  width_cm numeric default 0,
  height_cm numeric default 0,
  side character varying(2) default 'LE'::character varying,
  action_text text,
  action_urgency character varying(10) default 'medium'::character varying,
  next_step text,
  root_cause text,
  notes text,
  resolved boolean default false,
  defect_number text,
  defect_identifier text
);

alter table public.defect enable row level security;

create table public.defect_comment (
  id uuid not null default gen_random_uuid(),
  defect_id uuid not null,
  author_id uuid,
  text text not null,
  created_at timestamp with time zone not null default now()
);

alter table public.defect_comment enable row level security;

create table public.defect_image (
  defect_id uuid not null,
  evidence_id uuid not null
);

alter table public.defect_image enable row level security;

create table public.defect_import (
  id uuid not null default gen_random_uuid(),
  uploaded_by uuid,
  file_name text,
  total integer not null default 0,
  ok_count integer not null default 0,
  error_count integer not null default 0,
  created_at timestamp with time zone not null default now()
);

alter table public.defect_import enable row level security;

create table public.defect_import_row (
  id uuid not null default gen_random_uuid(),
  import_id uuid not null,
  fila integer,
  parque text,
  turbina text,
  ubicacion_danio text,
  defect_identifier text,
  serial_pala text,
  lado text,
  tipo text,
  status text not null,
  motivo text,
  created_at timestamp with time zone not null default now()
);

alter table public.defect_import_row enable row level security;

create table public.evidence (
  id uuid not null default gen_random_uuid(),
  inspection_id uuid not null,
  filename character varying not null,
  mime_type character varying not null,
  size_bytes integer not null,
  storage_path character varying not null,
  geo_lat numeric,
  geo_lng numeric,
  uploaded_at timestamp with time zone not null default now()
);

alter table public.evidence enable row level security;

create table public.hoist_cert_item (
  id uuid not null default gen_random_uuid(),
  campaign_id uuid not null,
  item_code text not null,
  item_type text not null,
  passed boolean,
  measurement_value text,
  measurement_unit text,
  metadata jsonb default '{}'::jsonb,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

alter table public.hoist_cert_item enable row level security;

create table public.hoist_cert_photo (
  id uuid not null default gen_random_uuid(),
  campaign_id uuid not null,
  hoist_item_id uuid,
  item_code text not null,
  storage_path text not null,
  thumbnail_path text,
  filename text not null,
  capture_order integer not null default 1,
  captured_at timestamp with time zone,
  uploaded_at timestamp with time zone default now(),
  metadata jsonb default '{}'::jsonb,
  created_at timestamp with time zone default now()
);

alter table public.hoist_cert_photo enable row level security;

create table public.inspection (
  id uuid not null default gen_random_uuid(),
  blade_id uuid,
  inspector_id uuid,
  status character varying not null default 'in_progress'::character varying,
  stage character varying not null default 'planned'::character varying,
  scheduled_date date not null,
  completed_at timestamp with time zone,
  approved_by uuid,
  approved_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  campaign_id uuid,
  inspection_type text default 'blades'::text,
  photos_count integer default 0,
  viewed_percent numeric default 0,
  notes text,
  turbine_id uuid,
  vertical_blade text default 'A'::text,
  inspected_by text
);

alter table public.inspection enable row level security;

create table public.inspection_photo (
  id uuid not null default gen_random_uuid(),
  campaign_id uuid not null,
  inspection_id uuid,
  blade_id uuid not null,
  face text not null,
  radial_position numeric not null,
  flight_plan_order integer not null,
  storage_path text not null,
  filename text not null,
  thumbnail_path text,
  width_px integer,
  height_px integer,
  captured_at timestamp with time zone,
  uploaded_at timestamp with time zone not null default now(),
  analyzed boolean default false,
  metadata jsonb default '{}'::jsonb,
  is_tagged boolean default false,
  repair_stage text,
  repair_selected boolean default false,
  defect_id uuid
);

alter table public.inspection_photo enable row level security;

create table public.profiles (
  id uuid not null,
  email character varying not null,
  name character varying not null,
  role character varying not null default 'inspector'::character varying,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  last_name character varying,
  rut character varying
);

alter table public.profiles enable row level security;

create table public.quote (
  id uuid not null default gen_random_uuid(),
  turbine_id uuid,
  wind_farm_id uuid,
  requested_by uuid,
  status text not null default 'requested'::text,
  currency text not null default 'CLP'::text,
  quoted_by uuid,
  quoted_at timestamp with time zone,
  approved_by uuid,
  approved_at timestamp with time zone,
  total_amount numeric not null default 0,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

alter table public.quote enable row level security;

create table public.quote_item (
  id uuid not null default gen_random_uuid(),
  quote_id uuid not null,
  defect_id uuid,
  labor_hours numeric not null default 0,
  hourly_rate numeric not null default 0,
  labor_subtotal numeric not null default 0,
  materials jsonb not null default '[]'::jsonb,
  materials_subtotal numeric not null default 0,
  item_total numeric not null default 0,
  created_at timestamp with time zone not null default now(),
  technicians integer not null default 1
);

alter table public.quote_item enable row level security;

create table public.repair (
  id uuid not null default gen_random_uuid(),
  work_order_id uuid not null,
  defect_id uuid,
  turbine_id uuid,
  technician_id uuid,
  status text not null default 'in_progress'::text,
  current_stage text,
  started_at timestamp with time zone default now(),
  completed_at timestamp with time zone,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  start_category integer,
  final_category integer,
  assigned_technician_id uuid,
  progress_percent integer,
  blade_color text
);

alter table public.repair enable row level security;

create table public.repair_photo (
  id uuid not null default gen_random_uuid(),
  repair_id uuid not null,
  repair_stage_id uuid not null,
  stage_code text not null,
  storage_path text not null,
  thumbnail_path text,
  filename text not null,
  capture_order integer not null default 1,
  captured_at timestamp with time zone,
  uploaded_at timestamp with time zone default now(),
  metadata jsonb,
  created_at timestamp with time zone default now()
);

alter table public.repair_photo enable row level security;

create table public.repair_stage (
  id uuid not null default gen_random_uuid(),
  repair_id uuid not null,
  stage_code text not null,
  stage_label text not null,
  sort_order integer not null,
  note text,
  status text not null default 'pending'::text,
  started_at timestamp with time zone,
  completed_at timestamp with time zone,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  z1 numeric,
  z2 numeric,
  optional boolean default false,
  enabled boolean default true
);

alter table public.repair_stage enable row level security;

create table public.repair_stage_catalog (
  id integer not null default nextval('repair_stage_catalog_id_seq'::regclass),
  code text not null,
  label text not null,
  sort_order integer not null,
  optional boolean default false
);

alter table public.repair_stage_catalog enable row level security;

create table public.report (
  id uuid not null default gen_random_uuid(),
  type character varying not null,
  reference_id uuid not null,
  generated_by uuid,
  storage_path character varying not null,
  filename character varying not null,
  generated_at timestamp with time zone not null default now()
);

alter table public.report enable row level security;

create table public.turbine (
  id uuid not null default gen_random_uuid(),
  wind_farm_id uuid not null,
  name character varying not null,
  model character varying,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  power_kw numeric default 0,
  serial_number text,
  tower_serial_number text,
  anticlockwise boolean default false,
  powering_date timestamp with time zone,
  latitude numeric,
  longitude numeric,
  manufacturer character varying
);

alter table public.turbine enable row level security;

create table public.turbine_model_flight_config (
  id uuid not null default gen_random_uuid(),
  model_name text not null,
  hub_height_m numeric not null,
  rotor_diameter_m numeric not null,
  blade_length_m numeric not null,
  capture_distance_m numeric default 4,
  overlap_percent numeric default 75,
  photos_per_face integer default 20,
  preferred_camera text default 'tele_70mm'::text,
  flight_speed_ms numeric default 2,
  gimbal_pitch_le numeric default '-90'::integer,
  gimbal_pitch_te numeric default '-90'::integer,
  gimbal_pitch_ss numeric default 0,
  gimbal_pitch_ps numeric default 0,
  notes text,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

alter table public.turbine_model_flight_config enable row level security;

create table public.user_roles (
  user_id uuid not null,
  role character varying not null,
  created_at timestamp with time zone not null default now()
);

alter table public.user_roles enable row level security;

create table public.wind_farm (
  id uuid not null default gen_random_uuid(),
  name character varying not null,
  location character varying not null,
  latitude numeric,
  longitude numeric,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  powering_date timestamp with time zone,
  manager_name text,
  manager_role text default 'Document Manager'::text,
  country character varying,
  client character varying
);

alter table public.wind_farm enable row level security;

create table public.wind_farm_user (
  wind_farm_id uuid not null,
  user_id uuid not null,
  created_at timestamp with time zone not null default now()
);

alter table public.wind_farm_user enable row level security;

create table public.work_order (
  id uuid not null default gen_random_uuid(),
  quote_id uuid,
  quote_item_id uuid,
  defect_id uuid,
  turbine_id uuid,
  wind_farm_id uuid,
  blade_side text,
  cost_amount numeric not null default 0,
  currency text not null default 'CLP'::text,
  status text not null default 'open'::text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

alter table public.work_order enable row level security;

alter table annotation add constraint annotation_category_check CHECK (((category >= 1) AND (category <= 5)));

alter table annotation add constraint annotation_pkey PRIMARY KEY (id);

alter table annotation_comment add constraint annotation_comment_pkey PRIMARY KEY (id);

alter table annotation_type add constraint annotation_type_name_key UNIQUE (name);

alter table annotation_type add constraint annotation_type_pkey PRIMARY KEY (id);

alter table asset_document add constraint asset_document_pkey PRIMARY KEY (id);

alter table blade add constraint blade_pkey PRIMARY KEY (id);

alter table blade add constraint blade_position_check CHECK ((("position" >= 1) AND ("position" <= 3)));

alter table blade add constraint blade_turbine_id_position_key UNIQUE (turbine_id, "position");

alter table campaign add constraint campaign_pkey PRIMARY KEY (id);

alter table campaign add constraint campaign_status_check CHECK ((status = ANY (ARRAY['awaiting_photos'::text, 'photos_uploaded'::text, 'annotating'::text, 'completed'::text, 'repair_open'::text, 'repair_in_progress'::text, 'repair_done'::text, 'cleaning_open'::text, 'cleaning_in_progress'::text, 'cleaning_done'::text, 'hoist_open'::text, 'hoist_in_progress'::text, 'hoist_done'::text])));

alter table campaign add constraint campaign_type_check CHECK ((type = ANY (ARRAY['inspection'::text, 'repair'::text, 'cleaning'::text, 'hoist_certification'::text, 'hoist_certification_group'::text])));

alter table cleaning_photo add constraint cleaning_photo_pkey PRIMARY KEY (id);

alter table defect add constraint defect_action_urgency_check CHECK (((action_urgency)::text = ANY ((ARRAY['high'::character varying, 'medium'::character varying, 'low'::character varying])::text[])));

alter table defect add constraint defect_distance_from_root_check CHECK ((distance_from_root >= (0)::numeric));

alter table defect add constraint defect_pkey PRIMARY KEY (id);

alter table defect add constraint defect_severity_check CHECK (((severity >= 1) AND (severity <= 5)));

alter table defect add constraint defect_side_check CHECK (((side)::text = ANY ((ARRAY['LE'::character varying, 'SS'::character varying, 'TE'::character varying, 'PS'::character varying])::text[])));

alter table defect add constraint defect_type_check CHECK (((type)::text = ANY (ARRAY['CRACK ON V-PROFILE'::text, 'LE EROSION'::text, 'OTHER ADD-ONS MISSING'::text, '45° CRACKS ON SURFACE (CUTTING FROM FACTORY)'::text, 'PINHOLES'::text, 'BOLT LOOSE/MISSING'::text, 'CLOGGED DRAIN HOLE'::text, 'CRACK'::text, 'crack'::text, 'PAINT DAMAGES'::text, 'OPEN BOND LINE IN TE'::text, 'VOIDS'::text, 'VORTEX (MISSING PANELS)'::text, 'vortex'::text, 'OTHER'::text, 'LONGITUDINAL CRACKS ON LE OR TE BOND LINES'::text, 'delamination'::text, 'OTHER CRACKS ON SURFACE'::text, 'le_erosion'::text, 'LIGHTNING DAMAGE'::text, 'SHELL DELAMINATION'::text, 'lightning_damage'::text, 'other'::text, 'TE EROSION'::text, 'LE TAPE'::text, 'paint_defect'::text, 'BLADES WITH HYDRAULIC OIL'::text])));

alter table defect_comment add constraint defect_comment_pkey PRIMARY KEY (id);

alter table defect_image add constraint defect_image_pkey PRIMARY KEY (defect_id, evidence_id);

alter table defect_import add constraint defect_import_pkey PRIMARY KEY (id);

alter table defect_import_row add constraint defect_import_row_pkey PRIMARY KEY (id);

alter table evidence add constraint evidence_mime_type_check CHECK (((mime_type)::text = ANY ((ARRAY['image/jpeg'::character varying, 'image/png'::character varying])::text[])));

alter table evidence add constraint evidence_pkey PRIMARY KEY (id);

alter table evidence add constraint evidence_size_bytes_check CHECK (((size_bytes > 0) AND (size_bytes <= 20971520)));

alter table hoist_cert_item add constraint hoist_cert_item_campaign_id_item_code_key UNIQUE (campaign_id, item_code);

alter table hoist_cert_item add constraint hoist_cert_item_pkey PRIMARY KEY (id);

alter table hoist_cert_photo add constraint hoist_cert_photo_pkey PRIMARY KEY (id);

alter table inspection add constraint inspection_pkey PRIMARY KEY (id);

alter table inspection add constraint inspection_stage_check CHECK (((stage)::text = ANY ((ARRAY['planned'::character varying, 'inspect'::character varying, 'annotate'::character varying, 'analyze'::character varying, 'report'::character varying])::text[])));

alter table inspection add constraint inspection_status_check CHECK (((status)::text = ANY ((ARRAY['in_progress'::character varying, 'completed'::character varying, 'approved'::character varying])::text[])));

alter table inspection add constraint inspection_vertical_blade_check CHECK ((vertical_blade = ANY (ARRAY['A'::text, 'B'::text, 'C'::text])));

alter table inspection_photo add constraint inspection_photo_face_check CHECK ((face = ANY (ARRAY['leading_edge'::text, 'trailing_edge'::text, 'suction_side'::text, 'pressure_side'::text])));

alter table inspection_photo add constraint inspection_photo_pkey PRIMARY KEY (id);

alter table inspection_photo add constraint inspection_photo_radial_position_check CHECK (((radial_position >= (0)::numeric) AND (radial_position <= (1)::numeric)));

alter table inspection_photo add constraint uq_inspection_photo_capture UNIQUE (campaign_id, blade_id, face, flight_plan_order);

alter table profiles add constraint profiles_email_key UNIQUE (email);

alter table profiles add constraint profiles_pkey PRIMARY KEY (id);

alter table profiles add constraint profiles_role_check CHECK (((role)::text = ANY ((ARRAY['inspector'::character varying, 'supervisor'::character varying, 'admin'::character varying, 'client'::character varying, 'technician'::character varying, 'analyst_ss'::character varying, 'analyst_sr'::character varying])::text[])));

alter table quote add constraint quote_currency_check CHECK ((currency = ANY (ARRAY['CLP'::text, 'USD'::text])));

alter table quote add constraint quote_pkey PRIMARY KEY (id);

alter table quote add constraint quote_status_check CHECK ((status = ANY (ARRAY['requested'::text, 'quoted'::text, 'approved'::text, 'rejected'::text])));

alter table quote_item add constraint quote_item_pkey PRIMARY KEY (id);

alter table repair add constraint repair_pkey PRIMARY KEY (id);

alter table repair add constraint repair_work_order_id_key UNIQUE (work_order_id);

alter table repair_photo add constraint repair_photo_pkey PRIMARY KEY (id);

alter table repair_stage add constraint repair_stage_pkey PRIMARY KEY (id);

alter table repair_stage add constraint repair_stage_repair_id_stage_code_key UNIQUE (repair_id, stage_code);

alter table repair_stage_catalog add constraint repair_stage_catalog_code_key UNIQUE (code);

alter table repair_stage_catalog add constraint repair_stage_catalog_pkey PRIMARY KEY (id);

alter table report add constraint report_pkey PRIMARY KEY (id);

alter table report add constraint report_type_check CHECK (((type)::text = ANY ((ARRAY['inspection'::character varying, 'consolidated'::character varying, 'repair'::character varying, 'cleaning'::character varying, 'hoist_certification'::character varying, 'hoist_not_certified'::character varying, 'campaign_progress'::character varying, 'repair_history'::character varying, 'repair_category_xlsx'::character varying])::text[])));

alter table turbine add constraint turbine_pkey PRIMARY KEY (id);

alter table turbine_model_flight_config add constraint turbine_model_flight_config_model_name_key UNIQUE (model_name);

alter table turbine_model_flight_config add constraint turbine_model_flight_config_pkey PRIMARY KEY (id);

alter table user_roles add constraint user_roles_pkey PRIMARY KEY (user_id, role);

alter table user_roles add constraint user_roles_role_check CHECK (((role)::text = ANY ((ARRAY['inspector'::character varying, 'supervisor'::character varying, 'admin'::character varying, 'client'::character varying, 'technician'::character varying, 'analyst_ss'::character varying, 'analyst_sr'::character varying])::text[])));

alter table wind_farm add constraint wind_farm_name_key UNIQUE (name);

alter table wind_farm add constraint wind_farm_pkey PRIMARY KEY (id);

alter table wind_farm_user add constraint wind_farm_user_pkey PRIMARY KEY (wind_farm_id, user_id);

alter table work_order add constraint work_order_currency_check CHECK ((currency = ANY (ARRAY['CLP'::text, 'USD'::text])));

alter table work_order add constraint work_order_pkey PRIMARY KEY (id);

alter table work_order add constraint work_order_status_check CHECK ((status = ANY (ARRAY['open'::text, 'in_progress'::text, 'done'::text, 'cancelled'::text])));

alter table asset_document add constraint asset_document_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES profiles(id) ON DELETE SET NULL;

alter table asset_document add constraint asset_document_wind_farm_id_fkey FOREIGN KEY (wind_farm_id) REFERENCES wind_farm(id) ON DELETE CASCADE;

alter table blade add constraint blade_turbine_id_fkey FOREIGN KEY (turbine_id) REFERENCES turbine(id) ON DELETE RESTRICT;

alter table campaign add constraint campaign_created_by_fkey FOREIGN KEY (created_by) REFERENCES profiles(id) ON DELETE SET NULL;

alter table campaign add constraint campaign_parent_campaign_id_fkey FOREIGN KEY (parent_campaign_id) REFERENCES campaign(id) ON DELETE CASCADE;

alter table campaign add constraint campaign_quote_id_fkey FOREIGN KEY (quote_id) REFERENCES quote(id) ON DELETE SET NULL;

alter table campaign add constraint campaign_turbine_id_fkey FOREIGN KEY (turbine_id) REFERENCES turbine(id) ON DELETE SET NULL;

alter table campaign add constraint campaign_wind_farm_id_fkey FOREIGN KEY (wind_farm_id) REFERENCES wind_farm(id) ON DELETE CASCADE;

alter table cleaning_photo add constraint cleaning_photo_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES campaign(id) ON DELETE CASCADE;

alter table defect add constraint defect_inspection_id_fkey FOREIGN KEY (inspection_id) REFERENCES inspection(id) ON DELETE CASCADE;

alter table defect_comment add constraint defect_comment_author_id_fkey FOREIGN KEY (author_id) REFERENCES profiles(id) ON DELETE SET NULL;

alter table defect_comment add constraint defect_comment_defect_id_fkey FOREIGN KEY (defect_id) REFERENCES defect(id) ON DELETE CASCADE;

alter table defect_image add constraint defect_image_defect_id_fkey FOREIGN KEY (defect_id) REFERENCES defect(id) ON DELETE CASCADE;

alter table defect_image add constraint defect_image_evidence_id_fkey FOREIGN KEY (evidence_id) REFERENCES evidence(id) ON DELETE CASCADE;

alter table defect_import add constraint defect_import_uploaded_by_fkey FOREIGN KEY (uploaded_by) REFERENCES profiles(id) ON DELETE SET NULL;

alter table defect_import_row add constraint defect_import_row_import_id_fkey FOREIGN KEY (import_id) REFERENCES defect_import(id) ON DELETE CASCADE;

alter table evidence add constraint evidence_inspection_id_fkey FOREIGN KEY (inspection_id) REFERENCES inspection(id) ON DELETE CASCADE;

alter table hoist_cert_item add constraint hoist_cert_item_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES campaign(id) ON DELETE CASCADE;

alter table hoist_cert_photo add constraint hoist_cert_photo_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES campaign(id) ON DELETE CASCADE;

alter table hoist_cert_photo add constraint hoist_cert_photo_hoist_item_id_fkey FOREIGN KEY (hoist_item_id) REFERENCES hoist_cert_item(id) ON DELETE CASCADE;

alter table inspection add constraint inspection_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES profiles(id) ON DELETE SET NULL;

alter table inspection add constraint inspection_blade_id_fkey FOREIGN KEY (blade_id) REFERENCES blade(id) ON DELETE RESTRICT;

alter table inspection add constraint inspection_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES campaign(id) ON DELETE SET NULL;

alter table inspection add constraint inspection_inspector_id_fkey FOREIGN KEY (inspector_id) REFERENCES profiles(id) ON DELETE SET NULL;

alter table inspection add constraint inspection_turbine_id_fkey FOREIGN KEY (turbine_id) REFERENCES turbine(id);

alter table inspection_photo add constraint inspection_photo_blade_id_fkey FOREIGN KEY (blade_id) REFERENCES blade(id) ON DELETE CASCADE;

alter table inspection_photo add constraint inspection_photo_campaign_id_fkey FOREIGN KEY (campaign_id) REFERENCES campaign(id) ON DELETE CASCADE;

alter table inspection_photo add constraint inspection_photo_defect_id_fkey FOREIGN KEY (defect_id) REFERENCES defect(id) ON DELETE SET NULL;

alter table inspection_photo add constraint inspection_photo_inspection_id_fkey FOREIGN KEY (inspection_id) REFERENCES inspection(id) ON DELETE SET NULL;

alter table profiles add constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table quote add constraint quote_approved_by_fkey FOREIGN KEY (approved_by) REFERENCES profiles(id) ON DELETE SET NULL;

alter table quote add constraint quote_quoted_by_fkey FOREIGN KEY (quoted_by) REFERENCES profiles(id) ON DELETE SET NULL;

alter table quote add constraint quote_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES profiles(id) ON DELETE SET NULL;

alter table quote add constraint quote_turbine_id_fkey FOREIGN KEY (turbine_id) REFERENCES turbine(id) ON DELETE SET NULL;

alter table quote add constraint quote_wind_farm_id_fkey FOREIGN KEY (wind_farm_id) REFERENCES wind_farm(id) ON DELETE SET NULL;

alter table quote_item add constraint quote_item_defect_id_fkey FOREIGN KEY (defect_id) REFERENCES defect(id) ON DELETE SET NULL;

alter table quote_item add constraint quote_item_quote_id_fkey FOREIGN KEY (quote_id) REFERENCES quote(id) ON DELETE CASCADE;

alter table repair add constraint repair_assigned_technician_id_fkey FOREIGN KEY (assigned_technician_id) REFERENCES profiles(id);

alter table repair add constraint repair_defect_id_fkey FOREIGN KEY (defect_id) REFERENCES defect(id);

alter table repair add constraint repair_technician_id_fkey FOREIGN KEY (technician_id) REFERENCES profiles(id) ON DELETE SET NULL;

alter table repair add constraint repair_turbine_id_fkey FOREIGN KEY (turbine_id) REFERENCES turbine(id);

alter table repair add constraint repair_work_order_id_fkey FOREIGN KEY (work_order_id) REFERENCES work_order(id) ON DELETE CASCADE;

alter table repair_photo add constraint repair_photo_repair_id_fkey FOREIGN KEY (repair_id) REFERENCES repair(id) ON DELETE CASCADE;

alter table repair_photo add constraint repair_photo_repair_stage_id_fkey FOREIGN KEY (repair_stage_id) REFERENCES repair_stage(id) ON DELETE CASCADE;

alter table repair_stage add constraint repair_stage_repair_id_fkey FOREIGN KEY (repair_id) REFERENCES repair(id) ON DELETE CASCADE;

alter table report add constraint report_generated_by_fkey FOREIGN KEY (generated_by) REFERENCES profiles(id) ON DELETE SET NULL;

alter table turbine add constraint turbine_wind_farm_id_fkey FOREIGN KEY (wind_farm_id) REFERENCES wind_farm(id) ON DELETE RESTRICT;

alter table user_roles add constraint user_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

alter table wind_farm_user add constraint wind_farm_user_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;

alter table wind_farm_user add constraint wind_farm_user_wind_farm_id_fkey FOREIGN KEY (wind_farm_id) REFERENCES wind_farm(id) ON DELETE CASCADE;

alter table work_order add constraint work_order_defect_id_fkey FOREIGN KEY (defect_id) REFERENCES defect(id) ON DELETE SET NULL;

alter table work_order add constraint work_order_quote_id_fkey FOREIGN KEY (quote_id) REFERENCES quote(id) ON DELETE SET NULL;

alter table work_order add constraint work_order_quote_item_id_fkey FOREIGN KEY (quote_item_id) REFERENCES quote_item(id) ON DELETE SET NULL;

alter table work_order add constraint work_order_turbine_id_fkey FOREIGN KEY (turbine_id) REFERENCES turbine(id) ON DELETE SET NULL;

alter table work_order add constraint work_order_wind_farm_id_fkey FOREIGN KEY (wind_farm_id) REFERENCES wind_farm(id) ON DELETE SET NULL;

CREATE INDEX campaign_parent_campaign_id_idx ON public.campaign USING btree (parent_campaign_id);

CREATE INDEX idx_annotation_comment_annotation_id ON public.annotation_comment USING btree (annotation_id);

CREATE INDEX idx_annotation_inspection_id ON public.annotation USING btree (inspection_id);

CREATE INDEX idx_annotation_thumbnail ON public.annotation USING btree (inspection_id, thumbnail_id);

CREATE INDEX idx_asset_document_wind_farm_id ON public.asset_document USING btree (wind_farm_id);

CREATE INDEX idx_campaign_quote ON public.campaign USING btree (quote_id);

CREATE INDEX idx_campaign_turbine ON public.campaign USING btree (turbine_id);

CREATE INDEX idx_campaign_type ON public.campaign USING btree (type);

CREATE INDEX idx_campaign_wind_farm_id ON public.campaign USING btree (wind_farm_id);

CREATE INDEX idx_cleaning_photo_campaign ON public.cleaning_photo USING btree (campaign_id);

CREATE INDEX idx_cleaning_photo_zone ON public.cleaning_photo USING btree (campaign_id, zone_code);

CREATE INDEX idx_defect_comment_defect_id ON public.defect_comment USING btree (defect_id);

CREATE INDEX idx_defect_import_created_at ON public.defect_import USING btree (created_at DESC);

CREATE INDEX idx_defect_import_row_import_id ON public.defect_import_row USING btree (import_id);

CREATE INDEX idx_defect_inspection ON public.defect USING btree (inspection_id);

CREATE INDEX idx_defect_type_severity ON public.defect USING btree (type, severity);

CREATE INDEX idx_evidence_inspection ON public.evidence USING btree (inspection_id);

CREATE INDEX idx_flight_config_model_name ON public.turbine_model_flight_config USING btree (model_name);

CREATE INDEX idx_hoist_cert_photo_hoist_item_id ON public.hoist_cert_photo USING btree (hoist_item_id);

CREATE INDEX idx_hoist_item_campaign ON public.hoist_cert_item USING btree (campaign_id);

CREATE INDEX idx_hoist_photo_campaign ON public.hoist_cert_photo USING btree (campaign_id);

CREATE INDEX idx_hoist_photo_item ON public.hoist_cert_photo USING btree (campaign_id, item_code);

CREATE INDEX idx_inspection_blade_scheduled ON public.inspection USING btree (blade_id, scheduled_date DESC);

CREATE INDEX idx_inspection_campaign_id ON public.inspection USING btree (campaign_id);

CREATE INDEX idx_inspection_inspector ON public.inspection USING btree (inspector_id);

CREATE INDEX idx_inspection_photo_blade ON public.inspection_photo USING btree (blade_id);

CREATE INDEX idx_inspection_photo_campaign ON public.inspection_photo USING btree (campaign_id);

CREATE INDEX idx_inspection_photo_defect_id ON public.inspection_photo USING btree (defect_id);

CREATE INDEX idx_inspection_photo_face ON public.inspection_photo USING btree (blade_id, face);

CREATE INDEX idx_inspection_photo_inspection_id ON public.inspection_photo USING btree (inspection_id);

CREATE INDEX idx_inspection_photo_order ON public.inspection_photo USING btree (campaign_id, blade_id, face, flight_plan_order);

CREATE INDEX idx_inspection_photo_repair_defect ON public.inspection_photo USING btree (campaign_id, defect_id, repair_stage);

CREATE INDEX idx_inspection_photo_repair_stage ON public.inspection_photo USING btree (campaign_id, repair_stage);

CREATE INDEX idx_inspection_stage ON public.inspection USING btree (stage);

CREATE INDEX idx_inspection_status ON public.inspection USING btree (status);

CREATE INDEX idx_inspection_turbine_id ON public.inspection USING btree (turbine_id);

CREATE INDEX idx_quote_item_defect ON public.quote_item USING btree (defect_id);

CREATE INDEX idx_quote_item_quote ON public.quote_item USING btree (quote_id);

CREATE INDEX idx_quote_requested_by ON public.quote USING btree (requested_by);

CREATE INDEX idx_quote_status ON public.quote USING btree (status);

CREATE INDEX idx_quote_turbine ON public.quote USING btree (turbine_id);

CREATE INDEX idx_quote_wind_farm ON public.quote USING btree (wind_farm_id);

CREATE INDEX idx_repair_assigned_technician_id ON public.repair USING btree (assigned_technician_id);

CREATE INDEX idx_repair_defect_id ON public.repair USING btree (defect_id);

CREATE INDEX idx_repair_photo_repair ON public.repair_photo USING btree (repair_id);

CREATE INDEX idx_repair_photo_stage ON public.repair_photo USING btree (repair_stage_id);

CREATE INDEX idx_repair_stage_repair ON public.repair_stage USING btree (repair_id);

CREATE INDEX idx_repair_technician ON public.repair USING btree (technician_id);

CREATE INDEX idx_repair_turbine_id ON public.repair USING btree (turbine_id);

CREATE INDEX idx_repair_work_order ON public.repair USING btree (work_order_id);

CREATE INDEX idx_turbine_wind_farm_id ON public.turbine USING btree (wind_farm_id);

CREATE INDEX idx_user_roles_user ON public.user_roles USING btree (user_id);

CREATE INDEX idx_wind_farm_user_user ON public.wind_farm_user USING btree (user_id);

CREATE INDEX idx_work_order_defect ON public.work_order USING btree (defect_id);

CREATE INDEX idx_work_order_quote ON public.work_order USING btree (quote_id);

CREATE INDEX idx_work_order_quote_item_id ON public.work_order USING btree (quote_item_id);

CREATE INDEX idx_work_order_status ON public.work_order USING btree (status);

CREATE INDEX idx_work_order_turbine ON public.work_order USING btree (turbine_id);

CREATE INDEX idx_work_order_wind_farm ON public.work_order USING btree (wind_farm_id);

CREATE UNIQUE INDEX profiles_rut_key ON public.profiles USING btree (rut) WHERE (rut IS NOT NULL);

-- options: null
create or replace view public.repair_photos_detailed as  SELECT rp.id AS photo_id,
    rp.storage_path,
    rp.thumbnail_path,
    rp.filename,
    rp.capture_order,
    rp.captured_at,
    rp.uploaded_at,
    rp.metadata,
    rs.id AS repair_stage_id,
    rs.stage_code,
    rs.stage_label,
    rs.sort_order AS stage_order,
    rs.note AS stage_note,
    rs.status AS stage_status,
    r.id AS repair_id,
    r.status AS repair_status,
    r.started_at AS repair_started_at,
    r.completed_at AS repair_completed_at,
    r.technician_id,
    tech.name AS technician_name,
    tech.email AS technician_email,
    wo.id AS work_order_id,
    wo.quote_id,
    wo.blade_side,
    d.id AS defect_id,
    d.type AS defect_type,
    d.description AS defect_description,
    d.severity AS defect_severity,
    t.id AS turbine_id,
    t.name AS turbine_name,
    q.wind_farm_id,
    wf.name AS wind_farm_name
   FROM ((((((((repair_photo rp
     JOIN repair_stage rs ON ((rs.id = rp.repair_stage_id)))
     JOIN repair r ON ((r.id = rp.repair_id)))
     LEFT JOIN profiles tech ON ((tech.id = r.technician_id)))
     LEFT JOIN work_order wo ON ((wo.id = r.work_order_id)))
     LEFT JOIN defect d ON ((d.id = r.defect_id)))
     LEFT JOIN turbine t ON ((t.id = r.turbine_id)))
     LEFT JOIN quote q ON ((q.id = wo.quote_id)))
     LEFT JOIN wind_farm wf ON ((wf.id = q.wind_farm_id)));

CREATE OR REPLACE FUNCTION public._cascade_delete_rows(p_table regclass, p_ids text[], p_depth integer, p_counts jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_fk            record;
  v_parent_pk     int2;
  v_child_pk      name;
  v_child_pk_type text;
  v_fk_col        name;
  v_fk_type       text;
  v_child_ids     text[];
  v_n             bigint;
begin
  if p_depth > 25 then
    raise exception 'cascade delete aborted: dependency chain deeper than 25 levels (cycle?)';
  end if;
  if coalesce(array_length(p_ids, 1), 0) = 0 then
    return p_counts;
  end if;

  -- The parent's single-column primary key (the column the FKs must reference).
  select i.indkey[0] into v_parent_pk
    from pg_index i
   where i.indrelid = p_table and i.indisprimary and i.indnatts = 1;
  if v_parent_pk is null then
    raise exception 'cascade delete aborted: % has no single-column primary key', p_table;
  end if;

  for v_fk in
    select c.conrelid, c.conname, c.conkey, c.confkey
      from pg_constraint c
     where c.contype = 'f'
       and c.confrelid = p_table
       and c.confdeltype in ('a', 'r', 'c')   -- no action, restrict, cascade
  loop
    if array_length(v_fk.conkey, 1) <> 1 or v_fk.confkey[1] <> v_parent_pk then
      raise exception 'cascade delete aborted: foreign key % is composite or does not reference the primary key', v_fk.conname;
    end if;

    select a.attname, format_type(a.atttypid, a.atttypmod)
      into v_fk_col, v_fk_type
      from pg_attribute a
     where a.attrelid = v_fk.conrelid and a.attnum = v_fk.conkey[1];

    -- Child's single-column primary key (null for link tables without one).
    select a.attname, format_type(a.atttypid, a.atttypmod)
      into v_child_pk, v_child_pk_type
      from pg_index i
      join pg_attribute a on a.attrelid = i.indrelid and a.attnum = i.indkey[0]
     where i.indrelid = v_fk.conrelid and i.indisprimary and i.indnatts = 1;

    if v_child_pk is null then
      -- No single-column PK. If something references this table we cannot walk
      -- further safely; otherwise just delete the rows pointing at the parent.
      if exists (select 1 from pg_constraint where contype = 'f' and confrelid = v_fk.conrelid) then
        raise exception 'cascade delete aborted: % is referenced but has no single-column primary key', v_fk.conrelid::regclass;
      end if;
      execute format('delete from %s where %I = any($1::%s[])', v_fk.conrelid::regclass, v_fk_col, v_fk_type)
        using p_ids;
      get diagnostics v_n = row_count;
    else
      execute format('select coalesce(array_agg(%I::text), ''{}'') from %s where %I = any($1::%s[])',
                     v_child_pk, v_fk.conrelid::regclass, v_fk_col, v_fk_type)
        into v_child_ids using p_ids;

      if coalesce(array_length(v_child_ids, 1), 0) = 0 then
        continue;
      end if;

      -- Grandchildren first, then these child rows.
      p_counts := public._cascade_delete_rows(v_fk.conrelid, v_child_ids, p_depth + 1, p_counts);
      execute format('delete from %s where %I = any($1::%s[])', v_fk.conrelid::regclass, v_child_pk, v_child_pk_type)
        using v_child_ids;
      get diagnostics v_n = row_count;
    end if;

    if v_n > 0 then
      p_counts := p_counts || jsonb_build_object(
        v_fk.conrelid::regclass::text,
        coalesce((p_counts ->> v_fk.conrelid::regclass::text)::bigint, 0) + v_n
      );
    end if;
  end loop;

  return p_counts;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.create_blades_for_turbine()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.blade (turbine_id, position)
  values (new.id, 1), (new.id, 2), (new.id, 3);
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.create_wind_farm(p_name character varying, p_location character varying, p_country character varying DEFAULT NULL::character varying, p_client character varying DEFAULT NULL::character varying, p_latitude numeric DEFAULT NULL::numeric, p_longitude numeric DEFAULT NULL::numeric)
 RETURNS wind_farm
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_farm public.wind_farm;
begin
  -- 1. Authorization: only supervisors/admins may create wind farms.
  if not public.user_has_any_role(array['admin', 'supervisor']) then
    raise exception 'insufficient_privilege: only admins or supervisors can create wind farms'
      using errcode = '42501';
  end if;

  -- 2. Insert the wind farm row.
  insert into public.wind_farm (name, location, country, client, latitude, longitude)
  values (p_name, p_location, p_country, p_client, p_latitude, p_longitude)
  returning * into v_farm;

  -- 3. Self-assign so the creator can immediately read the farm through RLS.
  insert into public.wind_farm_user (wind_farm_id, user_id)
  values (v_farm.id, auth.uid())
  on conflict do nothing;

  -- 4. Return the created row (bypasses SELECT RLS via SECURITY DEFINER).
  return v_farm;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.delete_wind_farm_cascade(p_wind_farm_id uuid, p_dry_run boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_catalog'
AS $function$
declare
  v_name   text;
  v_counts jsonb := '{}'::jsonb;
  v_n      bigint;
begin
  -- 1. Authorization: admins only.
  if not public.user_has_any_role(array['admin']) then
    raise exception 'insufficient_privilege: only admins can delete wind farms'
      using errcode = '42501';
  end if;

  select name into v_name from public.wind_farm where id = p_wind_farm_id;
  if not found then
    raise exception 'wind farm not found' using errcode = 'P0002';
  end if;

  -- 2. Delete everything under the farm, then the farm. The inner block is a
  --    sub-transaction: for a dry run we raise a private SQLSTATE at the end so
  --    every delete is rolled back, while v_counts (a PL variable) is kept.
  begin
    v_counts := public._cascade_delete_rows(
      'public.wind_farm'::regclass, array[p_wind_farm_id::text], 0, v_counts
    );
    delete from public.wind_farm where id = p_wind_farm_id;
    get diagnostics v_n = row_count;
    v_counts := v_counts || jsonb_build_object('wind_farm', v_n);

    if p_dry_run then
      raise exception 'dry run rollback' using errcode = 'WF999';
    end if;
  exception
    when sqlstate 'WF999' then
      null;  -- expected: the dry run undid its own deletes
  end;

  return jsonb_build_object('name', v_name, 'dry_run', p_dry_run, 'counts', v_counts);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.get_campaign_photo_stats(campaign_id_param uuid)
 RETURNS TABLE(total_photos bigint, total_analyzed bigint, blades_with_photos bigint, faces_with_photos bigint, earliest_capture timestamp with time zone, latest_capture timestamp with time zone)
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  RETURN QUERY
  SELECT
    COUNT(*)::BIGINT AS total_photos,
    COUNT(*) FILTER (WHERE ip.analyzed = true)::BIGINT AS total_analyzed,
    COUNT(DISTINCT ip.blade_id)::BIGINT AS blades_with_photos,
    COUNT(DISTINCT (ip.blade_id, ip.face))::BIGINT AS faces_with_photos,
    MIN(ip.captured_at) AS earliest_capture,
    MAX(ip.captured_at) AS latest_capture
  FROM inspection_photo ip
  WHERE ip.campaign_id = campaign_id_param;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.get_campaign_upload_progress(campaign_id_param uuid)
 RETURNS TABLE(blade_id uuid, blade_position integer, face text, photo_count bigint, analyzed_count bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  RETURN QUERY
  SELECT
    ip.blade_id,
    b.position AS blade_position,
    ip.face,
    COUNT(*)::BIGINT AS photo_count,
    COUNT(*) FILTER (WHERE ip.analyzed = true)::BIGINT AS analyzed_count
  FROM inspection_photo ip
  JOIN blade b ON b.id = ip.blade_id
  WHERE ip.campaign_id = campaign_id_param
  GROUP BY ip.blade_id, b.position, ip.face
  ORDER BY b.position, ip.face;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.get_cleaning_photo_uploaders(photo_ids uuid[])
 RETURNS TABLE(photo_id uuid, uploader_name text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'storage'
AS $function$
  select cp.id as photo_id, powner.name as uploader_name
  from public.cleaning_photo cp
  left join storage.objects o
    on o.bucket_id = 'inspection-photos'
   and o.name = cp.storage_path
  left join public.profiles powner
    on powner.id = o.owner_id::uuid
  where cp.id = any(photo_ids);
$function$
;

CREATE OR REPLACE FUNCTION public.get_cleaning_photos_by_zone(campaign_id_param uuid)
 RETURNS TABLE(cleaning_zone_id uuid, zone_code text, zone_label text, zone_order integer, photo_count integer, photos jsonb)
 LANGUAGE sql
 STABLE
AS $function$
  select
    (array_agg(cp.cleaning_zone_id))[1]   as cleaning_zone_id,
    cp.zone_code,
    null::text                            as zone_label,
    null::int                             as zone_order,
    count(*)::int                         as photo_count,
    jsonb_agg(
      jsonb_build_object(
        'photo_id',       cp.id,
        'storage_path',   cp.storage_path,
        'thumbnail_path', cp.thumbnail_path,
        'filename',       cp.filename,
        'capture_order',  cp.capture_order,
        'captured_at',    cp.captured_at
      ) order by cp.capture_order asc
    )                                     as photos
  from public.cleaning_photo cp
  where cp.campaign_id = campaign_id_param
  group by cp.zone_code;
$function$
;

CREATE OR REPLACE FUNCTION public.get_defects_dashboard(p_search text DEFAULT ''::text, p_limit integer DEFAULT 25, p_offset integer DEFAULT 0, p_sort_field text DEFAULT 'asset_name'::text, p_sort_dir text DEFAULT 'asc'::text)
 RETURNS TABLE(id uuid, asset_name text, turbine_name text, turbine_model text, defect_type text, width_cm numeric, height_cm numeric, category integer, action_text text, action_urgency text, next_step text, blade_position integer, side character varying, root_distance numeric, root_cause text, notes text, resolved boolean, inspection_id uuid, blade_id uuid, total_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
SELECT
  d.id,
  COALESCE(wf_blade.name, wf_direct.name) AS asset_name,
  COALESCE(t_blade.name, t_direct.name) AS turbine_name,
  COALESCE(t_blade.model, t_direct.model) AS turbine_model,
  d.type AS defect_type,
  d.width_cm,
  d.height_cm,
  d.severity::INT AS category,
  d.action_text,
  d.action_urgency,
  d.next_step,
  COALESCE(b.position, 0) AS blade_position,
  d.side,
  d.distance_from_root AS root_distance,
  d.root_cause,
  d.notes,
  d.resolved,
  i.id AS inspection_id,
  b.id AS blade_id,
  COUNT(*) OVER() AS total_count
FROM defect d
JOIN inspection i ON i.id = d.inspection_id
LEFT JOIN blade b ON b.id = i.blade_id
LEFT JOIN turbine t_blade ON t_blade.id = b.turbine_id
LEFT JOIN wind_farm wf_blade ON wf_blade.id = t_blade.wind_farm_id
LEFT JOIN turbine t_direct ON t_direct.id = i.turbine_id
LEFT JOIN wind_farm wf_direct ON wf_direct.id = t_direct.wind_farm_id
WHERE
  (COALESCE(t_blade.id, t_direct.id) IS NOT NULL) AND
  (p_search = '' OR
    COALESCE(wf_blade.name, wf_direct.name, '') ILIKE '%' || p_search || '%' OR
    COALESCE(t_blade.name, t_direct.name, '') ILIKE '%' || p_search || '%' OR
    COALESCE(t_blade.model, t_direct.model, '') ILIKE '%' || p_search || '%' OR
    d.type ILIKE '%' || p_search || '%')
ORDER BY
  CASE WHEN p_sort_dir = 'asc' THEN
    CASE p_sort_field
      WHEN 'asset_name' THEN COALESCE(wf_blade.name, wf_direct.name)
      WHEN 'turbine_name' THEN COALESCE(t_blade.name, t_direct.name)
      WHEN 'turbine_model' THEN COALESCE(t_blade.model, t_direct.model)
      WHEN 'type' THEN d.type
      WHEN 'next_step' THEN d.next_step
      WHEN 'side' THEN d.side
    END
  END ASC NULLS LAST,
  CASE WHEN p_sort_dir = 'desc' THEN
    CASE p_sort_field
      WHEN 'asset_name' THEN COALESCE(wf_blade.name, wf_direct.name)
      WHEN 'turbine_name' THEN COALESCE(t_blade.name, t_direct.name)
      WHEN 'turbine_model' THEN COALESCE(t_blade.model, t_direct.model)
      WHEN 'type' THEN d.type
      WHEN 'next_step' THEN d.next_step
      WHEN 'side' THEN d.side
    END
  END DESC NULLS LAST,
  CASE WHEN p_sort_dir = 'asc' AND p_sort_field IN ('category', 'defect_size', 'root_distance', 'blade') THEN
    CASE p_sort_field
      WHEN 'category' THEN d.severity::NUMERIC
      WHEN 'defect_size' THEN d.width_cm * d.height_cm
      WHEN 'root_distance' THEN d.distance_from_root
      WHEN 'blade' THEN COALESCE(b.position, 0)::NUMERIC
    END
  END ASC NULLS LAST,
  CASE WHEN p_sort_dir = 'desc' AND p_sort_field IN ('category', 'defect_size', 'root_distance', 'blade') THEN
    CASE p_sort_field
      WHEN 'category' THEN d.severity::NUMERIC
      WHEN 'defect_size' THEN d.width_cm * d.height_cm
      WHEN 'root_distance' THEN d.distance_from_root
      WHEN 'blade' THEN COALESCE(b.position, 0)::NUMERIC
    END
  END DESC NULLS LAST
LIMIT p_limit OFFSET p_offset;
$function$
;

CREATE OR REPLACE FUNCTION public.get_hoist_cert_items(campaign_id_param uuid)
 RETURNS TABLE(hoist_item_id uuid, item_code text, item_type text, item_label text, item_order integer, passed boolean, measurement_value text, measurement_unit text, photo_count integer, photos jsonb)
 LANGUAGE sql
 STABLE
AS $function$
  with codes as (
    select distinct item_code from (
      select item_code from public.hoist_cert_item where campaign_id = campaign_id_param
      union
      select item_code from public.hoist_cert_photo where campaign_id = campaign_id_param
    ) u
  )
  select
    i.id                                  as hoist_item_id,
    c.item_code,
    i.item_type,
    null::text                            as item_label,
    null::int                             as item_order,
    i.passed,
    i.measurement_value,
    i.measurement_unit,
    coalesce(p.photo_count, 0)            as photo_count,
    coalesce(p.photos, '[]'::jsonb)       as photos
  from codes c
  left join public.hoist_cert_item i
    on i.campaign_id = campaign_id_param and i.item_code = c.item_code
  left join (
    select
      item_code,
      count(*)::int as photo_count,
      jsonb_agg(
        jsonb_build_object(
          'photo_id', id,
          'storage_path', storage_path,
          'thumbnail_path', thumbnail_path,
          'filename', filename,
          'capture_order', capture_order,
          'captured_at', captured_at
        ) order by capture_order asc
      ) as photos
    from public.hoist_cert_photo
    where campaign_id = campaign_id_param
    group by item_code
  ) p on p.item_code = c.item_code;
$function$
;

CREATE OR REPLACE FUNCTION public.get_hoist_photo_uploaders(photo_ids uuid[])
 RETURNS TABLE(photo_id uuid, uploader_name text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'storage'
AS $function$
  select hp.id as photo_id, powner.name as uploader_name
  from public.hoist_cert_photo hp
  left join storage.objects o
    on o.bucket_id = 'inspection-photos'
   and o.name = hp.storage_path
  left join public.profiles powner
    on powner.id = o.owner_id::uuid
  where hp.id = any(photo_ids);
$function$
;

CREATE OR REPLACE FUNCTION public.get_repair_photo_uploaders(photo_ids uuid[])
 RETURNS TABLE(photo_id uuid, uploader_name text)
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'public', 'storage'
AS $function$
  select
    rp.id as photo_id,
    -- Real uploader (storage.objects.owner_id) with fallback to the assigned technician.
    coalesce(powner.name, ptech.name) as uploader_name
  from public.repair_photo rp
  -- Real uploader: match the stored object by path in the inspection-photos bucket.
  left join storage.objects o
    on o.bucket_id = 'inspection-photos'
   and o.name = rp.storage_path
  left join public.profiles powner
    on powner.id = o.owner_id::uuid
  -- Fallback: the technician assigned to the repair.
  left join public.repair r
    on r.id = rp.repair_id
  left join public.profiles ptech
    on ptech.id = r.technician_id
  where rp.id = any(photo_ids);
$function$
;

CREATE OR REPLACE FUNCTION public.get_repair_photos_by_stage(repair_id_param uuid)
 RETURNS TABLE(repair_stage_id uuid, stage_code text, stage_label text, stage_order integer, stage_note text, stage_status text, photo_count bigint, photos jsonb)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT
    rs.id,
    rs.stage_code,
    rs.stage_label,
    rs.sort_order,
    rs.note,
    rs.status,
    COUNT(rp.id) AS photo_count,
    COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'photo_id', rp.id,
          'storage_path', rp.storage_path,
          'thumbnail_path', rp.thumbnail_path,
          'filename', rp.filename,
          'capture_order', rp.capture_order,
          'captured_at', rp.captured_at
        ) ORDER BY rp.capture_order
      ) FILTER (WHERE rp.id IS NOT NULL),
      '[]'::jsonb
    ) AS photos
  FROM public.repair_stage rs
  LEFT JOIN public.repair_photo rp ON rp.repair_stage_id = rs.id
  WHERE rs.repair_id = repair_id_param
  GROUP BY rs.id, rs.stage_code, rs.stage_label, rs.sort_order, rs.note, rs.status
  ORDER BY rs.sort_order;
$function$
;

CREATE OR REPLACE FUNCTION public.get_repairs_for_quote(quote_id_param uuid)
 RETURNS TABLE(repair_id uuid, work_order_id uuid, defect_id uuid, defect_type text, defect_severity integer, turbine_name text, repair_status text, technician_name text, started_at timestamp with time zone, completed_at timestamp with time zone, total_photos bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT
    r.id,
    r.work_order_id,
    r.defect_id,
    d.type,
    d.severity,
    t.name,
    r.status,
    tech.name,
    r.started_at,
    r.completed_at,
    (SELECT COUNT(*) FROM public.repair_photo rp WHERE rp.repair_id = r.id)
  FROM public.repair r
  JOIN public.work_order wo ON wo.id = r.work_order_id
  LEFT JOIN public.defect d ON d.id = r.defect_id
  LEFT JOIN public.turbine t ON t.id = r.turbine_id
  LEFT JOIN public.profiles tech ON tech.id = r.technician_id
  WHERE wo.quote_id = quote_id_param
  ORDER BY r.started_at DESC;
$function$
;

CREATE OR REPLACE FUNCTION public.get_upload_records()
 RETURNS TABLE(campaign_id uuid, campaign_name text, wind_farm_id uuid, wind_farm_name text, turbine_names text[], photo_count bigint, uploaded_by text, uploaded_at timestamp with time zone, status text)
 LANGUAGE sql
 STABLE
AS $function$
SELECT
  c.id AS campaign_id,
  c.name AS campaign_name,
  c.wind_farm_id,
  wf.name AS wind_farm_name,
  COALESCE(
    ARRAY(
      SELECT DISTINCT t.name
      FROM inspection i
      JOIN turbine t ON t.id = i.turbine_id
      WHERE i.campaign_id = c.id AND t.name IS NOT NULL
      ORDER BY t.name
    ),
    ARRAY[]::TEXT[]
  ) AS turbine_names,
  ph.photo_count,
  COALESCE(NULLIF(p.name, ''), p.email) AS uploaded_by,
  ph.last_uploaded_at AS uploaded_at,
  c.status
FROM campaign c
JOIN (
  SELECT
    ip.campaign_id,
    COUNT(*)::BIGINT AS photo_count,
    MAX(ip.uploaded_at) AS last_uploaded_at
  FROM inspection_photo ip
  GROUP BY ip.campaign_id
) ph ON ph.campaign_id = c.id
LEFT JOIN wind_farm wf ON wf.id = c.wind_farm_id
LEFT JOIN profiles p ON p.id = c.created_by
ORDER BY ph.last_uploaded_at DESC;
$function$
;

CREATE OR REPLACE FUNCTION public.get_user_role()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select role from public.user_roles where user_id = auth.uid() limit 1;
$function$
;

CREATE OR REPLACE FUNCTION public.get_wind_farm_detail(p_wind_farm_id uuid)
 RETURNS TABLE(id uuid, name text, location text, powering_date timestamp with time zone, total_power numeric, sub_assets_count bigint, oldest_inspection timestamp with time zone, inspections_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
SELECT
  wf.id,
  wf.name,
  wf.location,
  wf.powering_date,
  COALESCE(SUM(DISTINCT t.power_kw), 0) AS total_power,
  COUNT(DISTINCT t.id) AS sub_assets_count,
  MIN(i.created_at) AS oldest_inspection,
  COUNT(DISTINCT i.id) AS inspections_count
FROM wind_farm wf
LEFT JOIN turbine t ON t.wind_farm_id = wf.id
LEFT JOIN blade b ON b.turbine_id = t.id
LEFT JOIN inspection i ON i.blade_id = b.id
WHERE wf.id = p_wind_farm_id
GROUP BY wf.id, wf.name, wf.location, wf.powering_date;
$function$
;

CREATE OR REPLACE FUNCTION public.get_wind_farm_subassets(p_wind_farm_id uuid)
 RETURNS TABLE(id uuid, name text, model text, serial_number text, power_kw numeric, powering_date timestamp with time zone, last_inspection timestamp with time zone, inspections_count bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
SELECT
  t.id,
  t.name,
  t.model,
  t.serial_number,
  t.power_kw,
  t.powering_date,
  MAX(i.created_at) AS last_inspection,
  COUNT(DISTINCT i.id) AS inspections_count
FROM turbine t
LEFT JOIN blade b ON b.turbine_id = t.id
LEFT JOIN inspection i ON i.blade_id = b.id
WHERE t.wind_farm_id = p_wind_farm_id
GROUP BY t.id, t.name, t.model, t.serial_number, t.power_kw, t.powering_date
ORDER BY t.name;
$function$
;

CREATE OR REPLACE FUNCTION public.get_wind_farms_dashboard()
 RETURNS TABLE(id uuid, name text, sub_assets_count bigint, inspections_count bigint, total_power numeric, powering_date timestamp with time zone, oldest_inspection timestamp with time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
SELECT
  wf.id,
  wf.name,
  COUNT(DISTINCT t.id) AS sub_assets_count,
  COUNT(DISTINCT i.id) AS inspections_count,
  COALESCE(SUM(DISTINCT t.power_kw), 0) AS total_power,
  wf.powering_date,
  MIN(i.created_at) AS oldest_inspection
FROM wind_farm wf
LEFT JOIN turbine t ON t.wind_farm_id = wf.id
LEFT JOIN blade b ON b.turbine_id = t.id
LEFT JOIN inspection i ON i.blade_id = b.id
GROUP BY wf.id, wf.name, wf.powering_date
ORDER BY wf.name;
$function$
;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  insert into public.profiles (id, email, name, last_name, rut, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'last_name',
    new.raw_user_meta_data->>'rut',
    coalesce(new.raw_user_meta_data->>'role', 'inspector')
  );

  insert into public.user_roles (user_id, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'role', 'inspector'))
  on conflict (user_id, role) do nothing;

  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.recompute_campaign_defect_numbers(p_campaign_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
  IF p_campaign_id IS NULL THEN
    RETURN;
  END IF;

  -- No-op if the campaign does not exist.
  IF NOT EXISTS (SELECT 1 FROM public.campaign c WHERE c.id = p_campaign_id) THEN
    RETURN;
  END IF;

  WITH campaign_inspections AS (
    -- All inspections of the campaign.
    SELECT i.id AS inspection_id
    FROM public.inspection i
    WHERE i.campaign_id = p_campaign_id
  ),
  ann AS (
    -- All annotations of those inspections, with the derived blade letter.
    -- Annotations whose photo/blade cannot be resolved (letter IS NULL) are
    -- kept here so the ordering matches, but they are skipped from the counter
    -- below (mirrors the TS `if (!letter) continue`).
    SELECT
      a.id AS annotation_id,
      a.created_at,
      CASE b.position
        WHEN 1 THEN 'A'
        WHEN 2 THEN 'B'
        WHEN 3 THEN 'C'
        ELSE NULL
      END AS letter
    FROM public.annotation a
    JOIN campaign_inspections ci ON ci.inspection_id = a.inspection_id
    -- annotation.thumbnail_id is text while inspection_photo.id is uuid, so
    -- cast the uuid to text for the join (mirrors the TS lookup by id string).
    LEFT JOIN public.inspection_photo p ON p.id::text = a.thumbnail_id
    LEFT JOIN public.blade b ON b.id = p.blade_id
  ),
  numbered AS (
    -- Per-letter correlative ordered by created_at ASC. Only annotations with a
    -- resolved letter get a number (the counter increments once per such
    -- annotation, defect or not), identical to the TS per-blade counter.
    SELECT
      annotation_id,
      letter
        || row_number() OVER (
             PARTITION BY letter
             ORDER BY created_at ASC, annotation_id ASC
           )::text AS code
    FROM ann
    WHERE letter IS NOT NULL
  )
  UPDATE public.defect d
  SET defect_number = n.code
  FROM numbered n
  JOIN public.inspection di ON di.campaign_id = p_campaign_id
  WHERE d.inspection_id = di.id
    AND d.description = n.annotation_id::text;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.recompute_repair_campaign_status(p_quote_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
declare
  v_total int;
  v_done  int;
  v_status text;
begin
  if p_quote_id is null then
    return;
  end if;

  select count(*),
         count(*) filter (where r.status in ('completed', 'not_repaired'))
    into v_total, v_done
  from work_order wo
  left join repair r on r.work_order_id = wo.id
  where wo.quote_id = p_quote_id;

  v_status := case
    when v_total > 0 and v_done = v_total then 'repair_done'
    when v_done > 0 then 'repair_in_progress'
    else 'repair_open'
  end;

  update campaign
     set status = v_status,
         updated_at = now()
   where quote_id = p_quote_id
     and type = 'repair'
     and status is distinct from v_status;

  update defect d
     set resolved = true
    from work_order wo
    join repair r on r.work_order_id = wo.id
   where wo.defect_id = d.id
     and wo.quote_id = p_quote_id
     and r.status = 'completed'
     and d.resolved is distinct from true;

  update defect d
     set resolved = false
    from work_order wo
    left join repair r on r.work_order_id = wo.id
   where wo.defect_id = d.id
     and wo.quote_id = p_quote_id
     and (r.status is distinct from 'completed')
     and d.resolved is distinct from false;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.set_field_campaign_status(p_campaign_id uuid, p_status text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_type text;
BEGIN
  IF auth.uid() IS NULL
     OR public.get_user_role() IS NULL
     OR public.get_user_role() NOT IN ('technician', 'inspector', 'supervisor', 'admin') THEN
    RAISE EXCEPTION 'not allowed' USING ERRCODE = '42501';
  END IF;

  SELECT type INTO v_type FROM public.campaign WHERE id = p_campaign_id;
  IF v_type IS NULL THEN
    RAISE EXCEPTION 'campaign not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT (
    (v_type = 'cleaning' AND p_status IN ('cleaning_in_progress', 'cleaning_done'))
    OR (v_type = 'hoist_certification' AND p_status IN ('hoist_in_progress', 'hoist_done'))
  ) THEN
    RAISE EXCEPTION 'status % not allowed for campaign type %', p_status, v_type USING ERRCODE = '22023';
  END IF;

  UPDATE public.campaign SET status = p_status WHERE id = p_campaign_id;
  RETURN p_status;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  new.updated_at = now();
  return new;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.toggle_defect_resolved(p_defect_id uuid, p_resolved boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$ BEGIN UPDATE defect SET resolved = p_resolved, updated_at = NOW() WHERE id = p_defect_id; END; $function$
;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$function$
;

CREATE OR REPLACE FUNCTION public.transition_inspection_to_analyze()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  IF (SELECT COUNT(*) FROM public.defect WHERE inspection_id = NEW.inspection_id) = 1 THEN
    UPDATE public.inspection SET stage = 'analyze' WHERE id = NEW.inspection_id AND stage IN ('planned', 'inspect', 'annotate');
  END IF;
  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.transition_inspection_to_annotate()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  IF (SELECT COUNT(*) FROM public.annotation WHERE inspection_id = NEW.inspection_id) = 1 THEN
    UPDATE public.inspection SET stage = 'annotate' WHERE id = NEW.inspection_id AND stage IN ('planned', 'inspect');
  END IF;
  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.transition_inspection_to_inspect()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  IF (SELECT COUNT(*) FROM public.evidence WHERE inspection_id = NEW.inspection_id) = 1 THEN
    UPDATE public.inspection SET stage = 'inspect' WHERE id = NEW.inspection_id AND stage = 'planned';
  END IF;
  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.transition_inspection_to_report()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  UPDATE public.inspection 
  SET stage = 'report'
  WHERE id = NEW.reference_id 
  AND stage != 'report';
  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.trg_repair_recompute_campaign()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_quote_id uuid;
BEGIN
  -- Resolve the affected quote via the work order.
  SELECT wo.quote_id INTO v_quote_id
  FROM work_order wo
  WHERE wo.id = COALESCE(NEW.work_order_id, OLD.work_order_id);

  PERFORM recompute_repair_campaign_status(v_quote_id);
  RETURN COALESCE(NEW, OLD);
END;
$function$
;

CREATE OR REPLACE FUNCTION public.update_flight_config_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$function$
;

CREATE OR REPLACE FUNCTION public.user_can_access_farm(farm uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.wind_farm_user
    where wind_farm_id = farm and user_id = auth.uid()
  );
$function$
;

CREATE OR REPLACE FUNCTION public.user_has_any_role(roles text[])
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid() and role = any(roles)
  );
$function$
;

CREATE OR REPLACE FUNCTION public.user_roles_array()
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(array_agg(role), '{}') from public.user_roles where user_id = auth.uid();
$function$
;

CREATE TRIGGER on_turbine_created AFTER INSERT ON public.turbine FOR EACH ROW EXECUTE FUNCTION create_blades_for_turbine();

CREATE TRIGGER repair_recompute_campaign AFTER INSERT OR DELETE OR UPDATE OF status ON public.repair FOR EACH ROW EXECUTE FUNCTION trg_repair_recompute_campaign();

CREATE TRIGGER set_campaign_updated_at BEFORE UPDATE ON public.campaign FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.blade FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.defect FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.inspection FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.turbine FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.wind_farm FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER trg_annotation_transition AFTER INSERT ON public.annotation FOR EACH ROW EXECUTE FUNCTION transition_inspection_to_annotate();

CREATE TRIGGER trg_defect_transition AFTER INSERT ON public.defect FOR EACH ROW EXECUTE FUNCTION transition_inspection_to_analyze();

CREATE TRIGGER trg_evidence_transition AFTER INSERT ON public.evidence FOR EACH ROW EXECUTE FUNCTION transition_inspection_to_inspect();

CREATE TRIGGER trg_repair_stage_touch BEFORE UPDATE ON public.repair_stage FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER trg_repair_touch BEFORE UPDATE ON public.repair FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TRIGGER trg_report_transition AFTER INSERT ON public.report FOR EACH ROW EXECUTE FUNCTION transition_inspection_to_report();

CREATE TRIGGER trigger_update_flight_config_timestamp BEFORE UPDATE ON public.turbine_model_flight_config FOR EACH ROW EXECUTE FUNCTION update_flight_config_updated_at();

create policy "Authenticated users can create annotations" on public.annotation as PERMISSIVE for INSERT to authenticated with check (true);

create policy "Authenticated users can delete annotations" on public.annotation as PERMISSIVE for DELETE to authenticated using (true);

create policy "Authenticated users can read annotations" on public.annotation as PERMISSIVE for SELECT to authenticated using (true);

create policy "Authenticated users can update annotations" on public.annotation as PERMISSIVE for UPDATE to authenticated using (true) with check (true);

create policy "Authenticated users can delete annotation comments" on public.annotation_comment as PERMISSIVE for DELETE to authenticated using (true);

create policy "Authenticated users can insert annotation comments" on public.annotation_comment as PERMISSIVE for INSERT to authenticated with check (true);

create policy "Authenticated users can read annotation comments" on public.annotation_comment as PERMISSIVE for SELECT to authenticated using (true);

create policy annotation_type_select on public.annotation_type as PERMISSIVE for SELECT to authenticated using (true);

create policy annotation_type_select_anon on public.annotation_type as PERMISSIVE for SELECT to anon using (true);

create policy "Authenticated users can read asset documents" on public.asset_document as PERMISSIVE for SELECT to authenticated using (true);

create policy "Supervisors and admins can manage asset documents" on public.asset_document as PERMISSIVE for ALL to authenticated using (true) with check (( SELECT user_has_any_role(ARRAY['supervisor'::text, 'admin'::text]) AS user_has_any_role));

create policy "Users read blades of assigned farms" on public.blade as PERMISSIVE for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM turbine t
  WHERE ((t.id = blade.turbine_id) AND ( SELECT user_can_access_farm(t.wind_farm_id) AS user_can_access_farm)))));

create policy blade_update_admin_supervisor on public.blade as PERMISSIVE for UPDATE to authenticated using ((EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND ((profiles.role)::text = ANY ((ARRAY['admin'::character varying, 'supervisor'::character varying])::text[])))))) with check ((EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND ((profiles.role)::text = ANY ((ARRAY['admin'::character varying, 'supervisor'::character varying])::text[]))))));

create policy "Authenticated users can create repair campaigns" on public.campaign as PERMISSIVE for INSERT to authenticated with check (((type = 'repair'::text) AND (quote_id IS NOT NULL)));

create policy "Authenticated users can read campaigns" on public.campaign as PERMISSIVE for SELECT to authenticated using (true);

create policy "Hoist roles can update hoist campaigns" on public.campaign as PERMISSIVE for UPDATE to authenticated using (((type = ANY (ARRAY['hoist_certification'::text, 'hoist_certification_group'::text])) AND (get_user_role() = ANY (ARRAY['technician'::text, 'inspector'::text, 'admin'::text, 'supervisor'::text])))) with check (((type = ANY (ARRAY['hoist_certification'::text, 'hoist_certification_group'::text])) AND (get_user_role() = ANY (ARRAY['technician'::text, 'inspector'::text, 'admin'::text, 'supervisor'::text]))));

create policy "Inspectors can manage open campaigns" on public.campaign as PERMISSIVE for UPDATE to authenticated using ((get_user_role() = ANY (ARRAY['inspector'::text, 'admin'::text, 'supervisor'::text]))) with check ((get_user_role() = ANY (ARRAY['inspector'::text, 'admin'::text, 'supervisor'::text])));

create policy "Supervisors and admins can manage campaigns" on public.campaign as PERMISSIVE for ALL to authenticated using (true) with check (( SELECT user_has_any_role(ARRAY['supervisor'::text, 'admin'::text]) AS user_has_any_role));

create policy cleaning_photo_delete on public.cleaning_photo as PERMISSIVE for DELETE to public using (true);

create policy "techs manage cleaning photos" on public.cleaning_photo as PERMISSIVE for ALL to public using ((get_user_role() = ANY (ARRAY['technician'::text, 'inspector'::text, 'admin'::text, 'supervisor'::text]))) with check ((get_user_role() = ANY (ARRAY['technician'::text, 'inspector'::text, 'admin'::text, 'supervisor'::text])));

create policy "techs read cleaning photos" on public.cleaning_photo as PERMISSIVE for SELECT to public using (true);

create policy "Authenticated users can create defects" on public.defect as PERMISSIVE for INSERT to authenticated with check (true);

create policy "Authenticated users can delete defects" on public.defect as PERMISSIVE for DELETE to authenticated using (true);

create policy "Authenticated users can update defect resolved status" on public.defect as PERMISSIVE for UPDATE to authenticated using (true) with check (true);

create policy "Authenticated users can update defects" on public.defect as PERMISSIVE for UPDATE to authenticated using (true) with check (true);

create policy "Inspectors can create defects in their in-progress inspections" on public.defect as PERMISSIVE for INSERT to authenticated with check ((EXISTS ( SELECT 1
   FROM inspection
  WHERE ((inspection.id = defect.inspection_id) AND (inspection.inspector_id = ( SELECT auth.uid() AS uid)) AND ((inspection.status)::text = 'in_progress'::text)))));

create policy "Inspectors can delete defects in their in-progress inspections" on public.defect as PERMISSIVE for DELETE to authenticated using ((EXISTS ( SELECT 1
   FROM inspection
  WHERE ((inspection.id = defect.inspection_id) AND (inspection.inspector_id = ( SELECT auth.uid() AS uid)) AND ((inspection.status)::text = 'in_progress'::text)))));

create policy "Inspectors can update defects in their in-progress inspections" on public.defect as PERMISSIVE for UPDATE to authenticated using ((EXISTS ( SELECT 1
   FROM inspection
  WHERE ((inspection.id = defect.inspection_id) AND (inspection.inspector_id = ( SELECT auth.uid() AS uid)) AND ((inspection.status)::text = 'in_progress'::text))))) with check ((EXISTS ( SELECT 1
   FROM inspection
  WHERE ((inspection.id = defect.inspection_id) AND (inspection.inspector_id = ( SELECT auth.uid() AS uid)) AND ((inspection.status)::text = 'in_progress'::text)))));

create policy "Users read defects of assigned farms" on public.defect as PERMISSIVE for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM inspection i
  WHERE ((i.id = defect.inspection_id) AND ((EXISTS ( SELECT 1
           FROM (blade b
             JOIN turbine t ON ((t.id = b.turbine_id)))
          WHERE ((b.id = i.blade_id) AND ( SELECT user_can_access_farm(t.wind_farm_id) AS user_can_access_farm)))) OR ((i.turbine_id IS NOT NULL) AND (EXISTS ( SELECT 1
           FROM turbine t2
          WHERE ((t2.id = i.turbine_id) AND ( SELECT user_can_access_farm(t2.wind_farm_id) AS user_can_access_farm))))))))));

create policy "Authenticated users can delete defect comments" on public.defect_comment as PERMISSIVE for DELETE to authenticated using (true);

create policy "Authenticated users can insert defect comments" on public.defect_comment as PERMISSIVE for INSERT to authenticated with check ((author_id = auth.uid()));

create policy "Authenticated users can read defect comments" on public.defect_comment as PERMISSIVE for SELECT to authenticated using (true);

create policy "Inspectors can link images to defects in in-progress inspection" on public.defect_image as PERMISSIVE for INSERT to authenticated with check ((EXISTS ( SELECT 1
   FROM (defect d
     JOIN inspection i ON ((i.id = d.inspection_id)))
  WHERE ((d.id = defect_image.defect_id) AND (i.inspector_id = ( SELECT auth.uid() AS uid)) AND ((i.status)::text = 'in_progress'::text)))));

create policy "Inspectors can unlink images from defects in in-progress inspec" on public.defect_image as PERMISSIVE for DELETE to authenticated using ((EXISTS ( SELECT 1
   FROM (defect d
     JOIN inspection i ON ((i.id = d.inspection_id)))
  WHERE ((d.id = defect_image.defect_id) AND (i.inspector_id = ( SELECT auth.uid() AS uid)) AND ((i.status)::text = 'in_progress'::text)))));

create policy "Users read defect images of assigned farms" on public.defect_image as PERMISSIVE for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM (defect d
     JOIN inspection i ON ((i.id = d.inspection_id)))
  WHERE ((d.id = defect_image.defect_id) AND ((EXISTS ( SELECT 1
           FROM (blade b
             JOIN turbine t ON ((t.id = b.turbine_id)))
          WHERE ((b.id = i.blade_id) AND ( SELECT user_can_access_farm(t.wind_farm_id) AS user_can_access_farm)))) OR ((i.turbine_id IS NOT NULL) AND (EXISTS ( SELECT 1
           FROM turbine t2
          WHERE ((t2.id = i.turbine_id) AND ( SELECT user_can_access_farm(t2.wind_farm_id) AS user_can_access_farm))))))))));

create policy "Authenticated users can insert defect imports" on public.defect_import as PERMISSIVE for INSERT to authenticated with check (true);

create policy "Authenticated users can read defect imports" on public.defect_import as PERMISSIVE for SELECT to authenticated using (true);

create policy "Authenticated users can insert defect import rows" on public.defect_import_row as PERMISSIVE for INSERT to authenticated with check (true);

create policy "Authenticated users can read defect import rows" on public.defect_import_row as PERMISSIVE for SELECT to authenticated using (true);

create policy "Inspectors can delete evidence from their in-progress inspectio" on public.evidence as PERMISSIVE for DELETE to authenticated using ((EXISTS ( SELECT 1
   FROM inspection
  WHERE ((inspection.id = evidence.inspection_id) AND (inspection.inspector_id = ( SELECT auth.uid() AS uid)) AND ((inspection.status)::text = 'in_progress'::text)))));

create policy "Inspectors can upload evidence to in-progress inspections" on public.evidence as PERMISSIVE for INSERT to authenticated with check ((EXISTS ( SELECT 1
   FROM inspection
  WHERE ((inspection.id = evidence.inspection_id) AND (inspection.inspector_id = ( SELECT auth.uid() AS uid)) AND ((inspection.status)::text = 'in_progress'::text)))));

create policy "Users read evidence of assigned farms" on public.evidence as PERMISSIVE for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM inspection i
  WHERE ((i.id = evidence.inspection_id) AND ((EXISTS ( SELECT 1
           FROM (blade b
             JOIN turbine t ON ((t.id = b.turbine_id)))
          WHERE ((b.id = i.blade_id) AND ( SELECT user_can_access_farm(t.wind_farm_id) AS user_can_access_farm)))) OR ((i.turbine_id IS NOT NULL) AND (EXISTS ( SELECT 1
           FROM turbine t2
          WHERE ((t2.id = i.turbine_id) AND ( SELECT user_can_access_farm(t2.wind_farm_id) AS user_can_access_farm))))))))));

create policy "techs manage hoist items" on public.hoist_cert_item as PERMISSIVE for ALL to public using ((get_user_role() = ANY (ARRAY['technician'::text, 'inspector'::text, 'admin'::text, 'supervisor'::text]))) with check ((get_user_role() = ANY (ARRAY['technician'::text, 'inspector'::text, 'admin'::text, 'supervisor'::text])));

create policy "techs read hoist items" on public.hoist_cert_item as PERMISSIVE for SELECT to public using (true);

create policy hoist_photo_delete on public.hoist_cert_photo as PERMISSIVE for DELETE to public using (true);

create policy "techs manage hoist photos" on public.hoist_cert_photo as PERMISSIVE for ALL to public using ((get_user_role() = ANY (ARRAY['technician'::text, 'inspector'::text, 'admin'::text, 'supervisor'::text]))) with check ((get_user_role() = ANY (ARRAY['technician'::text, 'inspector'::text, 'admin'::text, 'supervisor'::text])));

create policy "techs read hoist photos" on public.hoist_cert_photo as PERMISSIVE for SELECT to public using (true);

create policy "Any authenticated user can update inspection stage" on public.inspection as PERMISSIVE for UPDATE to authenticated using (true) with check (true);

create policy "Authenticated users can update vertical_blade" on public.inspection as PERMISSIVE for UPDATE to authenticated using (true) with check (true);

create policy "Inspectors can create inspections" on public.inspection as PERMISSIVE for INSERT to authenticated with check (( SELECT user_has_any_role(ARRAY['inspector'::text, 'supervisor'::text, 'admin'::text]) AS user_has_any_role));

create policy "Inspectors can update their own in-progress inspections" on public.inspection as PERMISSIVE for UPDATE to authenticated using ((((inspector_id = ( SELECT auth.uid() AS uid)) AND ((status)::text = 'in_progress'::text)) OR ( SELECT user_has_any_role(ARRAY['supervisor'::text, 'admin'::text]) AS user_has_any_role)));

create policy "Users read inspections of assigned farms" on public.inspection as PERMISSIVE for SELECT to authenticated using (((EXISTS ( SELECT 1
   FROM (blade b
     JOIN turbine t ON ((t.id = b.turbine_id)))
  WHERE ((b.id = inspection.blade_id) AND ( SELECT user_can_access_farm(t.wind_farm_id) AS user_can_access_farm)))) OR ((turbine_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM turbine t2
  WHERE ((t2.id = inspection.turbine_id) AND ( SELECT user_can_access_farm(t2.wind_farm_id) AS user_can_access_farm)))))));

create policy "Authenticated users can insert inspection photos" on public.inspection_photo as PERMISSIVE for INSERT to authenticated with check (true);

create policy "Authenticated users can read inspection photos" on public.inspection_photo as PERMISSIVE for SELECT to authenticated using (true);

create policy "Inspectors can insert photos into their campaigns" on public.inspection_photo as PERMISSIVE for INSERT to authenticated with check (((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND ((p.role)::text = ANY ((ARRAY['inspector'::character varying, 'admin'::character varying])::text[]))))) AND (EXISTS ( SELECT 1
   FROM campaign c
  WHERE ((c.id = inspection_photo.campaign_id) AND ((c.created_by = auth.uid()) OR (EXISTS ( SELECT 1
           FROM inspection i
          WHERE ((i.campaign_id = c.id) AND (i.inspector_id = auth.uid()))))))))));

create policy "Only admins can delete photos" on public.inspection_photo as PERMISSIVE for DELETE to authenticated using ((EXISTS ( SELECT 1
   FROM profiles p
  WHERE ((p.id = auth.uid()) AND ((p.role)::text = 'admin'::text)))));

create policy "Supervisors and admins can manage inspection photos" on public.inspection_photo as PERMISSIVE for ALL to authenticated using (true) with check (true);

create policy "Users can read photos from their campaigns" on public.inspection_photo as PERMISSIVE for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM campaign c
  WHERE ((c.id = inspection_photo.campaign_id) AND ((c.created_by = auth.uid()) OR (EXISTS ( SELECT 1
           FROM inspection i
          WHERE ((i.campaign_id = c.id) AND (i.inspector_id = auth.uid())))))))));

create policy "Users can update photos in their campaigns" on public.inspection_photo as PERMISSIVE for UPDATE to authenticated using ((EXISTS ( SELECT 1
   FROM campaign c
  WHERE ((c.id = inspection_photo.campaign_id) AND ((c.created_by = auth.uid()) OR (EXISTS ( SELECT 1
           FROM inspection i
          WHERE ((i.campaign_id = c.id) AND (i.inspector_id = auth.uid()))))))))) with check ((EXISTS ( SELECT 1
   FROM campaign c
  WHERE ((c.id = inspection_photo.campaign_id) AND ((c.created_by = auth.uid()) OR (EXISTS ( SELECT 1
           FROM inspection i
          WHERE ((i.campaign_id = c.id) AND (i.inspector_id = auth.uid())))))))));

create policy "Users can read all profiles" on public.profiles as PERMISSIVE for SELECT to authenticated using (true);

create policy "Users can update own profile" on public.profiles as PERMISSIVE for UPDATE to authenticated using ((id = ( SELECT auth.uid() AS uid))) with check ((id = ( SELECT auth.uid() AS uid)));

create policy quote_delete on public.quote as PERMISSIVE for DELETE to authenticated using (true);

create policy quote_insert on public.quote as PERMISSIVE for INSERT to authenticated with check (true);

create policy quote_select on public.quote as PERMISSIVE for SELECT to authenticated using (true);

create policy quote_update on public.quote as PERMISSIVE for UPDATE to authenticated using (true) with check (true);

create policy quote_item_delete on public.quote_item as PERMISSIVE for DELETE to authenticated using (true);

create policy quote_item_insert on public.quote_item as PERMISSIVE for INSERT to authenticated with check (true);

create policy quote_item_select on public.quote_item as PERMISSIVE for SELECT to authenticated using (true);

create policy quote_item_update on public.quote_item as PERMISSIVE for UPDATE to authenticated using (true) with check (true);

create policy repair_delete on public.repair as PERMISSIVE for DELETE to authenticated using (true);

create policy "techs manage repairs" on public.repair as PERMISSIVE for ALL to authenticated using ((get_user_role() = ANY (ARRAY['technician'::text, 'inspector'::text, 'admin'::text, 'supervisor'::text]))) with check ((get_user_role() = ANY (ARRAY['technician'::text, 'inspector'::text, 'admin'::text, 'supervisor'::text])));

create policy "techs read repairs" on public.repair as PERMISSIVE for SELECT to authenticated using (true);

create policy repair_photo_delete on public.repair_photo as PERMISSIVE for DELETE to authenticated using (true);

create policy "techs manage repair photos" on public.repair_photo as PERMISSIVE for ALL to authenticated using ((get_user_role() = ANY (ARRAY['technician'::text, 'inspector'::text, 'admin'::text, 'supervisor'::text]))) with check ((get_user_role() = ANY (ARRAY['technician'::text, 'inspector'::text, 'admin'::text, 'supervisor'::text])));

create policy "techs read repair photos" on public.repair_photo as PERMISSIVE for SELECT to authenticated using (true);

create policy repair_stage_delete on public.repair_stage as PERMISSIVE for DELETE to authenticated using (true);

create policy "techs manage repair stages" on public.repair_stage as PERMISSIVE for ALL to authenticated using ((get_user_role() = ANY (ARRAY['technician'::text, 'inspector'::text, 'admin'::text, 'supervisor'::text]))) with check ((get_user_role() = ANY (ARRAY['technician'::text, 'inspector'::text, 'admin'::text, 'supervisor'::text])));

create policy "techs read repair stages" on public.repair_stage as PERMISSIVE for SELECT to authenticated using (true);

create policy "read repair stage catalog" on public.repair_stage_catalog as PERMISSIVE for SELECT to authenticated using (true);

create policy "All authenticated users can read reports" on public.report as PERMISSIVE for SELECT to authenticated using (true);

create policy "Authenticated users can create reports" on public.report as PERMISSIVE for INSERT to authenticated with check ((generated_by = ( SELECT auth.uid() AS uid)));

create policy "Authenticated users can delete reports" on public.report as PERMISSIVE for DELETE to authenticated using (true);

create policy "Authenticated users can update reports" on public.report as PERMISSIVE for UPDATE to authenticated using (true) with check (true);

create policy report_delete on public.report as PERMISSIVE for DELETE to authenticated using (true);

create policy "Supervisors and admins can delete turbines" on public.turbine as PERMISSIVE for DELETE to authenticated using (( SELECT user_has_any_role(ARRAY['supervisor'::text, 'admin'::text]) AS user_has_any_role));

create policy "Supervisors and admins can insert turbines" on public.turbine as PERMISSIVE for INSERT to authenticated with check (( SELECT user_has_any_role(ARRAY['supervisor'::text, 'admin'::text]) AS user_has_any_role));

create policy "Supervisors and admins can update turbines" on public.turbine as PERMISSIVE for UPDATE to authenticated using (( SELECT user_has_any_role(ARRAY['supervisor'::text, 'admin'::text]) AS user_has_any_role));

create policy "Users read turbines of assigned farms" on public.turbine as PERMISSIVE for SELECT to authenticated using (( SELECT user_can_access_farm(turbine.wind_farm_id) AS user_can_access_farm));

create policy "Admins can manage flight configs" on public.turbine_model_flight_config as PERMISSIVE for ALL to authenticated using ((EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND ((profiles.role)::text = 'admin'::text)))));

create policy "Authenticated users can read flight configs" on public.turbine_model_flight_config as PERMISSIVE for SELECT to authenticated using (true);

create policy "Admins delete roles" on public.user_roles as PERMISSIVE for DELETE to authenticated using (( SELECT user_has_any_role(ARRAY['admin'::text]) AS user_has_any_role));

create policy "Admins insert roles" on public.user_roles as PERMISSIVE for INSERT to authenticated with check (( SELECT user_has_any_role(ARRAY['admin'::text]) AS user_has_any_role));

create policy "Admins update roles" on public.user_roles as PERMISSIVE for UPDATE to authenticated using (( SELECT user_has_any_role(ARRAY['admin'::text]) AS user_has_any_role)) with check (( SELECT user_has_any_role(ARRAY['admin'::text]) AS user_has_any_role));

create policy "Users read own roles" on public.user_roles as PERMISSIVE for SELECT to authenticated using (((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT user_has_any_role(ARRAY['admin'::text]) AS user_has_any_role)));

create policy "Supervisors and admins can delete wind farms" on public.wind_farm as PERMISSIVE for DELETE to authenticated using (( SELECT user_has_any_role(ARRAY['supervisor'::text, 'admin'::text]) AS user_has_any_role));

create policy "Supervisors and admins can insert wind farms" on public.wind_farm as PERMISSIVE for INSERT to authenticated with check (( SELECT user_has_any_role(ARRAY['supervisor'::text, 'admin'::text]) AS user_has_any_role));

create policy "Supervisors and admins can update wind farms" on public.wind_farm as PERMISSIVE for UPDATE to authenticated using (( SELECT user_has_any_role(ARRAY['supervisor'::text, 'admin'::text]) AS user_has_any_role));

create policy "Users read assigned wind farms" on public.wind_farm as PERMISSIVE for SELECT to authenticated using (( SELECT user_can_access_farm(wind_farm.id) AS user_can_access_farm));

create policy "Admins delete farm assignments" on public.wind_farm_user as PERMISSIVE for DELETE to authenticated using (( SELECT user_has_any_role(ARRAY['admin'::text]) AS user_has_any_role));

create policy "Admins insert farm assignments" on public.wind_farm_user as PERMISSIVE for INSERT to authenticated with check (( SELECT user_has_any_role(ARRAY['admin'::text]) AS user_has_any_role));

create policy "Admins update farm assignments" on public.wind_farm_user as PERMISSIVE for UPDATE to authenticated using (( SELECT user_has_any_role(ARRAY['admin'::text]) AS user_has_any_role)) with check (( SELECT user_has_any_role(ARRAY['admin'::text]) AS user_has_any_role));

create policy "Users read own farm assignments" on public.wind_farm_user as PERMISSIVE for SELECT to authenticated using (((user_id = ( SELECT auth.uid() AS uid)) OR ( SELECT user_has_any_role(ARRAY['admin'::text]) AS user_has_any_role)));

create policy work_order_delete on public.work_order as PERMISSIVE for DELETE to authenticated using (true);

create policy work_order_insert on public.work_order as PERMISSIVE for INSERT to authenticated with check (true);

create policy work_order_select on public.work_order as PERMISSIVE for SELECT to authenticated using (true);

create policy work_order_update on public.work_order as PERMISSIVE for UPDATE to authenticated using (true) with check (true);
