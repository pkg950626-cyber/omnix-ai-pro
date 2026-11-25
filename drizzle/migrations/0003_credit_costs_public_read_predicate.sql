DROP POLICY IF EXISTS "Costs readable" ON public.credit_costs;
CREATE POLICY "Published credit costs readable" ON public.credit_costs FOR SELECT TO anon, authenticated USING (credits >= 0);