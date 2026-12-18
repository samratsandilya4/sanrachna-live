import LegalPageLayout, { type LegalSection } from '../components/LegalPageLayout';

const sections: LegalSection[] = [
  {
    number: '01',
    title: 'Acceptance & Scope',
    paragraphs: [
      'These terms apply to the संRACHNA web portal, manuscript submission desk, and digital and print editions published by Government Engineering College, Godda. By using the portal or submitting work, you agree to these terms.',
    ],
  },
  {
    number: '02',
    title: 'Originality & Plagiarism Policy',
    paragraphs: [
      'Essays, poetry, fiction, artwork, and photography must be original work created by the contributor. Plagiarized, defamatory, uncredited, or undisclosed AI-generated submissions will be rejected.',
    ],
  },
  {
    number: '03',
    title: 'Author Copyright & Publishing License',
    paragraphs: [
      'Contributors retain full ownership and copyright of their creations. By submitting work, authors grant संRACHNA a non-exclusive, royalty-free license to copy-edit it for grammar and formatting, publish it in print and digital editions, and share attributed excerpts in official college press announcements.',
    ],
  },
  {
    number: '04',
    title: 'Editorial Discretion',
    paragraphs: [
      'The Editorial Board and Faculty In-Charge retain final authority over curation, thematic placement, and release timelines. Submission does not guarantee publication.',
    ],
  },
  {
    number: '05',
    title: 'Portal & Publication Intellectual Property',
    paragraphs: [
      'The संRACHNA masthead, emblem, layout design, compiled editions, and portal assets belong to संRACHNA, Government Engineering College, Godda. They may not be commercially redistributed without permission.',
    ],
  },
  {
    number: '06',
    title: 'Official Contact',
    paragraphs: [
      <>
        Direct editorial or copyright queries to{' '}
        <a href="mailto:sanrachna.gecgodda@gmail.com">sanrachna.gecgodda@gmail.com</a>.
      </>,
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalPageLayout
      title="Terms & Conditions"
      eyebrow="संRACHNA · Editorial Office"
      introduction="These terms govern participation in संRACHNA, the Annual Literary & Visual Press of Government Engineering College, Godda, and use of its publication portal and editions."
      sections={sections}
      relatedPath="/privacy"
      relatedTitle="Privacy Policy"
    />
  );
}
