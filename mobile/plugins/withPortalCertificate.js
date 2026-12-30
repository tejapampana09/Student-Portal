const fs = require('fs');
const path = require('path');
const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const HOST = 'student.srmap.edu.in';
const NAME = 'sectigo_root_r46';
const base = cleartext => cleartext ? '\n  <base-config cleartextTrafficPermitted="true" />' : '';
const network = cleartext => `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>${base(cleartext)}
  <domain-config cleartextTrafficPermitted="false">
    <domain includeSubdomains="false">${HOST}</domain>
    <trust-anchors>
      <certificates src="system" />
      <certificates src="@raw/${NAME}" />
    </trust-anchors>
  </domain-config>
</network-security-config>`;

function write(folder, file, contents) {
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, file), contents);
}

module.exports = function withPortalCertificate(config) {
  const withFiles = withDangerousMod(config, ['android', result => {
    const { projectRoot, platformProjectRoot } = result.modRequest;
    const source = path.join(platformProjectRoot, 'app', 'src');
    write(path.join(source, 'main', 'res', 'raw'), `${NAME}.pem`, fs.readFileSync(path.join(projectRoot, 'certificates', `${NAME}.pem`)));
    write(path.join(source, 'main', 'res', 'xml'), 'network_security_config.xml', network(false));
    for (const variant of ['debug', 'debugOptimized']) write(path.join(source, variant, 'res', 'xml'), 'network_security_config.xml', network(true));
    return result;
  }]);
  return withAndroidManifest(withFiles, result => {
    AndroidConfig.Manifest.getMainApplicationOrThrow(result.modResults).$['android:networkSecurityConfig'] = '@xml/network_security_config';
    return result;
  });
};