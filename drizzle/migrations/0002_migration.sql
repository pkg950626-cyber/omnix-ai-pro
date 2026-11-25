DROP POLICY IF EXISTS "Settings readable" ON public.site_settings;
CREATE POLICY "Public site settings readable" ON public.site_settings FOR SELECT TO anon, authenticated USING (id = 1);