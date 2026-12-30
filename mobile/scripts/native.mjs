import {
  readFileSync as read,
  writeFileSync as write,
  copyFileSync,
  existsSync,
  readdirSync,
} from 'node:fs';
import { execFileSync } from 'node:child_process';
import { PNG } from 'pngjs';

const target = process.argv[2];
if (!['android', 'ios'].includes(target)) throw Error('Choose android or ios');
const cap = (command) =>
  execFileSync('node', ['./node_modules/@capacitor/cli/bin/capacitor', command, target], {
    stdio: 'inherit',
  });
if (!existsSync(target)) cap('add');
cap('sync');
function patch(file, before, after) {
  const content = read(file, 'utf8');
  if (content.includes(after)) return;
  if (!content.includes(before)) throw Error('Check native template ' + file);
  write(file, content.replaceAll(before, after));
}
// Repurpose the website's existing PNG as the app icon and the launch screen mark.
const asset = PNG.sync.read(read('../public/icons/512x512.png'));
function icon(file, size, scale = 1) {
  const out = new PNG({ width: size, height: size });
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = Math.floor(((x / size - 0.5) / scale + 0.5) * asset.width);
      const v = Math.floor(((y / size - 0.5) / scale + 0.5) * asset.height);
      const from = u >= 0 && v >= 0 && u < asset.width && v < asset.height ? (v * asset.width + u) * 4 : 0;
      out.data.writeUInt32BE(asset.data.readUInt32BE(from), 4 * (size * y + x));
    }
  write(file, PNG.sync.write(out, { colorType: 2 }));
}
if (target === 'android') {
  const base = 'android/app/src/main/';
  for (const name of ['PortalPlugin.java', 'MainActivity.java'])
    copyFileSync('native/' + name, base + 'java/in/srmaportal/student/' + name);
  patch(
    base + 'AndroidManifest.xml',
    'android:allowBackup="true"',
    'android:allowBackup="false" android:usesCleartextTraffic="false"',
  );
  patch('android/app/build.gradle', 'versionName "1.0"', 'versionName "0.1.0"');
  patch('android/gradle/wrapper/gradle-wrapper.properties', '-all.zip', '-bin.zip');
  patch(
    'android/gradle/wrapper/gradle-wrapper.properties',
    'networkTimeout=10000',
    'networkTimeout=120000',
  );
  for (const [dpi, size] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
    const res = base + 'res/mipmap-' + dpi + '/ic_launcher';
    icon(res + '.png', size);
    icon(res + '_round.png', size);
    icon(res + '_foreground.png', Math.round(size * 2.25));
  }
  for (const dir of readdirSync(base + 'res')) {
    const name = base + 'res/' + dir + '/splash.png';
    if (existsSync(name)) icon(name, 512, 0.34);
  }
} else {
  const base = 'ios/App/App/';
  patch(base + 'SceneDelegate.swift', 'CAPBridgeViewController()', 'PortalViewController()');
  patch(
    base + 'Base.lproj/Main.storyboard',
    'customClass="CAPBridgeViewController" customModule="Capacitor"',
    'customClass="PortalViewController" customModule="App" customModuleProvider="target"',
  );
  patch('ios/App/App.xcodeproj/project.pbxproj', 'MARKETING_VERSION = 1.0;', 'MARKETING_VERSION = 0.1.0;');
  const file = base + 'AppDelegate.swift';
  const boundary = '// Student Portal plugin';
  write(
    file,
    read(file, 'utf8').split(boundary)[0].trimEnd() +
      '\n\n' +
      boundary +
      '\n' +
      read('native/Portal.swift', 'utf8'),
  );
  icon(base + 'Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png', 1024);
  for (const name of readdirSync(base + 'Assets.xcassets/Splash.imageset')) {
    if (name.endsWith('.png')) icon(base + 'Assets.xcassets/Splash.imageset/' + name, 1024, 0.2);
  }
}
