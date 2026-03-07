## Git Commit Rules
- All git commit messages must follow Conventional Commits.
- Format: `<type>(optional-scope): <subject>`
- Allowed types: `feat`, `fix`, `refactor`, `style`, `docs`, `test`, `build`, `ci`, `chore`, `perf`, `revert`
- Subject must be concise, specific, and written in Chinese.
- Do not use vague messages like `更新`, `修改`, or `调整` without context.
- When changes mainly affect one app or package, add a scope. Example: `feat(web): 新增课程广场并接入分类筛选`
- Prefer one logical change per commit.
- Before committing, summarize the actual changed areas and choose the most accurate type.
- Use `feat` for user-visible features.
- Use `fix` for bug fixes.
- Use `refactor` for code restructuring without behavior change.
- Use `style` only for UI or visual changes without logic change.
- If a change includes both feature and refactor, prioritize the user-visible outcome in the commit type.
- Never create git commits that do not follow Conventional Commits.

## Shortcut Commands
- 当用户说 `提交并推送` 时：
  1. 检查当前工作区改动。
  2. 根据实际改动内容生成符合 Conventional Commits 的提交信息。
  3. 提交到当前分支。
  4. 推送到对应远端分支。
- 当用户说 `提交并推送到 <branch>` 时：
  1. 优先使用用户指定的分支。
  2. 如果当前不在该分支，先切换到该分支或基于当前状态处理后再提交。
  3. 根据实际改动内容生成符合 Conventional Commits 的提交信息。
  4. 推送到对应远端分支。
- 如果工作区存在明显无关改动，先提醒用户确认是否一并提交。
- 如果没有可提交改动，直接明确说明当前没有变更，无需提交。
- 以下触发词与 `提交并推送` 等价：`发版`、`提交代码`、`同步到远端`。
