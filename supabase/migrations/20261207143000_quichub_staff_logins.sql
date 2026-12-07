-- Internal QuicHub HR. Only @quichub.com addresses can be invited or created.
-- Admins create the username, email, and password themselves.

CREATE OR REPLACE FUNCTION public.is_email_domain_allowed(_email text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT lower(split_part(coalesce(_email, ''), '@', 2)) = 'quichub.com'
    AND position('@' IN coalesce(_email, '')) > 0
    AND btrim(split_part(coalesce(_email, ''), '@', 1)) <> ''
$$;

CREATE OR REPLACE FUNCTION public.enforce_quichub_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_email_domain_allowed(NEW.email) THEN
    RAISE EXCEPTION 'Only @quichub.com email addresses can be used here.'
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_quichub_email ON auth.users;
CREATE TRIGGER enforce_quichub_email
  BEFORE INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_quichub_email();

UPDATE public.organization_settings
SET setting_value = '{"enabled": true, "domains": ["quichub.com"]}'::jsonb
WHERE setting_key = 'domain_whitelist';

UPDATE auth.users
SET banned_until = 'infinity'
WHERE email IS NOT NULL
  AND lower(split_part(email, '@', 2)) <> 'quichub.com'
  AND (banned_until IS NULL OR banned_until < now());

CREATE TABLE public.staff_usernames (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL,
  email text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT staff_usernames_username_unique UNIQUE (username),
  CONSTRAINT staff_usernames_email_unique UNIQUE (email),
  CONSTRAINT staff_usernames_username_format CHECK (username ~ '^[a-z0-9][a-z0-9._-]{1,30}$'),
  CONSTRAINT staff_usernames_email_domain CHECK (public.is_email_domain_allowed(email))
);

ALTER TABLE public.staff_usernames ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff see their own username" ON public.staff_usernames
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

GRANT SELECT ON public.staff_usernames TO authenticated;

CREATE OR REPLACE FUNCTION public.email_for_username(_username text)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.email
  FROM public.staff_usernames s
  JOIN auth.users u ON u.id = s.user_id
  WHERE s.username = lower(btrim(_username))
    AND (u.banned_until IS NULL OR u.banned_until < now())
    AND public.is_email_domain_allowed(s.email)
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.email_for_username(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.email_for_username(text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_staff_account(
  _full_name text,
  _username text,
  _email text,
  _password text,
  _role public.app_role DEFAULT 'employee'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  _id uuid := gen_random_uuid();
  _email_norm text := lower(btrim(_email));
  _username_norm text := lower(btrim(_username));
  _name text := btrim(_full_name);
  _first text;
  _last text;
  _code text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only an admin can create accounts.' USING ERRCODE = 'P0001';
  END IF;
  IF NOT public.is_email_domain_allowed(_email_norm) THEN
    RAISE EXCEPTION 'Email must be a @quichub.com address.' USING ERRCODE = 'P0001';
  END IF;
  IF _username_norm !~ '^[a-z0-9][a-z0-9._-]{1,30}$' THEN
    RAISE EXCEPTION 'Username must be 2–31 letters, numbers, dots, or hyphens.' USING ERRCODE = 'P0001';
  END IF;
  IF _name = '' THEN
    RAISE EXCEPTION 'Enter the person''s name.' USING ERRCODE = 'P0001';
  END IF;
  IF length(_password) < 8 THEN
    RAISE EXCEPTION 'Password must be at least 8 characters.' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.user_invitations (email, roles, full_name, invited_by)
  VALUES (_email_norm, ARRAY[_role], _name, auth.uid());

  INSERT INTO auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, reauthentication_token,
    is_sso_user, is_anonymous
  ) VALUES (
    '00000000-0000-0000-0000-000000000000',
    _id,
    'authenticated',
    'authenticated',
    _email_norm,
    extensions.crypt(_password, extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('full_name', _name, 'username', _username_norm),
    now(), now(),
    '', '', '', '', '', '',
    false, false
  );

  INSERT INTO auth.identities (
    id, user_id, identity_data, provider, provider_id, created_at, updated_at
  ) VALUES (
    gen_random_uuid(),
    _id,
    jsonb_build_object('sub', _id::text, 'email', _email_norm, 'email_verified', true),
    'email',
    _id::text,
    now(), now()
  );

  INSERT INTO public.staff_usernames (user_id, username, email)
  VALUES (_id, _username_norm, _email_norm);

  _first := split_part(_name, ' ', 1);
  _last := nullif(btrim(substring(_name from length(_first) + 2)), '');
  IF _last IS NULL THEN
    _last := _first;
  END IF;
  _code := 'QH-' || upper(substr(replace(_username_norm, '.', ''), 1, 12));
  WHILE EXISTS (SELECT 1 FROM public.employees WHERE employee_code = _code) LOOP
    _code := _code || substr(gen_random_uuid()::text, 1, 2);
  END LOOP;

  IF NOT EXISTS (SELECT 1 FROM public.employees WHERE user_id = _id OR lower(email) = _email_norm) THEN
    INSERT INTO public.employees (
      user_id, employee_code, first_name, last_name, email, designation, hire_date, status
    ) VALUES (
      _id, _code, _first, _last, _email_norm, 'Team', current_date, 'active'
    );
  ELSE
    UPDATE public.employees
    SET user_id = _id
    WHERE lower(email) = _email_norm AND user_id IS NULL;
  END IF;

  RETURN _id;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'That email or username is already in use.' USING ERRCODE = 'P0001';
END;
$$;

REVOKE ALL ON FUNCTION public.create_staff_account(text, text, text, text, public.app_role) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_staff_account(text, text, text, text, public.app_role) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_staff_password(_email text, _password text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  _email_norm text := lower(btrim(_email));
  _updated int;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only an admin can set a password.' USING ERRCODE = 'P0001';
  END IF;
  IF NOT public.is_email_domain_allowed(_email_norm) THEN
    RAISE EXCEPTION 'Email must be a @quichub.com address.' USING ERRCODE = 'P0001';
  END IF;
  IF length(_password) < 8 THEN
    RAISE EXCEPTION 'Password must be at least 8 characters.' USING ERRCODE = 'P0001';
  END IF;

  UPDATE auth.users
  SET encrypted_password = extensions.crypt(_password, extensions.gen_salt('bf')),
      updated_at = now()
  WHERE lower(email) = _email_norm
    AND (banned_until IS NULL OR banned_until < now());
  GET DIAGNOSTICS _updated = ROW_COUNT;
  IF _updated = 0 THEN
    RAISE EXCEPTION 'No active @quichub.com account uses that email.' USING ERRCODE = 'P0001';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.set_staff_password(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_staff_password(text, text) TO authenticated;
