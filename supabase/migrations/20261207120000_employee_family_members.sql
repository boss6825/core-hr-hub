-- Family and dependent records for each employee.
-- An employee can keep their own list. People who manage employee records can keep anyone's.

CREATE TABLE public.employee_family_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  relationship text NOT NULL,
  date_of_birth date,
  phone text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT employee_family_members_name_not_blank CHECK (length(btrim(full_name)) > 0),
  CONSTRAINT employee_family_members_relationship_not_blank CHECK (length(btrim(relationship)) > 0)
);

CREATE INDEX employee_family_members_employee_id_idx
  ON public.employee_family_members (employee_id);

ALTER TABLE public.employee_family_members ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER update_employee_family_members_updated_at
  BEFORE UPDATE ON public.employee_family_members
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE POLICY "Deny blocked users" ON public.employee_family_members
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (public.is_not_blocked())
  WITH CHECK (public.is_not_blocked());

CREATE POLICY "View family members" ON public.employee_family_members
  FOR SELECT TO authenticated
  USING (
    employee_id = public.get_my_employee_id()
    OR public.can('employees', 'view')
  );

CREATE POLICY "Add family members" ON public.employee_family_members
  FOR INSERT TO authenticated
  WITH CHECK (
    employee_id = public.get_my_employee_id()
    OR public.can('employees', 'manage')
  );

CREATE POLICY "Update family members" ON public.employee_family_members
  FOR UPDATE TO authenticated
  USING (
    employee_id = public.get_my_employee_id()
    OR public.can('employees', 'manage')
  )
  WITH CHECK (
    employee_id = public.get_my_employee_id()
    OR public.can('employees', 'manage')
  );

CREATE POLICY "Delete family members" ON public.employee_family_members
  FOR DELETE TO authenticated
  USING (
    employee_id = public.get_my_employee_id()
    OR public.can('employees', 'manage')
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.employee_family_members TO anon, authenticated, service_role;
