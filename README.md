# V Tab（微书签管理）

自托管书签导航站，跑在 Cloudflare Pages 上：静态前端 + Pages Functions 后端 + D1 数据库 + KV。原生 JS、无构建步骤，代码全部原创。

功能概览：分类（支持子分类与私密分类）/ 书签管理、首页时钟与一言、全屏屏保、前端壁纸库（免登录换壁纸、遮罩 / 模糊、主题色跟随壁纸）、极简模式（点时钟只留时间与搜索框）、深色模式、站外搜索、访客投稿（可开关）、导入 / 导出（兼容 iori-nav 导出格式）、配套浏览器扩展（新标签页与网站共用数据）、Workers AI 一键生成书签描述（可选绑定）。

## 截图

### 首页

![首页](docs/home-desktop.webp)

### 后台

![后台](docs/admin-desktop.webp)

### 后台（手机端设置）

![后台手机端设置](docs/admin-mobile.webp)

## 目录结构

```
public/                 静态前端（首页、后台管理页）
functions/api/[[path]].js   后端单入口，路由全部 /api/*
extension/              浏览器扩展（Manifest V3，新标签页 + 一键收藏）
scripts/sync-extension.sh   把网站前端同步进扩展目录
schema.sql              数据库结构（后端首次访问会自动建表，此文件供手动初始化参考）
wrangler.example.toml   Pages 配置模板（复制为 wrangler.toml 后填自己的 D1 / KV id，真实配置不进 Git）
```

## 一键部署

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Vardven/v-tab)

点按钮按向导走：Cloudflare 会把本仓库克隆到你的 GitHub 并创建 Pages 项目。**部署完还差一步绑定**（一键部署不会自动建数据库）：

1. 在 Cloudflare 控制台创建 D1 数据库和 KV 命名空间（名字随意）；
2. 打开 Pages 项目 **Settings → Functions → Bindings**，添加 D1 绑定（变量名 `DB`）和 KV 绑定（变量名 `KV`），Production 和 Preview 都要绑；
3. 可选：再加一个 Workers AI 绑定（变量名 `AI`），开启后台 AI 生成书签描述；
4. 重新部署一次，打开站点进 `/admin/` 设置管理员密码即可，数据表首次访问自动创建。

不想用一键部署的，按下面手动步骤来。

## 部署步骤

### 1. 创建 D1 数据库和 KV 命名空间

在 Cloudflare 控制台创建，或用命令行（需先 `npx wrangler login`）：

```bash
npx wrangler d1 create baja-tab
npx wrangler kv namespace create KV
```

### 2. 配置绑定

生产环境的 D1 / KV 绑定在 Cloudflare 控制台的 Pages 项目里配置（见下一步），真实资源 id 不需要进仓库。本地开发时把 `wrangler.example.toml` 复制为 `wrangler.toml`，填上自己的 `database_id` 和 KV `id`（该文件已被 .gitignore 忽略）。绑定名不要改：D1 必须是 `DB`，KV 必须是 `KV`。

### 3. 部署到 Cloudflare Pages

方式一（推荐，自动部署）：把仓库推到 GitHub → Cloudflare 控制台 **Workers & Pages → Create → Pages → Connect to Git**，选择该仓库；构建命令留空，构建输出目录填 `public`。之后每次推送到生产分支都会自动部署。

方式二（命令行手动部署）：

```bash
npm install
npm run deploy   # 即 wrangler pages deploy public
```

部署后到 Pages 项目 **Settings → Functions → Bindings** 核对 `DB`、`KV` 两个绑定都存在。注意 Production 和 Preview 是两套独立绑定：预览环境也要绑，建议给预览单独建一个 D1 和一个 KV，避免预览站改动影响正式站数据。

### 4. 首次设置管理员密码

第一次打开站点会提示设置管理员密码（或直接访问后台页），设置后自动登录。密码以「盐 + SHA-256 哈希」存放在 KV 中，不存明文；设置完成后 `/api/setup` 接口即关闭（再调用返回 409）。

忘记密码时：在 KV 命名空间里删除 `admin_password` 这个键（控制台 KV 页面，或 `npx wrangler kv key delete --binding KV admin_password --remote`），刷新站点即可重新设置。已登录的 session 在 KV 里是 `session:*` 键，删除对应键即可强制下线。

### 5. （可选）手动初始化数据库

后端首次访问会自动建表，并在空库时种子几个示例分类和书签，一般不需要手动操作。如需手动执行：

```bash
npx wrangler d1 execute baja-tab --remote --file schema.sql
```

## 浏览器扩展

`extension/` 是配套的 Manifest V3 扩展，与网站共用同一份书签数据：

- **新标签页**：打开即是 V Tab（微书签管理） 首页（时钟、搜索、分类、壁纸库、极简模式与网站一致），含私密分类；断网时显示本地缓存。
- **一键收藏**：点扩展图标，把当前页存进指定分类（可填描述）。
- **右键收藏**：页面或链接右键菜单「收藏到 V Tab（微书签管理）」。

安装步骤：

1. 在站点后台「站点设置」里生成 API Token。
2. 打开浏览器扩展管理页（`chrome://extensions`），开启「开发者模式」，「加载已解压的扩展程序」选择本仓库的 `extension/` 文件夹。
3. 首次打开新标签页会跳到扩展设置页，填写站点地址（如 `https://tab.example.com`）和 API Token，保存并测试连接。

扩展的新标签页 UI 由网站前端同步生成：改完 `public/` 后运行 `scripts/sync-extension.sh` 再重新加载扩展。Token 只存在浏览器本地（chrome.storage），不经过第三方。

## 本地开发

```bash
npm install
npm run dev    # wrangler pages dev public，本地模拟 D1 / KV，状态存在 .wrangler/
npm run check  # node --check 校验后端 JS 语法
```

## API 说明

全部接口为 JSON，错误返回 `{ "error": "..." }`。所有响应带 `Access-Control-Allow-Origin: *` 并处理 `OPTIONS` 预检，方便浏览器扩展跨域调用。

鉴权二选一：登录后的 HttpOnly session cookie（7 天）；或请求头 `Authorization: Bearer <api_token>`，其中 `api_token` 在后台设置里填写（为空则不启用）。未登录只能访问公开接口，私密分类及其子分类下的书签不会下发。

| 接口 | 方法 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| `/api/public` | GET | 否 | 首页数据：settings、categories（含 count）、bookmarks、authed、needsSetup |
| `/api/setup` | POST | 否（仅首次） | `{password}` 设置管理员密码，已设置返回 409 |
| `/api/login` / `/api/logout` | POST | 否 | 登录（下发 session cookie）/ 登出 |
| `/api/me` | GET | 否 | `{authed, needsSetup}` |
| `/api/categories[/:id]` | POST / PUT / DELETE | 是 | 分类增改删；删除会级联删子分类及其书签 |
| `/api/bookmarks[/:id]` | POST / PUT / DELETE | 是 | 书签增改删 |
| `/api/settings` | GET / PUT | 是 | 读取全部设置 / 合并保存 `{settings: {...}}` |
| `/api/export?private=1` | GET | 是 | 导出 JSON；`private=1` 才包含私密分类与书签 |
| `/api/import` | POST | 是 | `{data, mode: "replace" \| "merge"}` 导入 |
| `/api/submit` | POST | 否 | 访客投稿（设置 `allow_submit` 开启时） |
| `/api/pending` | GET | 是 | 待审投稿列表 |
| `/api/pending/:id/approve` / `reject` | POST | 是 | 通过（转为正式书签）/ 拒绝投稿 |
| `/api/icon?url=` | GET | 否 | 302 跳转到该域名 favicon |
| `/api/ai-description` | POST | 是 | `{title, url}` 用 Workers AI 生成一句话描述（需绑定 AI，未绑定返回 501） |

导入兼容两种格式：

- 本项目导出格式：`{ categories: [{id, name, parent_id, sort, is_private}], bookmarks: [{id, category_id, title, url, description, icon, sort}], settings: {...} }`
- iori-nav 导出格式：`{ category: [{id, name, parent_id, is_private}], sites: [{name, url, description, logo, catelog_id}] }`（字段自动映射：`name→title`、`logo→icon`、`catelog_id→category_id`）

`mode: "replace"` 先清空现有分类 / 书签 / 待审投稿再写入；`mode: "merge"` 合并导入，同名同父分类复用、同分类同网址书签跳过。导出文件不包含 `api_token`，导入也不会改动它，恢复备份后需在后台重新填写。

## 数据与安全说明

- 书签、分类、设置存在 D1；管理员密码哈希与 session 存在 KV。建议定期用 `/api/export?private=1` 导出备份（注意该文件包含私密书签，妥善保管）。
- 私密分类仅登录后可见，其子分类即使标为公开也会一并隐藏。
- 访客投稿默认关闭，在后台设置中开启 `allow_submit` 后，投稿进入待审列表，审核通过才成为正式书签。


## 免责说明

- 本项目仅供学习与技术交流使用，请在下载后 24 小时内删除；
- 本项目按「现状」提供，不提供任何明示或暗示的担保，包括但不限于适销性、特定用途适用性；
- 使用本项目所产生的一切后果与风险（包括但不限于数据丢失、账号或服务被限制、违反第三方服务条款）均由使用者自行承担，作者不承担任何责任；
- 使用者应自行确保其使用方式符合所在地区的法律法规及所涉第三方服务的条款。

## 开源协议

本项目采用 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.zh-Hans) 许可证：

- **不允许商用**；
- **二次开发必须署名并感谢原作者**：修改、再发布或衍生作品必须在显著位置注明原作者 [Vardven](https://github.com/Vardven)、链接回原仓库并表示感谢，同时说明所做修改；
- 衍生作品须以相同许可证发布；
- **欢迎提交 Pull Request**：新功能、Bug 修复、UI 设计改进都可以提 PR，共同完善这个项目。

详见 [LICENSE](LICENSE)。

## ⭐ Star 趋势

[![Star History Chart](https://api.star-history.com/svg?repos=Vardven/v-tab&type=Date)](https://star-history.com/#Vardven/v-tab&Date)

## 社区

本项目在 [LINUX DO](https://linux.do) 社区推广，认同并感谢 LINUX DO 社区。
