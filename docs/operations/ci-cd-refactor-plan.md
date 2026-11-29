## Why

The current CI/CD system lacks intelligent change detection, independent app versioning, and automated PR workflows. This limits development velocity and creates manual overhead for releases and PR reviews. A complete rebuild is needed to support modern monorepo practices with automated versioning, artifact publishing, and PR-based development workflows.

## What Changes

- **BREAKING**: Complete rewrite of GitHub Actions CI/CD workflows from scratch
- Implement intelligent change detection based on file paths (legacy/client-flutter, apps/admin, legacy/api-go) excluding .md files
- Add independent versioning per application (api, client, admin) with automatic semantic version bumps based on conventional commits
- Build and publish a Docker image for the API and a static `dist/` artifact for Admin
- Build and publish APK for Client application
- Create GitHub releases for each application version with auto-generated changelogs
- Implement PR workflow that triggers on every commit with development versions (pr-{number}.{increment})
- Run tests for changed applications in PR workflows
- Build and publish all applications when any app changes in a PR
- Update PR comments with download links (APK) and pull commands (API Docker image) on each commit
- Replace or augment versio tooling as needed for the new workflow

## Capabilities

### New Capabilities
- `automated-ci-cd-pipeline`: Complete CI/CD system for monorepo with intelligent change detection, independent app versioning, automated builds (Docker images and APK), artifact publishing (GitHub releases and GHCR), PR-based development workflows with incremental versioning, automated PR comments with build/download links, and test execution for changed applications

### Modified Capabilities
- None (this is a complete rewrite of CI/CD infrastructure)

## Impact

- **CI/CD Workflows**: Complete replacement of existing GitHub Actions workflows
- **Version Management**: New versioning strategy replacing or augmenting current versio setup
- **Release Process**: Automated GitHub releases replacing manual release process
- **Development Workflow**: New PR-based development workflow with automated builds and comments
- **Tooling**: Potential replacement or augmentation of versio and related tools
- **Developer Experience**: Improved visibility into build status and artifact availability through PR comments
- **Deployment Artifacts**: Consistent, versioned API Docker images, Admin `dist/` bundles and APKs available for each release

## Status & Remaining Validation

The pipeline described above is implemented (`pr-snapshot.yml`, `release.yml`; release-please replaced `version.yml`; see [CI/CD Setup](ci-cd-setup.md)). The following from the original plan was never verified end-to-end and is untracked elsewhere:

- No end-to-end run of the release-please `release.yml` has happened yet (first release PR merge)
- Dev/prod environment variables and secrets (sections 1.11–1.13, 4.7–4.10 of the original task list) are unverified
- Client CI/CD quick-setup walkthrough has not been executed against the final pipeline
