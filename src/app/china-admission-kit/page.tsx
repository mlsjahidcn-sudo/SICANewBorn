import { redirect } from 'next/navigation';

/** Retired sales page; legacy bookmarks now reach consultation without changing purchases. */
export default async function ChinaAdmissionKitPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const input = await searchParams;
  const params = new URLSearchParams({ from: 'retired_admission_kit' });
  const slug = (value: unknown): value is string => typeof value === 'string' && value.length <= 240 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
  const university = input.university || input.interest;
  if (slug(university)) params.set('university', university);
  if (slug(input.program)) params.set('program', input.program);
  redirect(`/counselling?${params}#book`);
}
