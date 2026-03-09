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

## Linear Issue Workflow
- 当用户要求“修复某个 Linear issue”时，先读取该 issue 的标题、描述和验收标准。
- 修复完成后，必须根据 issue 中的验收标准自行验证。
- 只有当验证结果表明验收标准已满足时，才允许更新该 issue 的状态。
- 如果验收标准不完整，则以 issue 描述中的明确目标和用户在当前对话中的补充要求作为验收依据。
- 更新 issue 状态前，要在回复中明确说明验证结果。
- 默认将验收通过的 issue 更新为 `Done`；如果团队流程要求先进入 `In Review`，则优先使用团队已有状态。
- 如果未通过验收，不得更新为完成态，应在回复中说明未满足项。
- 修复 Linear issue 时，优先按以下顺序执行：
  1. 读取 issue。
  2. 实施修改。
  3. 运行相关验证。
  4. 根据验收标准判断是否通过。
  5. 仅在通过后更新 issue 状态。
- 不允许在未验证的情况下直接关闭或完成 issue。
- 当用户说“处理这个 Linear issue”时，默认包含：修复、验证、验收判断、验收通过后自动更新 issue 状态。
