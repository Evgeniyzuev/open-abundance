-- A topic in the existing feed. Keep the original discussions, authors, votes and links.
insert into public.projects (
  id, title, description, instructions, requirements, category, level, max_participants, current_participants, owner_name, image_url, priority
) values (
  '9b0f4180-3c42-4a4f-8f52-9a2d9adf1008',
  '{"ru":"Будущее с ИИ","en":"Our future with AI"}',
  '{"ru":"Каким станет твой обычный день? Что ИИ может сделать доступным для всех?","en":"How would your day change? What could AI bring within everyone’s reach?"}',
  '{"ru":"Опиши один момент из будущего и задай вопрос другим.","en":"Describe a moment in the future and ask others a question."}',
  '{"ru":"Можно мечтать, сомневаться и спорить по существу.","en":"Hopes, doubts and thoughtful disagreements are welcome."}',
  'future_of_work', 1, 0, 0, 'Open Abundance', null, 110
);

insert into public.community_posts (post_id, project_id, flair)
select id, '9b0f4180-3c42-4a4f-8f52-9a2d9adf1008',
  case when source_key = 'challenge:ai_future' then 'question' else 'idea' end
from public.feed_posts
where source_key in ('editorial_story:oa-friday','editorial_story:oa-garden','challenge:ai_future')
  and author_user_id is null and status = 'published' and visibility = 'public' and deleted_at is null
on conflict (post_id) do nothing;
