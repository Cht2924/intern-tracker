# 实习投递追踪

一个简洁的实习投递记录应用，帮助你追踪求职进度。

## 功能

- 添加/编辑/删除投递记录
- 状态标记和筛选（已投递、面试中、已拒绝、录用）
- 详细信息记录（公司名、岗位、投递日期、岗位链接、薪资、备注）
- 面试进度跟踪（面试时间、轮次等）

## 技术栈

- **后端**: Go + Gin
- **前端**: React + TypeScript + Vite
- **存储**: JSON 文件

## 快速开始

### 前置要求

- Go 1.16+
- Node.js 18+

### 运行

```bash
# 克隆项目后安装前端依赖
cd frontend && npm install

# 构建前端
npm run build

# 返回根目录启动服务器
cd ..
go run main.go
```

访问 http://localhost:8080

### 开发模式

```bash
# 启动后端
go run main.go

# 启动前端开发服务器（另一个终端）
cd frontend && npm run dev
```

## 项目结构

```
├── main.go          # Go 后端入口
├── go.mod           # Go 依赖
├── data/            # 数据存储
│   └── applications.json
└── frontend/         # React 前端
    ├── src/
    │   ├── App.tsx
    │   ├── main.tsx
    │   └── index.css
    └── dist/        # 构建产物（已嵌入二进制）
```

## API

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | /api/applications | 获取所有投递记录 |
| POST | /api/applications | 新增投递 |
| PUT | /api/applications/:id | 更新投递 |
| DELETE | /api/applications/:id | 删除投递 |

## 部署

```bash
# 构建前端
cd frontend && npm run build

# 编译 Go 应用
go build -o app main.go

# 运行
./app
```
