# 实习投递追踪

一个简洁的实习投递记录应用，帮助你追踪求职进度。

## 功能

- 添加/编辑/删除投递记录
- 状态标记和筛选（已投递、面试中、已拒绝、录用）
- 详细信息记录（公司名、岗位、投递日期、岗位链接、薪资、备注）
- 面试进度跟踪（面试时间、轮次等）

## 技术栈

- **后端**: Python 3.11+（标准库 HTTP 服务）
- **前端**: React + TypeScript + Vite
- **存储**: JSON 文件

## 快速开始

### 前置要求

- Python 3.11+
- Node.js 18+

### 运行

```bash
# 安装前端依赖
cd frontend && npm install

# 构建前端
npm run build

# 返回根目录启动 Python 后端
cd ..
python server.py
```

访问 http://localhost:8080

### 开发模式

```bash
# 启动后端
python server.py

# 启动前端开发服务器（另一个终端）
cd frontend && npm run dev
```

前端开发服务器会自动把 `/api/*` 和 `/uploads/*` 代理到 `http://127.0.0.1:8080`，因此前端代码不需要改接口地址。

如果你的 Python 后端不跑在 `8080`，可以先设置环境变量再启动前端：

```bash
# PowerShell
$env:VITE_BACKEND_URL="http://127.0.0.1:9000"
cd frontend
npm run dev
```

## 项目结构

```
├── server.py        # Python 后端入口
├── test_server.py   # Python 后端测试
├── main.go          # 旧 Go 后端实现（保留）
├── go.mod           # Go 依赖（保留）
├── data/            # 数据存储
│   ├── applications.json
│   └── resumes.json
└── frontend/         # React 前端
    ├── src/
    │   ├── App.tsx
    │   ├── main.tsx
    │   └── index.css
    └── dist/        # 前端构建产物
```

## API

| 方法 | 路径 | 描述 |
|------|------|------|
| GET | /api/applications | 获取所有投递记录 |
| POST | /api/applications | 新增投递 |
| PUT | /api/applications/:id | 更新投递 |
| DELETE | /api/applications/:id | 删除投递 |
| GET | /api/resumes | 获取所有简历 |
| GET | /api/resumes/:id | 获取单份简历 |
| POST | /api/resumes | 新增简历 |
| PUT | /api/resumes/:id | 更新简历 |
| DELETE | /api/resumes/:id | 删除简历 |
| GET | /api/resumes/:id/pdf | 导出简历 PDF |
| POST | /api/uploads/resume-photo | 上传简历照片 |

## 测试

```bash
python -m unittest test_server
```

## PDF 导出说明

- 服务会优先尝试调用本机 Edge/Chrome 无头导出。
- 如果当前环境不允许浏览器无头运行，会自动回退到 Python + Pillow 生成 PDF。
- 回退版 PDF 能稳定导出，但版式与前端预览不会完全一致。

## 部署

```bash
# 构建前端
cd frontend && npm run build

# 运行 Python 后端
cd ..
python server.py
```
