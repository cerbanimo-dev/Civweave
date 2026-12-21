# Kingdom Android preview distribution

The four binary pieces are the exact tested 0.7.6 experimental Android APK, not source code or a newly signed build. They are split solely for repository transfer limits. The canonical Pages builder assembles them in order and refuses a byte-count or SHA-256 mismatch. The public APK is not precached or included in the desktop ZIP.

- Android CI run: https://github.com/cerbanimo-dev/Civweave/actions/runs/50174466492
- Source commit: `953ae77af6367ecabcaf3d0679626343a1464051`
- Byte count: 21,340,246
- SHA-256: `95ce92a3fea1ceb779f9591e87f96f68c02efbfee023a33afe974b5192d52b46`
- Diagnostic debug preview; not an app-store release. Replace the parts and update the builder, portal, headers and test together for future APKs.
