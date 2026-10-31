# Digital Asset Links — template (JANGAN commit fingerprint palsu)

File final harus di-deploy di: `https://www.bunalaundry.com/.well-known/assetlinks.json`
Isi `SHA256_FINGERPRINT` hanya setelah release key BENAR-BENAR dibuat dan dipakai menandatangani APK/AAB.

Cara mendapat fingerprint (setelah signing key ada):

    keytool -list -v -keystore buna-admin-release.jks -alias buna-admin
    # ambil nilai "SHA256:"

Atau via Bubblewrap:

    npx @bubblewrap/cli fingerprint list --keystore <path>

PENTING:
- Generate key LOKAL di mesin terpercaya (bukan di CI), export ke GitHub Secrets SAJA untuk signing CI.
- Backup keystore + password di password manager / lokasi aman. Kehilangan keystore = tidak bisa update APK.
- Jangan commit .jks/.keystore ke repo; pastikan ada di .gitignore.

Konten final assetlinks.json (ganti fingerprint):

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.bunalaundry.admin",
      "sha256_cert_fingerprints": ["SHA256_FINGERPRINT_DIGANTI_NANTI"]
    }
  }
]
```
