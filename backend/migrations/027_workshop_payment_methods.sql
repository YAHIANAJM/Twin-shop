-- 027: Workshop payments: how it was paid (one or several methods, e.g. 300 cash + 1000 bank) and the proof of payment (a PDF or a picture) for work we pay for.
-- The proof is kept in the database as a data URL, like the papers of a material purchase.
alter table workshop_payments
  add column method text,
  add column parts jsonb,
  add column proof_name text,
  add column proof_mime text,
  add column proof_data text;
