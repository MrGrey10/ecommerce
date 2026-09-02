import { stubPageMetadata, stubPageParams, stubStaticPage } from '@/shared/ui/stub-section';

const COPY_KEY = 'page.corporateOrders';
const HREF = '/corporate-orders';

export const generateStaticParams = stubPageParams;
export const generateMetadata = stubPageMetadata(COPY_KEY);

export default stubStaticPage(COPY_KEY, HREF);
