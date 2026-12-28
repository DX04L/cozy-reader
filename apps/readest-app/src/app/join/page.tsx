import type { Metadata } from 'next';
import { Suspense } from 'react';
import { parseInvite } from '@/services/readingPlan/invite';
import JoinPlan from './JoinPlan';

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const FALLBACK: Metadata = {};

/** The preview that chat apps show for the link. */
export async function generateMetadata({ searchParams }: PageProps): Promise<Metadata> {
  // The Tauri build is a static export, which cannot read the query (see /s).
  if (process.env['NEXT_PUBLIC_APP_PLATFORM'] !== 'web') return FALLBACK;
  const params = await searchParams;
  const invite = parseInvite({
    get: (name) => {
      const value = params[name];
      return typeof value === 'string' ? value : null;
    },
  });
  if (!invite) return FALLBACK;
  const { event, file } = invite;
  const title = event.name;
  const description = [event.host, `${event.startDate} – ${event.endDate}`, file.description]
    .filter(Boolean)
    .join(' · ');
  return { title, description, openGraph: { title, description } };
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <JoinPlan />
    </Suspense>
  );
}
