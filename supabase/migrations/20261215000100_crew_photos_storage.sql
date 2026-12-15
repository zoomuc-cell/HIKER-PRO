-- 크루 게시판 사진 저장소. 경로: crew-photos/{crew_id}/{user_id}/{파일}
-- 그 크루 멤버만 읽고, 내 폴더에만 올리고 지운다. 공개 버킷이 아니다.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('crew-photos', 'crew-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy crew_photos_read on storage.objects for select to authenticated using (
  bucket_id = 'crew-photos'
  and public.is_crew_member(((storage.foldername(name))[1])::uuid)
);

create policy crew_photos_upload on storage.objects for insert to authenticated with check (
  bucket_id = 'crew-photos'
  and (storage.foldername(name))[2] = auth.uid()::text
  and public.is_crew_member(((storage.foldername(name))[1])::uuid)
);

create policy crew_photos_delete on storage.objects for delete to authenticated using (
  bucket_id = 'crew-photos'
  and (storage.foldername(name))[2] = auth.uid()::text
);
