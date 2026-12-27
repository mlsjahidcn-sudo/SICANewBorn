import { PhaseOnePage, phaseOneMetadata } from '@/components/guides/phase-one-page';

export async function generateMetadata() {
  return phaseOneMetadata('full-vs-partial-scholarships-china');
}

export default function Page() {
  return <PhaseOnePage slug="full-vs-partial-scholarships-china" />;
}
