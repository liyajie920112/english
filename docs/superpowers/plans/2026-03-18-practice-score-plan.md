# Practice Score Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为练习页接入中译英/听写模式结算分，并让听力模式改为仅展示时长与完成情况。

**Architecture:** 先把评分规则抽成纯函数模块，输入练习页已有统计数据，输出结算分、评级和各维度分。练习页只负责汇总统计、调用评分模块并按模式切换结算 UI。

**Tech Stack:** Vue 3、TypeScript、Node test runner、tsx

---

## Chunk 1: Scoring Core

### Task 1: 抽离评分纯函数与类型

**Files:**
- Create: `apps/web/src/composables/practiceScoring.ts`
- Create: `apps/web/src/composables/practiceScoring.test.ts`

- [ ] 先写失败测试，覆盖中译英/听写模式分数、评级、听力模式无分数。
- [ ] 用最小实现让测试通过。
- [ ] 保持输出是纯数据对象，方便练习页复用。

## Chunk 2: Practice Summary Integration

### Task 2: 接入练习页结算

**Files:**
- Modify: `apps/web/src/views/PracticeView.vue`

- [ ] 汇总练习页已有统计，映射为评分输入。
- [ ] 中译英/听写模式接入评分结果。
- [ ] 听力模式切换成仅展示时长、完成题数、是否完成。
- [ ] 保持现有“再来一次 / 上一课 / 下一课”行为不变。

## Chunk 3: Verification

### Task 3: 运行验证

**Files:**
- Test: `apps/web/src/composables/practiceScoring.test.ts`

- [ ] 运行纯函数测试。
- [ ] 运行 `pnpm --filter web build`。
- [ ] 记录最终结论与后续是否继续做章节累计成长分。
