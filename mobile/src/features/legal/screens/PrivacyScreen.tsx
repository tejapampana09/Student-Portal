import { SUPPORT_EMAIL } from '@/shared/config/app';
import { LegalPage } from '../components/LegalPage';

const SECTIONS = [
  { title: 'Who we are', text: 'Student Portal is an unofficial app made by students. It is not owned, run or endorsed by SRM University AP.' },
  { title: 'Where your data goes', text: 'The app talks directly to the student portal at student.srmap.edu.in. There is no third-party app server in between, so nobody else receives your password, marks, attendance or profile.' },
  { title: 'What is kept on your phone', text: 'Your registration number, password, portal session and saved accounts are kept in the secure storage of your phone. The pages you open, such as attendance, timetable, marks, results, profile and photo, are saved in the private storage of the app so they open quickly and work without internet. An attendance copy is also saved for each day the app loads it. None of this is included in Android backups.' },
  { title: 'How your password is used', text: 'It is sent only to the student portal, over an encrypted connection, when you sign in and when the portal ends your session and the app signs you in again.' },
  { title: 'Analytics & tracking', text: 'This app does not include Firebase Analytics or third-party tracking. Class reminder notifications are scheduled locally on your phone.' },
  { title: 'Deleting your data', text: 'In Settings you can clear the saved pages and history, or remove an account together with its password. Uninstalling the app on Android removes everything. On an iPhone, remove your accounts in Settings before uninstalling, because the system can keep secure storage after an app is removed.' },
  { title: 'Children', text: 'The app is meant for students of SRM University AP and not for children under 13.' },
  { title: 'Contact', text: `Questions or requests: ${SUPPORT_EMAIL}` }
];

export function PrivacyScreen() {
  return <LegalPage title="Privacy Policy" updated="30 December 2026" sections={SECTIONS} />;
}