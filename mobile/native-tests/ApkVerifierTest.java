package com.srmap.studentportal;

import java.io.File;
import java.io.IOException;
import java.nio.file.Files;
import java.util.Arrays;
import java.util.Locale;

public final class ApkVerifierTest {
  // SHA-256 of one million 'a' bytes, spanning multiple reads.
  private static final String SHA = "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0";

  private static void expectRejected(File directory, String expected, File download) {
    try {
      ApkVerifier.prepare(directory, expected, download);
      throw new AssertionError("An unverified APK was accepted");
    } catch (IOException expectedFailure) {
      // Rejected before installation.
    }
  }

  public static void main(String[] args) throws IOException {
    File directory = Files.createTempDirectory("apk-verifier").toFile();
    try {
      byte[] bytes = new byte[1_000_000];
      Arrays.fill(bytes, (byte) 'a');
      File download = File.createTempFile("portal-", ".part", directory);
      Files.write(download.toPath(), bytes);
      expectRejected(directory, null, download);
      expectRejected(directory, "../invalid", download);

      File verified = ApkVerifier.prepare(directory, SHA.toUpperCase(Locale.ROOT), download);
      if (download.exists() || !verified.isFile()) throw new AssertionError("Staging failed");
      if (!verified.equals(ApkVerifier.prepare(directory, SHA, null))) {
        throw new AssertionError("Permission retry opened a different file");
      }

      bytes[bytes.length - 1] ^= 1;
      Files.write(download.toPath(), bytes);
      expectRejected(directory, SHA, download);
      if (download.exists() || !verified.exists()) throw new AssertionError("Wrong file removed");

      Files.write(verified.toPath(), bytes);
      expectRejected(directory, SHA, null);
      if (verified.exists()) throw new AssertionError("Corrupt cached APK retained");
      expectRejected(directory, SHA, null);
    } finally {
      File[] files = directory.listFiles();
      if (files != null) for (File file : files) Files.deleteIfExists(file.toPath());
      Files.delete(directory.toPath());
    }
  }
}
