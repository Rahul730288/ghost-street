-- Allow automatic recorded-weather conditions captured from the capsule's region
-- (not limited to manual rain/fog selection).

alter table public.capsule_unlock_rules
  drop constraint if exists capsule_unlock_rules_weather_condition_check;

alter table public.capsule_unlock_rules
  drop constraint if exists chk_weather_rule_condition;

alter table public.capsule_unlock_rules
  add constraint capsule_unlock_rules_weather_condition_check
  check (
    weather_condition in ('rain', 'drizzle', 'fog', 'thunderstorm', 'clouds', 'clear')
    or weather_condition is null
  );

alter table public.capsule_unlock_rules
  add constraint chk_weather_rule_condition
  check (
    (unlock_type <> 'weather')
    or (weather_condition in ('rain', 'drizzle', 'fog', 'thunderstorm', 'clouds', 'clear'))
  );
