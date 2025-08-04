-- Check the columns in transaction_details table
SELECT column_name, data_type, is_nullable
FROM information_schema.columns
WHERE table_name = 'transaction_details'
ORDER BY ordinal_position;

-- Check if specific columns exist
SELECT 
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'transaction_details' AND column_name = 'received_signature') as has_received_signature,
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'transaction_details' AND column_name = 'payment_session_id') as has_payment_session_id;

-- If needed, you can add missing columns with:
-- ALTER TABLE transaction_details ADD COLUMN IF NOT EXISTS received_signature TEXT;
-- ALTER TABLE transaction_details ADD COLUMN IF NOT EXISTS payment_session_id UUID;

-- Or remove references to non-existent columns from your code