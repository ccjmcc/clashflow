# ClashFlow 上架操作手册

交付包中的 `release/chrome-web-store/00-START-HERE.md` 是最短执行入口。本页
保留完整流程。

## 1. 开发者账号

1. 打开 Chrome Web Store Developer Dashboard。
2. 使用准备长期维护扩展的 Google 账号登录。
3. 支付一次性开发者注册费（金额以后台当日显示为准）。
4. 验证开发者邮箱 `ccjm68371@gmail.com`。
5. 开发者名称填写 `cieuly`，官网填写 `https://www.easytool.me/`。

账号注册费、身份验证、同意条款、最终提交审核必须由账号持有人在 Google 页面
确认，源码和资料不需要再修改。

## 2. 新建项目并上传

1. 点击 **New item / 新建项目**。
2. 上传 `release/chrome-web-store/clashflow-0.1.0-chrome.zip`。
3. 如果后台提示权限或 Manifest 问题，不要临时随意改申报；先核对
   `docs/PERMISSIONS_JUSTIFICATION.md` 和实际 ZIP 中的 `manifest.json`。

## 3. 商店资料

1. 默认语言选 English。
2. 从 `docs/STORE_LISTING_EN.md` 复制名称、摘要和详细描述。
3. 添加简体中文本地化，从 `docs/STORE_LISTING_ZH.md` 复制。
4. 类别选择 Productivity / 效率工具。
5. 上传 128×128 图标、至少一张 1280×800 截图、440×280 小宣传图。
6. 1400×560 大宣传图如果后台提供该位置也一起上传。
7. 官网、支持页和隐私政策 URL 按资料文件填写。

## 4. Privacy practices

逐项照 `docs/PRIVACY-PRACTICES-FORM.md` 填写。重点：

- 单一用途是管理用户提供的 Chrome 标准代理档案与本地分流。
- 认证信息和代理认证事件中的 URL 采用保守披露。
- 数据仅保存在本机，不上传、不出售、不用于广告或信用评估。
- 不使用远程代码。
- `<all_urls>` 是可选权限，只在保存代理用户名时请求。

## 5. Distribution 与测试说明

1. Visibility 选择 Public。
2. 选择计划发布的国家/地区。
3. 无付费、无账号、无许可证，因此不需要提供测试账号。
4. Reviewer notes 复制
   `release/chrome-web-store/03-REVIEWER-INSTRUCTIONS.txt`。

## 6. 提交前

逐项完成 `release/chrome-web-store/04-FINAL-CHECKLIST.md`。重点检查隐私链接
已公开、截图没有真实代理凭证、最终 ZIP 版本号为 0.1.0。

## 7. 提交和审核

点击 **Submit for review** 前阅读后台最终摘要。Google 的审核时间和是否补充
材料由其决定。如果收到具体拒绝原因，保留原始邮件和条款编号，再针对该问题
修改；不要盲目增加权限或夸大产品能力。
