alter table hotels
  add column if not exists price_band text;

alter table hotels
  drop constraint if exists hotels_price_band_check;

alter table hotels
  add constraint hotels_price_band_check
  check (price_band is null or price_band in ('$', '$$', '$$$', '$$$$'));

update hotels set price_band = case
    when price_from is null then null
    when price_from < 125  then '$'
    when price_from < 200  then '$$'
    when price_from < 350  then '$$$'
    else                        '$$$$'
  end;

comment on column hotels.price_band is
  'Coarse nightly price band shown instead of the unverified price_from estimate. Boundaries on price_from: under 125 is $, under 200 is $$, under 350 is $$$, 350 and up is $$$$.';
