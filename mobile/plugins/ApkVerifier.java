package com.srmap.studentportal;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Locale;

/** Only files matching the release manifest may reach Android's installer. */
final class ApkVerifier {
  private ApkVerifier() {}

  // A null download means the user returned from Android's install permission screen.
  static File prepare(File directory, String expected, File download) throws IOException {
    if (expected == null || !expected.matches("[0-9a-fA-F]{64}")) {
      throw new IOException("Missing or invalid update checksum.");
    }

    File target = new File(directory, "student-portal-" + expected.toLowerCase(Locale.ROOT) + ".apk");
    File source = download == null ? target : download;
    if (!source.isFile()) {
      throw new IOException("Update file missing. Download it again.");
    }
    if (!expected.equalsIgnoreCase(sha256(source))) {
      source.delete();
      throw new IOException("APK verification failed. Download the update again.");
    }
    // Publish only a complete, verified download. A newer build has a different URI.
    if (download != null && !source.renameTo(target)) {
      throw new IOException("Could not save the verified update.");
    }
    return target;
  }

  private static String sha256(File file) throws IOException {
    MessageDigest digest;
    try {
      digest = MessageDigest.getInstance("SHA-256");
    } catch (NoSuchAlgorithmException e) {
      throw new IOException("SHA-256 is unavailable.", e);
    }
    try (FileInputStream input = new FileInputStream(file)) {
      byte[] buffer = new byte[64 * 1024];
      int count;
      while ((count = input.read(buffer)) != -1) {
        digest.update(buffer, 0, count);
      }
    }
    StringBuilder hex = new StringBuilder(64);
    for (byte b : digest.digest()) hex.append(String.format(Locale.ROOT, "%02x", b & 0xff));
    return hex.toString();
  }
}
