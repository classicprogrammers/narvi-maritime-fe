---
description: Get finished work on staging ready to push (I push it myself)
---
Work only on `staging`: no feature branches and no pull request.

1. Confirm `npm run check` passes and docs/PROGRESS.md shows CP4 approved. If not, stop.
2. Show `git status`, `git log origin/staging..staging --oneline` and `git diff origin/staging --stat`.
3. If there are uncommitted changes, propose a commit message and commit only after my explicit OK.
4. Give me the command `git push origin staging` to run myself. Do not push.
5. `main` is updated from `staging` only after I have tested and ask for it.
