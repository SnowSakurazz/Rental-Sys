# V0.2.9 · 内部测试 · 2026-12-15

修复旧版档案 PDF 删除保护和退回后重新关联的选项。核对账本和导入备份时检查档案、合同、定金、附件和流水关联。拒绝无来源的定金抵扣，细分收款合同缺失提示。账本格式不变。

# V0.2.8 · 内部测试 · 2026-12-15

租客概览并排展示联系方式和宠物信息。房源与租客共用合同列表，按合同归组附件和代收项目。详情移除蓝色分隔线。

# V0.2.7 · 内部测试 · 2026-12-15

侧栏黑线与顶栏对齐。报表增加月度收支图例，蓝线分区，黄色突出净现金流。统一录入框、复选框和提交按钮样式。

# V0.2.6 · 内部测试 · 2026-12-15

展开行与固定操作列共用浅灰绿底色。改用本机直立字体，测试包不含字体文件。

# V0.2.5 · 内部测试 · 2026-12-15

六个业务列表可点整行或左侧加号展开，再点收起。点其他行切换。行内操作仍直接执行。总览待办、报表链接和无对应行的搜索结果保留侧栏。页面标题内嵌得意黑，正文优先使用已安装的 MiSans VF，缺少时使用系统字体。

# V0.2.4 · 内部测试 · 2026-12-15

房源详情合并常用操作。上传、下载、编辑、归档与恢复使用图标和文字。租客资料、合同、流水及设置采用一致的操作样式。列表和搜索结果增加进入提示，表头支持键盘排序并显示方向。账本和备份格式不变。

# V0.2.3 · 内部测试 · 2026-12-15

精简总览和表单，绿色用于悬停与展开。桌面筛选菜单支持方向键、Enter 和 Esc。

# V0.2.2 · 内部测试 · 2026-12-15

租客表单去掉左侧分组，外籍租客和有宠物并排勾选。勾选有宠物后显示类型和数量，取消勾选并保存会清除宠物信息，备注保留。全局表单和列表间距略微放宽。

# V0.2.1 · 内部测试 · 2026-12-15

- 租客首行填写姓名、手机号码和身份。个人默认使用身份证，勾选外籍租客后选择护照或其他证件。企业使用统一社会信用代码。旧微信信息保留在历史档案中。
- 到期日旁可选快捷租期，下方可附合同 PDF。期初收款和首期减免直接显示。旧合同原有递增和逐期调整继续生效，续签不继承递增。
- 点击列表行打开详情，行内操作单独执行。报表与趋势、中介通讯录使用独立页面。
- 收紧全局表单、表格、标题和操作按钮间距。沿用原数据格式。

# V0.2.0 · 内部测试 · 2026-12-15

沿用 Classic 和 UNIT-1 备份。全局搜索新增最近记录与快捷操作，支持按到期日筛选、直接补填期初到账日、复用普通支出和键盘编辑。收紧分佣与退款日期检查，生成浏览器恢复点前复核当前账本。

# V0.1.1 · 内部测试 · 2026-12-15

新增全局搜索、收付录入时间、疑似重复提示和账本核对。加强跨窗口写入及恢复校验。自动备份升级为最近七日和四周的恢复点，另保留替换前副本。Style B 仅用于独立演示。

# V0.1 RC1 · 2026-12-15

签署文件按合同归档，旧附件支持人工关联。流水、报表与导出统一分类，单列来源，金额右对齐。修正租金退款净额。升级前请导出完整备份。

# V0.1 内测 14 · 2026-12-15

修复附件保存按钮。新增合同修订、快捷租期、合同特殊费用、分次佣金、期初分项流水、租客删除和离线催租图。

# V0.1 内测 13 · 2026-12-15

按业务分组导航，移除多余按钮边框。详情使用独立标题栏和页签。相关合同保留一个入口，代收明细按需展开。

# V0.1 内测 12 · 2026-12-15

签约简化、合同代收项目、定金自动抵扣、租客 PDF 与特殊费用、分项流水、首次建档引导、状态和日期强化。

# UNIT changelog

## V0.1 · 11 · 内测
- 总览默认仅展开本月租金与房源概况。下方三个入口按需展开，增加到期日历和灰色背景关闭弹窗。逾期收租预填排除今天到期金额。中介通讯录与原有数据格式不变。

## V0.1 · 10 · 2026-12-15 · 内测
- 总览展示收租进度、房源状态和分组提醒。
- 房源资料并入概览，删除文字标红。精简房源录入，租客仅选择收费项，水费与提醒改用全局设置。

## V0.1 · 09 · 2026-12-15 · 内测
- 统一浅色与下拉框，修正后台窗口转场裁切。
- 新增车库、楼栋、单元、楼层及带关联检查的房源删除。
- 租客仅姓名必填，更新宠物选项，支持杂费全局默认、租客覆盖、水费计算和缴费提醒。新增删除操作后请勿用旧版读取改动后的账本。

## V0.1 · 2026-12-15 · 首次正式测试版
- 合同列表行高 60 px、正文 16 px、金额 17 px，其他主列表行高 54 px。中文优先使用本机 MiSans VF 或 MiSans。
- 取消独立的账期标签，概览直接显示到期待收及下次应收。收租计划支持按期查看、调租、改期和查阅调整记录。签约预览改为表格。
- 数据格式和数据库路径沿用 Review 4。首测包暂未公开发布。

## 0.1.0-review.4 · 2026-12-15 · internal only
- 浅色、深色主题统一配色，更新标题字重、金额排版和分隔线。
- 加入分区色块、筛选、详情栏与表单转场，适配减少动态效果。
- 保留 Review 3 页面结构、操作入口、数据与工作流。

## 0.1.0-review.3 · internal only
- 房源、租客、签约和续签使用独立页面，分组平铺字段，固定底部保存按钮。
- 房源、租客在列表和详情顶部均可直接编辑。离开页面时提醒未保存修改。
- 继续使用 review.1 和 review.2 的本地测试库。

## 0.1.0-review.2 · internal only
- 工作台改为可筛选待办，区分租金、押金、杂费、佣金与退租收付。
- 关联档案在侧栏逐层查看，保存后保留列表并提供流水入口。
- 新增独立演示页与流程回归测试。沿用 review.1 的数据库和备份格式。

## 0.1.0-review.1 · bundled internal review · unpublished
- Lease renewal, step pricing, day and annual rates, custom schedules and opening balances.
- Split reservations, refunds, utility collections, credits and two-step checkout.
- Portfolio summaries, filtered Excel, reminders, attachments, optional local lock and verified backup/restore.
- Isolated database with copy-once import from dev.3 or dev.2. Mac packaging and browser fallback.

## 0.1.0-dev.3 · 2026-12-14 · internal
- Property expenses, signed cash ledger, month and category totals, payment correction history.
- Lease concessions, due date adjustments and one-time agent commission tracking.
- Edit, archive and restore property and tenant profiles.
- New Mac database snapshots dev.2 once and then runs separately.

## 0.1.0-dev · 2026-12-14 · unreleased

- Preserved UI studies under prototype-baseline. Tagged frozen scope as scope-v0.1.
- Introduced SQLite reference schema, lease overlap protection, receipt allocation, reservation conversion, opening balances and settlement arithmetic.
- Added ten isolated Python checks. Desktop integration and acceptance testing pending.

## 0.1.0-dev.2 · 2026-12-14
- First Apple Silicon development build and independent HTML preview.
- Added property, contact, reservation, contract, generated installments and partial payment workflow.
- Tested compiled SQLite persistence and JavaScript handlers separately. Native window acceptance outstanding.
