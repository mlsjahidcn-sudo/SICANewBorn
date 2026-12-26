import { PhaseOnePage, phaseOneMetadata } from '@/components/guides/phase-one-page';

export async function generateMetadata() {
  return phaseOneMetadata('foundation-vs-direct-bachelor-china');
}

export default function Page() {
  return <PhaseOnePage slug="foundation-vs-direct-bachelor-china" />;
}
