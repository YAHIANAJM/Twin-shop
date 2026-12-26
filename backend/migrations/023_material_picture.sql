-- 023: A picture for a material (optional, uploaded when a purchase is recorded). Without it the app draws the icon of the kind of material.
alter table materials add column if not exists avatar_image text;
