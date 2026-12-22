# Kingdom Android preview distribution

The four binary pieces are the exact tested 0.7.6 Sermon Studio experimental Android APK, not source code or a newly signed build. They are split solely for repository transfer limits. The canonical Pages builder assembles them in order and refuses a byte-count or SHA-256 mismatch. The public APK is not precached or included in the desktop ZIP.

- Android CI run: https://github.com/cerbanimo-dev/Civweave/actions/runs/51190461361
- Source commit: `e069517b5d51a94d0887874caceba942b3a773bc`
- Byte count: 21,350,899
- SHA-256: `5089b83babbaa3e1b08f01c7176df4b7f97bae40fcf2e604495403e610482e8e`
- Diagnostic debug preview; not an app-store release. Replace the parts and update the builder, portal, headers and test together for future APKs.
