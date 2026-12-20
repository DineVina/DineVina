UPDATE public.venues
SET min_budget_vnd = 350000, max_budget_vnd = 480000
WHERE id = 'v1' AND price_range = '350.000đ - 480.000đ' AND min_budget_vnd = 0 AND max_budget_vnd = 0;

UPDATE public.venues
SET min_budget_vnd = 299000, max_budget_vnd = 520000
WHERE id = 'v2' AND price_range = '299.000đ - 520.000đ' AND min_budget_vnd = 0 AND max_budget_vnd = 0;

UPDATE public.venues
SET min_budget_vnd = 300000, max_budget_vnd = 650000
WHERE id = 'v3' AND price_range = '300.000đ - 650.000đ' AND min_budget_vnd = 0 AND max_budget_vnd = 0;

UPDATE public.venue_revisions
SET min_budget_vnd = 350000, max_budget_vnd = 480000
WHERE id = 'v1-rev-1' AND venue_id = 'v1' AND price_range = '350.000đ - 480.000đ' AND min_budget_vnd = 0 AND max_budget_vnd = 0;

UPDATE public.venue_revisions
SET min_budget_vnd = 299000, max_budget_vnd = 520000
WHERE id = 'v2-rev-1' AND venue_id = 'v2' AND price_range = '299.000đ - 520.000đ' AND min_budget_vnd = 0 AND max_budget_vnd = 0;

UPDATE public.venue_revisions
SET min_budget_vnd = 300000, max_budget_vnd = 650000
WHERE id = 'v3-rev-1' AND venue_id = 'v3' AND price_range = '300.000đ - 650.000đ' AND min_budget_vnd = 0 AND max_budget_vnd = 0;
