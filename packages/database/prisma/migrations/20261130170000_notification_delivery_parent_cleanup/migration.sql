ALTER TABLE public.notification_deliveries
  DROP CONSTRAINT notification_deliveries_notification_id_fkey;
ALTER TABLE public.notification_deliveries
  ADD CONSTRAINT notification_deliveries_notification_id_fkey
  FOREIGN KEY (notification_id) REFERENCES public.notifications(id) ON DELETE CASCADE;
