-- Run once on the hosted database after enabling Cron, pg_net and Vault.
-- Create Vault secrets mq_site_origin and mq_cron_secret in the dashboard.
select cron.schedule('marketquest-learning', '*/15 * * * *', $job$
  select net.http_get(
    url := rtrim((select decrypted_secret from vault.decrypted_secrets where name='mq_site_origin'), '/') || '/api/reminders',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name='mq_cron_secret')),
    timeout_milliseconds := 50000
  );
$job$);
