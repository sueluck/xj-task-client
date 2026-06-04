# 玄钧任务系统 - Windows 客户端

基于 Electron 的桌面客户端，连接玄钧任务系统服务器。

## 项目结构

```
xuanjun-client/
├── main.js          # 主进程（窗口管理、凭据存储）
├── preload.js       # 预加载脚本（安全桥接）
├── config.html      # 服务器配置页面
├── package.json     # 项目配置
└── assets/
    └── icon.ico     # 应用图标（需自行添加）
```

## 开发调试

```bash
# 启动开发模式
npm start
```

## 打包发布

```bash
# 打包为安装程序
npm run build
```

打包产物位于 `dist/` 目录：
- `玄钧任务系统 Setup x.x.x.exe` - 安装程序

## 功能特性

1. **服务器配置** - 首次启动输入服务器地址
2. **凭据存储** - 账号密码安全存储在 Windows 凭据管理器
3. **自动登录** - 登录成功后 3 天内再次启动自动登录，超时需重新输入账号密码
4. **退出清除** - 退出登录时清除保存的凭据

## 数据存储

| 数据 | 存储位置 |
|------|----------|
| 服务器地址 | `%APPDATA%/xuanjun-client/config.json` |
| 自动登录有效期 | `%APPDATA%/xuanjun-client/config.json`（`credentialsSavedAt`） |
| 账号密码 | Windows 凭据管理器（加密） |
| 业务数据 | 服务器（本地不存储） |

## 注意事项

1. 打包前请在 `assets/` 目录放置 `icon.ico` 图标文件
2. 如果没有图标，会使用 Electron 默认图标
3. 首次打包需要下载 Electron 二进制文件，可能较慢
