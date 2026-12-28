# 分层职责与对象选择

## 一、形态识别看基类与相邻实现，不看目录名

```text
标准 Jeecg:   Controller -> Service / ServiceImpl -> Mapper / XML -> DB
SeedBoot 扩展: Controller -> Service / ServiceImpl -> Manager / ManagerImpl -> Mapper / XML -> DB
```

- 以相邻模块的 extends / implements 与注入字段为准。有的 SeedBoot Controller 同时持有 Service 与基础 Manager，供不同操作使用；这不代表 Manager 在 Service 之上。
- 常见分工：Controller 负责绑定、校验、权限注解与转发；Service 负责业务编排、业务校验、数据范围与事务边界；Manager 负责可复用数据访问、转换、查询组装；Mapper/XML 负责持久化与显式 SQL。
- 产物只是标准 Jeecg 代码时，不要为了「更规范」硬加 Manager。

## 二、Controller

- 保持轻薄：绑定参数、必要的基本校验、调用 Service、返回统一包装。不要写业务事务、跨表编排或大段 SQL 组装。
- 参数注解沿用同模块相邻端点的写法（`@RequestParam`、`@RequestBody`、路径变量、查询对象、请求头等）。不要引入仓库里没有调用方的自创 JSON 协议或包装。
- 返回类型、包装类（如 Data / Result 的实际类名）、错误抛出方式照本地实现，不臆造。
- 权限注解与权限码必须能从相邻代码或权限配置中找到依据；不要编造权限字符串。

## 三、对象选择

| 场景 | 优先对象 | 要点 |
|---|---|---|
| 持久化映射 | Entity | 只做表映射；不默认当请求/响应体 |
| 新增 / 修改写入 | Save/Update 表单对象（项目里可能叫 From、DTO 等） | 只暴露允许写的字段；系统字段由服务端注入 |
| 列表过滤 / 分页入参 | Query / PageQuery | 与相邻端点保持一致；分页参数名照项目 |
| 对外返回 | VO / DTO / Data | 列表用简要模型，详情用详情模型；按同模块惯例 |

- 命名以目标模块既有类为准，例如 `XxxSaveFrom`、`XxxUpdateFrom`、`XxxQuery`、`XxxPageQuery`、`XxxVO`、`XxxDTO`、`XxxData`。没有的类不要凭空造基类。
- 用显式赋值或项目已有的转换器/MapStruct 映射；`BeanUtils.copyProperties` 容易把客户端伪造字段或无关字段带进持久层。

## 四、系统字段与保护

- 创建人/修改人、创建/修改时间、删除标志、租户/组织/部门范围等字段，不能被客户端入参覆盖。
- 如果写入对象包含这些字段，服务端必须显式忽略或覆盖为可信值；只做前端隐藏不算保护。
- 更新接口必须校验记录存在与数据归属；删除、批量删除同样。

## 五、分页与转换

- 分页结果转换时保留 `records`、`total`、`size`、`current`、`pages` 等元数据；不要只留 records 或把 `total` 写成当前页条数。
- `Page`/`IPage` 构造与泛型按 MyBatis-Plus 真实版本使用；不要把不同版本的构造器混用。
- 一对多联表分页避免一页变多行导致 records 重复、total 失真；必要时先分页主表再补子集合。
- 字典编码、时间格式、空值默认值与相邻接口保持一致，不在 VO 层偷偷改语义。
