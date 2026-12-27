# Explicit private local project registration — read-only

Project identity, paths, manifest digest, file count and byte count belong in a separately owner-reviewed **private** registration file. Do not add real project pins, files, per-file manifests or evidence to public source control. The CLI requires both an explicit canonical local workspace directory and an exact SHA256 pin of a private JSON registration located outside the target source directory. It does not authenticate the owner or register projects automatically. The following example is entirely fictitious.

```json
{
  "schema":"brain-local-project-snapshot-v1",
  "brainRepository":"ibraheemodeh/Brain",
  "activeImport":"dc6b1df9b561ce6ef808ab02834c0ddac0926ddc",
  "observedArchiveHead":"2597ab18dcff69fa5b99489597fabdc557a59095",
  "projectId":"synthetic-project",
  "projectRepository":"example-owner/example-project",
  "snapshotId":"synthetic-frozen-1",
  "manifestPath":"evidence/manifest.json",
  "sourcePath":"source",
  "manifestSha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "files":1,
  "bytes":24
}
```

The example manifest digest is a placeholder and must not be treated as verified. The actual manifest is a JSON object mapping safe source-relative paths to exact `bytes` and `sha256` fields. Strict registration field set forbids extra grants; archive and historical Brain/Fattet repository identities are not admitted as targets. The manifest is raw SHA256 pinned before parsing and contains exact declared counts within bounded limits. Only listed files are read and hashed; no source text, per-file paths or individual hashes are returned. Unlisted files are not certified. Directory symlinks, hardlinks, traversal, unexpected grants, stale identities, changed registration/manifest/hash and allowlisted source drift fail closed. This tool is not an OS sandbox; use a private local workspace without concurrent untrusted writers. Snapshot checks do not establish contents were never changed and restored or authenticate remote repository state.

Use `npm run snapshot -- verify --workspace /absolute/private/workspace --registration private/registration.json --registration-sha256 <actual registration SHA256>`. The seven identity fields from the private registration (Brain repo and two commits, project ID/repo/snapshot ID/manifest pin) must be passed in the stdin JSON `{"identity":{...}}`. Never put private identity values into public examples, tests or logs. Only the exact reviewed private registration is eligible for the current command.

For plan, add a bounded `goal` text field. A goal digest, pinned evidence and exact plan digest are returned. For review, add the exact `planVersion` and a bounded `manualFinding` text field. Every call revalidates the actual local source and registration; stale plan or changed goal rejects. Output binds the finding digest, not an authenticated review, owner decision or actual examination of source contents. No real team output is asserted; the separate fixture creative gate remains unchanged. A future actual team review requires authenticated source/evidence and role outputs, model/provider authorization and owner approval; none is provided now.

All approval and operational authority flags stay false. No source change, copy, Git command, provider, model, target code execution, network, release, scheduler or legacy operational entrypoint is added or invoked. Private registrations and evidence belong only in a separately access-controlled local directory or private artifact, never in a public Brain repository.
