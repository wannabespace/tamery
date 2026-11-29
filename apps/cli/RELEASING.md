# Releasing the CLI

For maintainers.

- Publish by running `.github/workflows/publish-cli.yml` by hand. npm takes trusted publishing only, never a token, and each package's `repository.url` must match this repository.
- A new `@tamery/cli-<target>` package: publish an empty `0.0.0` by hand, run `npm trust github @tamery/cli-<target> --file publish-cli.yml --repo wannabespace/tamery --allow-publish`, then publish from the workflow within 2 days.
- The version stays `0.99.x` until the CLI and desktop ship 1.0.0 together. A prerelease version (one with a `-`) goes to npm `next`, never `latest`.
