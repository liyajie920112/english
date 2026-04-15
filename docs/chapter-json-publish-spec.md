# 章节 JSON 发布规范 + 前端读取策略（模板）

> 适用范围：课程一体化中“章节句子”离线分发、CDN 加速读取、前端练习页稳定回退。  
> 推荐模式：**数据库为真源（Source of Truth） + 发布产物 JSON 为读取层（Delivery Layer）**。

---

## 1. 发布 JSON 目录与命名

```text
{base}/courses/{courseCode}/chapters/{chapterCode}.json
```

- `courseCode`：课程稳定编码（建议新增并唯一）
- `chapterCode`：章节稳定编码（建议新增并唯一）
- 文件命名建议仅用小写字母/数字/`-`/`_`

---

## 2. JSON 顶层结构（模板）

```json
{
  "schemaVersion": "1.0.0",
  "contentVersion": "2026.04.10.1",
  "generatedAt": "2026-04-10T08:30:00.000Z",
  "checksum": "sha256:xxxxxxxx",
  "course": {
    "id": 10,
    "code": "junior-english-7a",
    "title": "七年级英语上册"
  },
  "chapter": {
    "id": 101,
    "code": "unit-1-greetings",
    "title": "Unit 1 Greetings"
  },
  "sentenceCount": 2,
  "sentences": [
    {
      "id": 1001,
      "order": 1,
      "englishText": "Nice to meet you.",
      "chineseText": "很高兴见到你。",
      "audioUrl": "https://cdn.example.com/audio/1001.mp3",
      "wordMeta": [
        {
          "word": "Nice",
          "meaning": "令人愉快的",
          "pos": "ADJ",
          "posName": "形容词",
          "tag": "JJ",
          "tagName": "形容词",
          "entType": null,
          "entTypeName": null,
          "usPhonetic": "naɪs",
          "ukPhonetic": "naɪs"
        }
      ],
      "learningUnits": [
        {
          "id": "u1",
          "stage": "word",
          "text": "Nice",
          "chineseText": "不错的",
          "order": 1
        },
        {
          "id": "u2",
          "stage": "phrase",
          "text": "to meet you",
          "chineseText": "见到你",
          "order": 2
        },
        {
          "id": "u3",
          "stage": "sentence",
          "text": "Nice to meet you.",
          "chineseText": "很高兴见到你。",
          "order": 3
        }
      ]
    }
  ]
}
```

---

## 3. 字段约束（建议）

### 3.1 顶层
- `schemaVersion`：结构版本，破坏性变更必须升级
- `contentVersion`：内容版本（用于缓存更新）
- `generatedAt`：发布时间（ISO8601）
- `checksum`：可选，建议 `sha256:...` 便于完整性校验

### 3.2 句子
- `order` 必须唯一且连续（1..N）
- `englishText` 非空
- `learningUnits` 建议最后一项固定 `stage=sentence`
- `wordMeta.word` 与 `learningUnits.text` 保留表层文本（缩写不拆坏，如 `Let's`）

---

## 4. 发布流程模板（后端/脚本）

1. 从 DB 读取章节与句子（按 `order` 排序）  
2. 校验：
   - 必填字段完整
   - `order` 连续
   - `learningUnits` 可重建整句（去掉最后 sentence 后可覆盖重建）
3. 生成 JSON，计算 `checksum`
4. 上传对象存储（COS/S3）并返回 `url`
5. 更新章节发布记录（`contentVersion`、`jsonUrl`、`publishedAt`）

---

## 5. 前端读取策略（缓存 + 回退）

### 5.1 读取顺序（推荐）
1. 先请求发布清单（manifest）拿到 `contentVersion + jsonUrl`
2. 命中本地缓存且版本一致：直接读取缓存
3. 否则请求远端 JSON，成功后写缓存
4. 若远端失败：
   - 有旧缓存：降级用旧缓存并提示“内容可能不是最新”
   - 无缓存：回退到 API 实时接口（如 `/sentences?chapterId=...`）

### 5.2 缓存键设计

```text
chapter-json:{chapterId}:{contentVersion}
```

可再维护一个“latest pointer”：

```text
chapter-json-latest:{chapterId} => contentVersion
```

### 5.3 伪代码

```ts
async function loadChapterContent(chapterId: number) {
  const manifest = await fetchManifest(chapterId); // { jsonUrl, contentVersion }
  const cacheKey = `chapter-json:${chapterId}:${manifest.contentVersion}`;
  const cached = await storage.get(cacheKey);
  if (cached) return cached;

  try {
    const remote = await fetchJson(manifest.jsonUrl);
    await storage.set(cacheKey, remote);
    await storage.set(`chapter-json-latest:${chapterId}`, manifest.contentVersion);
    return remote;
  } catch (e) {
    const latestVer = await storage.get(`chapter-json-latest:${chapterId}`);
    if (latestVer) {
      const fallback = await storage.get(`chapter-json:${chapterId}:${latestVer}`);
      if (fallback) return { ...fallback, __stale: true };
    }
    return await fetchChapterByApi(chapterId); // 最终兜底
  }
}
```

---

## 6. 灰度与回滚建议

- 回滚时只切回上一版 `contentVersion` 对应 `jsonUrl`，不改前端代码
- manifest 可按用户分组返回不同版本（灰度）
- CDN 缓存建议设置：
  - JSON 文件：长缓存（immutable，文件名或 query 带版本）
  - manifest：短缓存（如 30~60 秒）

---

## 7. 最低验收清单（上线前）

- [ ] 章节 JSON 可被前端完整解析
- [ ] 断网后仍能用缓存继续练习
- [ ] JSON 拉取失败能自动回退到旧缓存或实时 API
- [ ] `contentVersion` 变化后前端能拿到新内容
- [ ] 关键字段（`englishText/order/learningUnits`）校验通过

