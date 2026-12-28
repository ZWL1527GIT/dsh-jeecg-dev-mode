---
name: jeecg-dev-mode-playbook
description: JeecgBoot 3.4.4 / Java 8 后端开发手册。用于在 Jeecg 项目里新增或修改 CRUD，调整 Controller、Service、Manager、Mapper 与 XML，选择 Entity、From、Query、DTO、VO、Data 对象，处理分页、动态查询、字典、权限与数据范围、事务、Excel 导入导出，或修正代码生成器产出时。
---

# Jeecg 开发模式手册（JeecgBoot 3.4.4 / Java 8）

本手册随 `dsh-jeecg-dev-mode` 分发，由预设里的技能提供器按需加载。它只给工作流与核对清单；任何 API 是否存在，以当前仓库的真实 import、基类与相邻实现为准。文中提到的类名、注解名只是检索线索，不是可直接照抄的保证。

## 一、先建立项目画像

1. 读 `AGENTS.md`、根 `pom.xml` 与目标模块的 `pom.xml`，记录 JeecgBoot、Spring Boot、MyBatis-Plus、Java 版本、模块路径、基类与公共返回/异常类型。不要凭记忆假设包名。
2. 找 1 个标准 CRUD 与 1 个复杂模块（联表、统计、导入导出或权限敏感），读通 Controller → Service →（Manager）→ Mapper → XML 全链路，以及 Entity、写入表单、查询与响应对象。以同业务域、同 HTTP 方法、最近的实现为模板。
3. 判定项目形态：标准 Jeecg 常见为 Controller → Service → Mapper；SeedBoot 扩展可能多一层 Manager。不要因为别的项目有 Manager 就新增它，也不要在已有 Manager 的项目里随意压平。
4. 可选机械辅助：运行 `node <本技能目录>/scripts/jeecg-scan.mjs <模块目录>`，得到文件清单、分层统计、Java 9+ 写法候选、XML namespace / id / `@Param` 一致性候选、`@TableName` 与删除字段候选。它是只读启发式扫描，输出不是结论，必须回读源码确认。

## 二、不可突破的底线

- 默认保持 Java 8 兼容：不用 `record`、text block、`var` 局部类型推断、`instanceof` 模式匹配、`Stream.toList()`、`List.of()` 等更高版本的语法或 API，除非仓库已经明确使用对应版本。
- 不擅自升级 JeecgBoot、Spring Boot、MyBatis-Plus、Swagger、Excel 库或其它依赖；不顺手重构无关代码。
- 不臆造基类、注解、权限码、字典码、返回包装器、异常类型或 XML 位置。书面约定与相邻可运行实现冲突时，采用本地实现，并在交付里记录冲突。
- 默认不自动运行 Maven、Gradle、编译、打包、测试或静态分析；交付时给建议验证命令，用户明确要求时才执行并如实报告。
- 只读检查与写操作分开：扫描器、grep、读取不会修改仓库；建库、导入、导出、批量删除必须按任务授权范围执行。

## 三、改动流程

1. 判定任务：后端改动、跨层功能、缺陷修复、类评审式安全修复，或代码生成器产出修正。
2. 动手前写清：预计改动文件、入口、数据流、兼容/迁移风险、验收点。
3. 按专题核对后再写；每完成一层回看接口签名、字段名、空值、默认值、排序与分页、权限、事务是否贯通。
4. 收尾按固定结构交付：改动文件 → 实现摘要 → 兼容与项目约定核对 → 安全/数据/事务风险 → 建议验证命令（未执行则注明未执行）。

## 四、专题索引（按需读取，不要一次全读）

- `references/project-adaptation.md`：项目画像模板、版本与基类核对。
- `references/architecture-and-objects.md`：分层职责、对象选择、系统字段保护、分页元数据。
- `references/mybatis-and-pagination.md`：查询方式选择、逐表核对逻辑删除、XML 与分页/联表检查。改 SQL 前必读。
- `references/security-transaction-excel.md`：权限与数据范围、越权、事务边界、导入导出一致性。
- `references/dictionary-and-generator.md`：字典翻译、代码生成器产出校正清单。

## 五、红旗信号（遇到先停下来核对）

- 准备写 `@TableLogic` 或 `del_flag = 0`，却还没检查对应 Entity、父类字段和真实表结构。
- 准备用 `copyProperties` 或直接把 Entity 当请求/响应体。
- 准备在 Controller 写业务事务、或在同一个 Service 里自调用 `@Transactional` 方法。
- 准备信任前端传来的租户、机构、部门、创建人、删除标志等系统字段。
- 生成器产出里出现 `var`、record、高版本 API、重复导入，或与相邻模块不同的返回包装。
- 准备把动态排序字段、表名、XML `${}` 直接拼进 SQL。
