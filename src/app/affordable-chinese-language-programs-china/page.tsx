import { PhaseOnePage, phaseOneMetadata } from '@/components/guides/phase-one-page';

export async function generateMetadata() {
  return phaseOneMetadata('affordable-chinese-language-programs-china');
}

export default function Page() {
  return <PhaseOnePage slug="affordable-chinese-language-programs-china" />;
}
