export const loadEditionsPage = () => import('../pages/EditionsPage');
export const loadSubmissionPage = () => import('../components/ui/SubmissionForm');
export const loadGuidelinesPage = () => import('../GuidelinesPage');

export function prefetchEditionsPage(): void {
  void loadEditionsPage().catch((error: unknown) => {
    console.error('Unable to prefetch the Editions page.', error);
  });
}

export function prefetchSubmissionPage(): void {
  void loadSubmissionPage().catch((error: unknown) => {
    console.error('Unable to prefetch the Submission page.', error);
  });
}

export function prefetchGuidelinesPage(): void {
  void loadGuidelinesPage().catch((error: unknown) => {
    console.error('Unable to prefetch the Guidelines page.', error);
  });
}
