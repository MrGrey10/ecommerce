import {
  stubSectionMetadata,
  stubSectionPage,
  stubSectionParams,
} from '@/shared/ui/stub-section';

const SECTION = 'legal' as const;

export const generateStaticParams = stubSectionParams(SECTION);
export const generateMetadata = stubSectionMetadata(SECTION);

export default stubSectionPage(SECTION);
