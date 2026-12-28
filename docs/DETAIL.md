# Jeecg 开发模式 · 详情

`dsh-jeecg-dev-mode` 为 DeepSeek Harness 添加一个 **Jeecg 开发模式** 预设，面向 Java 8 / JeecgBoot 3.4.4 后端工程，兼容 SeedBoot 的 Controller → Service → Manager → Mapper 分层习惯。

## 安装后你会得到

- **工程人设**：先读 `AGENTS.md`、根 `pom.xml`、目标模块与相邻可用实现；以仓库实际写法为准，不臆造基类、注解、权限码、字典码或 XML 位置。
- **随包深度技能 `jeecg-dev-mode-playbook`**：处理分层对象、CRUD、Mapper XML、分页与 `QueryGenerator`、逻辑删除、权限与数据范围、事务、字典、Excel 导入导出、代码生成器产出修正时加载；专题参考按需读取。
- **只读模块体检脚本**：候选式报告 Java 9+ 写法、`@IgnoreAuth`、XML id 与 Mapper 方法不一致、`@Param` 引用名不匹配、`${}` 文本替换、`@TableName` 与删除字段线索。它是启发式线索，不编译、不执行 SQL、不替代人工核对。
- **验证纪律**：默认不自动运行 Maven/Gradle、编译、打包、测试或静态分析，只给建议命令；交付按改动文件、实现摘要、兼容与约定核对、风险、建议验证命令五段说明。

## 兼容

DSH `^0.4.0-rc.1`；Node.js ≥ 22.19.0（仅脚本需要）。不在 DSH 主目录、全局技能目录或业务仓库里写入任何内容。

完整说明与限制见仓库 [README](../README.md) 与 [MIT 许可](../LICENSE)。
