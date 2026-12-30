-- 예시 상품. 가격·확률은 임시값이다.
-- 다시 실행하면 이 상품들의 이름·이미지·가격이 아래 값으로 돌아간다. (관리자 페이지에서 고친 내용이 사라짐)
insert into public.items (id, name, image_path, price, draw_weight) values
  -- 상점 전용 (draw_weight 0)
  ('carrot',      '당근',              'items/carrot.png', 20, 0),
  ('tomato',      '토마토',            'items/tomato.png', 20, 0),
  ('paprika',     '파프리카',          'items/paprika.png', 30, 0),
  ('milk',        '우유',              'items/milk.png', 40, 0),
  ('cola',        '캔 음료수(콜라)',   'items/cola.png', 40, 0),
  ('fries',       '감자튀김',          'items/fries.png', 60, 0),
  ('hotdog',      '핫도그',            'items/hotdog.png', 70, 0),
  ('beer',        '캔맥주',            'items/beer.png', 70, 0),
  ('soju',        '소주',              'items/soju.png', 80, 0),
  ('burger',      '햄버거',            'items/burger.png', 100, 0),
  ('dried-squid', '마른오징어',        'items/dried-squid.png', 100, 0),
  ('pizza',       '피자',              'items/pizza.png', 150, 0),
  -- 뽑기 전용 (price null)
  ('leblanc',     '르블랑 인형',       'items/leblanc.png', null, 20),
  ('agnieszka',   '아그니에슈카 인형', 'items/agnieszka.png', null, 20),
  ('yurochka',    '유로치카 인형',     'items/yurochka.png', null, 20),
  ('cheon-iseol', '천이설 인형',       'items/cheon-iseol.png', null, 20),
  ('han-nari',    '한나리 인형',       'items/han-nari.png', null, 20)
on conflict (id) do update set
  name = excluded.name, image_path = excluded.image_path,
  price = excluded.price, draw_weight = excluded.draw_weight;
