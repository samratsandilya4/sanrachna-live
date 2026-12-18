import LegalPageLayout, { type LegalSection } from '../components/LegalPageLayout';

const sections: LegalSection[] = [
  {
    number: '01',
    title: 'Information We Collect',
    paragraphs: [
      'When you submit a manuscript, we collect the details you provide, which may include your name, email address, department or roll number, and literary or visual work. If you join the Edition Waitlist using “Notify Me,” we collect your name and email address.',
      'Authorized Editorial Board Studio credentials are used to authenticate editors and support the publication workflow.',
    ],
  },
  {
    number: '02',
    title: 'How We Use Information',
    paragraphs: [
      'We use submitted information only for editorial review, plagiarism verification, contributor attribution, e-certificate generation, publishing print and digital editions of संRACHNA, and sending edition release updates.',
    ],
  },
  {
    number: '03',
    title: 'Data Storage & Security',
    paragraphs: [
      'Information is hosted securely on Supabase with access controls. संRACHNA is a non-commercial institutional college publication: we do not sell personal data, run advertising trackers, or share personal details outside the Editorial Board and Faculty In-Charge.',
    ],
  },
  {
    number: '04',
    title: 'Published Credits & Archive',
    paragraphs: [
      'Accepted works are credited in the magazine and digital archive using the contributor’s name and department or batch, as provided for publication.',
    ],
  },
  {
    number: '05',
    title: 'Corrections & Data Removal',
    paragraphs: [
      <>
        Contributors and waitlist subscribers may request corrections or deletion of their email address or unpublished submissions at any time by writing to{' '}
        <a href="mailto:sanrachna.gecgodda@gmail.com">sanrachna.gecgodda@gmail.com</a>.
      </>,
    ],
  },
];

export default function PrivacyPolicyPage() {
  return (
    <LegalPageLayout
      title="Privacy Policy"
      eyebrow="संRACHNA · Editorial Office"
      introduction="This policy explains how the Annual Literary & Visual Press of Government Engineering College, Godda handles information shared through its publication portal and editorial processes."
      sections={sections}
      relatedPath="/terms"
      relatedTitle="Terms & Conditions"
    />
  );
}
