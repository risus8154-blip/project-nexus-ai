begin;

-- Increase every field-crop growth duration by exactly 30%.
-- Fruit timing rows are seeded but remain inactive until the economy audit approves activation.
do $migration$
declare
  v_def text;
  v_old text := $old$v_grow:=case v_plot.crop_id when 'sunflower' then 60 when 'potato' then 300 when 'rhubarb' then 600 when 'pumpkin' then 1800 when 'zucchini' then 1800 when 'carrot' then 3600 when 'yam' then 3600 when 'cabbage' then 7200 when 'broccoli' then 7200 when 'soybean' then 10800 when 'beetroot' then 14400 when 'pepper' then 14400 when 'cauliflower' then 28800 when 'parsnip' then 43200 when 'eggplant' then 57600 when 'corn' then 72000 when 'onion' then 72000 when 'radish' then 86400 when 'wheat' then 86400 when 'turnip' then 86400 when 'kale' then 129600 when 'artichoke' then 129600 when 'barley' then 172800 else 999999 end;$old$;
  v_new text := $new$v_grow:=case v_plot.crop_id when 'sunflower' then 78 when 'potato' then 390 when 'rhubarb' then 780 when 'pumpkin' then 2340 when 'zucchini' then 2340 when 'carrot' then 4680 when 'yam' then 4680 when 'cabbage' then 9360 when 'broccoli' then 9360 when 'soybean' then 14040 when 'beetroot' then 18720 when 'pepper' then 18720 when 'cauliflower' then 37440 when 'parsnip' then 56160 when 'eggplant' then 74880 when 'corn' then 93600 when 'onion' then 93600 when 'radish' then 112320 when 'wheat' then 112320 when 'turnip' then 112320 when 'kale' then 168480 when 'artichoke' then 168480 when 'barley' then 224640 else 999999 end;$new$;
begin
  v_def := pg_get_functiondef('public.novara_farm_action(bigint,text,integer,text,uuid)'::regprocedure);
  if position(v_old in v_def)>0 then
    execute replace(v_def,v_old,v_new);
  elsif position(v_new in v_def)=0 then
    raise exception 'Expected 23-crop growth map not found; refusing partial timing update';
  end if;
end;
$migration$;

insert into public.novara_farm_fruit_timing_config
  (crop_id,first_harvest_seconds,regrowth_seconds,active)
values
  ('tomato',4680,4680,false),
  ('lemon',4680,4680,false),
  ('blueberry',4680,4680,false),
  ('orange',4680,4680,false),
  ('apple',4680,4680,false),
  ('banana',4680,4680,false)
on conflict (crop_id) do update
  set first_harvest_seconds=excluded.first_harvest_seconds,
      regrowth_seconds=excluded.regrowth_seconds,
      updated_at=clock_timestamp()
  where public.novara_farm_fruit_timing_config.active=false;

commit;
