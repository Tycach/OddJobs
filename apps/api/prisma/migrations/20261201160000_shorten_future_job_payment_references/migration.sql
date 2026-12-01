BEGIN;

-- Serialize generation so random six-digit references remain unique under concurrency.
CREATE OR REPLACE FUNCTION generate_unique_job_reference()
RETURNS TEXT
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
  candidate TEXT;
  attempts INTEGER := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(91041, 1);
  LOOP
    attempts := attempts + 1;
    IF attempts > 1000 THEN
      RAISE EXCEPTION 'Unable to allocate a unique six-digit job reference';
    END IF;
    candidate := 'OJ-' || lpad(floor(random() * 1000000)::integer::text, 6, '0');
    IF NOT EXISTS (SELECT 1 FROM "jobs" WHERE "job_reference" = candidate) THEN
      RETURN candidate;
    END IF;
  END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION generate_unique_job_payment_reference()
RETURNS TEXT
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
  candidate TEXT;
  attempts INTEGER := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(91041, 2);
  LOOP
    attempts := attempts + 1;
    IF attempts > 1000 THEN
      RAISE EXCEPTION 'Unable to allocate a unique six-digit payment reference';
    END IF;
    candidate := 'PAY-' || lpad(floor(random() * 1000000)::integer::text, 6, '0');
    IF NOT EXISTS (SELECT 1 FROM "job_payments" WHERE "payment_reference" = candidate) THEN
      RETURN candidate;
    END IF;
  END LOOP;
END;
$$;

-- Existing references and internal UUID keys remain unchanged.
ALTER TABLE "jobs"
  ALTER COLUMN "job_reference"
  SET DEFAULT generate_unique_job_reference();

ALTER TABLE "job_payments"
  ALTER COLUMN "payment_reference"
  SET DEFAULT generate_unique_job_payment_reference();

COMMIT;
