# CodeTour Hooks

Make the AI IDE run a "feature graph may be stale" check at the end of every turn, so a long task does not forget to sync `features.json`.

After install, these files are copied into the target project's `.codetour/hooks/`. Enable them per platform **by hand**. The install script does not write `.claude/`, `.kiro/hooks/`, or `.cursor/` unless you pass `-AutoDetect` or an explicit enable flag.

```
.codetour/
  hooks/
    claude-code/settings.json    # Claude Code hook example
    kiro/sync-on-stop.kiro.hook  # Kiro hook file (the suffix is .kiro.hook)
    cursor/hooks.json            # Cursor native stop hook template
    cursor/codetour-stop.mjs      # Cursor thin wrapper (emits followup_message)
    README.md                    # This document
  scripts/
    check-staleness.mjs          # Shared check script (what the hook runs)
```

## Design

- **One shared script**: `check-staleness.mjs` is a zero-deps Node file. Every platform runs the same script.
- **Never block the agent**: the check always exits 0 and only prints a reminder. Cursor turns that into `followup_message`.
- **Once per turn**: hang on Stop / agentStop / stop, not PostToolUse. One task can write dozens of files; PostToolUse would fire constantly.
- **Do not touch application code**: the script only reads `git log` and `.codetour/features.json`.

## Check logic

1. Read `.codetour/features.json` for `manifest.generated_at` (falls back to the old `manifest.updated_at`)
2. Run `git log --since=<generated_at>` for code files changed after that time
3. 0 files → silent exit
4. N files → print a reminder and the recommended sync command
5. Not a git repo, or features.json missing → silent exit

Only code extensions count (ts / py / go / rs / java...). md / json / css are not treated as semantic change.

## Enable

> One-shot wiring: `./scripts/install.ps1 <target> -AutoDetect` (or `--auto-detect` for sh).
> If `.claude/`, `.kiro/`, or `.cursor/` exists, the matching hook is wired. Existing user entries stay untouched.
> For manual enablement, use the platform sections below.

### Automatic (recommended)

```pwsh
# Windows
.\scripts\install.ps1 D:\my-project -AutoDetect

# Explicit platforms
.\scripts\install.ps1 D:\my-project -EnableClaudeCode -EnableKiro -EnableCursor

# Force-refresh an entry the user edited
.\scripts\install.ps1 D:\my-project -AutoDetect -ForceHooks

# Uninstall (templates and validator stay)
.\scripts\install.ps1 D:\my-project -UninstallHooks
```

```bash
# macOS / Linux
./scripts/install.sh ~/my-project --auto-detect
./scripts/install.sh ~/my-project --enable-claude-code --enable-kiro --enable-cursor
./scripts/install.sh ~/my-project --auto-detect --force-hooks
./scripts/install.sh ~/my-project --uninstall-hooks
```

**Idempotency**:

- Every Claude Code / Cursor entry we write carries a `_codetour` marker (platforms ignore unknown fields; we use it to recognize our entries)
- Re-running install does not append a duplicate — a marked entry is replaced, otherwise one is added
- If the user edited our entry, the default is to skip it; `-ForceHooks` overwrites
- Uninstall removes only marked entries and `.kiro/hooks/codetour-*.kiro.hook`

**Safety**:

- If the user's `.claude/settings.json` / `.cursor/hooks.json` is invalid JSON, the merge script exits 2 and does not change the file
- Kiro hook files use the `codetour-` prefix so they never collide with user files

### Manual enablement

### Claude Code

Merge the `hooks.Stop` section from `claude-code/settings.json` into the project's `.claude/settings.json` (or copy the file if it does not exist).

```json
{
  "hooks": {
    "Stop": [
      {
        "matcher": "*",
        "hooks": [
          { "type": "command", "command": "node .codetour/scripts/check-staleness.mjs" }
        ]
      }
    ]
  }
}
```

After enablement, Claude Code runs the script at the end of every agent turn. The output is injected as a system message on the next turn, so the agent sees the reminder and can follow `sync.md`.

### Kiro

Copy `kiro/sync-on-stop.kiro.hook` to `.kiro/hooks/sync-on-stop.kiro.hook`. Kiro loads new hooks without a restart.

> The suffix **must** be `.kiro.hook`. Kiro ignores ordinary `.json` files.

Event type `agentStop` is the Claude Code Stop equivalent.

### Cursor

Cursor supports project-level native hooks ([official docs](https://cursor.com/docs/hooks.md)). Merge `cursor/hooks.json` into the project-root `.cursor/hooks.json` (or let install wire it), and make sure install copied `.codetour/hooks/cursor/codetour-stop.mjs`.

```json
{
  "version": 1,
  "hooks": {
    "stop": [
      {
        "command": "node .codetour/hooks/cursor/codetour-stop.mjs",
        "loop_limit": 5,
        "_codetour": "1.0"
      }
    ]
  }
}
```

**How it works**:

- Project hooks run with the project root as cwd; the command points at `.codetour/hooks/cursor/codetour-stop.mjs`
- The thin wrapper calls shared `check-staleness.mjs`: stale → stdout `{"followup_message":"..."}`, and Cursor submits that text as the next user message; fresh → `{}`
- Default `loop_limit` is about 5, so a stale reminder cannot follow up forever. After a successful sync the check should go silent.

**Optional: Third Party Hooks**

Cursor can also load Claude Code style `.claude/settings.json` through [Third Party Hooks](https://cursor.com/docs/reference/third-party-hooks.md). That path maps Claude's `decision: "block"` to a follow-up. Running `check-staleness.mjs` directly (human-readable stdout only) does **not** produce the same `followup_message` strength. Prefer the native `stop` hook plus the thin wrapper.

### Codex (no equivalent native hook)

Codex still has no equivalent event-level stop hook. It relies on `AGENTS.md` / the checkpoint protocol so the AI syncs on its own.

### Git hook (optional, platform-agnostic)

To also remind at commit time, add `.git/hooks/post-commit`:

```sh
#!/bin/sh
node .codetour/scripts/check-staleness.mjs
```

Remember `chmod +x .git/hooks/post-commit`.

## Manual test

```bash
node .codetour/scripts/check-staleness.mjs --verbose
```

`--verbose` prints skip reasons (not a git repo / features.json missing / no changes) to stderr.

Cursor thin wrapper (should print `{}` when fresh):

```bash
echo '{"status":"completed","loop_count":0}' | node .codetour/hooks/cursor/codetour-stop.mjs
```

## Disable

Remove the `_codetour` hook section from `.claude/settings.json` / `.cursor/hooks.json`, or delete `.kiro/hooks/codetour-*.kiro.hook`. You can also run `install ... -UninstallHooks`. The scripts themselves stay and have no side effects.
