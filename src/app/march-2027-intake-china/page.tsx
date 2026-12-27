import { PhaseOnePage, phaseOneMetadata } from '@/components/guides/phase-one-page';

export async function generateMetadata() {
  return phaseOneMetadata('march-2027-intake-china');
}

export default function Page() {
  return <PhaseOnePage slug="march-2027-intake-china" />;
}
