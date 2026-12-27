import { PhaseOnePage, phaseOneMetadata } from '@/components/guides/phase-one-page';

export async function generateMetadata() {
  return phaseOneMetadata('september-2027-intake-china');
}

export default function Page() {
  return <PhaseOnePage slug="september-2027-intake-china" />;
}
