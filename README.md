# Jeecg 开发模式 · `dsh-jeecg-dev-mode`

给 DeepSeek Harness（DSH）用的 JeecgBoot 后端开发预设。装上它，会话里会多出一个 **「Jeecg 开发模式」**：

- 人设是 Java 8 / JeecgBoot 3.4.4 后端工程人设，以仓库真实实现为第一信源；
- 自带一份 **Jeecg 深度开发手册**（DSH Skill），处理 CRUD、SQL、权限、事务、导入导出、生成器代码时按需加载；
- 自带一个 **只读模块体检脚本**，扫描 Java 9+ 写法、Mapper XML 与 `@Param` 不一致、`${}` 文本替换、`@TableName` 与删除字段候选；
- 不新增 Maven / Gradle 依赖，不自动跑构建或测试，不联网、不写你的业务仓库。

> 这是第三方社区插件，不是 JeecgBoot 官方产品，也不是 DeepSeek 官方插件。它只提供开发约定与检查线索，不能替代代码评审、编译、测试、静态分析与真实数据库校验。

## 它解决什么问题

通用编码 Agent 在 Jeecg 项目里常犯三类错：拿新版本 Java 语法写 Java 8 项目；把 Entity 直接当请求/响应对象，漏掉系统字段保护；随手假设 `del_flag = 0`、SQL 参数名与 Mapper 一致、动态排序一定安全。

本预设把这些易错点固化成工作流，并把框架通识降级为「检索线索」：**仓库里实际读到的类、方法、注解、相邻实现才作数。**

## 安装

要求：DSH `^0.4.0-rc.1`（在本机 0.4.0-rc.1 上开发与验证）、Node.js ≥ 22.19.0（仅运行体检脚本时需要）。

发布到 npm 与插件市场后，可在 DSH 的插件市场搜索 `dsh-jeecg-dev-mode` 安装；或按所用渠道执行 `dsh plugin add dsh-jeecg-dev-mode`。桌面端也可以在官方插件管理页添加本包目录（含 `package.json` 的目录）进行本地安装。

启用后重启或重载 DSH，新建会话，在模式选择器里选 **Jeecg 开发模式**（预设 id 仍为 `java`，与旧版本保持兼容）。已有会话通常需要新开会话才能拿到新预设。

## 使用

正常提需求即可，例如：

> 给订单模块加一个分页查询接口，按订单号模糊查、按创建时间倒序，返回里带状态字典翻译。

或者在会话里显式要求加载 `jeecg-dev-mode-playbook` 技能，或运行：

```powershell
node skills/jeecg-dev-mode-playbook/scripts/jeecg-scan.mjs <你的模块目录>
```

预设会：

1. 先读 `AGENTS.md`、根 `pom.xml`、目标模块与相邻可用实现，确认版本、分层和命名；
2. 判断项目形态：标准 Jeecg 常见 `Controller → Service → Mapper`，SeedBoot 扩展常见多一层 `Manager`，编排与事务边界留在 `Service`；
3. 加载随包手册，按专题参考核对分层对象、Mapper/XML、权限与数据范围、事务、字典、Excel 或代码生成器产出；
4. 动手前列预计改动文件，改完按五段交付：改动文件 → 实现摘要 → 兼容与约定核对 → 安全/数据/事务风险 → 建议验证命令（未执行则注明）。

### 什么时候会触发手册

处理 JeecgBoot 3.4.4 后端的 CRUD、Entity/From/Query/DTO/VO/Data 选择、Controller 请求绑定、逻辑删除与 Mapper XML、分页与 `QueryGenerator`、字典翻译、权限码与数据范围、事务与自调用、Excel 导入导出、代码生成器产出修正时。普通问题不一定加载，由模型按需判断。

## 随包内容

| 内容 | 说明 |
| --- | --- |
| 预设 `java` | 人设 + Java 开发规约；工具集沿用 DSH 内置 `standard`，并保留计划模式、压缩、子代理等标准能力 |
| 技能 `jeecg-dev-mode-playbook` | 由本包独立的 `jeecg-pack` 技能提供器挂载，不改动用户的全局技能目录 |
| 手册 `SKILL.md` | 项目画像、底线、改动流程、红旗信号、专题索引 |
| 专题 `references/project-adaptation.md` | 项目画像模板、版本与基类核对 |
| 专题 `references/architecture-and-objects.md` | 分层职责、对象选择、系统字段保护、分页元数据 |
| 专题 `references/mybatis-and-pagination.md` | 查询方式选择、逐表核对逻辑删除、XML 与联表/分页检查 |
| 专题 `references/security-transaction-excel.md` | 权限与数据范围、越权、事务边界、导入导出一致性 |
| 专题 `references/dictionary-and-generator.md` | 字典翻译与空值、生成器产出校正清单 |
| 脚本 `scripts/jeecg-scan.mjs` | 零依赖 Node 只读体检脚本 |

### 体检脚本能查什么

| 检查 | 级别 | 说明 |
| --- | --- | --- |
| Java 9+ 写法 | 候选 | `var`、`record`、text block、`instanceof` 模式、`Stream.toList()`、`List.of()`、`isBlank` 等启发式匹配 |
| `@IgnoreAuth` | 提示 | 匿名访问入口，提醒确认是否确实需要 |
| XML 语句 id | 警告 | XML 里存在 Mapper 接口没有同名方法的语句 |
| XML 引用名 | 警告 | `#{}` / `${}` 引用名不在对应方法的 `@Param` 名单或 `foreach` / `bind` 局部变量里 |
| `${}` 文本替换 | 候选 | 提醒确认来源可信或已白名单 |
| 命名空间归属 | 提示 | XML `namespace` 不在本模块 Mapper 中 |
| 表与删除字段 | 线索 | 按 `@TableName` 列出 Entity、父类、本类删除相关字段与 `@TableLogic`，并标注无法解析的父类 |
| 构建线索 | 线索 | 从 `pom.xml` 读取 `java.version` 与 Jeecg / Spring Boot / MyBatis-Plus 版本 |

```text
node jeecg-scan.mjs <目录> [--json] [--max-files=N] [--max-findings=N]
```

它是**文本级启发式**：不解析继承自 jar 的字段，不编译、不执行 SQL、不验证数据库 schema，也不检查业务逻辑是否正确；结果里可能有误报和漏报，**没有输出不代表安全**。扫描结果只作为阅读源码的线索。

## 兼容性与边界

- 面向 Java 8 语法与 API 的 **用户项目**；脚本自身运行在 Node.js ≥ 22.19.0。
- 预设骨架基于 DSH 0.4.0-rc.1 的 `standard`，使用其 `dsh-agent-preset`、`dsh-persona`、`dsh-skill-filesystem` 等模块；DSH 版本变化后插件清单或技能发现行为可能需要适配。
- 随包技能通过技能提供器挂载（`providerName: jeecg-pack`，不扫描默认技能目录），因此技能目录里只有本手册；用户原有技能仍然来自原有的 `filesystem` 提供器。
- 本包不包含可执行的后端框架代码、生成器或 Maven 插件，不会修改你的 Jeecg 项目；它只影响被启用预设的会话行为。
- 不做遥测，不联网；脚本只读取你传入的目录。
- JeecgBoot 3.4.4 只是主目标，实际 API、注解与逻辑删除语义始终以你仓库里的版本与源码为准。

## 本地开发与建议验证

本仓库根目录就是可安装的包目录。改动后建议自行执行（本包开发过程不会自动运行构建或测试）：

```powershell
node --check skills/jeecg-dev-mode-playbook/scripts/jeecg-scan.mjs
node skills/jeecg-dev-mode-playbook/scripts/jeecg-scan.mjs <一个真实模块目录>
npm pack --dry-run
```

在 DSH 中重新加载插件后，确认插件列表显示 `Jeecg 开发模式`、技能列表中包含 `jeecg-dev-mode-playbook`，并在新会话里试一次真实需求的规划步骤。

## 许可

[MIT](./LICENSE)

## 相关

- [JeecgBoot 官方仓库](https://github.com/jeecgboot/JeecgBoot)
- DeepSeek Harness 与本预设同机安装的其他 DSH 技能、预设互相独立，本包不会改动它们。
