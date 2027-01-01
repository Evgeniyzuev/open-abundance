-- Growth loop GL-005 (docs/GROWTH_LOOP.md): «Первый комментарий» was the main «непонятно» skip after GL-002
-- (5 of 6 in the week to 31.12.2026). Evgen 31.12: the point is wanting to say your opinion and start a discussion,
-- not writing for a reward. Only title, description and steps change; reward, verification and order stay.
begin;

update public.challenges set
  title = '{"ru": "Первый комментарий: скажи своё мнение", "en": "First comment: say what you think"}'::jsonb,
  description = '{"ru": "Найди в ленте пост, с которым согласен или хочешь поспорить, и ответь автору: что думаешь, что было у тебя, какой вопрос задал бы. Пара минут. Так начинаются обсуждения и знакомства, а за первый комментарий ещё и награда.", "en": "Find a post in the feed you agree with or want to argue with, and answer the author: what you think, what happened to you, what you would ask. A couple of minutes. That is how discussions and new contacts start, and the first comment also brings a reward."}'::jsonb,
  instructions = '{"ru": "1. Открой ленту и выбери пост, который зацепил.\n2. Ответь автору своими словами: согласие, спор, свой опыт или вопрос, от 10 знаков.\n3. Нажми «Проверить выполнение».", "en": "1. Open the feed and pick a post that caught you.\n2. Answer the author in your own words: agree, argue, share your experience or ask, 10+ characters.\n3. Press Check completion."}'::jsonb
where verification_logic = 'first_comment_posted';

commit;
