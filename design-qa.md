# 公开首页“沉浸听写台”设计 QA

## Source Visual Truth

- 方案图：`/Users/liyajie/.codex/generated_images/019ef2ea-d705-7061-91f1-f33a8971b39c/ig_0fc879e339576030016a3a37358bb88191aaa6c4e24ded7add.png`
- 设计要求：公开首页收敛为一句听写体验、三步学习方式、真实课程与简洁页脚。

## Implementation Evidence

- 页面：`http://localhost:5179/`
- 桌面截图：`/tmp/english-landing-dictation-desktop.png`
- 移动截图：`/tmp/english-landing-dictation-mobile.png`
- 桌面视口：`1920px`
- 移动视口：`390px × 844px`

## Findings

- 无剩余 P0 / P1 / P2 问题。
- [P3] 本地数据库当前只有 2 门公开课程，因此页面实际展示 2 张真实课程卡；接口按 3 条请求，数据增加后会自动展示第 3 门。
- [P3] 方案图把预览、练习和完成状态同时画在一张说明图中；实现按产品状态机分阶段呈现，避免首屏重复堆叠。

## Verified

- 预览态默认完整显示英文、逐词美式音标、词性、词义、中文翻译和语法成分。
- Space 与 Enter 均可从预览态进入正式听写。
- 开始后答案隐藏，逐词输入、Space 切词、Enter 提交、错误锁定和聚焦行为与正式练习一致。
- 活跃听写支持正式练习页的“显示答案/隐藏答案”浮层和 `Ctrl + ;` 快捷键，显示答案时仍可继续输入。
- `Ctrl + '` 可重新播放发音。
- 正确完成后再次完整显示答案、音标、翻译、语法、成功反馈、“再练一次”和继续学习入口。
- 首页使用静态美式发音，不调用匿名 TTS、登录、配额、进度或复习接口。
- 真实课程通过公开只读接口加载；旧营销组件和 `landing-assets` 素材已清理。
- `390px` 移动端无横向溢出，桌面与移动端内容层级清晰。

## Final Result

- final result: passed
