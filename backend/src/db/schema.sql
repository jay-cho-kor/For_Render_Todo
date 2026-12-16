-- Supabase Auth is the sole identity source. Ownership is derived from each JWT.
CREATE TABLE IF NOT EXISTS public.categories (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (btrim(name) <> ''),
  color text NOT NULL DEFAULT '#6366f1',
  icon text,
  position double precision NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id,id)
);
CREATE TABLE IF NOT EXISTS public.tags (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (btrim(name) <> ''),
  color text NOT NULL DEFAULT '#6366f1',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id,id)
);
CREATE TABLE IF NOT EXISTS public.recurrence_rules (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  frequency text NOT NULL CHECK (frequency IN ('daily','weekly','monthly','yearly')),
  interval_count integer NOT NULL CHECK (interval_count > 0),
  end_date date,
  max_occurrences integer NOT NULL CHECK (max_occurrences BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id,id)
);
CREATE TABLE IF NOT EXISTS public.todos (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  parent_id integer CHECK (parent_id IS DISTINCT FROM id),
  category_id integer,
  recurrence_rule_id integer,
  title text NOT NULL CHECK (btrim(title) <> ''),
  notes text,
  is_completed boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  due_date date CHECK (due_date BETWEEN DATE '1000-01-01' AND DATE '9999-12-31'),
  start_time text CHECK (start_time IS NULL OR due_date IS NOT NULL AND start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  duration_minutes integer CHECK (duration_minutes > 0),
  is_dateless boolean GENERATED ALWAYS AS (due_date IS NULL) STORED,
  eisenhower_quadrant integer CHECK (eisenhower_quadrant BETWEEN 1 AND 4),
  position double precision NOT NULL,
  is_collapsed boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id,id),
  FOREIGN KEY (user_id,parent_id) REFERENCES public.todos(user_id,id) ON DELETE CASCADE,
  FOREIGN KEY (user_id,category_id) REFERENCES public.categories(user_id,id) ON DELETE SET NULL (category_id),
  FOREIGN KEY (user_id,recurrence_rule_id) REFERENCES public.recurrence_rules(user_id,id)
);
CREATE INDEX IF NOT EXISTS todo_parent ON public.todos(user_id,parent_id,position);
CREATE INDEX IF NOT EXISTS todo_date ON public.todos(user_id,due_date);
CREATE INDEX IF NOT EXISTS todo_series ON public.todos(user_id,recurrence_rule_id);
CREATE TABLE IF NOT EXISTS public.todo_tags (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  todo_id integer NOT NULL,
  tag_id integer NOT NULL,
  PRIMARY KEY(todo_id,tag_id),
  FOREIGN KEY (user_id,todo_id) REFERENCES public.todos(user_id,id) ON DELETE CASCADE,
  FOREIGN KEY (user_id,tag_id) REFERENCES public.tags(user_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS todo_tag ON public.todo_tags(user_id,tag_id);


-- The API role must satisfy both the existing-row and the new-row ownership checks.
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['categories','tags','todos','recurrence_rules','todo_tags'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated', tbl);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', tbl);
    EXECUTE format('DROP POLICY IF EXISTS owner_only ON public.%I', tbl);
    EXECUTE format('CREATE POLICY owner_only ON public.%I FOR ALL TO authenticated
      USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()))', tbl);
  END LOOP;
END $$;
GRANT USAGE ON SEQUENCE public.categories_id_seq, public.tags_id_seq,
  public.todos_id_seq, public.recurrence_rules_id_seq TO authenticated;

-- Serialize reparenting per user, including multi-row reorder operations.
CREATE OR REPLACE FUNCTION public.todo_check_parent() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF NEW.parent_id IS NULL THEN RETURN NEW; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  IF EXISTS (
    WITH RECURSIVE ancestors AS (
      SELECT id,parent_id FROM public.todos WHERE id=NEW.parent_id
      UNION
      SELECT t.id,t.parent_id FROM public.todos t JOIN ancestors a ON a.parent_id=t.id
    )
    SELECT 1 FROM ancestors WHERE id=NEW.id
  ) THEN RAISE EXCEPTION 'Invalid parent' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER todo_parent_check AFTER INSERT OR UPDATE OF parent_id ON public.todos
FOR EACH ROW EXECUTE FUNCTION public.todo_check_parent();

-- Each RPC is a single transaction, executed as the caller under RLS.
CREATE OR REPLACE FUNCTION public.todo_create(item jsonb, dates date[], rule jsonb, tag_ids int[])
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  series int;
  parent int := (item->>'parent_id')::int;
  first_position float8;
  ids int[];
BEGIN
  IF cardinality(dates) IS NULL OR cardinality(dates) NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'Invalid recurrence' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  SELECT COALESCE(MAX(position),0) INTO first_position FROM public.todos
    WHERE parent_id IS NOT DISTINCT FROM parent;
  IF rule IS NOT NULL THEN
    INSERT INTO public.recurrence_rules(frequency,interval_count,end_date,max_occurrences)
    VALUES(rule->>'frequency',COALESCE((rule->>'interval_count')::int,1),
      NULLIF(rule->>'end_date','')::date,cardinality(dates)) RETURNING id INTO series;
  END IF;
  WITH created AS (
    INSERT INTO public.todos(parent_id,category_id,recurrence_rule_id,title,notes,
      start_time,duration_minutes,eisenhower_quadrant,due_date,position)
    SELECT parent,(item->>'category_id')::int,series,item->>'title',item->>'notes',
      item->>'start_time',(item->>'duration_minutes')::int,(item->>'eisenhower_quadrant')::int,
      d, first_position+n FROM unnest(dates) WITH ORDINALITY AS days(d,n)
    RETURNING id,position
  ) SELECT array_agg(id ORDER BY position) INTO ids FROM created;
  INSERT INTO public.todo_tags(todo_id,tag_id)
    SELECT t,g FROM unnest(ids) t CROSS JOIN unnest(tag_ids) g ON CONFLICT DO NOTHING;
  RETURN ids[1];
END $$;

CREATE OR REPLACE FUNCTION public.todo_edit(target int, changes jsonb, scope text, tag_ids int[])
RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  current_item public.todos%ROWTYPE;
  ids int[];
  many boolean;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  SELECT * INTO current_item FROM public.todos WHERE id=target FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  many := scope IN ('future','all') AND current_item.recurrence_rule_id IS NOT NULL;
  IF many AND ((scope='future' AND current_item.due_date IS NULL) OR
    (changes ? 'due_date' AND (changes->>'due_date' IS NULL OR current_item.due_date IS NULL))) THEN
    RAISE EXCEPTION 'Missing date for series' USING ERRCODE='22023';
  END IF;
  WITH changed AS (
    UPDATE public.todos t SET
      title=COALESCE(changes->>'title',t.title),
      notes=CASE WHEN changes ? 'notes' THEN changes->>'notes' ELSE t.notes END,
      parent_id=CASE WHEN changes ? 'parent_id' THEN (changes->>'parent_id')::int ELSE t.parent_id END,
      category_id=CASE WHEN changes ? 'category_id' THEN (changes->>'category_id')::int ELSE t.category_id END,
      is_collapsed=COALESCE((changes->>'is_collapsed')::boolean,t.is_collapsed),
      due_date=CASE WHEN NOT (changes ? 'due_date') THEN t.due_date
        WHEN many THEN t.due_date + ((changes->>'due_date')::date-current_item.due_date)
        ELSE (changes->>'due_date')::date END,
      start_time=CASE WHEN changes ? 'start_time' THEN changes->>'start_time' ELSE t.start_time END,
      duration_minutes=CASE WHEN changes ? 'duration_minutes' THEN (changes->>'duration_minutes')::int ELSE t.duration_minutes END,
      eisenhower_quadrant=CASE WHEN changes ? 'eisenhower_quadrant' THEN (changes->>'eisenhower_quadrant')::int ELSE t.eisenhower_quadrant END,
      updated_at=now()
    WHERE t.id=target OR (many AND t.recurrence_rule_id=current_item.recurrence_rule_id
      AND (scope='all' OR t.due_date>=current_item.due_date))
    RETURNING t.id
  ) SELECT array_agg(id) INTO ids FROM changed;
  IF tag_ids IS NOT NULL THEN
    DELETE FROM public.todo_tags WHERE todo_id=ANY(ids);
    INSERT INTO public.todo_tags(todo_id,tag_id)
      SELECT t,g FROM unnest(ids) t CROSS JOIN unnest(tag_ids) g ON CONFLICT DO NOTHING;
  END IF;
  RETURN target;
END $$;

CREATE OR REPLACE FUNCTION public.todo_reorder(items jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE affected int;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
  UPDATE public.todos t SET position=x.position,parent_id=x.parent_id,updated_at=now()
    FROM jsonb_to_recordset(items) AS x(id int,position float8,parent_id int) WHERE t.id=x.id;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected <> jsonb_array_length(items) THEN
    RAISE EXCEPTION 'Invalid reorder' USING ERRCODE='22023';
  END IF;
  RETURN true;
END $$;

CREATE OR REPLACE FUNCTION public.todo_toggle(target int)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  UPDATE public.todos SET is_completed=NOT is_completed,
    completed_at=CASE WHEN is_completed THEN NULL ELSE now() END, updated_at=now()
    WHERE id=target RETURNING jsonb_build_object('is_completed',is_completed,'completed_at',completed_at);
$$;

CREATE OR REPLACE FUNCTION public.todo_clean_rule() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF OLD.recurrence_rule_id IS NOT NULL THEN
    DELETE FROM public.recurrence_rules r WHERE r.id=OLD.recurrence_rule_id
      AND NOT EXISTS (SELECT FROM public.todos t WHERE t.recurrence_rule_id=r.id);
  END IF;
  RETURN OLD;
END $$;
CREATE OR REPLACE TRIGGER todo_clean_rule AFTER DELETE ON public.todos
FOR EACH ROW EXECUTE FUNCTION public.todo_clean_rule();

REVOKE ALL ON FUNCTION public.todo_create, public.todo_edit, public.todo_toggle, public.todo_reorder,
  public.todo_check_parent, public.todo_clean_rule FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.todo_create, public.todo_edit, public.todo_toggle, public.todo_reorder TO authenticated;
NOTIFY pgrst, 'reload schema';
